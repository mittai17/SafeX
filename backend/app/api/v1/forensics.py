
from fastapi import APIRouter, Depends, HTTPException, Response, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from backend.app.core.db import get_session
from backend.app.api.deps import verify_agent_token
from backend.app.models.schema import Case, Evidence, Asset, User, Tenant, Alert
from backend.app.api.deps import get_current_user
from backend.app.models.payloads import EvidenceUpload
from datetime import datetime, timedelta
from pydantic import BaseModel
from typing import Optional, Any, List, Dict
import json
import hashlib
import csv
import io
from backend.app.core.ai_local import (
    call_ollama, 
    build_config_audit_prompt, 
    parse_config_audit_output, 
    build_threat_prompt, 
    parse_threat_output,
    build_log_anomaly_prompt,
    parse_log_anomaly_output
)
from backend.app.core.sigma_engine import sigma_engine

router = APIRouter()

class ThreatReport(BaseModel):

    hostname: str
    process_name: Optional[str] = None
    cmdline: Optional[str] = None
    pid: Optional[int] = None
    detected_at: str
    description: str

# ... (rest of models)

@router.post("/report_threat")
async def report_threat(
    report: ThreatReport,
    session: AsyncSession = Depends(get_session),
    _token_guard: None = Depends(verify_agent_token)
):
    # 1. Find Asset
    result = await session.execute(select(Asset).where(Asset.hostname == report.hostname))
    asset = result.scalars().first()
    if not asset:
        return {"status": "error", "message": "Asset not found"}
    
    # 2. AI Analysis
    try:
        context = {
            "process_name": report.process_name,
            "cmdline": report.cmdline,
            "description": report.description
        }
        prompt = build_threat_prompt(context)
        ai_resp = call_ollama(prompt, timeout_s=10)
        parsed = parse_threat_output(ai_resp)
        
        # 3. Create Alert if Malicious
        alert_action = "Monitor"
        if parsed["is_malicious"]:
            alert = Alert(
                tenant_id=asset.tenant_id,
                severity=parsed["severity"],
                rule_name=f"AI Threat Detection: {parsed['classification']}",
                description=f"Process {report.process_name} ({report.pid}) flagged: {parsed['reasoning']}",
                resolved=False
            )
            session.add(alert)
            alert_action = parsed["suggested_action"]
            
            # Store Evidence
            evidence_content = {
                "report": report.dict(),
                "analysis": parsed
            }
            _store_evidence(asset, "threat_detection", evidence_content, session)
            await session.commit()
            
        return {
            "status": "processed", 
            "is_malicious": parsed["is_malicious"], 
            "action": alert_action,
            "severity": parsed["severity"]
        }
        
    except Exception as e:
        return {"status": "error", "message": str(e)}







class ForensicSnapshot(BaseModel):
    hostname: str
    ip: Optional[str] = None
    os_info: Optional[dict] = None
    collected_at: Optional[str] = None
    processes: Optional[List[Dict[str, Any]]] = None
    network: Optional[Dict[str, Any]] = None
    users: Optional[List[Dict[str, Any]]] = None
    auth_log: Optional[List[str]] = None
    system_log: Optional[List[str]] = None
    firewall: Optional[str] = None

class DatasetUpload(BaseModel):
    name: str
    hostname: Optional[str] = None
    records: List[Dict[str, Any]]
    source: Optional[str] = None

class ConfigAuditRequest(BaseModel):
    hostname: str
    filename: str
    content: str


SIGMA_ALERT_WINDOW_MINUTES = 15


def _sigma_level_to_severity(level: str) -> str:
    if not level:
        return "Low"
    normalized = level.strip().lower()
    return {
        "critical": "Critical",
        "high": "High",
        "medium": "Medium",
        "low": "Low",
    }.get(normalized, "Low")


def _build_sigma_events(snapshot: ForensicSnapshot) -> List[Dict[str, Any]]:
    events: List[Dict[str, Any]] = []
    if snapshot.processes:
        for proc in snapshot.processes:
            name = proc.get("name") or ""
            cmdline_raw = proc.get("cmdline") or []
            cmdline = " ".join(cmdline_raw) if isinstance(cmdline_raw, list) else str(cmdline_raw)
            details = " ".join(part for part in [name, cmdline] if part).strip()
            if details:
                events.append(
                    {
                        "Details": details,
                        "process_name": name,
                        "command_line": cmdline,
                        "event_type": "process",
                    }
                )
    if snapshot.auth_log:
        for line in snapshot.auth_log:
            if line:
                events.append({"message": line, "event_type": "auth_log"})
    if snapshot.system_log:
        for line in snapshot.system_log:
            if line:
                events.append({"message": line, "event_type": "system_log"})
    return events


