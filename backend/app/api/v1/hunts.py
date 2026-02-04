from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional, List, Dict, Any
from datetime import datetime
import json

from pydantic import BaseModel

from backend.app.core.db import get_session
from backend.app.models.schema import Hunt, HuntRun, Evidence, Asset, User
from backend.app.api.deps import get_current_user

router = APIRouter()

class HuntCreate(BaseModel):
    name: str
    description: Optional[str] = None
    query: str
    mitre_tags: Optional[List[str]] = None
    enabled: bool = True

def _parse_tags(tags: Optional[str]) -> List[str]:
    if not tags:
        return []
    try:
        return json.loads(tags)
    except Exception:
        return []

def _serialize_hunt(hunt: Hunt) -> Dict[str, Any]:
    return {
        "id": hunt.id,
        "name": hunt.name,
        "description": hunt.description,
        "query": hunt.query,
        "mitre_tags": _parse_tags(hunt.mitre_tags),
        "enabled": hunt.enabled,
        "created_at": hunt.created_at.isoformat() if hunt.created_at else None,
        "updated_at": hunt.updated_at.isoformat() if hunt.updated_at else None
    }

def _make_snippet(text: str, query: str, window: int = 80) -> str:
    if not text:
        return ""
    hay = text.lower()
    q = query.lower()
    idx = hay.find(q)
    if idx == -1:
        return text[:160]
    start = max(0, idx - window)
    end = min(len(text), idx + window)
    return text[start:end]

async def _execute_hunt(query: str, session: AsyncSession, tenant_id: str, limit: int = 100) -> List[Dict[str, Any]]:
    matches: List[Dict[str, Any]] = []
    result = await session.execute(
        select(Evidence, Asset)
        .join(Asset, Evidence.asset_id == Asset.id)
        .where(Asset.tenant_id == tenant_id)
        .order_by(Evidence.uploaded_at.desc())
        .limit(500)
    )
    rows = result.all()
    for evidence, asset in rows:
        if not evidence:
            continue
        hay = f"{evidence.file_name or ''} {evidence.evidence_type or ''} {evidence.content or ''}"
        if query.lower() in hay.lower():
            matches.append({
                "evidence_id": evidence.id,
                "asset_id": asset.id if asset else None,
                "hostname": asset.hostname if asset else None,
                "evidence_type": evidence.evidence_type,
                "snippet": _make_snippet(hay, query)
            })
        if len(matches) >= limit:
            break
    return matches

@router.get("")
async def list_hunts(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(
        select(Hunt).where(Hunt.tenant_id == current_user.tenant_id).order_by(Hunt.updated_at.desc())
    )
    return [_serialize_hunt(h) for h in result.scalars().all()]

@router.get("/runs")
async def list_hunt_runs(
    hunt_id: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    query = select(HuntRun).where(HuntRun.tenant_id == current_user.tenant_id).order_by(HuntRun.started_at.desc())
    if hunt_id:
        query = query.where(HuntRun.hunt_id == hunt_id)
    result = await session.execute(query.limit(50))
    return result.scalars().all()

@router.post("")
async def create_hunt(
    payload: HuntCreate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    hunt = Hunt(
        tenant_id=current_user.tenant_id,
        name=payload.name,
        description=payload.description,
        query=payload.query,
        mitre_tags=json.dumps(payload.mitre_tags or []),
        enabled=payload.enabled,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow()
    )
    session.add(hunt)
    await session.commit()
    await session.refresh(hunt)
    return _serialize_hunt(hunt)

@router.post("/{hunt_id}/run")
async def run_hunt(
    hunt_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    hunt = await session.get(Hunt, hunt_id)
    if not hunt or hunt.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Hunt not found")
    if not hunt.enabled:
        raise HTTPException(status_code=400, detail="Hunt is disabled")

    run = HuntRun(
        tenant_id=current_user.tenant_id,
        hunt_id=hunt.id,
        status="running",
        matches=0,
        triggered_by=current_user.email,
        started_at=datetime.utcnow()
    )
    session.add(run)
    await session.commit()
    await session.refresh(run)

    matches = await _execute_hunt(hunt.query, session, current_user.tenant_id)
    run.status = "completed"
    run.matches = len(matches)
    run.output_json = json.dumps({
        "hunt": hunt.name,
        "query": hunt.query,
        "matches": matches
    })
    run.finished_at = datetime.utcnow()
    session.add(run)
    await session.commit()
    await session.refresh(run)
    return run
