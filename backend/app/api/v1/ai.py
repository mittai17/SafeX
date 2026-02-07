from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Any, Dict, Optional, List
import asyncio
import os
import json
import requests
from jose import jwt, JWTError
from datetime import datetime

from backend.app.core.db import get_session, async_session
from backend.app.core.ai_local import call_ollama, build_live_prompt, parse_live_output, _ollama_base, _ollama_model
from backend.app.core.config import settings
from backend.app.models.schema import Asset, Metric, Vulnerability, Alert, User, Tenant
from backend.app.api.deps import get_optional_user
import backend.app.api.v1.forensics as forensics_api

router = APIRouter()

def _local_ai_status() -> Dict[str, Any]:
    base_url = _ollama_base()
    model = _ollama_model()
    try:
        resp = requests.get(f"{base_url}/api/version", timeout=2)
        if resp.status_code != 200:
            return {
                "available": False,
                "base_url": base_url,
                "model": model,
                "error": f"HTTP {resp.status_code}"
            }
        data = resp.json()
        return {
            "available": True,
            "base_url": base_url,
            "model": model,
            "version": data.get("version")
        }
    except Exception as exc:
        return {
            "available": False,
            "base_url": base_url,
            "model": model,
            "error": str(exc)
        }

async def _get_asset_context(hostname: Optional[str], session: AsyncSession, tenant_id: Optional[str] = None) -> Dict[str, Any]:
    asset = None
    if hostname:
        query = select(Asset).where(Asset.hostname == hostname)
        if tenant_id:
            query = query.where(Asset.tenant_id == tenant_id)
        result = await session.execute(query)
        asset = result.scalars().first()
    else:
        query = select(Asset).order_by(Asset.last_heartbeat.desc())
        if tenant_id:
            query = query.where(Asset.tenant_id == tenant_id)
        result = await session.execute(query)
        asset = result.scalars().first()

    if not asset:
        return {"error": "No assets found"}

    metric = None
    result = await session.execute(
        select(Metric).where(Metric.asset_id == asset.id).order_by(Metric.timestamp.desc()).limit(1)
    )
    metric = result.scalars().first()

    vuln_res = await session.execute(select(Vulnerability).where(Vulnerability.asset_id == asset.id))
    vulns = vuln_res.scalars().all()
    vuln_summary = {
        "critical": sum(1 for v in vulns if (v.severity or "").lower() == "critical"),
        "high": sum(1 for v in vulns if (v.severity or "").lower() == "high"),
        "medium": sum(1 for v in vulns if (v.severity or "").lower() == "medium"),
        "low": sum(1 for v in vulns if (v.severity or "").lower() == "low"),
    }

    return {
        "asset": {
            "hostname": asset.hostname,
            "ip": asset.ip_address,
            "os_info": asset.os_info,
            "status": asset.status,
            "last_heartbeat": asset.last_heartbeat.isoformat() if asset.last_heartbeat else None
        },
        "metric": {
            "cpu_percent": metric.cpu_percent if metric else None,
            "memory_percent": metric.memory_percent if metric else None,
            "disk_percent": metric.disk_percent if metric else None,
            "network_sent_kbps": metric.network_sent_kbps if metric else None,
            "network_recv_kbps": metric.network_recv_kbps if metric else None,
            "timestamp": metric.timestamp.isoformat() if metric and metric.timestamp else None
        },
        "vulnerabilities": {
            "count": len(vulns),
            "summary": vuln_summary,
            "top": [
                {
                    "package": v.package_name,
                    "severity": v.severity,
                    "description": v.description
                } for v in vulns[:5]
            ]
        }
    }

