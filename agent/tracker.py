import time
import psutil
import requests
import socket
import platform
import datetime
import sys
import os
import subprocess
import shutil

# Configuration
BACKEND_URL = "http://localhost:8000/api/ingest"
VULN_URL = "http://localhost:8000/api/v1/assets/vulnerability"
FORENSICS_URL = "http://localhost:8000/api/v1/forensics/snapshot"
HOSTNAME = socket.gethostname()
OS_INFO = f"{platform.system()} {platform.release()}"

def _get_primary_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        try:
            return socket.gethostbyname(HOSTNAME)
        except Exception:
            return "127.0.0.1"

IP_ADDRESS = _get_primary_ip()
DEMO_MODE = os.getenv("CYBERGUARD_DEMO") == "1"
FORENSICS_INTERVAL = int(os.getenv("FORENSICS_INTERVAL", "30"))
AGENT_TOKEN = os.getenv("AGENT_TOKEN", "")
HEADERS = {"X-Agent-Token": AGENT_TOKEN} if AGENT_TOKEN else {}


LAST_NET_IO = psutil.net_io_counters()
LAST_NET_TIME = time.time()

def get_system_stats():
    global LAST_NET_IO, LAST_NET_TIME
    
    current_io = psutil.net_io_counters()
    current_time = time.time()
    
    # Calculate Rate (KB/s)
    duration = current_time - LAST_NET_TIME
    if duration <= 0: duration = 1 # avoid div by zero
    
    sent_bytes = current_io.bytes_sent - LAST_NET_IO.bytes_sent
    recv_bytes = current_io.bytes_recv - LAST_NET_IO.bytes_recv
    
    sent_kbps = (sent_bytes / 1024) / duration
    recv_kbps = (recv_bytes / 1024) / duration
    
    LAST_NET_IO = current_io
    LAST_NET_TIME = current_time

    return {
        "hostname": HOSTNAME,
        "ip": IP_ADDRESS,
        "os_info": {"name": platform.system(), "release": platform.release()},
        "cpu_percent": psutil.cpu_percent(interval=1),
        "memory_percent": psutil.virtual_memory().percent,
        "disk_percent": psutil.disk_usage('/').percent,
        "network_sent_kbps": round(sent_kbps, 2),
        "network_recv_kbps": round(recv_kbps, 2),
        "timestamp": datetime.datetime.now().isoformat()
    }

