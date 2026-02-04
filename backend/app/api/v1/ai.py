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
from backend.app.core.config import settings
from backend.app.models.schema import Asset, Metric, Vulnerability, Alert, User
from backend.app.api.deps import get_current_user
import backend.app.api.v1.forensics as forensics_api

router = APIRouter()

def _build_prompt(context: Dict[str, Any]) -> List[Dict[str, str]]:
    system = (
        "You are a senior incident response analyst. "
        "Given the forensic context, produce a concise executive summary, "
        "a root-cause narrative, and prioritized recommendations. "
        "Return STRICT JSON ONLY with keys: summary (string), root_cause (string), recommendations (array of strings). "
        "Keep it short, professional, and evidence-based."
    )
    user = json.dumps(context, indent=2)
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user}
    ]

def _build_live_prompt(context: Dict[str, Any]) -> List[Dict[str, str]]:
    system = (
        "You are a real-time cybersecurity monitoring assistant.\n"
        "Rules:\n"
        "- You operate in live mode.\n"
        "- You analyze streaming events.\n"
        "- You do not speculate or accuse.\n"
        "- You do not confirm attacks.\n"
        "- You provide short, actionable insights.\n"
        "- You never modify data or take actions.\n"
        "Return STRICT JSON ONLY with keys: summary, why, next_steps, confidence.\n"
        "Confidence must be one of: Low, Medium, High."
    )
    user = json.dumps(context, indent=2)
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user}
    ]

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

def _parse_live_output(content: str) -> Dict[str, Any]:
    try:
        parsed = json.loads(content)
        return {
            "summary": parsed.get("summary", ""),
            "why": parsed.get("why", ""),
            "next_steps": parsed.get("next_steps", []),
            "confidence": parsed.get("confidence", "Low")
        }
    except Exception:
        # Fallback to simple parsing
        lines = [l.strip() for l in content.splitlines() if l.strip()]
        data: Dict[str, Any] = {"summary": "", "why": "", "next_steps": [], "confidence": "Low"}
        for line in lines:
            lower = line.lower()
            if lower.startswith("summary"):
                data["summary"] = line.split(":", 1)[-1].strip()
            elif lower.startswith("why"):
                data["why"] = line.split(":", 1)[-1].strip()
            elif lower.startswith("what") or lower.startswith("next"):
                data["next_steps"] = [line.split(":", 1)[-1].strip()]
            elif lower.startswith("confidence"):
                data["confidence"] = line.split(":", 1)[-1].strip()
        return data

def _call_ollama(messages: List[Dict[str, str]]) -> str:
    base = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    model = os.getenv("OLLAMA_MODEL", "mistral:7b-instruct-q5_K_M")
    timeout = float(os.getenv("OLLAMA_TIMEOUT", "8"))
    payload = {
        "model": model,
        "messages": messages,
        "stream": False,
        "options": {
            "temperature": 0.2,
            "num_ctx": 2048
        }
    }
    resp = requests.post(f"{base}/api/chat", json=payload, timeout=timeout)
    if resp.status_code != 200:
        raise RuntimeError(f"Ollama error: {resp.status_code}")
    data = resp.json()
    return data.get("message", {}).get("content", "")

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

