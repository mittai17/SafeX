
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from backend.app.core.db import get_session
from backend.app.models.schema import Alert, User
from backend.app.api.deps import get_current_user
from datetime import datetime, timedelta

router = APIRouter()

@router.get("/alerts")
async def list_alerts(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(select(Alert).where(Alert.tenant_id == current_user.tenant_id).order_by(Alert.created_at.desc()).limit(50))
    return result.scalars().all()

@router.get("/heatmap")
async def alerts_heatmap(
    days: int = Query(7, ge=1, le=30),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    end = datetime.utcnow().date()
    start = end - timedelta(days=days - 1)
    result = await session.execute(
        select(Alert).where(
            Alert.tenant_id == current_user.tenant_id,
            Alert.created_at >= datetime.combine(start, datetime.min.time())
        )
    )
    alerts = result.scalars().all()

    day_labels = [(start + timedelta(days=i)).isoformat() for i in range(days)]
    severities = ["Critical", "High", "Medium", "Low"]
    matrix = [[0 for _ in severities] for _ in day_labels]

    for alert in alerts:
        day = alert.created_at.date().isoformat() if alert.created_at else None
        if day in day_labels:
            day_idx = day_labels.index(day)
            sev = alert.severity or "Low"
            sev_idx = severities.index(sev) if sev in severities else 3
            matrix[day_idx][sev_idx] += 1

    data = []
    for d_idx, row in enumerate(matrix):
        for s_idx, count in enumerate(row):
            data.append([d_idx, s_idx, count])

    return {
        "days": day_labels,
        "severities": severities,
        "data": data
    }
