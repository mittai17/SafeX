"""
Settings API: tenant-level webhook URL and API keys for market integrations.
"""
import json
import secrets
import hashlib
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import Optional, List

from backend.app.core.db import get_session
from backend.app.models.schema import Tenant, User
from backend.app.api.deps import get_current_user

router = APIRouter()


def _get_config(tenant: Tenant) -> dict:
    if not tenant.config_json:
        return {}
    try:
        return json.loads(tenant.config_json)
    except Exception:
        return {}


def _set_config(tenant: Tenant, config: dict) -> None:
    tenant.config_json = json.dumps(config) if config else None


class WebhookUpdate(BaseModel):
    webhook_url: Optional[str] = None


class ApiKeyCreate(BaseModel):
    name: str


@router.get("/webhook")
async def get_webhook(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Get current tenant webhook URL for editing in Settings."""
    tenant = await session.get(Tenant, current_user.tenant_id)
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    config = _get_config(tenant)
    url = config.get("webhook_url") or ""
    return {"webhook_url": url, "configured": bool(url)}


@router.put("/webhook")
async def update_webhook(
    body: WebhookUpdate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Set tenant webhook URL for critical alert notifications (Slack, Teams, etc.)."""
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")
    tenant = await session.get(Tenant, current_user.tenant_id)
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    config = _get_config(tenant)
    config["webhook_url"] = (body.webhook_url or "").strip() or None
    _set_config(tenant, config)
    session.add(tenant)
    await session.commit()
    return {"status": "ok", "message": "Webhook URL updated"}


@router.get("/api-keys")
async def list_api_keys(
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List API keys (masked) for the tenant."""
    tenant = await session.get(Tenant, current_user.tenant_id)
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    config = _get_config(tenant)
    keys = config.get("api_keys") or []
    return [
        {"id": k.get("id"), "name": k.get("name"), "prefix": k.get("prefix", "cg_****"), "created_at": k.get("created_at")}
        for k in keys
    ]


@router.post("/api-keys")
async def create_api_key(
    body: ApiKeyCreate,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Create an API key. The plain key is returned only once."""
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")
    tenant = await session.get(Tenant, current_user.tenant_id)
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    plain = "cg_" + secrets.token_urlsafe(32)
    key_hash = hashlib.sha256(plain.encode()).hexdigest()
    prefix = plain[:10] + "****"
    key_id = secrets.token_hex(8)
    config = _get_config(tenant)
    keys = config.get("api_keys") or []
    keys.append({
        "id": key_id,
        "name": body.name or "API Key",
        "prefix": prefix,
        "hash": key_hash,
        "created_at": __import__("datetime").datetime.utcnow().isoformat(),
    })
    config["api_keys"] = keys
    _set_config(tenant, config)
    session.add(tenant)
    await session.commit()
    return {"id": key_id, "name": body.name, "key": plain, "prefix": prefix, "message": "Save the key now; it will not be shown again."}


@router.delete("/api-keys/{key_id}")
async def revoke_api_key(
    key_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Revoke an API key by id."""
    if (current_user.role or "").lower() == "viewer":
        raise HTTPException(status_code=403, detail="Not authorized")
    tenant = await session.get(Tenant, current_user.tenant_id)
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    config = _get_config(tenant)
    keys = config.get("api_keys") or []
    new_keys = [k for k in keys if k.get("id") != key_id]
    config["api_keys"] = new_keys
    _set_config(tenant, config)
    session.add(tenant)
    await session.commit()
    return {"status": "ok", "message": "API key revoked"}


async def get_tenant_webhook_url(session: AsyncSession, tenant_id: str) -> Optional[str]:
    """Helper for other modules: return webhook URL if set."""
    tenant = await session.get(Tenant, tenant_id)
    if not tenant:
        return None
    config = _get_config(tenant)
    return config.get("webhook_url") or None


async def notify_webhook_critical_alert(webhook_url: str, payload: dict) -> None:
    """POST critical alert payload to webhook (Slack, Teams, etc.). Fire-and-forget."""
    import asyncio
    import requests
    def _post():
        try:
            requests.post(webhook_url, json=payload, timeout=5)
        except Exception:
            pass
    try:
        await asyncio.to_thread(_post)
    except Exception:
        pass
