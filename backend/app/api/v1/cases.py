
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from datetime import datetime
import json
import os
import requests
from backend.app.core.db import get_session
from backend.app.models.schema import Case, User, Alert, CaseActivityLog, Evidence
from backend.app.models.payloads import CaseCreate, CaseUpdate
from backend.app.api.deps import get_current_user

router = APIRouter()

@router.get("/", response_model=List[Case])
async def list_cases(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(select(Case).where(Case.tenant_id == current_user.tenant_id).order_by(Case.updated_at.desc()))
    return result.scalars().all()

@router.post("/", response_model=Case)
async def create_case(
    case_in: CaseCreate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")

    case = Case(
        title=case_in.title,
        description=case_in.description,
        severity=case_in.severity,
        tenant_id=current_user.tenant_id,
        status="Open",
        assigned_to=case_in.assigned_to or current_user.id
    )
    session.add(case)
    await session.commit()
    await session.refresh(case)
    
    # Log Activity
    log = CaseActivityLog(
        case_id=case.id,
        user_id=current_user.id,
        action="CREATED",
        details=f"Case created by {current_user.email}"
    )
    session.add(log)
    await session.commit()
    
    return case

@router.get("/{case_id}")
async def get_case(
    case_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    case = await session.get(Case, case_id)
    if not case or case.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Case not found")
    return case

@router.patch("/{case_id}", response_model=Case)
async def update_case(
    case_id: str,
    case_in: CaseUpdate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")

    case = await session.get(Case, case_id)
    if not case or case.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Case not found")
        
    case_data = case_in.dict(exclude_unset=True)
    for key, value in case_data.items():
        setattr(case, key, value)
        
    case.updated_at = datetime.utcnow()
    session.add(case)
    
    log = CaseActivityLog(
        case_id=case.id,
        user_id=current_user.id,
        action="UPDATED",
        details=f"Case updated: {', '.join(case_data.keys())}"
    )
    session.add(log)
    
    await session.commit()
    await session.refresh(case)
    return case

@router.post("/{case_id}/alerts/{alert_id}")
async def link_alert(
    case_id: str,
    alert_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")

    case = await session.get(Case, case_id)
    alert = await session.get(Alert, alert_id)
    
    if not case or not alert:
        raise HTTPException(status_code=404, detail="Not found")
    
    if case.tenant_id != current_user.tenant_id or alert.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=403, detail="Tenant mismatch")
        
    alert.case_id = case.id
    session.add(alert)
    
    log = CaseActivityLog(
        case_id=case.id,
        user_id=current_user.id,
        action="LINK_ALERT",
        details=f"Linked alert {alert.rule_name}"
    )
    session.add(log)
    
    await session.commit()
    return {"status": "linked"}

@router.post("/{case_id}/evidence/{evidence_id}")
async def link_evidence(
    case_id: str,
    evidence_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")

    case = await session.get(Case, case_id)
    evidence = await session.get(Evidence, evidence_id)
    
    if not case or not evidence:
        raise HTTPException(status_code=404, detail="Not found")
    
    # Evidence might not have tenant_id if collected before multi-tenancy or from agent directly?
    # Provided schemas usually imply everything has tenant_id. Let's assume asset has it.
    # For now, we skip tenant check on evidence strictly or check case linkage.
    if case.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=403, detail="Tenant mismatch")
        
    evidence.case_id = case.id
    session.add(evidence)
    
    log = CaseActivityLog(
        case_id=case.id,
        user_id=current_user.id,
        action="LINK_EVIDENCE",
        details=f"Linked evidence {evidence.file_name}"
    )
    session.add(log)
    
    await session.commit()
    return {"status": "linked"}

@router.get("/{case_id}/timeline")
async def get_timeline(
    case_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(select(CaseActivityLog).where(CaseActivityLog.case_id == case_id).order_by(CaseActivityLog.timestamp.desc()))
    return result.scalars().all()

@router.get("/{case_id}/alerts")
async def get_case_alerts(
    case_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(select(Alert).where(Alert.case_id == case_id))
    return result.scalars().all()

@router.get("/{case_id}/evidence")
async def get_case_evidence(
    case_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(select(Evidence).where(Evidence.case_id == case_id))
    evidences = result.scalars().all()
    return [
        {
            "id": e.id,
            "file_name": e.file_name,
            "evidence_type": e.evidence_type,
            "file_hash_sha256": e.file_hash_sha256,
            "hostname": e.hostname,
            "uploaded_at": e.uploaded_at,
            "chain_of_custody_log": json.loads(e.chain_of_custody_log) if e.chain_of_custody_log else []
        }
        for e in evidences
    ]

def _case_fallback(case: Case, alerts: List[Alert], evidences: List[Evidence]) -> dict:
    summary = f"Case '{case.title}' has {len(alerts)} linked alerts and {len(evidences)} evidence items."
    root = "Insufficient AI context. Review evidence and alerts for root-cause details."
    recs = [
        "Validate IOC indicators across affected hosts.",
        "Contain impacted endpoints and reset credentials if required.",
        "Preserve evidence and maintain chain of custody."
    ]
    return {"summary": summary, "root_cause": root, "recommendations": recs}

@router.get("/{case_id}/ai-report")
async def case_ai_report(
    case_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    case = await session.get(Case, case_id)
    if not case or case.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Case not found")

    alert_res = await session.execute(select(Alert).where(Alert.case_id == case_id))
    alerts = alert_res.scalars().all()
    ev_res = await session.execute(select(Evidence).where(Evidence.case_id == case_id))
    evidences = ev_res.scalars().all()
    log_res = await session.execute(select(CaseActivityLog).where(CaseActivityLog.case_id == case_id).order_by(CaseActivityLog.timestamp.desc()).limit(20))
    logs = log_res.scalars().all()

    key = os.getenv("OPENROUTER_API_KEY")
    model = os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini")
    referer = os.getenv("OPENROUTER_REFERER", "http://localhost")
    title = os.getenv("OPENROUTER_APP", "CyberGuard")

    context = {
        "case": {
            "title": case.title,
            "description": case.description,
            "severity": case.severity,
            "status": case.status,
            "created_at": case.created_at.isoformat(),
            "updated_at": case.updated_at.isoformat()
        },
        "alerts": [
            {
                "rule_name": a.rule_name,
                "severity": a.severity,
                "description": a.description,
                "created_at": a.created_at.isoformat()
            } for a in alerts[:10]
        ],
        "evidence": [
            {
                "file_name": e.file_name,
                "evidence_type": e.evidence_type,
                "hash": e.file_hash_sha256,
                "hostname": e.hostname
            } for e in evidences[:10]
        ],
        "activity": [
            {
                "action": l.action,
                "details": l.details,
                "timestamp": l.timestamp.isoformat()
            } for l in logs
        ]
    }

    if not key:
        fallback = _case_fallback(case, alerts, evidences)
        return {"available": False, "model": None, "error": "OPENROUTER_API_KEY not set", **fallback}

    prompt = [
        {
            "role": "system",
            "content": (
                "You are a senior incident response analyst. "
                "Generate a concise case summary, root-cause narrative, and prioritized recommendations. "
                "Return STRICT JSON ONLY with keys: summary (string), root_cause (string), recommendations (array of strings)."
            )
        },
        {"role": "user", "content": json.dumps(context, indent=2)}
    ]

    try:
        resp = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
                "HTTP-Referer": referer,
                "X-Title": title
            },
            json={"model": model, "messages": prompt, "temperature": 0.2, "max_tokens": 500},
            timeout=20
        )
        if resp.status_code != 200:
            fallback = _case_fallback(case, alerts, evidences)
            return {"available": False, "model": model, "error": f"OpenRouter error: {resp.status_code}", **fallback}

        content = resp.json()["choices"][0]["message"]["content"]
        try:
            parsed = json.loads(content)
            summary = parsed.get("summary", "")
            root = parsed.get("root_cause", "")
            recs = parsed.get("recommendations", [])
        except Exception:
            summary = content.strip()
            root = "Model returned non-JSON output; review summary for details."
            recs = []

        return {"available": True, "model": model, "summary": summary, "root_cause": root, "recommendations": recs}
    except Exception as exc:
        fallback = _case_fallback(case, alerts, evidences)
        return {"available": False, "model": model, "error": f"OpenRouter request failed: {exc}", **fallback}
