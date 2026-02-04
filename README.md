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
- **Credentials**: `admin@cyberguard.local` / `securepassword`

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
