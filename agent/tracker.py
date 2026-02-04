import time
import psutil
import requests
import socket
import platform
import datetime
import sys
import random

# Configuration
BACKEND_URL = "http://localhost:8000/api/ingest"
VULN_URL = "http://localhost:8000/api/v1/assets/vulnerability"
HOSTNAME = socket.gethostname()
IP_ADDRESS = socket.gethostbyname(HOSTNAME)
OS_INFO = f"{platform.system()} {platform.release()}"

def get_system_stats():
    return {
        "hostname": HOSTNAME,
        "ip": IP_ADDRESS,
        "os_info": {"name": platform.system(), "release": platform.release()},
        "cpu_percent": psutil.cpu_percent(interval=1),
        "memory_percent": psutil.virtual_memory().percent,
        "disk_percent": psutil.disk_usage('/').percent,
        "timestamp": datetime.datetime.now().isoformat()
    }


def check_vulnerabilities():
    vulns = []
    
    # Always report one for Demo visibility
    vulns.append({
        "package": "sudo",
        "severity": "Low",
        "description": "sudo version 1.8.x detected. Advisory: CVE-2021-3156 (Simulated Check)"
    })
    
    # Randomly find more
    if random.random() > 0.7:
         vulns.append({
            "package": "openssh-server",
            "severity": "Medium",
            "description": "Weak ciphers enabled (arcfour, blowfish-cbc)"
        })
    
    if random.random() > 0.9:
         vulns.append({
            "package": "apache2",
            "severity": "Critical",
            "description": "Apache Log4j vulnerability detected in classpath."
        })

    if vulns:
        payload = {
            "hostname": HOSTNAME,
            "vulnerabilities": vulns
        }
        try:
            requests.post(VULN_URL, json=payload)
        except Exception as e:
            pass

def main():
    print(f"[Agent] Starting CyberGuard Agent on {HOSTNAME}...")
    print(f"[Agent] Target Backend: {BACKEND_URL}")
    
    cycle_count = 0
    while True:
        cycle_count += 1
        try:
            # Check Vulnerabilities periodically
            if cycle_count % 5 == 0:
                check_vulnerabilities()

            stats = get_system_stats()
            response = requests.post(BACKEND_URL, json=stats)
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
                        requests.post("http://localhost:8000/api/evidence", json=evidence)
                        print("[+] Evidence Uploaded!")
                        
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
