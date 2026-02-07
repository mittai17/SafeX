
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
    network_sent_kbps: float = 0.0
    network_sent_kbps: float = 0.0
    network_recv_kbps: float = 0.0
    active_connections: list = []  # Added for detailed network tracking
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

class UserCreate(BaseModel):
    email: str
    password: str
    role: str = "Viewer"
    full_name: Optional[str] = None
    tenant_id: str

class UserRead(BaseModel):
    id: str
    email: str
    role: str
    tenant_id: str
    full_name: Optional[str] = None
