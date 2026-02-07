"""
Reports API: executive summary, alert export, and compliance summary for market-ready reporting.
"""
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import datetime, timedelta
from typing import Optional
import csv
import io

from backend.app.core.db import get_session
from backend.app.models.schema import Asset, Alert, Case, Vulnerability, User
from backend.app.api.deps import get_current_user

router = APIRouter()


@router.get("/executive-summary")
async def get_executive_summary(
    days: int = Query(30, ge=1, le=365),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Executive summary for reports and export: assets, alerts, vulns, cases."""
    tenant_id = current_user.tenant_id
    since = datetime.utcnow() - timedelta(days=days)

    assets = (await session.execute(
        select(Asset).where(Asset.tenant_id == tenant_id)
    )).scalars().all()
    total_assets = len(assets)
    online_assets = len([a for a in assets if a.status == "Online"])

    alerts = (await session.execute(
        select(Alert).where(
            Alert.tenant_id == tenant_id,
            Alert.created_at >= since
        )
    )).scalars().all()
    by_severity = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    for a in alerts:
        by_severity[a.severity] = by_severity.get(a.severity, 0) + 1

    cases = (await session.execute(
        select(Case).where(
            Case.tenant_id == tenant_id,
            Case.created_at >= since
        )
    )).scalars().all()
    open_cases = len([c for c in cases if c.status and c.status.lower() != "closed"])

    vuln_count = (await session.execute(
        select(func.count(Vulnerability.id)).where(
            Vulnerability.asset_id.in_(
                select(Asset.id).where(Asset.tenant_id == tenant_id)
            )
        )
    )).scalar() or 0

    return {
        "generated_at": datetime.utcnow().isoformat(),
        "period_days": days,
        "summary": {
            "total_assets": total_assets,
            "online_assets": online_assets,
            "alerts_total": len(alerts),
            "alerts_by_severity": by_severity,
            "open_cases": open_cases,
            "total_vulnerabilities": vuln_count,
        },
        "recommendations": [
            "Prioritize critical and high severity alerts.",
            "Review open cases and assign ownership.",
            "Patch assets with critical vulnerabilities.",
        ]
    }


@router.get("/alerts/csv")
async def export_alerts_csv(
    days: int = Query(30, ge=1, le=365),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Export alerts as CSV for compliance and reporting."""
    tenant_id = current_user.tenant_id
    since = datetime.utcnow() - timedelta(days=days)
    result = await session.execute(
        select(Alert)
        .where(Alert.tenant_id == tenant_id, Alert.created_at >= since)
        .order_by(Alert.created_at.desc())
    )
    alerts = result.scalars().all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["id", "severity", "rule_name", "description", "resolved", "created_at"])
    for a in alerts:
        writer.writerow([
            str(a.id),
            a.severity or "",
            a.rule_name or "",
            (a.description or "").replace("\n", " "),
            "yes" if a.resolved else "no",
            a.created_at.isoformat() if a.created_at else "",
        ])
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=cyberguard_alerts_export.csv"}
    )
