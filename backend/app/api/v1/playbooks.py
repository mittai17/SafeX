from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional, List, Dict, Any
from datetime import datetime
import json
import hashlib

from pydantic import BaseModel

from backend.app.core.db import get_session
from backend.app.models.schema import Playbook, PlaybookRun, Asset, Alert, Evidence, AssetCommand, User
from backend.app.api.deps import get_current_user

router = APIRouter()

class PlaybookCreate(BaseModel):
    name: str
    description: Optional[str] = None
    steps: Optional[List[Dict[str, Any]]] = None
    enabled: bool = True

class PlaybookRunRequest(BaseModel):
    target_asset_id: Optional[str] = None

def _parse_steps(steps_json: Optional[str]) -> List[Dict[str, Any]]:
    if not steps_json:
        return []
    try:
        data = json.loads(steps_json)
        return data if isinstance(data, list) else []
    except Exception:
        return []

def _serialize_playbook(pb: Playbook) -> Dict[str, Any]:
    return {
        "id": pb.id,
        "name": pb.name,
        "description": pb.description,
        "steps": _parse_steps(pb.steps_json),
        "enabled": pb.enabled,
        "created_at": pb.created_at.isoformat() if pb.created_at else None,
        "updated_at": pb.updated_at.isoformat() if pb.updated_at else None
    }

async def _quarantine_asset(asset: Asset, session: AsyncSession, actor: User):
    asset.status = "Quarantined"
    asset.last_heartbeat = datetime.utcnow()
    session.add(asset)

    alert = Alert(
        tenant_id=asset.tenant_id,
        severity="High",
        rule_name="Playbook Quarantine",
        description=f"Asset {asset.hostname} quarantined by playbook ({actor.email})",
        resolved=False
    )
    session.add(alert)

    content = {
        "action": "quarantine",
        "by": actor.email,
        "timestamp": datetime.utcnow().isoformat(),
        "reason": "Automated playbook action"
    }
    content_str = json.dumps(content)
    sha256_hash = hashlib.sha256(content_str.encode()).hexdigest()
    chain_log = [
        {
            "action": "QUARANTINE_REQUESTED",
            "by": actor.email,
            "timestamp": datetime.utcnow().isoformat(),
            "hash": sha256_hash,
            "source": "Playbook"
        }
    ]

    evidence = Evidence(
        asset_id=asset.id,
        file_name=f"playbook_quarantine_{datetime.utcnow().timestamp()}.json",
        file_hash_sha256=sha256_hash,
        s3_key=f"evidence/{asset.hostname}/playbook_quarantine.json",
        size_bytes=len(content_str),
        content=content_str,
        chain_of_custody_log=json.dumps(chain_log),
        evidence_type="playbook_action",
        hostname=asset.hostname
    )
    session.add(evidence)

async def _enqueue_command(asset: Asset, session: AsyncSession, command: str) -> None:
    cmd = AssetCommand(
        asset_id=asset.id,
        command=command,
        status="pending",
        created_at=datetime.utcnow()
    )
    session.add(cmd)

@router.get("")
async def list_playbooks(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(
        select(Playbook).where(Playbook.tenant_id == current_user.tenant_id).order_by(Playbook.updated_at.desc())
    )
    return [_serialize_playbook(p) for p in result.scalars().all()]

@router.get("/runs")
async def list_playbook_runs(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(
        select(PlaybookRun).where(PlaybookRun.tenant_id == current_user.tenant_id).order_by(PlaybookRun.started_at.desc()).limit(50)
    )
    return result.scalars().all()

@router.post("")
async def create_playbook(
    payload: PlaybookCreate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    steps = payload.steps or [
        {"action": "collect_evidence", "description": "Collect latest forensics snapshot"},
        {"action": "collect_processes", "description": "Acquire active process list"},
        {"action": "quarantine", "description": "Isolate the target host"},
        {"action": "notify", "description": "Notify the incident commander"}
    ]
    playbook = Playbook(
        tenant_id=current_user.tenant_id,
        name=payload.name,
        description=payload.description,
        steps_json=json.dumps(steps),
        enabled=payload.enabled,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow()
    )
    session.add(playbook)
    await session.commit()
    await session.refresh(playbook)
    return _serialize_playbook(playbook)

@router.post("/{playbook_id}/run")
async def run_playbook(
    playbook_id: str,
    payload: PlaybookRunRequest,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    playbook = await session.get(Playbook, playbook_id)
    if not playbook or playbook.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Playbook not found")
    if not playbook.enabled:
        raise HTTPException(status_code=400, detail="Playbook is disabled")

    run = PlaybookRun(
        tenant_id=current_user.tenant_id,
        playbook_id=playbook.id,
        status="running",
        target_asset_id=payload.target_asset_id,
        triggered_by=current_user.email,
        started_at=datetime.utcnow()
    )
    session.add(run)
    await session.commit()
    await session.refresh(run)

    steps = _parse_steps(playbook.steps_json)
    execution_log = []
    for step in steps:
        action = (step.get("action") or "note").lower()
        status = "completed"
        detail = step.get("description") or action
        if action in ["collect_evidence", "collect_snapshot", "collect_network"] and payload.target_asset_id:
            asset = await session.get(Asset, payload.target_asset_id)
            if asset and asset.tenant_id == current_user.tenant_id:
                await _enqueue_command(asset, session, "acquire_snapshot")
                status = "queued"
                detail = "Snapshot command queued"
            else:
                status = "skipped"
                detail = "Target asset not found"
        elif action in ["collect_processes", "collect_process_list"] and payload.target_asset_id:
            asset = await session.get(Asset, payload.target_asset_id)
            if asset and asset.tenant_id == current_user.tenant_id:
                await _enqueue_command(asset, session, "acquire_process")
                status = "queued"
                detail = "Process acquisition command queued"
            else:
                status = "skipped"
                detail = "Target asset not found"
        elif action == "quarantine" and payload.target_asset_id:
            asset = await session.get(Asset, payload.target_asset_id)
            if asset and asset.tenant_id == current_user.tenant_id:
                await _quarantine_asset(asset, session, current_user)
                status = "completed"
            else:
                status = "skipped"
                detail = "Target asset not found"
        execution_log.append({"action": action, "status": status, "detail": detail})

    run.status = "completed"
    run.output_json = json.dumps({
        "playbook": playbook.name,
        "steps": execution_log
    })
    run.finished_at = datetime.utcnow()
    session.add(run)
    await session.commit()
    await session.refresh(run)
    return run