def _fallback_insights(context: Dict[str, Any]) -> Dict[str, Any]:
    asset = context.get("asset", {})
    vulns = context.get("vulnerabilities", {})
    metric = context.get("metric", {})
    summary = (
        f"Asset {asset.get('hostname', 'unknown')} shows "
        f"CPU {metric.get('cpu_percent')}%, memory {metric.get('memory_percent')}%, "
        f"disk {metric.get('disk_percent')}%, with {vulns.get('count', 0)} open vulnerabilities."
    )
    root = "Insufficient AI context. Use anomaly and timeline data for deeper root-cause analysis."
    recs = [
        "Prioritize patching critical and high severity vulnerabilities.",
        "Investigate recent authentication failures and suspicious processes.",
        "Monitor network throughput and isolate the host if unusual traffic persists."
    ]
    return {"summary": summary, "root_cause": root, "recommendations": recs}

def _fallback_live(context: Dict[str, Any]) -> Dict[str, Any]:
    summary = (
        f"Live telemetry across {context.get('summary', {}).get('total_assets', 0)} assets shows "
        f"{context.get('summary', {}).get('online', 0)} online with "
        f"{context.get('alerts', {}).get('total', 0)} recent alerts."
    )
    why = "Rapid changes in CPU, memory, and alert rates can indicate instability or active incidents."
    next_steps = [
        "Review the highest risk assets and recent alert severities.",
        "Validate any sustained network spikes before they expand.",
        "Confirm critical patches are applied to exposed systems."
    ]
    return {"summary": summary, "why": why, "next_steps": next_steps, "confidence": "Low"}

def _build_deep_prompt(context: Dict[str, Any]) -> List[Dict[str, str]]:
    system = (
        "You are a senior incident response analyst. "
        "Generate a concise executive summary, root-cause narrative, "
        "and prioritized recommendations. "
        "Return STRICT JSON ONLY with keys: summary (string), root_cause (string), "
        "recommendations (array of strings)."
    )
    user = json.dumps(context, indent=2)
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user}
    ]

async def _user_from_token(token: str, session: AsyncSession) -> Optional[User]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str = payload.get("sub")
        if not email:
            return None
    except JWTError:
        return None
    result = await session.execute(select(User).where(User.email == email))
    return result.scalars().first()

async def _get_dashboard_context(session: AsyncSession, tenant_id: Optional[str] = None) -> Dict[str, Any]:
    query = select(Asset)
    if tenant_id:
        query = query.where(Asset.tenant_id == tenant_id)
    result = await session.execute(query)
    assets = result.scalars().all()
    total = len(assets)
    online = len([a for a in assets if a.status == "Online"])
    offline = total - online

    top_assets = []
    open_vulns = 0
    risk_scores = []

    for asset in assets:
        metric_res = await session.execute(
            select(Metric).where(Metric.asset_id == asset.id).order_by(Metric.timestamp.desc()).limit(1)
        )
        metric = metric_res.scalars().first()

        vuln_res = await session.execute(select(Vulnerability).where(Vulnerability.asset_id == asset.id))
        vulns = vuln_res.scalars().all()
        vuln_count = len(vulns)
        open_vulns += vuln_count

        cpu = metric.cpu_percent if metric else 0
        mem = metric.memory_percent if metric else 0
        disk = metric.disk_percent if metric else 0
        net_total = (metric.network_sent_kbps + metric.network_recv_kbps) if metric else 0

        risk = max(cpu, mem, disk)
        if vuln_count > 0:
            risk += 20
        if net_total > 5000:
            risk += 15
        if asset.status != "Online":
            risk += 10
        risk = min(100, round(risk))
        risk_scores.append(risk)

        top_assets.append({
            "hostname": asset.hostname,
            "status": asset.status,
            "risk_score": risk,
            "vuln_count": vuln_count
        })

    top_assets = sorted(top_assets, key=lambda a: a["risk_score"], reverse=True)[:5]
    critical_assets = len([r for r in risk_scores if r >= 80])
    avg_risk = round(sum(risk_scores) / len(risk_scores)) if risk_scores else 0

    return {
        "summary": {
            "total_assets": total,
            "online": online,
            "offline": offline,
            "open_vulns": open_vulns,
            "critical_assets": critical_assets,
            "avg_risk": avg_risk
        },
        "top_assets": top_assets
    }

