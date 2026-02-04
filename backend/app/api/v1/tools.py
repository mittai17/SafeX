from fastapi import APIRouter, HTTPException, Query, Depends
from typing import Any, Dict, List, Optional
from datetime import datetime, timedelta
import asyncio
import os
import re
import requests
from backend.app.api.deps import get_current_user
from backend.app.models.schema import User

router = APIRouter()

DEFAULT_SOURCES = [
    "https://raw.githubusercontent.com/mesquidar/ForensicsTools/master/README.md",
    "https://git.hackliberty.org/Awesome-Mirrors/ForensicsTools/raw/branch/master/README.md"
]

_cache: Dict[str, Any] = {"data": None, "fetched_at": None, "source": None}

def _source_list() -> List[str]:
    env = os.getenv("FORENSICS_TOOLS_SOURCES")
    if env:
        return [s.strip() for s in env.split(",") if s.strip()]
    return DEFAULT_SOURCES

def _parse_item(text: str) -> Optional[Dict[str, Any]]:
    starred = False
    cleaned = text.strip()
    if cleaned.startswith("⭐"):
        starred = True
        cleaned = cleaned.lstrip("⭐").strip()

    link_match = re.match(r"^\[([^\]]+)\]\(([^)]+)\)\s*-?\s*(.*)$", cleaned)
    if link_match:
        name, url, desc = link_match.groups()
        return {
            "name": name.strip(),
            "url": url.strip(),
            "description": desc.strip(),
            "starred": starred
        }

    parts = cleaned.split(" - ", 1)
    name = parts[0].strip()
    desc = parts[1].strip() if len(parts) > 1 else ""
    if not name:
        return None
    return {"name": name, "url": None, "description": desc, "starred": starred}

def _parse_markdown(md: str) -> List[Dict[str, Any]]:
    categories: List[Dict[str, Any]] = []
    current_cat: Optional[Dict[str, Any]] = None
    current_sub: Optional[Dict[str, Any]] = None

    for raw in md.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("## "):
            name = line[3:].strip()
            if name.lower() in ["contributors", "license", "acknowledgements", "contributing"]:
                break
            current_cat = {"name": name, "items": [], "subsections": []}
            categories.append(current_cat)
            current_sub = None
            continue
        if line.startswith("### "):
            name = line[4:].strip()
            if not current_cat:
                current_cat = {"name": "General", "items": [], "subsections": []}
                categories.append(current_cat)
            current_sub = {"name": name, "items": []}
            current_cat["subsections"].append(current_sub)
            continue
        if line.startswith("#### "):
            name = line[5:].strip()
            if not current_cat:
                current_cat = {"name": "General", "items": [], "subsections": []}
                categories.append(current_cat)
            current_sub = {"name": name, "items": []}
            current_cat["subsections"].append(current_sub)
            continue

        bullet_match = re.match(r"^[-*]\s+(.*)$", line)
        if bullet_match and current_cat:
            item = _parse_item(bullet_match.group(1))
            if not item:
                continue
            if current_sub:
                current_sub["items"].append(item)
            else:
                current_cat["items"].append(item)

    return categories

def _download_markdown(url: str) -> str:
    resp = requests.get(url, timeout=10)
    if resp.status_code != 200:
        raise RuntimeError(f"Failed to fetch tools list from {url}: {resp.status_code}")
    return resp.text

async def _load_tools(refresh: bool = False) -> Dict[str, Any]:
    ttl = int(os.getenv("FORENSICS_TOOLS_CACHE_TTL", "3600"))
    if not refresh and _cache["data"] and _cache["fetched_at"]:
        if datetime.utcnow() - _cache["fetched_at"] < timedelta(seconds=ttl):
            return _cache["data"]

    last_error = None
    for source in _source_list():
        try:
            md = await asyncio.to_thread(_download_markdown, source)
            categories = _parse_markdown(md)
            total_tools = sum(len(c["items"]) + sum(len(s["items"]) for s in c["subsections"]) for c in categories)
            data = {
                "source": source,
                "fetched_at": datetime.utcnow().isoformat(),
                "categories": categories,
                "counts": {
                    "categories": len(categories),
                    "tools": total_tools
                }
            }
            _cache["data"] = data
            _cache["fetched_at"] = datetime.utcnow()
            _cache["source"] = source
            return data
        except Exception as exc:
            last_error = exc
            continue

    raise HTTPException(status_code=502, detail=f"Failed to load tools list: {last_error}")

@router.get("/forensics")
async def get_forensics_tools(
    refresh: bool = Query(False),
    current_user: User = Depends(get_current_user)
):
    return await _load_tools(refresh=refresh)
