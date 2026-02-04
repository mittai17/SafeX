from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Dict, Any
from collections import Counter, defaultdict

from backend.app.core.db import get_session
from backend.app.models.schema import Evidence, Asset, User
from backend.app.api.deps import get_current_user
import json

router = APIRouter()

SUSPICIOUS_PORTS = {21, 23, 445, 4444, 3389, 5900, 6667, 1337}

@router.get("/intel")
async def get_network_intel(
    limit: int = Query(200, ge=50, le=1000),
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(
        select(Evidence, Asset)
        .join(Asset, Evidence.asset_id == Asset.id)
        .where(
            Asset.tenant_id == current_user.tenant_id,
            Evidence.evidence_type == "network_snapshot"
        )
        .order_by(Evidence.uploaded_at.desc())
        .limit(limit)
    )
    rows = result.all()

    ip_counter: Counter[str] = Counter()
    port_counter: Counter[int] = Counter()
    asset_connections: Dict[str, int] = defaultdict(int)
    beacon_candidates: Counter[str] = Counter()
    total_connections = 0

    for evidence, asset in rows:
        if not evidence or not evidence.content:
            continue
        try:
            payload = json.loads(evidence.content)
        except Exception:
            continue
        established = payload.get("established") or []
        for conn in established:
            remote_ip = conn.get("remote_ip")
            remote_port = conn.get("remote_port")
            if remote_ip:
                ip_counter[remote_ip] += 1
                beacon_candidates[remote_ip] += 1
            if remote_port:
                try:
                    port_counter[int(remote_port)] += 1
                except Exception:
                    pass
            if asset:
                asset_connections[asset.hostname] += 1
            total_connections += 1

    top_ips = [{"ip": ip, "count": count} for ip, count in ip_counter.most_common(10)]
    top_ports = [{"port": port, "count": count} for port, count in port_counter.most_common(10)]
    suspicious_ports = [{"port": p, "count": port_counter[p]} for p in SUSPICIOUS_PORTS if p in port_counter]

    # Simple beacon heuristic: IP seen more than 5 times in limited snapshot window
    beacons = [{"ip": ip, "count": count} for ip, count in beacon_candidates.items() if count >= 5]
    beacons = sorted(beacons, key=lambda x: x["count"], reverse=True)[:10]

    assets = [{"hostname": host, "connections": count} for host, count in asset_connections.items()]
    assets = sorted(assets, key=lambda x: x["connections"], reverse=True)

    return {
        "total_snapshots": len(rows),
        "total_connections": total_connections,
        "top_remote_ips": top_ips,
        "top_remote_ports": top_ports,
        "suspicious_ports": suspicious_ports,
        "beacons": beacons,
        "assets": assets
    }
