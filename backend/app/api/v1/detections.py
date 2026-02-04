from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional, List, Dict, Any
from datetime import datetime
import json

from pydantic import BaseModel

from backend.app.core.db import get_session
from backend.app.models.schema import DetectionRule, DetectionMatch, Evidence, Asset, User
from backend.app.api.deps import get_current_user

router = APIRouter()

class DetectionRuleCreate(BaseModel):
    name: str
    description: Optional[str] = None
    severity: str = "Medium"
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

def _serialize_rule(rule: DetectionRule) -> Dict[str, Any]:
    return {
        "id": rule.id,
        "name": rule.name,
        "description": rule.description,
        "severity": rule.severity,
        "query": rule.query,
        "mitre_tags": _parse_tags(rule.mitre_tags),
        "enabled": rule.enabled,
        "created_at": rule.created_at.isoformat() if rule.created_at else None,
        "updated_at": rule.updated_at.isoformat() if rule.updated_at else None
    }

async def _execute_detection(query: str, session: AsyncSession, tenant_id: str, limit: int = 100) -> List[Dict[str, Any]]:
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
                "excerpt": hay[:160]
            })
        if len(matches) >= limit:
            break
    return matches

@router.get("/rules")
async def list_rules(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(
        select(DetectionRule).where(DetectionRule.tenant_id == current_user.tenant_id).order_by(DetectionRule.updated_at.desc())
    )
    return [_serialize_rule(r) for r in result.scalars().all()]

@router.get("/matches")
async def list_matches(
    rule_id: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    query = select(DetectionMatch).where(DetectionMatch.tenant_id == current_user.tenant_id).order_by(DetectionMatch.matched_at.desc())
    if rule_id:
        query = query.where(DetectionMatch.rule_id == rule_id)
    result = await session.execute(query.limit(100))
    return result.scalars().all()

@router.post("/rules")
async def create_rule(
    payload: DetectionRuleCreate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    rule = DetectionRule(
        tenant_id=current_user.tenant_id,
        name=payload.name,
        description=payload.description,
        severity=payload.severity,
        query=payload.query,
        mitre_tags=json.dumps(payload.mitre_tags or []),
        enabled=payload.enabled,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow()
    )
    session.add(rule)
    await session.commit()
    await session.refresh(rule)
    return _serialize_rule(rule)

@router.post("/rules/{rule_id}/run")
async def run_rule(
    rule_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    rule = await session.get(DetectionRule, rule_id)
    if not rule or rule.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Rule not found")
    if not rule.enabled:
        raise HTTPException(status_code=400, detail="Rule is disabled")

    matches = await _execute_detection(rule.query, session, current_user.tenant_id)
    stored = []
    for match in matches:
        dm = DetectionMatch(
            tenant_id=current_user.tenant_id,
            rule_id=rule.id,
            asset_id=match.get("asset_id"),
            evidence_id=match.get("evidence_id"),
            matched_at=datetime.utcnow(),
            details=json.dumps(match)
        )
        session.add(dm)
        stored.append(dm)
    await session.commit()
    return {"status": "completed", "matches": len(stored)}
