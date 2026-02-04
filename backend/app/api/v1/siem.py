
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from backend.app.core.db import get_session
from backend.app.models.schema import Alert, User
from backend.app.api.deps import get_current_user

router = APIRouter()

@router.get("/alerts")
async def list_alerts(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(select(Alert).where(Alert.tenant_id == current_user.tenant_id).order_by(Alert.created_at.desc()).limit(50))
    return result.scalars().all()