async def _create_sigma_alerts(
    matches: List[Dict[str, Any]],
    asset: Asset,
    session: AsyncSession,
) -> None:
    if not matches:
        return
    unique: Dict[str, Dict[str, Any]] = {}
    for match in matches:
        key = str(match.get("id") or match.get("title") or match.get("description") or "sigma")
        if key not in unique:
            unique[key] = match

    window_start = datetime.utcnow() - timedelta(minutes=SIGMA_ALERT_WINDOW_MINUTES)
    for match in unique.values():
        rule_name = match.get("title") or "Sigma Rule Match"
        severity = _sigma_level_to_severity(match.get("level") or "")
        tags = match.get("tags") or []
        description = f"Sigma rule matched on {asset.hostname}: {match.get('description') or 'Indicators present'}"
        if tags:
            if isinstance(tags, list):
                tags_str = ", ".join(str(t) for t in tags)
            else:
                tags_str = str(tags)
            description = f"{description} Tags: {tags_str}"

        recent = await session.execute(
            select(Alert).where(
                Alert.tenant_id == asset.tenant_id,
                Alert.rule_name == rule_name,
                Alert.description == description,
                Alert.created_at >= window_start,
            )
        )
        if recent.scalars().first():
            continue

        session.add(
            Alert(
                tenant_id=asset.tenant_id,
                severity=severity,
                rule_name=rule_name,
                description=description,
                resolved=False,
            )
        )


SEVERITY_WEIGHT = {
    "critical": 30,
    "high": 20,
    "medium": 12,
    "low": 5
}

MITRE_MAP = {
    "auth_failures": {"tactic": "Credential Access", "technique_id": "T1110", "technique": "Brute Force"},
    "root_login": {"tactic": "Privilege Escalation", "technique_id": "T1078", "technique": "Valid Accounts"},
    "suspicious_process": {"tactic": "Execution", "technique_id": "T1059", "technique": "Command and Scripting Interpreter"},
    "insecure_service": {"tactic": "Lateral Movement", "technique_id": "T1021", "technique": "Remote Services"},
    "port_scan": {"tactic": "Discovery", "technique_id": "T1046", "technique": "Network Service Scanning"},
    "network_spike": {"tactic": "Exfiltration", "technique_id": "T1041", "technique": "Exfiltration Over C2 Channel"}
}

SUSPICIOUS_PROCESS_KEYWORDS = [
    "mimikatz", "psexec", "netcat", "nc ", "ncat", "powershell", "cmd.exe",
    "rundll32", "regsvr32", "mshta", "wmic", "bitsadmin", "bash -c", "sh -c"
]

@router.get("/cases")
async def list_cases(session: AsyncSession = Depends(get_session)):
    result = await session.execute(select(Case))
    return result.scalars().all()

@router.post("/cases")
async def create_case(case: Case, session: AsyncSession = Depends(get_session)):
    session.add(case)
    await session.commit()
    await session.refresh(case)
    return case

@router.post("/evidence")
async def upload_evidence(data: EvidenceUpload, session: AsyncSession = Depends(get_session)):
    # 1. Find Asset
    result = await session.execute(select(Asset).where(Asset.hostname == data.hostname))
    asset = result.scalars().first()
    if not asset:
        raise HTTPException(status_code=404, detail=f"Asset {data.hostname} not found")

    # 2. Store Evidence Metadata
    content_str = json.dumps(data.content) if data.content else ""
    sha256_hash = hashlib.sha256(content_str.encode()).hexdigest()
    
    chain_log = [
        {
            "action": "COLLECTED",
            "by": f"Agent:{data.hostname}",
            "timestamp": datetime.utcnow().isoformat(),
            "hash": sha256_hash,
            "source": "Endpoint Agent"
        },
        {
            "action": "UPLOADED",
            "by": "API",
            "timestamp": datetime.utcnow().isoformat(),
            "details": "Evidence received by backend"
        }
    ]

    evidence = Evidence(
        asset_id=asset.id,
        file_name=f"{data.type}_{datetime.utcnow().timestamp()}.json",
        file_hash_sha256=sha256_hash,
        s3_key=f"evidence/{asset.hostname}/{data.type}.json",
        size_bytes=len(content_str),
        content=content_str if content_str else None,
        chain_of_custody_log=json.dumps(chain_log),
        evidence_type=data.type,
        hostname=data.hostname
    )
    session.add(evidence)
    await session.commit()
    return {"status": "saved", "evidence_id": str(evidence.id)}

