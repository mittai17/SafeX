
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from backend.app.core.db import get_session
from backend.app.models.schema import Case, Evidence, Asset, User
from backend.app.api.deps import get_current_user
from backend.app.models.payloads import EvidenceUpload
from datetime import datetime
import json
import hashlib

router = APIRouter()

@router.get("/cases")
async def list_cases(session: AsyncSession = Depends(get_session)):
    result = await session.execute(select(Case))
    return result.scalars().all()

@router.post("/cases")
async def create_case(case: Case, session: AsyncSession = Depends(get_session)):
    session.add(case)
    await session.commit()
    await session.refresh(case)
    return case

@router.post("/evidence")
async def upload_evidence(data: EvidenceUpload, session: AsyncSession = Depends(get_session)):
    # 1. Find Asset
    result = await session.execute(select(Asset).where(Asset.hostname == data.hostname))
    asset = result.scalars().first()
    if not asset:
        raise HTTPException(status_code=404, detail=f"Asset {data.hostname} not found")

    # 2. Store Evidence Metadata
    content_str = json.dumps(data.content) if data.content else ""
    sha256_hash = hashlib.sha256(content_str.encode()).hexdigest()
    
    chain_log = [
        {
            "action": "COLLECTED",
            "by": f"Agent:{data.hostname}",
            "timestamp": datetime.utcnow().isoformat(),
            "hash": sha256_hash,
            "source": "Endpoint Agent"
        },
        {
            "action": "UPLOADED",
            "by": "API",
            "timestamp": datetime.utcnow().isoformat(),
            "details": "Evidence received by backend"
        }
    ]

    evidence = Evidence(
        asset_id=asset.id,
        file_name=f"{data.type}_{datetime.utcnow().timestamp()}.json",
        file_hash_sha256=sha256_hash,
        s3_key=f"evidence/{asset.hostname}/{data.type}.json",
        size_bytes=len(content_str),
        content=content_str if content_str else None,
        chain_of_custody_log=json.dumps(chain_log),
        evidence_type=data.type,
        hostname=data.hostname
    )
    session.add(evidence)
    await session.commit()
    return {"status": "saved", "evidence_id": str(evidence.id)}

@router.get("/evidence")
async def list_evidence(session: AsyncSession = Depends(get_session)):
    result = await session.execute(select(Evidence).order_by(Evidence.uploaded_at.desc()))
    evidences = result.scalars().all()
    # Parse JSON content for response
    return [
        {
            "id": e.id,
            "hostname": e.hostname,
            "type": e.evidence_type,
            "content": json.loads(e.content) if e.content else None,
            "timestamp": e.uploaded_at.isoformat() if e.uploaded_at else None,
            "file_name": e.file_name,
            "size_bytes": e.size_bytes,
            "file_hash_sha256": e.file_hash_sha256,
            "chain_of_custody_log": json.loads(e.chain_of_custody_log) if e.chain_of_custody_log else []
        }
        for e in evidences
    ]

@router.get("/evidence/{evidence_id}/download")
async def download_evidence(
    evidence_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    evidence = await session.get(Evidence, evidence_id)
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")
        
    # Tenant Check via Asset
    # We assume evidence is always linked to an asset which has a tenant_id
    asset = await session.get(Asset, evidence.asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
         raise HTTPException(status_code=403, detail="Not authorized")

    # Update Chain of Custody
    try:
        log = json.loads(evidence.chain_of_custody_log) if evidence.chain_of_custody_log else []
    except:
        log = []
        
    log.append({
        "action": "DOWNLOADED",
        "by": current_user.email,
        "timestamp": datetime.utcnow().isoformat(),
        "details": "Evidence downloaded via Web Console"
    })
    evidence.chain_of_custody_log = json.dumps(log)
    session.add(evidence)
    await session.commit()
    
    # Return file
    return Response(
        content=evidence.content,
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename={evidence.file_name}"}
    )
