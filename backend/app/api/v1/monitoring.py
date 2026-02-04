
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from backend.app.core.db import get_session
from backend.app.models.schema import Metric, Asset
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