async def _get_live_context(session: AsyncSession, tenant_id: str) -> Dict[str, Any]:
    result = await session.execute(select(Asset).where(Asset.tenant_id == tenant_id))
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

    alert_res = await session.execute(select(Alert).where(Alert.tenant_id == tenant_id).order_by(Alert.created_at.desc()).limit(100))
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
    current_user: User = Depends(get_current_user)
):
    key = os.getenv("OPENROUTER_API_KEY")
    model = os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini")
    referer = os.getenv("OPENROUTER_REFERER", "http://localhost")
    title = os.getenv("OPENROUTER_APP", "CyberGuard")

    context = await _get_dashboard_context(session, current_user.tenant_id)
    context["generated_at"] = datetime.utcnow().isoformat()

    if not key:
        insights = _fallback_insights({
            "asset": {"hostname": "fleet"},
            "metric": {},
            "vulnerabilities": {"count": context["summary"]["open_vulns"]},
            "analysis": {"summary": context["summary"], "top_assets": context["top_assets"]}
        })
        return {"available": False, "model": None, "error": "OPENROUTER_API_KEY not set", **insights}

    payload = {
        "model": model,
        "messages": _build_prompt(context),
        "temperature": 0.2,
        "max_tokens": 400
    }
    headers = {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "HTTP-Referer": referer,
        "X-Title": title
    }

    try:
        resp = requests.post("https://openrouter.ai/api/v1/chat/completions", headers=headers, json=payload, timeout=20)
        if resp.status_code != 200:
            insights = _fallback_insights({
                "asset": {"hostname": "fleet"},
                "metric": {},
                "vulnerabilities": {"count": context["summary"]["open_vulns"]},
                "analysis": {"summary": context["summary"], "top_assets": context["top_assets"]}
            })
            return {"available": False, "model": model, "error": f"OpenRouter error: {resp.status_code}", **insights}

        content = resp.json()["choices"][0]["message"]["content"]
        try:
            parsed = json.loads(content)
            summary = parsed.get("summary", "")
            root_cause = parsed.get("root_cause", "")
            recommendations = parsed.get("recommendations", [])
        except Exception:
            summary = content.strip()
            root_cause = "Model returned non-JSON output; review summary for details."
            recommendations = []

        return {
            "available": True,
            "model": model,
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
        return {"available": False, "model": model, "error": f"OpenRouter request failed: {exc}", **insights}

@router.get("/live")
async def get_live_ai(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    context = await _get_live_context(session, current_user.tenant_id)
    context["generated_at"] = datetime.utcnow().isoformat()
    try:
        content = _call_ollama(_build_live_prompt(context))
        parsed = _parse_live_output(content)
        return {"available": True, "model": os.getenv("OLLAMA_MODEL", "mistral:7b-instruct-q5_K_M"), **parsed}
    except Exception as exc:
        fallback = _fallback_live(context)
        return {"available": False, "model": os.getenv("OLLAMA_MODEL", "mistral:7b-instruct-q5_K_M"), "error": str(exc), **fallback}

@router.get("/live/stream")
async def stream_live_ai(
    token: Optional[str] = Query(None),
    interval: int = Query(8, ge=3, le=30)
):
    if not token:
        raise HTTPException(status_code=401, detail="Missing token")
    async with async_session() as session:
        user = await _user_from_token(token, session)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid token")

    async def event_stream():
        while True:
            try:
                async with async_session() as session:
                    context = await _get_live_context(session, user.tenant_id)
                context["generated_at"] = datetime.utcnow().isoformat()
                content = _call_ollama(_build_live_prompt(context))
                payload = {"available": True, "model": os.getenv("OLLAMA_MODEL", "mistral:7b-instruct-q5_K_M"), **_parse_live_output(content)}
            except Exception as exc:
                fallback = _fallback_live({"summary": {"total_assets": 0, "online": 0, "offline": 0}, "alerts": {"total": 0}})
                payload = {"available": False, "model": os.getenv("OLLAMA_MODEL", "mistral:7b-instruct-q5_K_M"), "error": str(exc), **fallback}
            yield f"data: {json.dumps(payload)}\n\n"
            await asyncio.sleep(interval)

    return StreamingResponse(event_stream(), media_type="text/event-stream")

@router.get("/insights")
async def get_ai_insights(
    hostname: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    key = os.getenv("OPENROUTER_API_KEY")
    model = os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini")
    referer = os.getenv("OPENROUTER_REFERER", "http://localhost")
    title = os.getenv("OPENROUTER_APP", "CyberGuard")

    context = await _get_asset_context(hostname, session, current_user.tenant_id)
    analysis = await forensics_api.analyze_forensics(hostname=context.get("asset", {}).get("hostname"), session=session)
    context["analysis"] = analysis
    context["generated_at"] = datetime.utcnow().isoformat()

    if not key:
        insights = _fallback_insights(context)
        return {"available": False, "model": None, "error": "OPENROUTER_API_KEY not set", **insights}

    payload = {
        "model": model,
        "messages": _build_prompt(context),
        "temperature": 0.2,
        "max_tokens": 500
    }
    headers = {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "HTTP-Referer": referer,
        "X-Title": title
    }

    try:
        resp = requests.post("https://openrouter.ai/api/v1/chat/completions", headers=headers, json=payload, timeout=20)
        if resp.status_code != 200:
            insights = _fallback_insights(context)
            return {"available": False, "model": model, "error": f"OpenRouter error: {resp.status_code}", **insights}

        content = resp.json()["choices"][0]["message"]["content"]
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
            "model": model,
            "summary": summary,
            "root_cause": root_cause,
            "recommendations": recommendations
        }
    except Exception as exc:
        insights = _fallback_insights(context)
        return {"available": False, "model": model, "error": f"OpenRouter request failed: {exc}", **insights}
