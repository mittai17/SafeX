
import asyncio
import sys
import os
sys.path.append(os.getcwd())

from backend.app.core.db import get_session, init_db
from backend.app.models.schema import User, Tenant
from backend.app.api.v1.auth import get_password_hash, pwd_context
from sqlalchemy import select
from sqlalchemy.ext.asyncio import create_async_engine
from backend.app.core.config import settings
from sqlalchemy.orm import sessionmaker
from sqlmodel.ext.asyncio.session import AsyncSession

async def create_user():
    # Setup DB connection
    engine = create_async_engine(settings.DATABASE_URL, echo=True, future=True)
    async_session = sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )

    async with async_session() as session:
        print("Checking for existing user...")
        # Check if user exists
        result = await session.execute(select(User).where(User.email == "admin@cyberguard.local"))
        existing_user = result.scalars().first()
        
        if existing_user:
            print("User already exists.")
            return

        print("Creating tenant...")
        # Get or create default tenant
        result = await session.execute(select(Tenant).where(Tenant.name == "Default Corp"))
        tenant = result.scalars().first()
        if not tenant:
            tenant = Tenant(name="Default Corp")
            session.add(tenant)
            await session.commit()
            await session.refresh(tenant)
        
        print("Creating user...")
        pwd = "securepassword"
        # Test hash
        try:
             hashed = get_password_hash(pwd)
             print(f"Hash generated: {hashed[:10]}...")
        except Exception as e:
            print(f"Hashing failed: {e}")
            return

        # Create user
        user = User(
            tenant_id=tenant.id,
            email="admin@cyberguard.local",
            hashed_password=hashed,
            role="Admin"
        )
        session.add(user)
        await session.commit()
        print(f"User created: {user.email}")

if __name__ == "__main__":
    asyncio.run(create_user())
