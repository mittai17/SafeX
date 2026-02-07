
import psutil
import socket
import time
from collections import defaultdict

class NetworkMonitor:
    def __init__(self):
        self.risk_ports = {21: 'FTP', 23: 'Telnet', 3389: 'RDP', 445: 'SMB', 5900: 'VNC'}
        self.known_protocols = {80: 'HTTP', 443: 'HTTPS', 22: 'SSH', 53: 'DNS'}

    def get_active_connections(self):
        """
        Returns rich details about active network connections:
        - PID, Process Name, CommandLine
        - Local/Remote IP/Port
        - Protocol/State
        - Risk Score
        """
        connections = []
        try:
            # Requires root for full PID resolution on Linux
            net_conns = psutil.net_connections(kind='inet')
            
            for conn in net_conns:
                if conn.status == psutil.CONN_TIME_WAIT:
                    continue
                
                try:
                    proc = psutil.Process(conn.pid) if conn.pid else None
                    proc_name = proc.name() if proc else "System/Unknown"
                    cmdline = " ".join(proc.cmdline()) if proc else ""
                    username = proc.username() if proc else ""
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    proc_name = "Unknown"
                    cmdline = ""
                    username = ""

                laddr = f"{conn.laddr.ip}:{conn.laddr.port}"
                raddr = f"{conn.raddr.ip}:{conn.raddr.port}" if conn.raddr else "0.0.0.0:*"
                
                risk = 0
                risk_reasons = []
                
                # Risk Analysis
                rport = conn.raddr.port if conn.raddr else 0
                if rport in self.risk_ports:
                    risk += 50
                    risk_reasons.append(f"High risk port {rport} ({self.risk_ports[rport]})")
                
                if proc_name in ['nc', 'ncat', 'netcat', 'socat']:
                    risk += 80
                    risk_reasons.append("Suspicious network tool")
                    
                connections.append({
                    "pid": conn.pid,
                    "process": proc_name,
                    "cmdline": cmdline,
                    "user": username,
                    "local": laddr,
                    "remote": raddr,
                    "status": conn.status,
                    "risk_score": risk,
                    "risk_details": ", ".join(risk_reasons)
                })
                
        except Exception as e:
            print(f"[NetworkMonitor] Error: {e}")
            
        return sorted(connections, key=lambda x: x['risk_score'], reverse=True)

    def get_traffic_summary(self):
        """Global interface statistics."""
        io = psutil.net_io_counters(pernic=True)
        stats = []
        for iface, data in io.items():
            stats.append({
                "interface": iface,
                "bytes_sent": data.bytes_sent,
                "bytes_recv": data.bytes_recv,
                "packets_sent": data.packets_sent,
                "packets_recv": data.packets_recv,
                "errors": data.errin + data.errout
            })
        return stats