async def _get_or_create_asset(snapshot: ForensicSnapshot, session: AsyncSession) -> Asset:
    result = await session.execute(select(Asset).where(Asset.hostname == snapshot.hostname))
    asset = result.scalars().first()
    if asset:
        return asset

    result = await session.execute(select(Tenant).where(Tenant.name == "Default Corp"))
    tenant = result.scalars().first()
    if not tenant:
        tenant = Tenant(name="Default Corp")
        session.add(tenant)
        await session.commit()
        await session.refresh(tenant)

    asset = Asset(
        tenant_id=tenant.id,
        hostname=snapshot.hostname,
        ip_address=snapshot.ip or "0.0.0.0",
        os_info=json.dumps(snapshot.os_info) if snapshot.os_info else None,
        status="Online",
        last_heartbeat=datetime.utcnow()
    )
    session.add(asset)
    await session.commit()
    await session.refresh(asset)
    return asset

def _store_evidence(asset: Asset, evidence_type: str, content: Any, session: AsyncSession) -> Evidence:
    content_str = json.dumps(content) if content else ""
    sha256_hash = hashlib.sha256(content_str.encode()).hexdigest()
    chain_log = [
        {
            "action": "COLLECTED",
            "by": f"Agent:{asset.hostname}",
            "timestamp": datetime.utcnow().isoformat(),
            "hash": sha256_hash,
            "source": "Endpoint Agent"
        },
        {
            "action": "UPLOADED",
            "by": "API",
            "timestamp": datetime.utcnow().isoformat(),
            "details": "Evidence received by backend"
        }
    ]
    evidence = Evidence(
        asset_id=asset.id,
        file_name=f"{evidence_type}_{datetime.utcnow().timestamp()}.json",
        file_hash_sha256=sha256_hash,
        s3_key=f"evidence/{asset.hostname}/{evidence_type}.json",
        size_bytes=len(content_str),
        content=content_str if content_str else None,
        chain_of_custody_log=json.dumps(chain_log),
        evidence_type=evidence_type,
        hostname=asset.hostname
    )
    session.add(evidence)
    return evidence

@router.post("/snapshot")
async def ingest_snapshot(
    snapshot: ForensicSnapshot,
    session: AsyncSession = Depends(get_session),
    _token_guard: None = Depends(verify_agent_token)
):
    asset = await _get_or_create_asset(snapshot, session)
    created = []

    if snapshot.processes:
        created.append(_store_evidence(asset, "process_list", snapshot.processes, session))
    if snapshot.network:
        created.append(_store_evidence(asset, "network_snapshot", snapshot.network, session))
    if snapshot.users:
        created.append(_store_evidence(asset, "user_sessions", snapshot.users, session))
    if snapshot.auth_log:
        created.append(_store_evidence(asset, "auth_log", snapshot.auth_log, session))
    if snapshot.system_log:
        created.append(_store_evidence(asset, "system_log", snapshot.system_log, session))
    
    if snapshot.firewall:
        created.append(_store_evidence(asset, "firewall_rules", snapshot.firewall, session))

    if not created:
        return {"status": "no_data", "message": "Snapshot contained no supported sections"}

    if sigma_engine.has_rules():
        sigma_matches: List[Dict[str, Any]] = []
        for event in _build_sigma_events(snapshot):
            sigma_matches.extend(sigma_engine.check_event(event))
        if sigma_matches:
            await _create_sigma_alerts(sigma_matches, asset, session)

    await session.commit()
    return {"status": "saved", "count": len(created), "evidence_ids": [str(e.id) for e in created]}

def _severity_weight(sev: str) -> int:
    if not sev:
        return 0
    return SEVERITY_WEIGHT.get(sev.lower(), 0)

def _make_anomaly(title: str, severity: str, evidence_type: str, details: str, mitre_key: Optional[str]) -> Dict[str, Any]:
    return {
        "title": title,
        "severity": severity,
        "evidence_type": evidence_type,
        "details": details,
        "mitre": MITRE_MAP.get(mitre_key) if mitre_key else None
    }

