
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from backend.app.core.db import get_session
from backend.app.models.schema import Alert, Asset, Evidence, Metric, User, Vulnerability
from backend.app.api.deps import get_current_user
from datetime import datetime, timedelta

router = APIRouter()

@router.get("/query")
async def query_metrics(
    asset_id: str = None,
    metric: str = "cpu_percent",
    start: str = None,
    end: str = None,
    session: AsyncSession = Depends(get_session)
):
    """
    Query metrics - mimics PromQL style querying for VictoriaMetrics
    """
    query = select(Metric)
    
    if asset_id:
        query = query.where(Metric.asset_id == asset_id)
    
    if start:
        start_dt = datetime.fromisoformat(start)
        query = query.where(Metric.timestamp >= start_dt)
    
    if end:
        end_dt = datetime.fromisoformat(end)
        query = query.where(Metric.timestamp <= end_dt)
    
    query = query.order_by(Metric.timestamp.desc()).limit(100)
    
    result = await session.execute(query)
    metrics = result.scalars().all()
    
    return {
        "status": "success",
        "data": {
            "resultType": "matrix",
            "result": [
                {
                    "metric": {"__name__": metric, "asset_id": m.asset_id},
                    "values": [[m.timestamp.isoformat(), getattr(m, metric, 0)]]
                }
                for m in metrics
            ]
        }
    }

@router.get("/summary")
async def get_metrics_summary(session: AsyncSession = Depends(get_session)):
    """Get aggregated metrics summary"""
    # Get latest metrics for each asset
    result = await session.execute(select(Asset))
    assets = result.scalars().all()
    
    summary = []
    for asset in assets:
        metric_result = await session.execute(
            select(Metric)
            .where(Metric.asset_id == asset.id)
            .order_by(Metric.timestamp.desc())
            .limit(1)
        )
        latest = metric_result.scalars().first()
        
        if latest:
            summary.append({
                "asset_id": asset.id,
                "hostname": asset.hostname,
                "cpu_percent": latest.cpu_percent,
                "memory_percent": latest.memory_percent,
                "disk_percent": latest.disk_percent,
                "timestamp": latest.timestamp.isoformat()
            })
    
    return summary

@router.get("/health")
async def health_check(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    now = datetime.utcnow()
    asset_count = (await session.execute(select(func.count(Asset.id)).where(Asset.tenant_id == current_user.tenant_id))).scalar() or 0
    metric_count = (await session.execute(select(func.count(Metric.id)).where(Metric.asset_id.in_(select(Asset.id).where(Asset.tenant_id == current_user.tenant_id))))).scalar() or 0
    alert_count = (await session.execute(select(func.count(Alert.id)).where(Alert.tenant_id == current_user.tenant_id))).scalar() or 0
    evidence_count = (await session.execute(
        select(func.count(Evidence.id))
        .join(Asset, Evidence.asset_id == Asset.id)
        .where(Asset.tenant_id == current_user.tenant_id)
    )).scalar() or 0
    vuln_count = (await session.execute(select(func.count(Vulnerability.id)))).scalar() or 0

    latest_heartbeat = (await session.execute(
        select(func.max(Asset.last_heartbeat)).where(Asset.tenant_id == current_user.tenant_id)
    )).scalar()
    latest_metric = (await session.execute(
        select(func.max(Metric.timestamp)).where(Metric.asset_id.in_(select(Asset.id).where(Asset.tenant_id == current_user.tenant_id)))
    )).scalar()

    # Agent "online" if any asset reported heartbeat within last 5 minutes
    heartbeat_threshold_minutes = 5
    agents_online = 0
    if latest_heartbeat:
        agents_online = (await session.execute(
            select(func.count(Asset.id)).where(
                Asset.tenant_id == current_user.tenant_id,
                Asset.last_heartbeat >= now - timedelta(minutes=heartbeat_threshold_minutes)
            )
        )).scalar() or 0
    agent_online = agents_online > 0
    ingest_lag_sec = None
    if latest_metric:
        ingest_lag_sec = int((now - latest_metric).total_seconds())

    return {
        "backend_time": now.isoformat(),
        "db": {
            "assets": asset_count,
            "metrics": metric_count,
            "alerts": alert_count,
            "evidence": evidence_count,
            "vulnerabilities": vuln_count
        },
        "latest": {
            "asset_heartbeat": latest_heartbeat.isoformat() if latest_heartbeat else None,
            "metric_timestamp": latest_metric.isoformat() if latest_metric else None
        },
        "agent": {
            "status": "online" if agent_online else "offline",
            "online_count": agents_online,
            "total_assets": asset_count
        },
        "ingest_lag_sec": ingest_lag_sec
    }
