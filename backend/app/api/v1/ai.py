from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Any, Dict, Optional, List
import os
import json
import requests
from datetime import datetime

from backend.app.core.db import get_session
from backend.app.models.schema import Asset, Metric, Vulnerability, User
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
