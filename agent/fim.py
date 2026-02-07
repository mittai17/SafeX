
import os
import hashlib
import json
import time

class FileIntegrityMonitor:
    def __init__(self, watch_paths=None):
        if watch_paths is None:
            # Default sensitive paths on Linux
            watch_paths = [
                "/etc/passwd",
                "/etc/shadow",
                "/etc/sudoers",
                "/etc/ssh/sshd_config",
                "/etc/crontab",
                "/etc/resolv.conf",
                "/etc/hosts"
            ]
        self.watch_paths = [p for p in watch_paths if os.path.exists(p)]
        self.hashes = self._generate_hashes()
        self.db_file = "fim_hashes.json"
        self.load_baseline()

    def _generate_hashes(self):
        hashes = {}
        for path in self.watch_paths:
            try:
                hashes[path] = self._get_file_hash(path)
            except Exception:
                continue
        return hashes

    def _get_file_hash(self, path):
        sha256_hash = hashlib.sha256()
        with open(path, "rb") as f:
            for byte_block in iter(lambda: f.read(4096), b""):
                sha256_hash.update(byte_block)
        return sha256_hash.hexdigest()

    def load_baseline(self):
        if os.path.exists(self.db_file):
            try:
                with open(self.db_file, "r") as f:
                    self.hashes = json.load(f)
            except Exception:
                pass
        else:
            self.save_baseline()

    def save_baseline(self):
        with open(self.db_file, "w") as f:
            json.dump(self.hashes, f)

    def check_integrity(self):
        changes = []
        for path in self.watch_paths:
            try:
                current_hash = self._get_file_hash(path)
                if path not in self.hashes:
                    changes.append({"path": path, "type": "NEW", "message": f"New file monitored: {path}"})
                    self.hashes[path] = current_hash
                elif self.hashes[path] != current_hash:
                    changes.append({"path": path, "type": "MODIFIED", "message": f"File modified: {path}"})
                    self.hashes[path] = current_hash
            except FileNotFoundError:
                if path in self.hashes:
                    changes.append({"path": path, "type": "DELETED", "message": f"File deleted: {path}"})
                    del self.hashes[path]
            except Exception as e:
                print(f"[FIM] Error checking {path}: {e}")
        
        if changes:
            self.save_baseline()
        return changes
