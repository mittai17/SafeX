
from pydantic import BaseModel
from typing import Optional, Any
from datetime import datetime

class AgentIngest(BaseModel):
    hostname: str
    ip: str
    os_info: dict
    cpu_percent: float
    memory_percent: float
    disk_percent: float
    timestamp: Optional[str] = None

class CommandRequest(BaseModel):
    command: str

class CaseCreate(BaseModel):
    title: str
    description: str
    severity: str = "Medium"
    assigned_to: Optional[str] = None # User ID

class CaseUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    severity: Optional[str] = None
    assigned_to: Optional[str] = None

class ActivityLogCreate(BaseModel):
    action: str
    details: str
    
class EvidenceUpload(BaseModel):
    hostname: str
    type: str
    content: Any # JSON or base64
    timestamp: Optional[str] = None
