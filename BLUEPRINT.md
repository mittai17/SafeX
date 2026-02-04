# Unified Cyber Forensics & Infrastructure Monitoring SaaS - Architecture Blueprint

**Version:** 1.0  
**Author:** Antigravity (Principal Architect)  
**Date:** 2026-02-03

---

## 1. High-Level System Architecture

The platform follows a **Cloud-Native, Event-Driven Microservices (or Modular Monolith)** architecture. It separates the control plane (SaaS Backend) from the data plane (Agents/Ingestion) to ensure scalability.

### **Architectural Diagram (Textual)**

```mermaid
graph TD
    %% Clients
    User[SOC Analyst / Admin] -->|HTTPS| CDN[CDN / WAF]
    Agent[Endpoint Agent (Win/Lin/Mac)] -->|WSS/HTTPS| LB[Load Balancer]

    %% Gateway Layer
    CDN -->|Next.js App| UI[Web Dashboard (Next.js)]
    LB -->|API Req| Gateway[API Gateway / Nginx]
    LB -->|Stream| Ingest[Ingestion Service (FastAPI)]

    %% Core Application Layer
    Gateway -->|Auth Check| Auth[Auth Service (Keycloak/Supabase)]
    Gateway -->|REST| Core[Core SaaS API (FastAPI)]
    
    %% Async Processing
    Ingest -->|Push| Kafka[Message Queue (Redpanda/Kafka)]
    Core -->|Command| Kafka
    Kafka -->|Consume| Workers[Async Workers (Celery/FastStream)]
    
    %% Data Layer
    Workers -->|Metrics| TSDB[(VictoriaMetrics)]
    Workers -->|Logs| SIEM[(OpenSearch)]
    Workers -->|Metadata| DB[(PostgreSQL)]
    Workers -->|Evidence| ObjStore[(MinIO / S3)]
    
    %% Direct Access for UI Visualization
    UI -->|Query| Core
    Core -->|Query| DB
    Core -->|Query| TSDB
    Core -->|Query| SIEM
```

### **Data Flow**
1.  **Telemetry**: Agents push metrics/logs to Ingestion Service via WebSocket/gRPC. Data is buffered in Redpanda.
2.  **Processing**: Workers consume streams, normalize data, and write to specialized stores (VictoriaMetrics for stats, OpenSearch for logs).
3.  **Forensics**: User triggers collection via UI -> Core publishes command -> Agent executes -> Uploads Evidence to S3 Signed URL -> Worker verifies and indexes metadata.

---

## 2. Database Schema (PostgreSQL)

We use **PostgreSQL** for relational structures (Tenants, Assets, Cases) while offloading high-volume data to specialist stores.

### **Entities**

**1. Tenants (Organizations)**
*   `id` (UUID, PK)
*   `name` (VARCHAR)
*   `subscription_tier` (ENUM: Free, Pro, Enterprise)
*   `config_json` (JSONB - Retention policies, etc.)

**2. Users**
*   `id` (UUID, PK)
*   `tenant_id` (FK)
*   `email` (VARCHAR, Indexed)
*   `role` (ENUM: Admin, Analyst, Viewer)
*   `auth_provider_id` (VARCHAR)

**3. Assets (Agents)**
*   `id` (UUID, PK)
*   `tenant_id` (FK)
*   `hostname` (VARCHAR)
*   `ip_address` (INET)
*   `os_info` (JSONB)
*   `status` (ENUM: Online, Offline, Compromised)
*   `last_heartbeat` (TIMESTAMP)
*   `agent_version` (VARCHAR)

**4. Cases (Forensics)**
*   `id` (UUID, PK)
*   `tenant_id` (FK)
*   `title` (VARCHAR)
*   `status` (ENUM: Open, Investigation, Closed)
*   `assigned_to` (FK -> User)
*   `created_at` (TIMESTAMP)

**5. Evidence**
*   `id` (UUID, PK)
*   `case_id` (FK)
*   `asset_id` (FK)
*   `file_name` (VARCHAR)
*   `file_hash_sha256` (VARCHAR(64))
*   `s3_key` (VARCHAR)
*   `size_bytes` (BIGINT)
*   `chain_of_custody_log` (JSONB)

**6. Alerts**
*   `id` (UUID, PK)
*   `tenant_id` (FK)
*   `severity` (ENUM: Low, Medium, High, Critical)
*   `rule_name` (VARCHAR)
*   `description` (TEXT)
*   `resolved` (BOOLEAN)

---

## 3. Backend Service Structure (Python/FastAPI)

Suggested directory structure for `backend/`:

