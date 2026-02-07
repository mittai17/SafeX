
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from backend.app.core.db import get_session
from backend.app.api.deps import get_current_user, verify_agent_token
from backend.app.models.schema import Asset, Metric, AssetCommand, Tenant, Alert, Vulnerability, Evidence
from backend.app.core.ai_local import call_ollama, build_vuln_prompt, parse_vuln_output
from backend.app.models.payloads import AgentIngest, CommandRequest
from datetime import datetime, timedelta
import json
import hashlib
from pydantic import BaseModel
from typing import List, Dict
import json
import hashlib
from pydantic import BaseModel

# Simple in-memory cache for live network connections (AssetID -> List[Conn])
# In production, use Redis or TimeScaleDB
LIVE_CONNECTIONS: Dict[str, List] = {}

class VulnerabilityItem(BaseModel):
    package: str
    severity: str
    description: str

class VulnerabilityReport(BaseModel):
    hostname: str
    vulnerabilities: List[VulnerabilityItem]

router = APIRouter()

@router.post("/vulnerability")
async def report_vulnerability(
    report: VulnerabilityReport,
    session: AsyncSession = Depends(get_session),
    _token_guard: None = Depends(verify_agent_token)
):
    # Find Asset
    result = await session.execute(select(Asset).where(Asset.hostname == report.hostname))
    asset = result.scalars().first()
    if not asset:
        return {"status": "error", "message": "Asset not found"}
        
    # Clear old vulnerabilities for this asset (Full scan replacement)
    from sqlalchemy import delete
    await session.execute(delete(Vulnerability).where(Vulnerability.asset_id == asset.id))
    
    for v in report.vulnerabilities:
        vuln = Vulnerability(
            asset_id=asset.id,
            package_name=v.package,
            severity=v.severity,
            description=v.description,
            status="Active"
        )
        session.add(vuln)
    
    await session.commit()
    # Local AI triage to raise higher-fidelity alert
    try:
        context = {
            "hostname": report.hostname,
            "vulnerabilities": [
                {
                    "package": v.package,
                    "severity": v.severity,
                    "description": v.description
                } for v in report.vulnerabilities
            ]
        }
        content = call_ollama(build_vuln_prompt(context), timeout_s=10)
        triage = parse_vuln_output(content)
        sev = (triage.get("severity") or "Low").capitalize()
        if sev in ["High", "Critical"]:
            window_start = datetime.utcnow() - timedelta(minutes=30)
            recent = await session.execute(
                select(Alert).where(
                    Alert.tenant_id == asset.tenant_id,
                    Alert.rule_name == "AI Vulnerability Triage",
                    Alert.created_at >= window_start
                )
            )
            if not recent.scalars().first():
                alert = Alert(
                    tenant_id=asset.tenant_id,
                    severity=sev,
                    rule_name="AI Vulnerability Triage",
                    description=f"{triage.get('summary') or 'High-risk vulnerability set detected'} on {asset.hostname}.",
                    resolved=False
                )
                session.add(alert)
                await session.commit()
    except Exception:
        pass

    return {"status": "ok", "count": len(report.vulnerabilities)}

@router.post("/ingest")
async def ingest_data(
    data: AgentIngest,
    session: AsyncSession = Depends(get_session),
    _token_guard: None = Depends(verify_agent_token)
):
    # 1. Find or create tenant (Default for now)
    result = await session.execute(select(Tenant).where(Tenant.name == "Default Corp"))
    tenant = result.scalars().first()
    if not tenant:
        tenant = Tenant(name="Default Corp")
        session.add(tenant)
        await session.commit()
        await session.refresh(tenant)

    # 2. Find or create asset
    result = await session.execute(select(Asset).where(Asset.hostname == data.hostname))
    asset = result.scalars().first()
    
    if not asset:
        asset = Asset(
            tenant_id=tenant.id,
            hostname=data.hostname,
            ip_address=data.ip,
            os_info=json.dumps(data.os_info) if data.os_info else None,
            status="Online",
            last_heartbeat=datetime.utcnow()
        )
        session.add(asset)
        await session.commit()
        await session.refresh(asset)
    else:
        asset.last_heartbeat = datetime.utcnow()
        asset.status = "Online"
        asset.ip_address = data.ip
        if data.os_info:
            asset.os_info = json.dumps(data.os_info)
        session.add(asset) 
    
    # 3. Store Metrics
    # 3. Store Metrics
    metric = Metric(
        asset_id=asset.id,
        cpu_percent=data.cpu_percent,
        memory_percent=data.memory_percent,
        disk_percent=data.disk_percent,
        network_sent_kbps=data.network_sent_kbps,
        network_recv_kbps=data.network_recv_kbps
    )
    session.add(metric)
    
    # Update Live Connections Cache
    if data.active_connections:
        LIVE_CONNECTIONS[str(asset.id)] = data.active_connections

    # 3.5 Check for Alerts
    net_total = (data.network_sent_kbps or 0) + (data.network_recv_kbps or 0)
    critical_alerts_created = []

    if data.cpu_percent > 80.0:
        sev = "Critical" if data.cpu_percent > 90 else "High"
        alert = Alert(
            tenant_id=tenant.id,
            severity=sev,
            rule_name="High CPU Utilization",
            description=f"CPU usage is at {data.cpu_percent}% on {data.hostname}",
            resolved=False
        )
        session.add(alert)
        if sev == "Critical":
            critical_alerts_created.append({"rule_name": alert.rule_name, "description": alert.description, "hostname": data.hostname})

    if data.memory_percent > 85.0:
        sev = "High" if data.memory_percent > 95 else "Medium"
        alert = Alert(
            tenant_id=tenant.id,
            severity=sev,
            rule_name="High Memory Utilization",
            description=f"Memory usage is at {data.memory_percent}% on {data.hostname}",
            resolved=False
        )
        session.add(alert)

    if data.disk_percent > 90.0:
        alert = Alert(
            tenant_id=tenant.id,
            severity="Medium",
            rule_name="High Disk Usage",
            description=f"Disk usage is at {data.disk_percent}% on {data.hostname}",
            resolved=False
        )
        session.add(alert)

    if net_total > 5000:
        alert = Alert(
            tenant_id=tenant.id,
            severity="Medium",
            rule_name="High Network Throughput",
            description=f"Network throughput spike at {net_total:.1f} KB/s on {data.hostname}",
            resolved=False
        )
        session.add(alert)

    # 4. Fetch pending commands
    result = await session.execute(
        select(AssetCommand).where(AssetCommand.asset_id == asset.id, AssetCommand.status == "pending")
    )
    commands = result.scalars().all()
    
    command_strings = []
    for cmd in commands:
        command_strings.append(cmd.command)
        cmd.status = "sent"
        session.add(cmd)
        
    await session.commit()

    # Notify webhook for critical alerts (market: Slack/Teams integration)
    if critical_alerts_created:
        from backend.app.api.v1.settings import get_tenant_webhook_url, notify_webhook_critical_alert
        webhook_url = await get_tenant_webhook_url(session, tenant.id)
        if webhook_url:
            from datetime import datetime
            for a in critical_alerts_created:
                await notify_webhook_critical_alert(webhook_url, {
                    "event": "critical_alert",
                    "rule_name": a["rule_name"],
                    "description": a["description"],
                    "hostname": a["hostname"],
                    "timestamp": datetime.utcnow().isoformat(),
                })
    
    return {"status": "received", "commands": command_strings}