async def _get_live_context(session: AsyncSession, tenant_id: Optional[str]) -> Dict[str, Any]:
    if tenant_id:
        result = await session.execute(select(Asset).where(Asset.tenant_id == tenant_id))
    else:
        result = await session.execute(select(Asset))
    assets = result.scalars().all()
    total = len(assets)
    online = len([a for a in assets if a.status == "Online"])
    offline = total - online

    cpu_vals = []
    mem_vals = []
    disk_vals = []
    net_vals = []
    risk_assets = []

    for asset in assets:
        metric_res = await session.execute(
            select(Metric).where(Metric.asset_id == asset.id).order_by(Metric.timestamp.desc()).limit(1)
        )
        metric = metric_res.scalars().first()
        if metric:
            cpu_vals.append(metric.cpu_percent or 0)
            mem_vals.append(metric.memory_percent or 0)
            disk_vals.append(metric.disk_percent or 0)
            net_vals.append((metric.network_sent_kbps or 0) + (metric.network_recv_kbps or 0))
            risk = max(metric.cpu_percent or 0, metric.memory_percent or 0, metric.disk_percent or 0)
            risk_assets.append({"hostname": asset.hostname, "risk": round(risk)})

    alert_query = select(Alert).order_by(Alert.created_at.desc()).limit(100)
    if tenant_id:
        alert_query = alert_query.where(Alert.tenant_id == tenant_id)
    alert_res = await session.execute(alert_query)
    alerts = alert_res.scalars().all()
    severity_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    for alert in alerts:
        sev = (alert.severity or "").lower()
        if sev in severity_counts:
            severity_counts[sev] += 1

    top_risk = sorted(risk_assets, key=lambda r: r["risk"], reverse=True)[:5]

    def avg(values: List[float]) -> float:
        return round(sum(values) / len(values), 1) if values else 0.0

    return {
        "summary": {
            "total_assets": total,
            "online": online,
            "offline": offline,
            "avg_cpu": avg(cpu_vals),
            "avg_memory": avg(mem_vals),
            "avg_disk": avg(disk_vals),
            "avg_network_kbps": avg(net_vals)
        },
        "alerts": {
            "total": len(alerts),
            "by_severity": severity_counts
        },
        "top_risk_assets": top_risk
    }

