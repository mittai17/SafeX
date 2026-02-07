# 🛡️ CyberGuard SaaS

**Enterprise-Grade Forensic Incident Response Platform**  
*Secure. Scalable. Admissible.*

---

## 🚀 Quick Start (Development)
The development environment includes hot-reloading and simulated agents.
```bash
./start.sh
```
- **Frontend**: [http://localhost:3000](http://localhost:3000)
- **Backend API**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Auth**: Disabled by default for demo speed. Enable with `REQUIRE_AUTH=true`.

## 🧠 Local AI (Live + Deep)
**Live AI (Local, always-on)** runs via Ollama for fast, safe summaries and next steps.  
**Deep AI (On-demand)** also runs locally when a user explicitly clicks “Run Deep Analysis”.

Recommended local model (from your Ollama list):
```
OLLAMA_MODEL=mistral:7b-instruct-q5_K_M
```

## 🌐 Cross-Platform Start

**Agent:** Run the agent as **Administrator (Windows)** or **root (Linux)** for full visibility and prevention (firewall, process/network scan, config read). The start scripts will re-launch elevated if needed.

### Windows (PowerShell)
```powershell
.\start.ps1
# Agent: run as Administrator (script will prompt to elevate if needed)
.\agent\start_agent.ps1
```

### Windows (CMD)
```cmd
start.cmd
REM Agent: right-click PowerShell -> Run as Administrator, then:
agent\start_agent.ps1
```

### macOS / Linux
```bash
./start.sh
# Agent: run as root (script will re-exec with sudo if not root)
sudo ./agent/start_agent.sh
```

## 🔄 Auto-Update Scripts

### macOS / Linux
```bash
./scripts/update.sh
```

### Windows (PowerShell)
```powershell
.\scripts\update.ps1
```

### Windows (CMD)
```cmd
scripts\update.cmd
```

## 🧩 System Services

### Linux (systemd)
The agent service runs as **root** for full capability. Copy service files from `deploy/systemd/` to `/etc/systemd/system/`, then:
```bash
sudo systemctl daemon-reload
sudo systemctl enable cyberguard-backend cyberguard-frontend cyberguard-agent
sudo systemctl start cyberguard-backend cyberguard-frontend cyberguard-agent
```

### Windows Services
Run as Administrator:
```powershell
.\deploy\windows\install_services.ps1 -Root "C:\cyberguard"
Start-Service CyberGuardBackend
Start-Service CyberGuardAgent
```

Remove:
```powershell
.\deploy\windows\uninstall_services.ps1
```

## ☁️ Production Deployment
We provide a **1-Click Deployment Script** for Cloud environments (AWS/GCP/Azure).
```bash
cd deployment && ./DEPLOY_PROD.sh
```
**Architecture**:
- **Frontend**: Next.js (Standalone Alpine Container)
- **Backend**: FastAPI (Non-root user, optimized)
- **Database**: PostgreSQL 15 (Isolated Network)
- **Gateway**: Nginx (TLS Termination)

## 📚 Documentation for Reviewers
- **[👉 INVESTOR PITCH & DEMO SCRIPT](PITCH_PACKAGE.md)**
    - *Contains: 5-Minute Script, Judge Q&A, and Roadmap.*
- **[Hardening Summary](HARDENING_SUMMARY.md)**
    - *Overview of Security & Forensic validations.*
- **[Technical Final Report](FINAL_REPORT.md)**
    - *Deep dive into code implementation.*

## 💎 Key Differentiators
1. **Chain of Custody**: We don't just log actions; we cryptographically sign them (SHA-256).
2. **Multi-Tenancy**: Built from day one for Service Providers (MSSPs).
3. **SaaS-Ready**: User Management, RBAC, and Billing hooks are pre-integrated.

---
*Ready for Demo Day 2026*
