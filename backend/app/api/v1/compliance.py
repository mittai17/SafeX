"""
Compliance API: framework summaries (CIS, NIST-style) for market compliance dashboards.
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import datetime, timedelta

from backend.app.core.db import get_session
from backend.app.models.schema import Asset, Alert, Vulnerability, User
from backend.app.api.deps import get_current_user

router = APIRouter()


@router.get("/summary")
async def get_compliance_summary(
    days: int = Query(30, ge=1, le=365),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Compliance overview: findings by framework category and severity."""
    tenant_id = current_user.tenant_id
    since = datetime.utcnow() - timedelta(days=days)

    assets = (await session.execute(
        select(Asset).where(Asset.tenant_id == tenant_id)
    )).scalars().all()
    total = len(assets)
    online = len([a for a in assets if a.status == "Online"])

    alerts = (await session.execute(
        select(Alert).where(
            Alert.tenant_id == tenant_id,
            Alert.created_at >= since
        )
    )).scalars().all()
    by_sev = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    for a in alerts:
        by_sev[a.severity] = by_sev.get(a.severity, 0) + 1

    vuln_count = (await session.execute(
        select(func.count(Vulnerability.id)).where(
            Vulnerability.asset_id.in_(
                select(Asset.id).where(Asset.tenant_id == tenant_id)
            )
        )
    )).scalar() or 0

    # Framework-style categories (market positioning)
    frameworks = [
        {
            "id": "cis",
            "name": "CIS Controls",
            "description": "Center for Internet Security critical controls",
            "total_controls": 18,
            "assessed": min(18, 6),
            "findings": by_sev["Critical"] + by_sev["High"],
            "status": "review" if (by_sev["Critical"] + by_sev["High"]) > 0 else "compliant",
        },
        {
            "id": "nist",
            "name": "NIST CSF",
            "description": "Identify, Protect, Detect, Respond, Recover",
            "total_controls": 5,
            "assessed": 5,
            "findings": vuln_count + len([a for a in alerts if not a.resolved]),
            "status": "review" if vuln_count > 0 else "compliant",
        },
        {
            "id": "pci",
            "name": "PCI DSS Alignment",
            "description": "Cardholder data environment security",
            "total_controls": 12,
            "assessed": min(12, 4),
            "findings": by_sev["Critical"],
            "status": "review" if by_sev["Critical"] > 0 else "compliant",
        },
    ]

    return {
        "generated_at": datetime.utcnow().isoformat(),
        "period_days": days,
        "fleet": {"total_assets": total, "online": online},
        "findings": {
            "by_severity": by_sev,
            "total_alerts": len(alerts),
            "total_vulnerabilities": vuln_count,
        },
        "frameworks": frameworks,
    }
