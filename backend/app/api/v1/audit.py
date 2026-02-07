from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from backend.app.core.db import get_session
from backend.app.models.schema import AuditLog, User
from backend.app.api.deps import get_current_user

router = APIRouter()

@router.get("/logs", response_model=List[AuditLog])
async def list_audit_logs(
    limit: int = Query(100, ge=1, le=500),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Only admins can view audit logs")

    result = await session.execute(
        select(AuditLog)
        .where(AuditLog.tenant_id == current_user.tenant_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    )
    return result.scalars().all()
