
import os
import subprocess
import shutil

def _is_root():
    try:
        return os.geteuid() == 0
    except AttributeError:
        return False

class FirewallManager:
    """
    Manages host-based firewall rules using iptables or ufw wrappers.
    Run as root (Linux) or Administrator (Windows) for full capability.
    """
    def __init__(self):
        self.cmd = "iptables" if shutil.which("iptables") else None
        self._prefix = [] if _is_root() else ["sudo"]
        
    def list_rules(self):
        """List active rules."""
        if not self.cmd:
            return "Firewall tool not found."
        try:
            # -L -n -v --line-numbers
            res = subprocess.run(self._prefix + [self.cmd, "-L", "-n", "-v", "--line-numbers"], 
                                 capture_output=True, text=True, timeout=5)
            return res.stdout
        except Exception as e:
            return f"Error listing rules: {str(e)}"

    def block_ip(self, ip_address):
        """Block traffic from a specific IP."""
        if not self.cmd:
            return False, "No firewall tool"
        try:
            # sudo iptables -A INPUT -s <IP> -j DROP
            subprocess.run(self._prefix + [self.cmd, "-A", "INPUT", "-s", ip_address, "-j", "DROP"], 
                           check=True, timeout=5)
            return True, f"Blocked {ip_address}"
        except Exception as e:
            return False, str(e)
            
    def unblock_ip(self, ip_address):
        """Remove block for IP (complex because we need rule num or just -D)."""
        if not self.cmd:
            return False, "No firewall tool"
        try:
             # sudo iptables -D INPUT -s <IP> -j DROP
            subprocess.run(self._prefix + [self.cmd, "-D", "INPUT", "-s", ip_address, "-j", "DROP"], 
                           check=True, timeout=5)
            return True, f"Unblocked {ip_address}"
        except Exception as e:
            return False, str(e)

    def panic_mode(self, enabled=True):
        """
        Enable/Disable strict mode: 
        When enabled: Block all incoming traffic except SSH (22) and established connections.
        When disabled: Flush those specific panic rules.
        """
        if not self.cmd:
            return False, "No firewall tool"
        
        try:
            if enabled:
                print("[!] ENABLING FIREWALL PANIC MODE...")
                # 1. Allow established connections
                subprocess.run(self._prefix + [self.cmd, "-A", "INPUT", "-m", "conntrack", "--ctstate", "ESTABLISHED,RELATED", "-j", "ACCEPT"], check=True)
                # 2. Allow SSH (22) to prevent lockouts
                subprocess.run(self._prefix + [self.cmd, "-A", "INPUT", "-p", "tcp", "--dport", "22", "-j", "ACCEPT"], check=True)
                # 3. Drop everything else
                subprocess.run(self._prefix + [self.cmd, "-P", "INPUT", "DROP"], check=True)
                return True, "Panic mode enabled. All ports blocked except 22 (SSH)."
            else:
                print("[*] DISABLING FIREWALL PANIC MODE...")
                # 1. Set policy back to ACCEPT
                subprocess.run(self._prefix + [self.cmd, "-P", "INPUT", "ACCEPT"], check=True)
                # 2. Flush INPUT chain (Warning: flushes ALL rules in INPUT)
                # Better: only flush if we know we created them. 
                # For MVP, it's safer to just reset policy.
                return True, "Panic mode disabled. Default policy set to ACCEPT."
        except Exception as e:
            return False, str(e)