from backend.app.models.schema import User

@router.get("/")
async def list_assets(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(select(Asset).where(Asset.tenant_id == current_user.tenant_id))
    assets = result.scalars().all()
    # Serialize JSON fields if needed, but return list is fine
    return assets


@router.post("/scan")
async def queue_scan_all_assets(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    """Queue 'perform_deep_scan' command for all assets in the tenant. Agents will run the scan on next ingest poll."""
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")
    result = await session.execute(select(Asset).where(Asset.tenant_id == current_user.tenant_id))
    assets = result.scalars().all()
    queued = 0
    for asset in assets:
        cmd = AssetCommand(asset_id=asset.id, command="perform_deep_scan")
        session.add(cmd)
        queued += 1
    await session.commit()
    return {"status": "queued", "message": f"Deep scan queued for {queued} asset(s). Results will appear as threats are detected.", "assets_queued": queued}

@router.get("/{asset_id}")
async def get_asset(
    asset_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    asset = await session.get(Asset, asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Asset not found")
    return asset

@router.post("/{asset_id}/command")
async def send_command(
    asset_id: str,
    req: CommandRequest,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
         raise HTTPException(status_code=403, detail="Not authorized")

    asset = await session.get(Asset, asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Asset not found")
        
    cmd = AssetCommand(asset_id=asset.id, command=req.command)
    session.add(cmd)
    await session.commit()
    return {"status": "queued", "command_id": str(cmd.id)}

@router.post("/{asset_id}/quarantine")
async def quarantine_asset(
    asset_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")

    asset = await session.get(Asset, asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Asset not found")

    asset.status = "Quarantined"
    asset.last_heartbeat = datetime.utcnow()
    session.add(asset)

    alert = Alert(
        tenant_id=asset.tenant_id,
        severity="High",
        rule_name="Host Quarantined",
        description=f"Asset {asset.hostname} has been quarantined by {current_user.email}",
        resolved=False
    )
    session.add(alert)

    content = {
        "action": "quarantine",
        "by": current_user.email,
        "timestamp": datetime.utcnow().isoformat(),
        "reason": "Manual isolation requested from console"
    }
    content_str = json.dumps(content)
    sha256_hash = hashlib.sha256(content_str.encode()).hexdigest()
    chain_log = [
        {
            "action": "QUARANTINE_REQUESTED",
            "by": current_user.email,
            "timestamp": datetime.utcnow().isoformat(),
            "hash": sha256_hash,
            "source": "Web Console"
        }
    ]

    evidence = Evidence(
        asset_id=asset.id,
        file_name=f"quarantine_{datetime.utcnow().timestamp()}.json",
        file_hash_sha256=sha256_hash,
        s3_key=f"evidence/{asset.hostname}/quarantine_action.json",
        size_bytes=len(content_str),
        content=content_str,
        chain_of_custody_log=json.dumps(chain_log),
        evidence_type="quarantine_action",
        hostname=asset.hostname
    )
    session.add(evidence)

    await session.commit()
    return {"status": "quarantined", "asset_id": asset.id}

@router.get("/{asset_id}/vulnerabilities")
async def get_asset_vulnerabilities(
    asset_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    # Check asset
    asset = await session.get(Asset, asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Asset not found")

    result = await session.execute(select(Vulnerability).where(Vulnerability.asset_id == asset_id))
    return result.scalars().all()

@router.get("/{asset_id}/connections")
async def get_asset_connections(
    asset_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    asset = await session.get(Asset, asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Asset not found")
        
    return LIVE_CONNECTIONS.get(asset_id, [])
