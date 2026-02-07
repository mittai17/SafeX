
import os
import psutil
import hashlib
import re

SUSPICIOUS_DIRS = ["/tmp", "/dev/shm", "/var/tmp"]
MALWARE_HASHES = {
    "44d88612fea8a8f36de82e1278abb02f": "EICAR Test File",
    # Add more hashes here
}

def get_proc_pids():
    """Get PIDs directly from /proc filesystem."""
    pids = []
    if not os.path.exists('/proc'):
        return pids
    for pid in os.listdir('/proc'):
        if pid.isdigit():
            pids.append(int(pid))
    return set(pids)

def detect_hidden_processes():
    """
    Detects potential hidden processes by comparing psutil pids vs /proc pids.
    Also checks for processes running from suspicious directories.
    """
    hidden_candidates = []
    
    # Method 1: PID Discrepancy (Basic Cross-Check)
    proc_pids = get_proc_pids()
    psutil_pids = set(psutil.pids())
    
    # PIDs in /proc but not in psutil (rare, but possible if psutil filters them or race condition)
    diff = proc_pids - psutil_pids
    for pid in diff:
        hidden_candidates.append({
            "pid": pid,
            "name": "<Unknown/Hidden>",
            "reason": "Visible in /proc but not in Process API (Hidden?)"
        })

    # Method 2: Suspicious Execution Paths & Attributes
    for proc in psutil.process_iter(['pid', 'name', 'exe', 'cmdline', 'cwd']):
        try:
            pinfo = proc.info
            pid = pinfo['pid']
            exe = pinfo['exe'] or ""
            cwd = pinfo['cwd'] or ""
            
            # Check execution from temp dirs
            if any(exe.startswith(d) for d in SUSPICIOUS_DIRS) or any(cwd.startswith(d) for d in SUSPICIOUS_DIRS):
                hidden_candidates.append({
                    "pid": pid,
                    "name": pinfo['name'],
                    "reason": f"Running from suspicious directory: {exe or cwd}"
                })
            
            # Check for deleted executables (common malware technique)
            if exe.endswith(" (deleted)"):
                hidden_candidates.append({
                    "pid": pid,
                    "name": pinfo['name'],
                    "reason": "Executable file was deleted (Fileless execution?)"
                })

        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
            
    return hidden_candidates

def scan_file_hash(filepath):
    """Calculates partial sha256 of a file (first 10MB) for speed."""
    try:
        sha256_hash = hashlib.sha256()
        with open(filepath, "rb") as f:
            for byte_block in iter(lambda: f.read(4096), b""):
                sha256_hash.update(byte_block)
                if f.tell() > 10 * 1024 * 1024: # Cap at 10MB
                    break
        return sha256_hash.hexdigest()
    except:
        return None

def scan_directory_for_threats(directory):
    """
    Scans a directory for:
    1. Hidden files (dotfiles, weird names)
    2. Known malware hashes
    """
    threats = []
    try:
        if not os.access(directory, os.R_OK):
            return threats

        for root, dirs, files in os.walk(directory):
            # 1. Check for hidden directories or files
            for d in dirs:
                if d.startswith('.'):
                    threats.append({"path": os.path.join(root, d), "type": "Hidden Directory", "risk": "Low"})
            
            for f in files:
                filepath = os.path.join(root, f)
                
                # Check Hidden
                if f.startswith('.'):
                    threats.append({"path": filepath, "type": "Hidden File", "risk": "Low"})
                
                # Check Suspicious Extensions
                if f.endswith(('.sh', '.py', '.pl', '.elf', '.exe')) and directory in SUSPICIOUS_DIRS:
                    threats.append({"path": filepath, "type": "Script/Binary in Temp Dir", "risk": "High"})

                # Simple Signature Check (only for small files or suspect dirs)
                if directory in SUSPICIOUS_DIRS: # Only hash scan specific dirs to avoid CPU spike
                    fhash = scan_file_hash(filepath)
                    if fhash and fhash in MALWARE_HASHES:
                        threats.append({"path": filepath, "type": "Known Malware", "risk": "Critical", "info": MALWARE_HASHES[fhash]})

    except Exception:
        pass
        
    return threats

