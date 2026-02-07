from typing import Optional, List
from datetime import datetime
from sqlmodel import Field, SQLModel, Relationship
from enum import Enum
import uuid
from sqlalchemy import Column, Text
import json

# Enums
class SubscriptionTier(str, Enum):
    FREE = "Free"
    PRO = "Pro"
    ENTERPRISE = "Enterprise"

class UserRole(str, Enum):
    ADMIN = "Admin"
    ANALYST = "Analyst"
    VIEWER = "Viewer"

class AssetStatus(str, Enum):
    ONLINE = "Online"
    OFFLINE = "Offline"
    COMPROMISED = "Compromised"

class CaseStatus(str, Enum):
    OPEN = "Open"
    INVESTIGATION = "Investigation"
    CLOSED = "Closed"

class AlertSeverity(str, Enum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"
    CRITICAL = "Critical"

# Models

class Tenant(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    name: str
    subscription_tier: str = "Free"
    config_json: Optional[str] = None  # JSON as string for SQLite

    users: List["User"] = Relationship(back_populates="tenant")
    assets: List["Asset"] = Relationship(back_populates="tenant")
    cases: List["Case"] = Relationship(back_populates="tenant")
    alerts: List["Alert"] = Relationship(back_populates="tenant")

class User(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    email: str = Field(index=True, unique=True)
    full_name: Optional[str] = None
    hashed_password: str
    role: str = "Viewer"
    auth_provider_id: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    tenant: Tenant = Relationship(back_populates="users")
    cases: List["Case"] = Relationship(back_populates="assignee")
    activity_logs: List["CaseActivityLog"] = Relationship(back_populates="user")

class Asset(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    hostname: str
    ip_address: str
    os_info: Optional[str] = None  # JSON as string
    status: str = "Offline"
    last_heartbeat: Optional[datetime] = None
    agent_version: Optional[str] = None
    
    tenant: Tenant = Relationship(back_populates="assets")
    evidence: List["Evidence"] = Relationship(back_populates="asset")
    vulnerabilities: List["Vulnerability"] = Relationship(back_populates="asset")

class Case(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    title: str
    description: Optional[str] = None
    status: str = "Open"
    severity: str = "Medium"
    assigned_to: Optional[str] = Field(default=None, foreign_key="user.id")
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    tenant: Tenant = Relationship(back_populates="cases")
    assignee: Optional[User] = Relationship(back_populates="cases")
    evidence: List["Evidence"] = Relationship(back_populates="case")
    alerts: List["Alert"] = Relationship(back_populates="case")
    activity_logs: List["CaseActivityLog"] = Relationship(back_populates="case")

class Evidence(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    case_id: Optional[str] = Field(default=None, foreign_key="case.id")
    asset_id: str = Field(foreign_key="asset.id")
    file_name: str
    file_hash_sha256: str
    s3_key: str
    size_bytes: int
    content: Optional[str] = None  # JSON as string
    chain_of_custody_log: Optional[str] = None  # JSON as string
    uploaded_at: datetime = Field(default_factory=datetime.utcnow)
    evidence_type: Optional[str] = None
    hostname: Optional[str] = None  # convenience field

    case: Optional[Case] = Relationship(back_populates="evidence")
    asset: Asset = Relationship(back_populates="evidence")

class Alert(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    case_id: Optional[str] = Field(default=None, foreign_key="case.id")
    severity: str
    rule_name: str
    description: str
    resolved: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    tenant: Tenant = Relationship(back_populates="alerts")
    case: Optional[Case] = Relationship(back_populates="alerts")

class Vulnerability(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    asset_id: str = Field(foreign_key="asset.id")
    cve_id: Optional[str] = None
    package_name: Optional[str] = None
    severity: str 
    description: str
    status: str = "Active"
    detected_at: datetime = Field(default_factory=datetime.utcnow)
    
    asset: "Asset" = Relationship(back_populates="vulnerabilities")

class Metric(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    asset_id: str = Field(foreign_key="asset.id")
    cpu_percent: float
    memory_percent: float
    disk_percent: float
    network_sent_kbps: float = 0.0
    network_recv_kbps: float = 0.0
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class AssetCommand(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    asset_id: str = Field(foreign_key="asset.id")
    command: str
    status: str = "pending"  # pending, sent, completed, failed
    created_at: datetime = Field(default_factory=datetime.utcnow)
    executed_at: Optional[datetime] = None

class CaseActivityLog(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    case_id: str = Field(foreign_key="case.id")
    user_id: Optional[str] = Field(foreign_key="user.id")
    action: str
    details: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    
    case: Case = Relationship(back_populates="activity_logs")
    user: Optional["User"] = Relationship(back_populates="activity_logs")

# Audit Logs
class AuditLog(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: Optional[str] = Field(default=None, foreign_key="tenant.id")
    user_id: Optional[str] = Field(default=None, foreign_key="user.id")
    action: str
    resource_type: Optional[str] = None
    resource_id: Optional[str] = None
    details: Optional[str] = None
    ip_address: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

# Advanced Tools (Threat Hunting, Detections, Playbooks)

class Hunt(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    name: str
    description: Optional[str] = None
    query: str
    mitre_tags: Optional[str] = None  # JSON list
    enabled: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class HuntRun(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    hunt_id: str = Field(foreign_key="hunt.id")
    status: str = "completed"
    matches: int = 0
    output_json: Optional[str] = None
    triggered_by: Optional[str] = None
    started_at: datetime = Field(default_factory=datetime.utcnow)
    finished_at: Optional[datetime] = None

class DetectionRule(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    name: str
    description: Optional[str] = None
    severity: str = "Medium"
    query: str
    mitre_tags: Optional[str] = None  # JSON list
    enabled: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class DetectionMatch(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    rule_id: str = Field(foreign_key="detectionrule.id")
    asset_id: Optional[str] = Field(default=None, foreign_key="asset.id")
    evidence_id: Optional[str] = Field(default=None, foreign_key="evidence.id")
    matched_at: datetime = Field(default_factory=datetime.utcnow)
    details: Optional[str] = None  # JSON payload

class Playbook(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    name: str
    description: Optional[str] = None
    steps_json: Optional[str] = None  # JSON list of steps
    enabled: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class PlaybookRun(SQLModel, table=True):
    id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), primary_key=True)
    tenant_id: str = Field(foreign_key="tenant.id")
    playbook_id: str = Field(foreign_key="playbook.id")
    status: str = "completed"
    target_asset_id: Optional[str] = Field(default=None, foreign_key="asset.id")
    output_json: Optional[str] = None
    triggered_by: Optional[str] = None
    started_at: datetime = Field(default_factory=datetime.utcnow)
    finished_at: Optional[datetime] = None
    # user: Optional[User] = Relationship(back_populates="activity_logs") # REMOVED: Incorrect relationship
