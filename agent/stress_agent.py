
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
HOSTNAME = socket.gethostname() + "-stress-test"
IP_ADDRESS = socket.gethostbyname(socket.gethostname())
OS_INFO = {"name": platform.system(), "release": platform.release()}

def get_system_stats():
    # SIMULATE HIGH CPY AND DISK
    return {
        "hostname": HOSTNAME,
        "ip": IP_ADDRESS,
        "os_info": OS_INFO,
        "cpu_percent": random.uniform(90.0, 99.0), # CRITICAL ALERT
        "memory_percent": psutil.virtual_memory().percent,
        "disk_percent": random.uniform(92.0, 98.0), # MEDIUM ALERT
        "timestamp": datetime.datetime.now().isoformat()
    }

def main():
    print(f"[Stress Agent] Starting on {HOSTNAME}...")
    print(f"[Stress Agent] Target Backend: {BACKEND_URL}")
    
    while True:
        try:
            stats = get_system_stats()
            response = requests.post(BACKEND_URL, json=stats)
            if response.status_code == 200:
                print(f"[>] Data sent: CPU {stats['cpu_percent']}% | DISK {stats['disk_percent']}%")
                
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
                             try:
                                procs.append(proc.info)
                             except:
                                 pass
                        
                        # Upload Evidence
                        evidence = {
                            "hostname": HOSTNAME,
                            "type": "process_list",
                            "content": procs[:50] # Limit for MVP payload
                        }
                        # Use legacy endpoint because it's easier or v1 endpoint?
                        # Using v1 endpoint:
                        requests.post("http://localhost:8000/api/v1/forensics/evidence", json=evidence)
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