def check_vulnerabilities():
    vulns = []
    
    # 1. REAL: Check Listening Ports
    try:
        # Requires root for some pids, but ports usually visible
        connections = psutil.net_connections(kind='inet')
        listening_ports = sorted(list(set([c.laddr.port for c in connections if c.status == 'LISTEN'])))
        
        for port in listening_ports:
            severity = "Low"
            desc = f"Port {port} is open."
            
            if port in [21, 23]: # FTP, Telnet
                severity = "High"
                desc = f"Insecure Service (FTP/Telnet) listening on port {port}."
            elif port == 22:
                severity = "Medium"
                desc = "SSH Service listening.Ensure Strong Auth."
            elif port in [3389]:
                severity = "Medium"
                desc = "RDP listening."
            
            if port < 1024:
                vulns.append({
                    "package": f"Port {port}",
                    "severity": severity,
                    "description": desc
                })
    except Exception as e:
        print(f"Error scanning ports: {e}")

    # 2. REAL: SSH Root Login enabled (Linux/macOS only if file exists)
    sshd_paths = ["/etc/ssh/sshd_config", "/etc/sshd_config"]
    sshd_path = next((p for p in sshd_paths if os.path.exists(p)), None)
    try:
        if not sshd_path:
            raise FileNotFoundError
        with open(sshd_path, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                stripped = line.strip()
                if not stripped or stripped.startswith("#"):
                    continue
                if stripped.lower().startswith("permitrootlogin"):
                    if "yes" in stripped.lower():
                        vulns.append({
                            "package": "openssh-server",
                            "severity": "High",
                            "description": "SSH allows root login (PermitRootLogin yes)."
                        })
                    break
    except FileNotFoundError:
        pass
    except Exception as e:
        print(f"Error reading sshd_config: {e}")

    # 3. REAL: Outdated packages (CachyOS/Arch only)
    try:
        if shutil.which("pacman"):
            result = subprocess.run(
                ["pacman", "-Qu"],
                capture_output=True,
                text=True,
                timeout=5
            )
            if result.returncode == 0:
                updates = [line for line in result.stdout.splitlines() if line.strip()]
                if updates:
                    vulns.append({
                        "package": "system-updates",
                        "severity": "Medium",
                        "description": f"{len(updates)} packages need updates (pacman -Qu)."
                    })
    except Exception as e:
        print(f"Error checking package updates: {e}")

    # Optional demo fallback to ensure UI data during a live demo
    if DEMO_MODE and not vulns:
        vulns.append({
            "package": "sudo",
            "severity": "Low",
            "description": "Demo finding: sudo version check placeholder."
        })

    if vulns:
        payload = {
            "hostname": HOSTNAME,
            "vulnerabilities": vulns
        }
        try:
            resp = requests.post(VULN_URL, json=payload, headers=HEADERS)
            if resp.status_code != 200:
                print(f"[!] Error reporting vulnerabilities: {resp.status_code} - {resp.text}")
        except Exception as e:
            print(f"[!] Vulnerability report failed: {e}")

def _read_log_tail(paths, max_lines=200):
    for path in paths:
        try:
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                lines = f.readlines()
            return [line.strip() for line in lines[-max_lines:] if line.strip()]
        except FileNotFoundError:
            continue
        except Exception:
            continue
    return []

def collect_forensics_snapshot():
    processes = []
    for proc in psutil.process_iter(['pid', 'name', 'username', 'cpu_percent', 'memory_percent', 'cmdline']):
        try:
            info = proc.info
            processes.append({
                "pid": info.get("pid"),
                "name": info.get("name"),
                "username": info.get("username"),
                "cpu_percent": info.get("cpu_percent"),
                "memory_percent": info.get("memory_percent"),
                "cmdline": info.get("cmdline") or []
            })
        except Exception:
            continue
    processes = sorted(processes, key=lambda p: (p.get("memory_percent") or 0), reverse=True)[:40]

    listening_ports = []
    established = []
    try:
        conns = psutil.net_connections(kind='inet')
        for c in conns:
            if c.status == 'LISTEN' and c.laddr:
                listening_ports.append(c.laddr.port)
            if c.status == 'ESTABLISHED' and c.raddr:
                established.append({
                    "local_ip": c.laddr.ip if c.laddr else None,
                    "local_port": c.laddr.port if c.laddr else None,
                    "remote_ip": c.raddr.ip if c.raddr else None,
                    "remote_port": c.raddr.port if c.raddr else None,
                    "pid": c.pid
                })
    except Exception:
        pass

    users = []
    try:
        for u in psutil.users():
            users.append({
                "name": u.name,
                "terminal": u.terminal,
                "host": u.host,
                "started": u.started
            })
    except Exception:
        pass

    auth_log = _read_log_tail(["/var/log/auth.log", "/var/log/secure"])
    system_log = _read_log_tail(["/var/log/syslog", "/var/log/messages"])

    snapshot = {
        "hostname": HOSTNAME,
        "ip": IP_ADDRESS,
        "os_info": {"name": platform.system(), "release": platform.release()},
        "collected_at": datetime.datetime.utcnow().isoformat(),
        "processes": processes,
        "network": {
            "listening_ports": sorted(list(set(listening_ports))),
            "established": established[:50]
        },
        "users": users,
        "auth_log": auth_log,
        "system_log": system_log
    }
    return snapshot

def main():
    print(f"[Agent] Starting CyberGuard Agent on {HOSTNAME}...")
    print(f"[Agent] Target Backend: {BACKEND_URL}")
    
    cycle_count = 0
    last_snapshot_time = 0.0
    while True:
        cycle_count += 1
        try:
            # Check Vulnerabilities periodically
            if cycle_count % 5 == 0:
                check_vulnerabilities()

            # Send forensic snapshot periodically
            now = time.time()
            if now - last_snapshot_time >= FORENSICS_INTERVAL:
                snapshot = collect_forensics_snapshot()
                try:
                    requests.post(FORENSICS_URL, json=snapshot, timeout=5, headers=HEADERS)
                except Exception:
                    pass
                last_snapshot_time = now

            stats = get_system_stats()
            response = requests.post(BACKEND_URL, json=stats, headers=HEADERS)
            if response.status_code == 200:
                print(f"[>] Data sent: CPU {stats['cpu_percent']}% | RAM {stats['memory_percent']}%")
                
                # Check for C2 Commands
                resp_json = response.json()
                commands = resp_json.get("commands", [])
                for cmd in commands:
                    print(f"[*] Received Command: {cmd}")
                    if cmd == "acquire_process":
                        print("[*] Executing Process Acquisition...")
                        # In real world, dump to file. Here, just send snippet
                        procs = []
                        for proc in psutil.process_iter(['pid', 'name', 'username']):
                             procs.append(proc.info)
                        
                        # Upload Evidence
                        evidence = {
                            "hostname": HOSTNAME,
                            "type": "process_list",
                            "content": procs[:50] # Limit for MVP payload
                        }
                        requests.post("http://localhost:8000/api/evidence", json=evidence, headers=HEADERS)
                        print("[+] Evidence Uploaded!")
                    elif cmd == "acquire_snapshot":
                        print("[*] Executing Snapshot Acquisition...")
                        snapshot = collect_forensics_snapshot()
                        try:
                            requests.post(FORENSICS_URL, json=snapshot, timeout=5, headers=HEADERS)
                            print("[+] Snapshot Uploaded!")
                        except Exception as e:
                            print(f"[!] Snapshot upload failed: {e}")
                        
            else:
                print(f"[!] Backend Error: {response.status_code}")
        except requests.exceptions.ConnectionError:
            print("[!] Could not connect to Backend (is it running?)")
        except Exception as e:
            print(f"[!] Error: {e}")
        
        time.sleep(2)  # Report every 2 seconds

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[Agent] Stopping...")
        sys.exit(0)
