
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from backend.app.core.db import get_session
from backend.app.models.schema import Alert, Case, User
from backend.app.api.deps import get_current_user
from backend.app.core.sigma_engine import sigma_engine
from datetime import datetime, timedelta
from pydantic import BaseModel
from typing import Any, Dict, List, Optional
from pathlib import Path
import yaml

router = APIRouter()

@router.get("/alerts")
async def list_alerts(
    severity: Optional[str] = Query(None),
    status: Optional[str] = Query(None, description="open or resolved"),
    q: Optional[str] = Query(None, description="search rule name or description"),
    days: Optional[int] = Query(None, ge=1, le=365),
    limit: int = Query(50, ge=1, le=500),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    query = select(Alert).where(Alert.tenant_id == current_user.tenant_id)
    if severity:
        query = query.where(Alert.severity == severity.capitalize())
    if status:
        status_norm = status.strip().lower()
        if status_norm == "open":
            query = query.where(Alert.resolved == False)  # noqa: E712
        elif status_norm == "resolved":
            query = query.where(Alert.resolved == True)  # noqa: E712
    if q:
        like = f"%{q}%"
        query = query.where(or_(Alert.rule_name.ilike(like), Alert.description.ilike(like)))
    if days:
        window_start = datetime.utcnow() - timedelta(days=days)
        query = query.where(Alert.created_at >= window_start)

    result = await session.execute(query.order_by(Alert.created_at.desc()).limit(limit))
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


class AlertUpdate(BaseModel):
    resolved: Optional[bool] = None
    case_id: Optional[str] = None


@router.patch("/alerts/{alert_id}")
async def update_alert(
    alert_id: str,
    payload: AlertUpdate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")
    alert = await session.get(Alert, alert_id)
    if not alert or alert.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Alert not found")
    data = payload.dict(exclude_unset=True)
    if "case_id" in data and data["case_id"] is not None:
        case = await session.get(Case, data["case_id"])
        if not case or case.tenant_id != current_user.tenant_id:
            raise HTTPException(status_code=404, detail="Case not found")
    for key, value in data.items():
        setattr(alert, key, value)
    session.add(alert)
    await session.commit()
    await session.refresh(alert)
    return alert


class AlertBulkAction(BaseModel):
    action: str
    alert_ids: List[str]


@router.post("/alerts/bulk")
async def bulk_alert_action(
    payload: AlertBulkAction,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")
    action = (payload.action or "").strip().lower()
    if action not in {"resolve", "reopen"}:
        raise HTTPException(status_code=400, detail="Unsupported action")
    if not payload.alert_ids:
        return {"status": "ok", "updated": 0}

    result = await session.execute(
        select(Alert).where(
            Alert.tenant_id == current_user.tenant_id,
            Alert.id.in_(payload.alert_ids)
        )
    )
    alerts = result.scalars().all()
    for alert in alerts:
        alert.resolved = action == "resolve"
        session.add(alert)
    await session.commit()
    return {"status": "ok", "updated": len(alerts)}


@router.get("/stats")
async def alert_stats(
    days: int = Query(14, ge=1, le=90),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    end = datetime.utcnow().date()
    start = end - timedelta(days=days - 1)
    window_start = datetime.combine(start, datetime.min.time())
    result = await session.execute(
        select(Alert).where(
            Alert.tenant_id == current_user.tenant_id,
            Alert.created_at >= window_start
        )
    )
    alerts = result.scalars().all()

    total = len(alerts)
    resolved = len([a for a in alerts if a.resolved])
    open_count = total - resolved

    by_severity = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    rule_counts: Dict[str, int] = {}
    daily_counts: Dict[str, int] = {}

    for alert in alerts:
        sev = alert.severity or "Low"
        if sev not in by_severity:
            by_severity[sev] = 0
        by_severity[sev] += 1
        rule_name = alert.rule_name or "Unnamed Rule"
        rule_counts[rule_name] = rule_counts.get(rule_name, 0) + 1
        if alert.created_at:
            day_key = alert.created_at.date().isoformat()
            daily_counts[day_key] = daily_counts.get(day_key, 0) + 1

    top_rules = [
        {"rule_name": name, "count": count}
        for name, count in sorted(rule_counts.items(), key=lambda kv: kv[1], reverse=True)[:6]
    ]

    day_labels = [(start + timedelta(days=i)).isoformat() for i in range(days)]
    series = [daily_counts.get(day, 0) for day in day_labels]

    return {
        "total": total,
        "open": open_count,
        "resolved": resolved,
        "by_severity": by_severity,
        "top_rules": top_rules,
        "trend": {"days": day_labels, "counts": series},
    }


def _load_sigma_rule_files(rules_dir: Path) -> List[Dict[str, Any]]:
    rules: List[Dict[str, Any]] = []
    for pattern in ("*.yml", "*.yaml"):
        for path in rules_dir.rglob(pattern):
            try:
                with path.open("r", encoding="utf-8") as handle:
                    for doc in yaml.safe_load_all(handle):
                        if isinstance(doc, dict):
                            doc["_file"] = str(path.name)
                            rules.append(doc)
                        elif isinstance(doc, list):
                            for item in doc:
                                if isinstance(item, dict):
                                    item["_file"] = str(path.name)
                                    rules.append(item)
            except Exception:
                continue
    return rules


@router.get("/sigma/rules")
async def list_sigma_rules(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    rules = _load_sigma_rule_files(Path(sigma_engine.rules_dir))
    return [
        {
            "id": r.get("id"),
            "title": r.get("title") or r.get("name"),
            "status": r.get("status"),
            "description": r.get("description"),
            "level": r.get("level"),
            "file": r.get("_file"),
        }
        for r in rules
    ]


@router.post("/sigma/reload")
async def reload_sigma_rules(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")
    sigma_engine.load_rules()
    return {"status": "ok", "count": len(sigma_engine.rules)}


class SigmaRuleUpload(BaseModel):
    file_name: str
    content: str
    overwrite: bool = False


@router.post("/sigma/rules")
async def upload_sigma_rule(
    payload: SigmaRuleUpload,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")
    name = Path(payload.file_name).name
    if not name.endswith((".yml", ".yaml")):
        raise HTTPException(status_code=400, detail="File must end with .yml or .yaml")
    if not payload.content.strip():
        raise HTTPException(status_code=400, detail="Content is empty")
    try:
        list(yaml.safe_load_all(payload.content))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid YAML content")

    rules_dir = Path(sigma_engine.rules_dir)
    rules_dir.mkdir(parents=True, exist_ok=True)
    path = rules_dir / name
    if path.exists() and not payload.overwrite:
        raise HTTPException(status_code=409, detail="Rule file already exists")
    path.write_text(payload.content, encoding="utf-8")
    sigma_engine.load_rules()
    return {"status": "ok", "file": name, "count": len(sigma_engine.rules)}
