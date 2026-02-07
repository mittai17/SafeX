
import os
import yara
import psutil

class AntivirusEngine:
    def __init__(self):
        self.rules_file = "agent/signatures.yar"
        self.rules = None
        self._compile_rules()

    def _compile_rules(self):
        """Compiles YARA rules if file exists."""
        if not os.path.exists(self.rules_file):
            # Create default rules if missing
            self._create_default_signatures()
        
        try:
            self.rules = yara.compile(filepath=self.rules_file)
            print("[AV] Signatures compiled successfully.")
        except Exception as e:
            print(f"[AV] Error compiling signatures: {e}")

    def _create_default_signatures(self):
        """Writes a basic .yar file."""
        default_yar = """
rule EICAR_Test_File {
    meta:
        description = "EICAR Test String"
        severity = "Critical"
    strings:
        $s1 = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
    condition:
        $s1
}

rule Webshell_Generic {
    meta:
        description = "Generic Webshell Keywords"
        severity = "High"
    strings:
        $php1 = "eval(base64_decode(" nocase
        $php2 = "shell_exec(" nocase
        $py1 = "os.system(" nocase
        $py2 = "subprocess.Popen(" nocase
    condition:
        any of them
}
"""
        with open(self.rules_file, "w") as f:
            f.write(default_yar)

    def scan_file(self, filepath):
        """Scans a single file against loaded rules."""
        if not self.rules:
            return []
        try:
            matches = self.rules.match(filepath)
            results = []
            for m in matches:
                results.append({
                    "rule": m.rule,
                    "severity": m.meta.get("severity", "Medium"),
                    "description": m.meta.get("description", "No description")
                })
            return results
        except yara.Error:
            return []
        except Exception:
            return []

    def scan_directory(self, path):
        """Recursively scan a directory."""
        detections = []
        for root, _, files in os.walk(path):
            for f in files:
                full_path = os.path.join(root, f)
                hits = self.scan_file(full_path)
                if hits:
                    detections.append({
                        "file": full_path,
                        "signatures": hits
                    })
        return detections
