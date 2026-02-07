from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
import uuid
from passlib.context import CryptContext

from backend.app.core.db import get_session
from backend.app.models.schema import AuditLog, Tenant, User
from backend.app.models.payloads import UserCreate, UserRead
from backend.app.api.deps import get_current_user
from sqlmodel import SQLModel
from datetime import datetime

router = APIRouter()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

class TenantCreate(SQLModel):
    name: str

class TenantRead(SQLModel):
    id: str
    name: str
    created_at: datetime

@router.post("/tenants", response_model=Tenant)
async def create_tenant(
    tenant_in: TenantCreate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
    request: Request = None
):
    if (current_user.role or "").lower() != "admin": # Enforce Admin Role
        raise HTTPException(status_code=403, detail="Only admins can create tenants")
        
    tenant = Tenant(
        id=str(uuid.uuid4()),
        name=tenant_in.name,
        created_at=datetime.utcnow()
    )
    session.add(tenant)
    await session.commit()
    await session.refresh(tenant)
    session.add(AuditLog(
        tenant_id=current_user.tenant_id,
        user_id=current_user.id,
        action="TENANT_CREATED",
        resource_type="tenant",
        resource_id=tenant.id,
        details=f"Created tenant {tenant.name}",
        ip_address=request.client.host if request and request.client else None
    ))
    await session.commit()
    return tenant

@router.get("/tenants", response_model=List[Tenant])
async def list_tenants(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Only admins can view tenants")
    
    result = await session.execute(select(Tenant))
    return result.scalars().all()

@router.post("/users", response_model=UserRead)
async def create_user_admin(
    user_in: UserCreate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
    request: Request = None
):
    if (current_user.role or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Only admins can create users")
        
    # Check if user exists
    result = await session.execute(select(User).where(User.email == user_in.email))
    if result.scalars().first():
        raise HTTPException(status_code=400, detail="Email already registered")
        
    # Check if tenant exists
    tenant = await session.get(Tenant, user_in.tenant_id)
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
        
    role_input = (user_in.role or "Viewer").strip().lower()
    role_map = {"admin": "Admin", "analyst": "Analyst", "viewer": "Viewer"}
    role = role_map.get(role_input, "Viewer")
    hashed_password = pwd_context.hash(user_in.password)
    new_user = User(
        id=str(uuid.uuid4()),
        email=user_in.email,
        full_name=user_in.full_name,
        hashed_password=hashed_password,
        role=role,
        tenant_id=user_in.tenant_id,
        created_at=datetime.utcnow()
    )
    session.add(new_user)
    await session.commit()
    await session.refresh(new_user)
    session.add(AuditLog(
        tenant_id=current_user.tenant_id,
        user_id=current_user.id,
        action="USER_CREATED",
        resource_type="user",
        resource_id=new_user.id,
        details=f"Created user {new_user.email} ({new_user.role})",
        ip_address=request.client.host if request and request.client else None
    ))
    await session.commit()
    return new_user

@router.get("/users", response_model=List[UserRead])
async def list_users(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    if (current_user.role or "").lower() != "admin":
         raise HTTPException(status_code=403, detail="Only admins can list users")
    
    result = await session.execute(select(User))
    return result.scalars().all()