```text
backend/
├── app/
│   ├── api/
│   │   ├── v1/
│   │   │   ├── auth.py         # Login, Refresh
│   │   │   ├── assets.py       # Agent management
│   │   │   ├── monitoring.py   # Proxy to VictoriaMetrics
│   │   │   ├── forensics.py    # Evidence & Case logic
│   │   │   └── siem.py         # Proxy to OpenSearch
│   │   └── websockets/
│   │       └── agent_gateway.py # Agent realtime comms
│   ├── core/
│   │   ├── config.py           # Env vars
│   │   ├── security.py         # JWT, RBAC
│   │   └── db.py               # Database connection
│   ├── services/
│   │   ├── kafka_producer.py
│   │   ├── s3_manager.py
│   │   └── email_notifier.py
│   ├── models/                 # SQLModel / Pydantic schemas
│   └── workers/                # Background tasks (Celery/Kombu)
├── pyproject.toml
└── Dockerfile
```

---

## 4. Agent Architecture

The agent is a lightweight system service.

*   **Language**: Python transparently compiled to binary (PyInstaller/Nuitka).
*   **Components**:
    1.  **Communicator**: Async WebSocket client. Handles automatic reconnection and TLS verification.
    2.  **Collector**:
        *   *Metrics*: Uses `psutil` (CPU/MEM/DISK).
        *   *Logs*: File watching (tailing) `/var/log` or Event Viewer.
    3.  **Executor**: Runs signed commands (e.g., "Get Process List", "Dump RAM").
    4.  **Forensics Engine**:
        *   Wraps tools like `dd`, `netstat`.
        *   Calculates SHA-256 on fast-path before upload.

**Security Constraints**:
*   Agent initiates connection (Outbound 443 only). No inbound ports opened.
*   Token-based authentication (provisioned at install).

---

## 5. API Endpoint Design (REST)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| **Auth** | | |
| `POST` | `/auth/login` | Exchange creds for JWT |
| **Assets** | | |
| `GET` | `/assets` | List all agents for tenant |
| `GET` | `/assets/{id}/health` | Get realtime vitals |
| `POST` | `/assets/{id}/command` | Send instruction (e.g. Restart) |
| **Monitoring** | | |
| `GET` | `/metrics/query` | Proxies PromQL to VictoriaMetrics |
| **Forensics** | | |
| `POST` | `/forensics/acquire` | Trigger evidence collection |
| `GET` | `/cases/{id}/evidence` | List evidence chain |
| `GET` | `/evidence/{id}/download`| Generate pre-signed S3 URL |
| **SIEM** | | |
| `POST` | `/siem/search` | Query OpenSearch logs |

---

## 6. Frontend Page Structure (Next.js)

```text
src/
├── components/
│   ├── layout/       # Sidebar, Header (AntD)
│   ├── charts/       # Reusable ECharts wrappers
│   ├── forensics/    # Hex viewer, Timeline component
│   └── guards/       # RBAC authorization wrapper
├── hooks/            # TanStack Query hooks (useAssets, useMetrics)
├── pages/
│   ├── login.tsx
│   ├── dashboard/    # Main OpManager-like view
│   │   ├── index.tsx
│   │   └── [assetId].tsx # Device details
│   ├── forensics/
│   │   ├── cases/
│   │   ├── evidence-locker/
│   │   └── acquisition.tsx
│   ├── siem/
│   │   └── logs.tsx  # Log explorer
│   └── settings/
└── stores/           # Zustand global state (Theme, UserUser)
```

---

## 7. MVP Development Roadmap

### **Phase 1: Foundation (Weeks 1-2)**
*   Setup Monorepo (Next.js + FastAPI).
*   Implement Keycloak/Supabase Auth.
*   Design DB Schema in PostgreSQL.
*   Build skeleton Dashboard UI (Ant Design).

### **Phase 2: The Agent & Connectivity (Weeks 3-4)**
*   Build Python Agent with WebSocket heartbeat.
*   Implement Agent Registration logic.
*   Visualize "Up/Down" status in Dashboard.

### **Phase 3: Observability (Weeks 5-6)**
*   Integrate VictoriaMetrics.
*   Agent sends CPU/RAM stats.
*   Dashboard graphs using ECharts.

### **Phase 4: Forensics Module (Weeks 7-8)**
*   Implement "Trigger Acquisition" command.
*   Agent logic to capture file/logs.
*   S3 Upload integration.
*   Chain of Custody logging.

---

## 8. Scalability & Security

**Scalability**
*   **Ingestion**: Redpanda buffers massive log spikes.
*   **Storage**: VictoriaMetrics & OpenSearch are clustered and horizontally scalable.
*   **Stateless Backend**: FastAPI containers can auto-scale on K8s.

**Security**
*   **mTLS** (Optional): For strict Agent-Server trust.
*   **Encryption**:
    *   *Transit*: TLS 1.3.
    *   *Rest*: AES-256 for S3 Buckets and DB Volumes.
*   **Tenancy**: `tenant_id` enforced in EVERY database query (Row Level Security recommended).

---

## 9. Assumptions & Limitations

*   **Assumption**: Endpoints have internet access to reach the Cloud URL.
*   **Assumption**: User has root/admin rights to install the Agent.
*   **Limitation (MVP)**: No "Live Response" terminal shell (security risk for MVP).
*   **Limitation (MVP)**: Basic anomaly detection (Time-series thresholding), no advanced AI models yet.