def _parse_auth_logs(lines: List[str]) -> Dict[str, Any]:
    failed = 0
    root_login = 0
    for line in lines:
        if "Failed password" in line or "authentication failure" in line:
            failed += 1
        if "Accepted password for root" in line or "Accepted publickey for root" in line:
            root_login += 1
    return {"failed": failed, "root_login": root_login}

def _analyze_processes(processes: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    anomalies = []
    for proc in processes:
        name = (proc.get("name") or "").lower()
        cmdline = " ".join(proc.get("cmdline") or []).lower()
        hay = f"{name} {cmdline}"
        for keyword in SUSPICIOUS_PROCESS_KEYWORDS:
            if keyword in hay:
                anomalies.append(_make_anomaly(
                    "Suspicious process observed",
                    "High",
                    "process_list",
                    f"Matched keyword '{keyword}' in {proc.get('name')}",
                    "suspicious_process"
                ))
                break
    return anomalies

def _analyze_network(network: Dict[str, Any]) -> List[Dict[str, Any]]:
    anomalies = []
    listening = network.get("listening_ports") or []
    established = network.get("established") or []
    unique_remote = len({c.get("remote_ip") for c in established if c.get("remote_ip")})

    for port in listening:
        if port in [21, 23, 3389]:
            anomalies.append(_make_anomaly(
                "Insecure service exposed",
                "High" if port in [21, 23] else "Medium",
                "network_snapshot",
                f"Port {port} is listening",
                "insecure_service"
            ))

    if len(listening) > 20:
        anomalies.append(_make_anomaly(
            "Excessive listening ports",
            "Medium",
            "network_snapshot",
            f"{len(listening)} listening ports detected",
            "port_scan"
        ))

    if unique_remote > 25:
        anomalies.append(_make_anomaly(
            "High outbound fan-out",
            "Medium",
            "network_snapshot",
            f"{unique_remote} unique remote IPs connected",
            "network_spike"
        ))
    return anomalies

def _analyze_logs(auth_lines: List[str], system_lines: List[str]) -> List[Dict[str, Any]]:
    anomalies = []
    auth_stats = _parse_auth_logs(auth_lines)
    if auth_stats["failed"] >= 5:
        anomalies.append(_make_anomaly(
            "Repeated authentication failures",
            "Medium",
            "auth_log",
            f"{auth_stats['failed']} failed login attempts",
            "auth_failures"
        ))
    if auth_stats["root_login"] > 0:
        anomalies.append(_make_anomaly(
            "Root login observed",
            "High",
            "auth_log",
            "Root account login detected",
            "root_login"
        ))

    sudo_hits = [l for l in system_lines if "sudo" in l.lower()]
    if len(sudo_hits) > 10:
        anomalies.append(_make_anomaly(
            "Elevated activity spike",
            "Low",
            "system_log",
            f"{len(sudo_hits)} sudo events in system log",
            None
        ))
    return anomalies

def _build_timeline(anomalies: List[Dict[str, Any]], evidence_time: str) -> List[Dict[str, Any]]:
    events = []
    for a in anomalies:
        events.append({
            "timestamp": evidence_time,
            "title": a["title"],
            "severity": a["severity"],
            "details": a["details"],
            "mitre": a.get("mitre")
        })
    return events

def _wrap_lines(text: str, width: int = 90) -> List[str]:
    words = text.split()
    lines = []
    current = ""
    for w in words:
        if len(current) + len(w) + 1 > width:
            lines.append(current)
            current = w
        else:
            current = f"{current} {w}".strip()
    if current:
        lines.append(current)
    return lines

def _escape_pdf(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

def _build_pdf_report(analysis: Dict[str, Any]) -> bytes:
    lines = []
    title = "CyberGuard Forensics Report"
    lines.append(title)
    lines.append(f"Generated: {datetime.utcnow().isoformat()} UTC")
    lines.append("")
    lines.append(f"Host: {analysis.get('hostname') or 'All'}")
    lines.append(f"Risk Score: {analysis.get('risk_score', 0)}")
    lines.append("")
    lines.append("MITRE ATT&CK Hits:")
    mitre = analysis.get("mitre", [])
    if mitre:
        for m in mitre:
            lines.append(f"- {m.get('technique_id')} {m.get('technique')} ({m.get('tactic')})")
    else:
        lines.append("- None")

    lines.append("")
    lines.append("Anomalies:")
    anomalies = analysis.get("anomalies", [])
    if anomalies:
        for a in anomalies:
            lines.append(f"[{a.get('severity')}] {a.get('title')}: {a.get('details')}")
    else:
        lines.append("None detected.")

    lines.append("")
    lines.append("Timeline:")
    timeline = analysis.get("timeline", [])
    if timeline:
        for t in timeline[:20]:
            lines.append(f"{t.get('timestamp')} - {t.get('title')} ({t.get('severity')})")
    else:
        lines.append("No timeline events.")

    wrapped = []
    for line in lines:
        wrapped.extend(_wrap_lines(line, 90))

    # Build PDF (single page, Helvetica)
    content_lines = []
    y = 760
    for line in wrapped:
        escaped = _escape_pdf(line)
        content_lines.append(f"1 0 0 1 50 {y} Tm ({escaped}) Tj")
        y -= 14
        if y < 60:
            break

    content_stream = "BT /F1 12 Tf\n" + "\n".join(content_lines) + "\nET"
    content_bytes = content_stream.encode("latin-1", errors="ignore")

    objects = []
    def add_obj(s: str) -> None:
        objects.append(s.encode("latin-1"))

    add_obj("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    add_obj("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n")
    add_obj("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n")
    add_obj(f"4 0 obj\n<< /Length {len(content_bytes)} >>\nstream\n".encode("latin-1").decode("latin-1"))
    objects.append(content_bytes + b"\nendstream\nendobj\n")
    add_obj("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")

    xref = []
    offset = 0
    pdf = b"%PDF-1.4\n"
    offset = len(pdf)
    for obj in objects:
        xref.append(offset)
        pdf += obj
        offset += len(obj)

    xref_start = len(pdf)
    pdf += b"xref\n0 6\n0000000000 65535 f \n"
    for off in xref:
        pdf += f"{off:010d} 00000 n \n".encode("latin-1")
    pdf += b"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"
    pdf += f"{xref_start}\n%%EOF".encode("latin-1")
    return pdf

async def analyze_forensics(
    session: AsyncSession,
    hostname: Optional[str] = None,
    limit: int = 20
):
    """
    Core logic for forensics analysis. 
    Moved out of endpoint to allow internal calls from AI module without Query object issues.
    """
    query = select(Evidence).order_by(Evidence.uploaded_at.desc()).limit(limit)
    if hostname:
        query = query.where(Evidence.hostname == hostname)
    result = await session.execute(query)
    evidences = result.scalars().all()

    anomalies: List[Dict[str, Any]] = []
    timeline: List[Dict[str, Any]] = []

    for ev in evidences:
        if not ev.content:
            continue
        try:
            content = json.loads(ev.content)
        except Exception:
            continue

        ev_time = ev.uploaded_at.isoformat() if ev.uploaded_at else datetime.utcnow().isoformat()

        if ev.evidence_type == "process_list" and isinstance(content, list):
            a = _analyze_processes(content)
            anomalies.extend(a)
            timeline.extend(_build_timeline(a, ev_time))
        elif ev.evidence_type == "network_snapshot" and isinstance(content, dict):
            a = _analyze_network(content)
            anomalies.extend(a)
            timeline.extend(_build_timeline(a, ev_time))
        elif ev.evidence_type in ["auth_log", "system_log"] and isinstance(content, list):
            auth_lines = content if ev.evidence_type == "auth_log" else []
            sys_lines = content if ev.evidence_type == "system_log" else []
            a = _analyze_logs(auth_lines, sys_lines)
            anomalies.extend(a)
            timeline.extend(_build_timeline(a, ev_time))

    # Sequence analysis (simple heuristic)
    sequence_risk = 0
    has_auth = any(a["title"] == "Repeated authentication failures" for a in anomalies)
    has_proc = any(a["title"] == "Suspicious process observed" for a in anomalies)
    has_port = any(a["title"] == "Insecure service exposed" for a in anomalies)
    if has_auth and (has_proc or has_port):
        sequence_risk = 20
        timeline.append({
            "timestamp": datetime.utcnow().isoformat(),
            "title": "Potential compromise sequence",
            "severity": "High",
            "details": "Auth failures followed by suspicious activity",
            "mitre": {"tactic": "Execution", "technique_id": "T1059", "technique": "Command and Scripting Interpreter"}
        })

    risk_score = min(100, sum(_severity_weight(a["severity"]) for a in anomalies) + sequence_risk)

    mitre_hits = {}
    for a in anomalies:
        if a.get("mitre"):
            key = a["mitre"]["technique_id"]
            mitre_hits[key] = a["mitre"]

    return {
        "hostname": hostname,
        "risk_score": risk_score,
        "anomalies": anomalies,
        "mitre": list(mitre_hits.values()),
        "timeline": sorted(timeline, key=lambda e: e["timestamp"])
    }



@router.get("/analysis")
async def analyze_forensics_endpoint(
    hostname: Optional[str] = Query(None),
    limit: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(get_session)
):
    return await analyze_forensics(session=session, hostname=hostname, limit=limit)

@router.get("/timeline")
async def get_timeline(
    hostname: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_session)
):
    analysis = await analyze_forensics(hostname=hostname, session=session)
    return analysis.get("timeline", [])

@router.post("/ai-analyze-logs")
async def ai_analyze_logs(
    hostname: str = Query(...),
    session: AsyncSession = Depends(get_session)
):
    # Search for latest logs
    result = await session.execute(
        select(Evidence).where(
            Evidence.hostname == hostname,
            Evidence.evidence_type.in_(["auth_log", "system_log"])
        ).order_by(Evidence.uploaded_at.desc()).limit(5)
    )
    evidences = result.scalars().all()
    if not evidences:
        return {"status": "no_data", "message": "No logs found for this host"}
    
    all_logs = []
    for ev in evidences:
        if ev.content:
            try:
                all_logs.extend(json.loads(ev.content))
            except:
                pass
    
    if not all_logs:
        return {"status": "no_data", "message": "No log lines to analyze"}
    
    # Analyze with AI
    prompt = build_log_anomaly_prompt(all_logs[:100]) # Limit context window
    resp = call_ollama(prompt)
    analysis = parse_log_anomaly_output(resp)
    
    # Store findings as alerts if high severity
    for alert in analysis.get("alerts", []):
        if alert.get("severity", "Low") in ["High", "Critical"]:
             # find asset for tenant_id
            asset_res = await session.execute(select(Asset).where(Asset.hostname == hostname))
            asset = asset_res.scalars().first()
            if asset:
                new_alert = Alert(
                    tenant_id=asset.tenant_id,
                    severity=alert["severity"],
                    rule_name=f"AI Log Insight: {alert['type']}",
                    description=f"{alert['message']} (Confidence: {alert['confidence']})",
                    resolved=False
                )
                session.add(new_alert)
    
    await session.commit()
    return analysis

@router.post("/datasets")
async def upload_dataset(data: DatasetUpload, session: AsyncSession = Depends(get_session)):
    asset = None
    if data.hostname:
        result = await session.execute(select(Asset).where(Asset.hostname == data.hostname))
        asset = result.scalars().first()

    if not asset:
        # fallback tenant/asset for dataset-only imports
        snapshot = ForensicSnapshot(hostname=data.hostname or "dataset-ingest")
        asset = await _get_or_create_asset(snapshot, session)

    # Deduplicate by record hash
    deduped = []
    seen = set()
    for r in data.records:
        h = hashlib.sha256(json.dumps(r, sort_keys=True).encode()).hexdigest()
        if h in seen:
            continue
        seen.add(h)
        deduped.append(r)
    duplicate_count = len(data.records) - len(deduped)

    payload = {
        "name": data.name,
        "source": data.source or "upload",
        "record_count": len(deduped),
        "records": deduped
    }
    evidence = _store_evidence(asset, "dataset", payload, session)
    await session.commit()
    return {
        "status": "saved",
        "dataset_id": str(evidence.id),
        "record_count": len(deduped),
        "duplicates_removed": duplicate_count
    }

@router.get("/datasets")
async def list_datasets(session: AsyncSession = Depends(get_session)):
    result = await session.execute(
        select(Evidence).where(Evidence.evidence_type == "dataset").order_by(Evidence.uploaded_at.desc())
    )
    datasets = result.scalars().all()
    response = []
    for d in datasets:
        try:
            content = json.loads(d.content) if d.content else {}
        except Exception:
            content = {}
        response.append({
            "id": d.id,
            "hostname": d.hostname,
            "name": content.get("name"),
            "source": content.get("source"),
            "record_count": content.get("record_count", 0),
            "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
            "hash": d.file_hash_sha256
        })
    return response

@router.get("/export")
async def export_analysis(
    format: str = Query("json", pattern="^(json|csv|pdf)$"),
    hostname: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_session)
):
    analysis = await analyze_forensics(hostname=hostname, session=session)
    if format == "json":
        return Response(content=json.dumps(analysis, indent=2), media_type="application/json")
    if format == "pdf":
        pdf = _build_pdf_report(analysis)
        return Response(
            content=pdf,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=forensics_report.pdf"}
        )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["timestamp", "title", "severity", "details", "mitre_technique"])
    for event in analysis.get("timeline", []):
        mitre = event.get("mitre")
        writer.writerow([
            event.get("timestamp"),
            event.get("title"),
            event.get("severity"),
            event.get("details"),
            mitre.get("technique_id") if mitre else ""
        ])
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=analysis_timeline.csv"}
    )