@router.get("/dashboard")
async def get_ai_dashboard(
    session: AsyncSession = Depends(get_session),
    current_user: Optional[User] = Depends(get_optional_user)
):
    tenant_id = current_user.tenant_id if current_user else None
    if not tenant_id:
        # Fallback to default tenant if unauthenticated
        res = await session.execute(select(Tenant).where(Tenant.name == "Default Corp"))
        t = res.scalars().first()
        if t:
            tenant_id = t.id
            
    context = await _get_dashboard_context(session, tenant_id)
    context["generated_at"] = datetime.utcnow().isoformat()

    try:
        content = call_ollama(_build_deep_prompt(context), timeout_s=12)
        summary = ""
        root_cause = "Unable to parse model output."
        recommendations = []
        raw = (content or "").strip()
        # Extract JSON: model may return "json { ... }" or just "{ ... }"
        try:
            parsed = json.loads(raw)
        except Exception:
            start = raw.find("{")
            end = raw.rfind("}") + 1
            if start >= 0 and end > start:
                try:
                    parsed = json.loads(raw[start:end])
                except Exception:
                    parsed = {}
            else:
                parsed = {}
        if isinstance(parsed, dict):
            sum_val = parsed.get("summary")
            if isinstance(sum_val, str) and "total_assets" not in sum_val and "{" not in sum_val:
                summary = sum_val
            elif isinstance(sum_val, dict):
                s = sum_val
                summary = (
                    f"Fleet: {s.get('total_assets', 0)} assets, {s.get('online', 0)} online, "
                    f"{s.get('offline', 0)} offline. Open vulnerabilities: {s.get('open_vulns', 0)}. "
                    f"Critical assets: {s.get('critical_assets', 0)}. Average risk: {s.get('avg_risk', 0)}/100."
                )
            elif "top_assets" in parsed or "generated_at" in parsed:
                s = parsed.get("summary") if isinstance(parsed.get("summary"), dict) else parsed
                if isinstance(s, dict):
                    summary = (
                        f"Fleet: {s.get('total_assets', 0)} assets, {s.get('online', 0)} online, "
                        f"{s.get('offline', 0)} offline. Open vulnerabilities: {s.get('open_vulns', 0)}. "
                        f"Average risk: {s.get('avg_risk', 0)}/100."
                    )
                else:
                    summary = "Fleet overview generated. Review top risk assets and apply recommended hardening."
            else:
                summary = ""
            root_cause = parsed.get("root_cause") or "See summary for details."
            if isinstance(root_cause, dict):
                root_cause = "Review fleet summary and top risk assets above."
            elif not isinstance(root_cause, str):
                root_cause = "See summary for details."
            recs = parsed.get("recommendations")
            recommendations = recs if isinstance(recs, list) else []
            if not recommendations and (isinstance(sum_val, dict) or "top_assets" in parsed):
                recommendations = [
                    "Prioritize patching vulnerabilities on the highest-risk assets.",
                    "Review and harden any assets with elevated CPU, memory, or disk usage.",
                    "Confirm critical patches are applied to exposed systems."
                ]
            if not summary and raw:
                summary = raw[:500].replace("\n", " ").strip()
        if not summary:
            summary = "Analysis complete. Review root cause and recommendations below."
        # Never return dict or raw JSON: summary and root_cause must be plain strings
        summary = str(summary) if summary else "No summary generated."
        if "```" in summary or summary.strip().startswith("{"):
            summary = "Fleet analysis generated. Review top risk assets and vulnerabilities in the dashboard."
        root_cause = str(root_cause) if root_cause else "See summary for details."
        recommendations = [str(r) for r in recommendations] if isinstance(recommendations, list) else []

        return {
            "available": True,
            "model": os.getenv("OLLAMA_MODEL", "phi3:3.8b"),
            "summary": summary,
            "root_cause": root_cause,
            "recommendations": recommendations,
            "context": context
        }
    except Exception as exc:
        insights = _fallback_insights({
            "asset": {"hostname": "fleet"},
            "metric": {},
            "vulnerabilities": {"count": context["summary"]["open_vulns"]},
            "analysis": {"summary": context["summary"], "top_assets": context["top_assets"]}
        })
        return {"available": False, "model": os.getenv("OLLAMA_MODEL", "phi3:3.8b"), "error": str(exc), **insights}

@router.get("/status")
async def get_ai_status(current_user: Optional[User] = Depends(get_optional_user)):
    if settings.REQUIRE_AUTH and not current_user:
        raise HTTPException(status_code=401, detail="Unauthorized")

    openrouter_key = os.getenv("OPENROUTER_API_KEY") or os.getenv("OPENROUTER_KEY")
    deep_model = os.getenv("OPENROUTER_MODEL", "auto")
    deep = {
        "provider": "OpenRouter",
        "configured": bool(openrouter_key),
        "available": bool(openrouter_key),
        "model": deep_model,
        "requires_consent": True,
        "sanitized": True
    }
    if not openrouter_key:
        deep["hint"] = "Set OPENROUTER_API_KEY to enable deep analysis."

    return {
        "local": _local_ai_status(),
        "deep": deep,
        "generated_at": datetime.utcnow().isoformat()
    }

