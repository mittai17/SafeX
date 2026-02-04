from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from backend.app.core.config import settings
from backend.app.core.db import init_db, get_session
from backend.app.api.v1 import assets, forensics, siem, auth, monitoring, cases, admin
from backend.app.models.schema import Asset, Metric, AssetCommand, Vulnerability
from backend.app.models.payloads import AgentIngest, EvidenceUpload
import backend.app.api.v1.assets as assets_api
import backend.app.api.v1.forensics as forensics_api
import json

app = FastAPI(title=settings.PROJECT_NAME)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def on_startup():
    await init_db()

app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(assets.router, prefix="/api/v1/assets", tags=["assets"])
app.include_router(forensics.router, prefix="/api/v1/forensics", tags=["forensics"])
app.include_router(siem.router, prefix="/api/v1/siem", tags=["siem"])
app.include_router(cases.router, prefix="/api/v1/cases", tags=["cases"])
app.include_router(monitoring.router, prefix="/api/v1/monitoring", tags=["monitoring"])
app.include_router(admin.router, prefix="/api/v1/admin", tags=["admin"])

# Legacy/Compatibility Endpoints

@app.get("/")
async def health_check():
    return {"status": "ok", "service": "CyberGuard Backend"}

@app.post("/api/ingest")
async def legacy_ingest(data: AgentIngest, session: AsyncSession = Depends(get_session)):
    return await assets_api.ingest_data(data, session)

@app.post("/api/evidence")
async def legacy_evidence(data: dict, session: AsyncSession = Depends(get_session)):
    upload = EvidenceUpload(
        hostname=data.get("hostname"),
        type=data.get("type"),
        content=data.get("content")
    )
    return await forensics_api.upload_evidence(upload, session)

@app.post("/api/acquire")
async def legacy_acquire(req: dict, session: AsyncSession = Depends(get_session)):
    result = await session.execute(select(Asset).where(Asset.hostname == req.get("hostname")))
    asset = result.scalars().first()
    if not asset:
        return {"status": "error", "message": "Asset not found"}
         
    cmd = AssetCommand(asset_id=asset.id, command=req.get("command"))
    session.add(cmd)
    await session.commit()
    return {"status": "queued", "message": f"Command {req.get('command')} queued"}

@app.get("/api/dashboard")
async def get_dashboard_data(session: AsyncSession = Depends(get_session)):
    result = await session.execute(select(Asset))
    assets_list = result.scalars().all()
    
    devices = []
    for asset in assets_list:
        hist_result = await session.execute(
            select(Metric).where(Metric.asset_id == asset.id).order_by(Metric.timestamp.desc()).limit(20)
        )
        history = hist_result.scalars().all()

        # Count Vulns
        vuln_res = await session.execute(select(func.count(Vulnerability.id)).where(Vulnerability.asset_id == asset.id))
        vuln_count = vuln_res.scalar() or 0
        
        hist_data = []
        for h in history:
            hist_data.append({
                "time": h.timestamp.isoformat() if h.timestamp else None,
                "cpu": h.cpu_percent,
                "mem": h.memory_percent
            })
            
        cpu = hist_data[0]["cpu"] if hist_data else 0
        mem = hist_data[0]["mem"] if hist_data else 0

        devices.append({
            "hostname": asset.hostname,
            "ip": asset.ip_address,
            "os": json.loads(asset.os_info) if asset.os_info else {},
            "history": hist_data[::-1],
            "cpu_percent": cpu,
            "memory_percent": mem,
            "disk_percent": 0,
            "vuln_count": vuln_count,
            "timestamp": asset.last_heartbeat.isoformat() if asset.last_heartbeat else None
        })
        
    return {
        "devices": devices,
        "summary": {
            "total": len(devices),
            "online": len([a for a in assets_list if a.status == "Online"]),
            "offline": len([a for a in assets_list if a.status != "Online"])
        }
    }
