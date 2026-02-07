from fastapi import FastAPI, Depends, Request, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from backend.app.core.config import settings
from backend.app.core.db import init_db, get_session
from backend.app.api.v1 import assets, forensics, siem, auth, monitoring, cases, admin, tools, ai, hunts, detections, playbooks, network_intel, audit, reports, compliance, settings as settings_api
from backend.app.models.schema import Asset, Metric, AssetCommand, Vulnerability, User
from backend.app.models.payloads import AgentIngest, EvidenceUpload
import backend.app.api.v1.assets as assets_api
import backend.app.api.v1.forensics as forensics_api
from backend.app.api.deps import get_optional_user, verify_agent_token
import json
from urllib.parse import urlparse
from datetime import datetime
from typing import Optional

app = FastAPI(title=settings.PROJECT_NAME)

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",")] if settings.CORS_ORIGINS else []
allow_all = "*" in origins
allowed_hosts = []
if not allow_all:
    for origin in origins:
        if "://" in origin:
            host = urlparse(origin).hostname
        else:
            host = origin
        if host:
            allowed_hosts.append(host)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if allow_all else origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if not allow_all and allowed_hosts:
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=allowed_hosts
    )

@app.middleware("http")
async def add_request_id(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or request.headers.get("X-Correlation-ID")
    if not request_id:
        request_id = f"req_{int(datetime.utcnow().timestamp() * 1000)}"
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    return response

@app.on_event("startup")
async def on_startup():
    if settings.ENV == "production" and settings.SECRET_KEY.startswith("changethis"):
        raise RuntimeError("SECRET_KEY must be set to a secure value in production")
    await init_db()

app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(assets.router, prefix="/api/v1/assets", tags=["assets"])
app.include_router(forensics.router, prefix="/api/v1/forensics", tags=["forensics"])
app.include_router(siem.router, prefix="/api/v1/siem", tags=["siem"])
app.include_router(cases.router, prefix="/api/v1/cases", tags=["cases"])
app.include_router(monitoring.router, prefix="/api/v1/monitoring", tags=["monitoring"])
app.include_router(admin.router, prefix="/api/v1/admin", tags=["admin"])
app.include_router(tools.router, prefix="/api/v1/tools", tags=["tools"])
app.include_router(ai.router, prefix="/api/v1/ai", tags=["ai"])
app.include_router(hunts.router, prefix="/api/v1/hunts", tags=["hunts"])
app.include_router(detections.router, prefix="/api/v1/detections", tags=["detections"])
app.include_router(playbooks.router, prefix="/api/v1/playbooks", tags=["playbooks"])
app.include_router(network_intel.router, prefix="/api/v1/network", tags=["network"])
app.include_router(audit.router, prefix="/api/v1/audit", tags=["audit"])
app.include_router(reports.router, prefix="/api/v1/reports", tags=["reports"])
app.include_router(compliance.router, prefix="/api/v1/compliance", tags=["compliance"])
app.include_router(settings_api.router, prefix="/api/v1/settings", tags=["settings"])

# Legacy/Compatibility Endpoints

@app.get("/")
async def health_check():
    return {"status": "ok", "service": "CyberGuard Backend"}

@app.post("/api/ingest")
async def legacy_ingest(
    data: AgentIngest,
    session: AsyncSession = Depends(get_session),
    _token_guard: None = Depends(verify_agent_token)
):
    return await assets_api.ingest_data(data, session)

@app.post("/api/evidence")
async def legacy_evidence(
    data: dict,
    session: AsyncSession = Depends(get_session),
    _token_guard: None = Depends(verify_agent_token)
):
    upload = EvidenceUpload(
        hostname=data.get("hostname"),
        type=data.get("type"),
        content=data.get("content")
    )
    return await forensics_api.upload_evidence(upload, session)

@app.post("/api/acquire")
async def legacy_acquire(
    req: dict,
    session: AsyncSession = Depends(get_session),
    _token_guard: None = Depends(verify_agent_token)
):
    result = await session.execute(select(Asset).where(Asset.hostname == req.get("hostname")))
    asset = result.scalars().first()
    if not asset:
        return {"status": "error", "message": "Asset not found"}
         
    cmd = AssetCommand(asset_id=asset.id, command=req.get("command"))
    session.add(cmd)
    await session.commit()
    return {"status": "queued", "message": f"Command {req.get('command')} queued"}

@app.get("/api/dashboard")
async def get_dashboard_data(
    session: AsyncSession = Depends(get_session),
    current_user: Optional[User] = Depends(get_optional_user)
):
    if settings.REQUIRE_AUTH and not current_user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unauthorized")
    if current_user:
        result = await session.execute(select(Asset).where(Asset.tenant_id == current_user.tenant_id))
    else:
        result = await session.execute(select(Asset))
    assets_list = result.scalars().all()

    def severity_weight(sev: str) -> int:
        if not sev:
            return 0
        sev_l = sev.lower()
        if sev_l == "critical":
            return 30
        if sev_l == "high":
            return 20
        if sev_l == "medium":
            return 12
        if sev_l == "low":
            return 5
        return 0

    def severity_rank(sev: str) -> int:
        if not sev:
            return 0
        sev_l = sev.lower()
        if sev_l == "critical":
            return 4
        if sev_l == "high":
            return 3
        if sev_l == "medium":
            return 2
        if sev_l == "low":
            return 1
        return 0
    
    devices = []
    for asset in assets_list:
        hist_result = await session.execute(
            select(Metric).where(Metric.asset_id == asset.id).order_by(Metric.timestamp.desc()).limit(20)
        )
        history = hist_result.scalars().all()

        # Get Vulns
        vuln_res = await session.execute(select(Vulnerability).where(Vulnerability.asset_id == asset.id))
        vulns = vuln_res.scalars().all()
        vulns_sorted = sorted(vulns, key=lambda v: severity_rank(v.severity), reverse=True)
        vuln_count = len(vulns)
        vuln_summary = {
            "critical": sum(1 for v in vulns if (v.severity or "").lower() == "critical"),
            "high": sum(1 for v in vulns if (v.severity or "").lower() == "high"),
            "medium": sum(1 for v in vulns if (v.severity or "").lower() == "medium"),
            "low": sum(1 for v in vulns if (v.severity or "").lower() == "low"),
        }
        
        hist_data = []
        for h in history:
            hist_data.append({
                "time": h.timestamp.isoformat() if h.timestamp else None,
                "cpu": h.cpu_percent,
                "mem": h.memory_percent,
                "disk": h.disk_percent,
                "net_sent": h.network_sent_kbps,
                "net_recv": h.network_recv_kbps
            })
            
        cpu = hist_data[0]["cpu"] if hist_data else 0
        mem = hist_data[0]["mem"] if hist_data else 0
        disk = hist_data[0]["disk"] if hist_data else 0
        net_sent = hist_data[0]["net_sent"] if hist_data else 0
        net_recv = hist_data[0]["net_recv"] if hist_data else 0
        net_total = net_sent + net_recv

        # Risk scoring (simple, explainable heuristics)
        risk_factors = []
        base = max(cpu, mem, disk)
        if cpu > 85:
            risk_factors.append("High CPU")
        if mem > 85:
            risk_factors.append("High Memory")
        if disk > 90:
            risk_factors.append("Disk Pressure")

        net_bonus = 0
        if net_total > 5000:
            net_bonus = 20
            risk_factors.append("Network Spike")
        elif net_total > 2000:
            net_bonus = 10
            risk_factors.append("Elevated Network")

        vuln_score = sum(severity_weight(v.severity) for v in vulns)
        if vuln_summary["critical"] > 0:
            risk_factors.append("Critical Vulns")
        elif vuln_summary["high"] > 0:
            risk_factors.append("High Vulns")

        offline_bonus = 0
        if asset.status != "Online":
            offline_bonus = 15
            risk_factors.append("Offline")

        risk_score = min(100, round(base + net_bonus + min(vuln_score, 40) + offline_bonus))

        devices.append({
            "asset_id": asset.id,
            "hostname": asset.hostname,
            "ip": asset.ip_address,
            "status": asset.status,
            "os": json.loads(asset.os_info) if asset.os_info else {},
            "history": hist_data[::-1],
            "cpu_percent": cpu,
            "memory_percent": mem,
            "network_sent_kbps": net_sent,
            "network_recv_kbps": net_recv,
            "disk_percent": disk,
            "vuln_count": vuln_count,
            "vuln_summary": vuln_summary,
            "risk_score": risk_score,
            "risk_factors": risk_factors,
            "vulnerabilities": [
                {
                    "package_name": v.package_name,
                    "severity": v.severity,
                    "description": v.description
                } for v in vulns_sorted[:5] # Limit to top 5 for dashboard
            ],
            "timestamp": asset.last_heartbeat.isoformat() if asset.last_heartbeat else None
        })
        
    return {
        "devices": devices,
        "summary": {
            "total": len(devices),
            "online": len([a for a in assets_list if a.status == "Online"]),
            "offline": len([a for a in assets_list if a.status not in ["Online", "Quarantined"]]),
            "quarantined": len([a for a in assets_list if a.status == "Quarantined"]),
            "open_vulns": sum(d["vuln_count"] for d in devices),
            "critical_assets": len([d for d in devices if d["risk_score"] >= 80]),
            "avg_risk": round(sum(d["risk_score"] for d in devices) / len(devices)) if devices else 0
        }
    }
