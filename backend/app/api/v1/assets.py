
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from backend.app.core.db import get_session
from backend.app.models.schema import Asset, Metric, AssetCommand, Tenant, Alert, Vulnerability
from backend.app.models.payloads import AgentIngest, CommandRequest
from datetime import datetime
import json
from pydantic import BaseModel
from typing import List

class VulnerabilityItem(BaseModel):
    package: str
    severity: str
    description: str

class VulnerabilityReport(BaseModel):
    hostname: str
    vulnerabilities: List[VulnerabilityItem]

router = APIRouter()

@router.post("/vulnerability")
async def report_vulnerability(
    report: VulnerabilityReport,
    session: AsyncSession = Depends(get_session)
):
    # Find Asset
    result = await session.execute(select(Asset).where(Asset.hostname == report.hostname))
    asset = result.scalars().first()
    if not asset:
        return {"status": "error", "message": "Asset not found"}
        
    for v in report.vulnerabilities:
        # Check if already exists to avoid duplicates per scan?
        # For MVP, just add. Or assume scan is fresh.
        # Ideally we deduplicate.
        
        vuln = Vulnerability(
            asset_id=asset.id,
            package_name=v.package,
            severity=v.severity,
            description=v.description,
            status="Active"
        )
        session.add(vuln)
    
    await session.commit()
    return {"status": "ok", "count": len(report.vulnerabilities)}

@router.post("/ingest")
async def ingest_data(data: AgentIngest, session: AsyncSession = Depends(get_session)):
    # 1. Find or create tenant (Default for now)
    result = await session.execute(select(Tenant).where(Tenant.name == "Default Corp"))
    tenant = result.scalars().first()
    if not tenant:
        tenant = Tenant(name="Default Corp")
        session.add(tenant)
        await session.commit()
        await session.refresh(tenant)

    # 2. Find or create asset
    result = await session.execute(select(Asset).where(Asset.hostname == data.hostname))
    asset = result.scalars().first()
    
    if not asset:
        asset = Asset(
            tenant_id=tenant.id,
            hostname=data.hostname,
            ip_address=data.ip,
            os_info=json.dumps(data.os_info) if data.os_info else None,
            status="Online",
            last_heartbeat=datetime.utcnow()
        )
        session.add(asset)
        await session.commit()
        await session.refresh(asset)
    else:
        asset.last_heartbeat = datetime.utcnow()
        asset.status = "Online"
        asset.ip_address = data.ip
        if data.os_info:
            asset.os_info = json.dumps(data.os_info)
        session.add(asset) 
    
    # 3. Store Metrics
    metric = Metric(
        asset_id=asset.id,
        cpu_percent=data.cpu_percent,
        memory_percent=data.memory_percent,
        disk_percent=data.disk_percent
    )
    session.add(metric)

    # 3.5 Check for Alerts
    if data.cpu_percent > 80.0:
        alert = Alert(
            tenant_id=tenant.id,
            severity="Critical" if data.cpu_percent > 90 else "High",
            rule_name="High CPU Utilization",
            description=f"CPU usage is at {data.cpu_percent}% on {data.hostname}",
            resolved=False
        )
        session.add(alert)

    if data.disk_percent > 90.0:
        alert = Alert(
            tenant_id=tenant.id,
            severity="Medium",
            rule_name="High Disk Usage",
            description=f"Disk usage is at {data.disk_percent}% on {data.hostname}",
            resolved=False
        )
        session.add(alert)

    
    # 4. Fetch pending commands
    result = await session.execute(
        select(AssetCommand).where(AssetCommand.asset_id == asset.id, AssetCommand.status == "pending")
    )
    commands = result.scalars().all()
    
    command_strings = []
    for cmd in commands:
        command_strings.append(cmd.command)
        cmd.status = "sent"
        session.add(cmd)
        
    await session.commit()
    
    return {"status": "received", "commands": command_strings}

from backend.app.models.schema import User
from backend.app.api.deps import get_current_user

@router.get("/")
async def list_assets(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    result = await session.execute(select(Asset).where(Asset.tenant_id == current_user.tenant_id))
    assets = result.scalars().all()
    # Serialize JSON fields if needed, but return list is fine
    return assets

@router.get("/{asset_id}")
async def get_asset(
    asset_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    asset = await session.get(Asset, asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Asset not found")
    return asset

@router.post("/{asset_id}/command")
async def send_command(
    asset_id: str,
    req: CommandRequest,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if current_user.role == "Viewer":
         raise HTTPException(status_code=403, detail="Not authorized")

    asset = await session.get(Asset, asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Asset not found")
        
    cmd = AssetCommand(asset_id=asset.id, command=req.command)
    session.add(cmd)
    await session.commit()
    return {"status": "queued", "command_id": str(cmd.id)}

@router.get("/{asset_id}/vulnerabilities")
async def get_asset_vulnerabilities(
    asset_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    # Check asset
    asset = await session.get(Asset, asset_id)
    if not asset or asset.tenant_id != current_user.tenant_id:
        raise HTTPException(status_code=404, detail="Asset not found")

    result = await session.execute(select(Vulnerability).where(Vulnerability.asset_id == asset_id))
    return result.scalars().all()

