
import asyncio
import sys
import os

# Add backend to path
sys.path.append(os.getcwd())

from backend.app.core.db import get_session
from backend.app.models.schema import Evidence, Case, Alert, User
from sqlalchemy import select

async def verify():
    print("--- Verifying CyberGuard Upgrade ---")
    async for session in get_session():
        # Check Users/Tenants
        result = await session.execute(select(User))
        users = result.scalars().all()
        print(f"Users: {len(users)}")
        for u in users:
            print(f"  User: {u.email}, Role: {getattr(u, 'role', 'N/A')}, Tenant: {getattr(u, 'tenant_id', 'N/A')}")

        # Check Evidence Hash & Chain of Custody
        result = await session.execute(select(Evidence))
        evidences = result.scalars().all()
        print(f"\nEvidence Items: {len(evidences)}")
        for e in evidences:
            print(f"  Evidence: {e.file_name}")
            print(f"    Hash: {e.file_hash_sha256}")
            print(f"    Custody Log Length: {len(e.chain_of_custody_log) if e.chain_of_custody_log else 0}")
        
        # Check Cases
        result = await session.execute(select(Case))
        cases = result.scalars().all()
        print(f"\nCases: {len(cases)}")
        for c in cases:
            print(f"  Case: {c.title} [{c.status}]")
            print(f"    Tenant: {c.tenant_id}")
            print(f"    Severity: {c.severity}")
        
        break

if __name__ == "__main__":
    asyncio.run(verify())
