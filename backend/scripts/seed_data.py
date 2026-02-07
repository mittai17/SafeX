
import asyncio
import sys
import os
import random
from datetime import datetime, timedelta

# Create directory ensuring it exists
os.makedirs("backend/scripts", exist_ok=True)

# Add parent dir to path so we can import backend
sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import select
from backend.app.core.db import engine
from backend.app.models.schema import Tenant, User, Asset, Alert, Case, Evidence, CaseActivityLog, Metric, Hunt, DetectionRule, Playbook
from passlib.context import CryptContext
import json
import uuid

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

async def seed():
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    
    async with async_session() as session:
        # 1. Tenant
        res = await session.execute(select(Tenant).where(Tenant.name == "CyberGuard Corp"))
        tenant = res.scalars().first()
        if not tenant:
            tenant = Tenant(
                name="CyberGuard Corp",
                subscription_tier="Enterprise",
                id="tenant-123"
            )
            session.add(tenant)
            await session.commit()
            print("✅ Created Tenant: CyberGuard Corp")
        else:
            print("ℹ️ Tenant exists")

        # 2. Admin User
        res = await session.execute(select(User).where(User.email == "admin@cyberguard.local"))
        user = res.scalars().first()
        if not user:
            user = User(
                email="admin@cyberguard.local",
                hashed_password=pwd_context.hash("securepassword"),
                role="Admin",
                tenant_id=tenant.id,
                id="user-admin-1"
            )
            session.add(user)
            await session.commit()
            print("✅ Created Admin: admin@cyberguard.local / securepassword")
        else:
            print("ℹ️ Admin exists")

        # 3. Assets
        res = await session.execute(select(Asset).where(Asset.hostname == "web-prod-01"))
        asset = res.scalars().first()
        if not asset:
            asset = Asset(
                id="asset-web-01",
                tenant_id=tenant.id,
                hostname="web-prod-01",
                ip_address="10.0.0.15",
                status="Online",
                last_heartbeat=datetime.utcnow()
            )
            session.add(asset)
            await session.commit()
            print("✅ Created Asset: web-prod-01")
        else:
            print("ℹ️ Asset exists")
        
        # 4. Alerts (Real Data for SIEM)
        res = await session.execute(select(Alert).where(Alert.rule_name == "Suspicious RDP Activity"))
        if not res.scalars().first():
            alerts = [
                Alert(
                    tenant_id=tenant.id,
                    severity="Critical",
                    rule_name="Suspicious RDP Activity",
                    description="Multiple failed login attempts from IP 192.168.1.50 followed by success.",
                    created_at=datetime.utcnow()
                ),
                Alert(
                    tenant_id=tenant.id,
                    severity="High",
                    rule_name="Unknown Process",
                    description="Process 'winlogon.exe' spawned by 'powershell.exe' (Uncommon Parent)",
                    created_at=datetime.utcnow()
                ),
                Alert(
                    tenant_id=tenant.id,
                    severity="Medium",
                    rule_name="Port Scan Detected",
                    description="Internal IP scanning ports 22, 3389, 445 on subnet.",
                    created_at=datetime.utcnow()
                )
            ]
            session.add_all(alerts)
            await session.commit()
            print("✅ Created 3 Alerts")
        else:
            print("ℹ️ Alerts exist")

        # 5. Case (Populated)
        res = await session.execute(select(Case).where(Case.title == "Ransomware Containment"))
        case = res.scalars().first()
        if not case:
            case = Case(
                id="case-demo-01",
                tenant_id=tenant.id,
                title="Ransomware Containment",
                description="Investigation into encrypted files on HR server.",
                status="Open",
                severity="Critical",
                assigned_to=user.id,
                created_at=datetime.utcnow()
            )
            session.add(case)
            await session.commit()
            print("✅ Created Case: Ransomware Containment")
            
            # Log Creation
            log = CaseActivityLog(
                case_id=case.id,
                user_id=user.id,
                action="CREATED",
                details="Automated via SIEM Trigger"
            )
            session.add(log)
            await session.commit()
        else:
             print("ℹ️ Case exists")

        # 6. Evidence
        res = await session.execute(select(Evidence).where(Evidence.file_name == "memory_dump.raw"))
        if not res.scalars().first():
            evidence = Evidence(
                case_id=case.id,
                asset_id=asset.id,
                file_name="memory_dump.raw",
                file_hash_sha256="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
                s3_key="evidence/memory_dump.raw",
                size_bytes=1024000,
                content="",  # Seeded metadata only; real evidence content from agent uploads
                chain_of_custody_log=json.dumps([
                    {"action": "COLLECTED", "by": "Agent:web-prod-01", "timestamp": datetime.utcnow().isoformat()},
                    {"action": "UPLOADED", "by": "API", "timestamp": datetime.utcnow().isoformat()}
                ]),
                evidence_type="Memory Image"
            )
            session.add(evidence)
            await session.commit()
            print("✅ Created Evidence: memory_dump.raw")
        else:
            print("ℹ️ Evidence exists")
            
        # 7. Metrics (Refresh every run to ensure recent timestamp)
        # First delete old metrics for this asset to avoid clutter/old stamps
        # (Though we append, dashboard takes last 20. But if timestamp is old, chart looks weird)
        # Let's just add new ones.
        for i in range(20):
            m = Metric(
                asset_id=asset.id,
                cpu_percent=random.randint(10, 60),
                memory_percent=random.randint(20, 80),
                disk_percent=45,
                network_sent_kbps=random.uniform(5, 120),
                network_recv_kbps=random.uniform(5, 120),
                timestamp=datetime.utcnow() - timedelta(minutes=i*5)
            )
            session.add(m)
        await session.commit()
        print("✅ Generated 20 Live Metrics")

        # 8. Detection Packs (MITRE-mapped)
        detection_packs = [
            {
                "name": "Brute Force Authentication",
                "description": "Detect repeated failed logins within short period",
                "severity": "High",
                "query": "Failed password",
                "mitre": ["T1110"]
            },
            {
                "name": "Suspicious PowerShell Encoded",
                "description": "PowerShell execution with encoded command",
                "severity": "Medium",
                "query": "powershell -enc",
                "mitre": ["T1059"]
            },
            {
                "name": "Credential Dumping Indicators",
                "description": "Strings referencing LSASS or mimikatz",
                "severity": "High",
                "query": "lsass",
                "mitre": ["T1003"]
            },
            {
                "name": "RDP Lateral Movement",
                "description": "RDP logon activity spikes or unexpected host",
                "severity": "Medium",
                "query": "RDP",
                "mitre": ["T1021"]
            }
        ]

        for pack in detection_packs:
            res = await session.execute(select(DetectionRule).where(DetectionRule.name == pack["name"]))
            if not res.scalars().first():
                session.add(DetectionRule(
                    tenant_id=tenant.id,
                    name=pack["name"],
                    description=pack["description"],
                    severity=pack["severity"],
                    query=pack["query"],
                    mitre_tags=json.dumps(pack["mitre"]),
                    enabled=True,
                    created_at=datetime.utcnow(),
                    updated_at=datetime.utcnow()
                ))
        await session.commit()
        print("✅ Seeded Detection Packs")

        # 9. Hunts
        hunts = [
            {
                "name": "Find Encoded PowerShell",
                "description": "Search evidence for encoded PowerShell usage",
                "query": "powershell -enc",
                "mitre": ["T1059"]
            },
            {
                "name": "Credential Access Artifacts",
                "description": "Search for credential dump indicators",
                "query": "mimikatz",
                "mitre": ["T1003"]
            }
        ]
        for h in hunts:
            res = await session.execute(select(Hunt).where(Hunt.name == h["name"]))
            if not res.scalars().first():
                session.add(Hunt(
                    tenant_id=tenant.id,
                    name=h["name"],
                    description=h["description"],
                    query=h["query"],
                    mitre_tags=json.dumps(h["mitre"]),
                    enabled=True,
                    created_at=datetime.utcnow(),
                    updated_at=datetime.utcnow()
                ))
        await session.commit()
        print("✅ Seeded Threat Hunts")

        # 10. Playbooks
        playbooks = [
            {
                "name": "Isolate + Collect Snapshot",
                "description": "Quarantine asset and collect forensics snapshot",
                "steps": [
                    {"action": "collect_evidence", "description": "Acquire forensics snapshot"},
                    {"action": "collect_processes", "description": "Acquire process list"},
                    {"action": "quarantine", "description": "Isolate host"},
                    {"action": "notify", "description": "Notify incident lead"}
                ]
            }
        ]
        for pb in playbooks:
            res = await session.execute(select(Playbook).where(Playbook.name == pb["name"]))
            if not res.scalars().first():
                session.add(Playbook(
                    tenant_id=tenant.id,
                    name=pb["name"],
                    description=pb["description"],
                    steps_json=json.dumps(pb["steps"]),
                    enabled=True,
                    created_at=datetime.utcnow(),
                    updated_at=datetime.utcnow()
                ))
        await session.commit()
        print("✅ Seeded Playbooks")

if __name__ == "__main__":
    asyncio.run(seed())