@router.get("/live")
async def get_live_ai(
    session: AsyncSession = Depends(get_session),
    current_user: Optional[User] = Depends(get_optional_user)
):
    tenant_id = current_user.tenant_id if current_user else None
    if not tenant_id:
        res = await session.execute(select(Tenant).where(Tenant.name == "Default Corp"))
        t = res.scalars().first()
        if t:
            tenant_id = t.id

    context = await _get_live_context(session, tenant_id)
    # If user's tenant has no assets, fall back to all assets so Live AI shows real data
    if context.get("summary", {}).get("total_assets", 0) == 0:
        context = await _get_live_context(session, None)
    context["generated_at"] = datetime.utcnow().isoformat()
    try:
        content = call_ollama(build_live_prompt(context))
        parsed = parse_live_output(content)
        return {"available": True, "model": os.getenv("OLLAMA_MODEL", "phi3:3.8b"), **parsed}
    except Exception as exc:
        fallback = _fallback_live(context)
        return {"available": False, "model": os.getenv("OLLAMA_MODEL", "phi3:3.8b"), "error": str(exc), **fallback}

@router.get("/live/stream")
async def stream_live_ai(
    token: Optional[str] = Query(None),
    interval: int = Query(8, ge=3, le=30)
):
    user = None
    if token:
        async with async_session() as session:
            user = await _user_from_token(token, session)
            
    # Helper to get tenant ID inside stream (fallback: Default Corp for unauthenticated)
    async def get_tid():
        if user:
            return user.tenant_id
        async with async_session() as s:
            res = await s.execute(select(Tenant).where(Tenant.name == "Default Corp"))
            t = res.scalars().first()
            return t.id if t else None

    async def event_stream():
        while True:
            try:
                tid = await get_tid()
                async with async_session() as session:
                    context = await _get_live_context(session, tid)
                    if context.get("summary", {}).get("total_assets", 0) == 0:
                        context = await _get_live_context(session, None)
                context["generated_at"] = datetime.utcnow().isoformat()
                content = call_ollama(build_live_prompt(context))
                payload = {"available": True, "model": os.getenv("OLLAMA_MODEL", "phi3:3.8b"), **parse_live_output(content)}
            except Exception as exc:
                fallback = _fallback_live({"summary": {"total_assets": 0, "online": 0, "offline": 0}, "alerts": {"total": 0}})
                payload = {"available": False, "model": os.getenv("OLLAMA_MODEL", "phi3:3.8b"), "error": str(exc), **fallback}
            yield f"data: {json.dumps(payload)}\n\n"
            await asyncio.sleep(interval)

    return StreamingResponse(event_stream(), media_type="text/event-stream")

@router.get("/insights")
async def get_ai_insights(
    hostname: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_session),
    current_user: Optional[User] = Depends(get_optional_user)
):
    if settings.REQUIRE_AUTH and not current_user:
        raise HTTPException(status_code=401, detail="Unauthorized")

    tenant_id = current_user.tenant_id if current_user else None
    if not tenant_id:
        res = await session.execute(select(Tenant).where(Tenant.name == "Default Corp"))
        t = res.scalars().first()
        if t:
            tenant_id = t.id

    context = await _get_asset_context(hostname, session, tenant_id)
    analysis = await forensics_api.analyze_forensics(hostname=context.get("asset", {}).get("hostname"), session=session)
    context["analysis"] = analysis
    context["generated_at"] = datetime.utcnow().isoformat()

    try:
        content = call_ollama(_build_deep_prompt(context), timeout_s=12)
        try:
            parsed = json.loads(content)
            summary = parsed.get("summary", "")
            root_cause = parsed.get("root_cause", "")
            recommendations = parsed.get("recommendations", [])
        except Exception:
            # If model didn't return JSON, fall back to wrapping content
            summary = content.strip()
            root_cause = "Model returned non-JSON output; review summary for details."
            recommendations = []

        return {
            "available": True,
            "model": os.getenv("OLLAMA_MODEL", "phi3:3.8b"),
            "summary": summary,
            "root_cause": root_cause,
            "recommendations": recommendations
        }
    except Exception as exc:
        insights = _fallback_insights(context)
        return {"available": False, "model": os.getenv("OLLAMA_MODEL", "phi3:3.8b"), "error": str(exc), **insights}