@router.get("/evidence")
async def list_evidence(
    hostname: Optional[str] = Query(None),
    evidence_type: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    query = (
        select(Evidence)
        .join(Asset, Evidence.asset_id == Asset.id)
        .where(Asset.tenant_id == current_user.tenant_id)
        .order_by(Evidence.uploaded_at.desc())
    )
    if hostname:
        query = query.where(Evidence.hostname == hostname)
    if evidence_type:
        query = query.where(Evidence.evidence_type == evidence_type)

    result = await session.execute(query)
    evidences = result.scalars().all()
    # Parse JSON content for response
    return [
        {
            "id": e.id,
            "hostname": e.hostname,
            "type": e.evidence_type,
            "content": json.loads(e.content) if e.content else None,
            "timestamp": e.uploaded_at.isoformat() if e.uploaded_at else None,
            "file_name": e.file_name,
            "size_bytes": e.size_bytes,
            "file_hash_sha256": e.file_hash_sha256,
            "chain_of_custody_log": json.loads(e.chain_of_custody_log) if e.chain_of_custody_log else []
        }
        for e in evidences
    ]

@router.get("/evidence/{evidence_id}/download")
async def download_evidence(
    evidence_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    evidence = await session.get(Evidence, evidence_id)
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")
        
    # Tenant Check via Asset
    # We assume evidence is always linked to an asset which has a tenant_id
    asset = await session.get(Asset, evidence.asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
         raise HTTPException(status_code=403, detail="Not authorized")

    # Update Chain of Custody
    try:
        log = json.loads(evidence.chain_of_custody_log) if evidence.chain_of_custody_log else []
    except:
        log = []
        
    log.append({
        "action": "DOWNLOADED",
        "by": current_user.email,
        "timestamp": datetime.utcnow().isoformat(),
        "details": "Evidence downloaded via Web Console"
    })
    evidence.chain_of_custody_log = json.dumps(log)
    session.add(evidence)
    await session.commit()
    
    # Return file
    return Response(
        content=evidence.content,
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename={evidence.file_name}"}
    )

@router.post("/audit_config")
async def audit_config(
    req: ConfigAuditRequest,
    session: AsyncSession = Depends(get_session),
    _token_guard: None = Depends(verify_agent_token)
):
    # Find Asset
    result = await session.execute(select(Asset).where(Asset.hostname == req.hostname))
    asset = result.scalars().first()
    if not asset:
        return {"status": "error", "message": "Asset not found"}

    # Run AI Analysis
    try:
        prompt = build_config_audit_prompt(req.filename, req.content)
        ai_resp = call_ollama(prompt, timeout_s=15)
        parsed = parse_config_audit_output(ai_resp)
        
        # If score is low, create an Alert
        if parsed["score"] < 80:
             alert = Alert(
                tenant_id=asset.tenant_id,
                severity="High" if parsed["score"] < 50 else "Medium",
                rule_name="Config Security Audit Failed",
                description=f"Issue in {req.filename}: {parsed['summary']}",
                resolved=False
            )
             session.add(alert)
        
        # Store full report as Evidence
        evidence = _store_evidence(asset, "config_audit", parsed, session)
        await session.commit()
        
        return {"status": "analyzed", "score": parsed["score"], "issues": parsed["issues"]}
    except Exception as e:
        return {"status": "error", "message": str(e)}
