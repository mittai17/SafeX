import os
import json
import requests
from typing import Dict, Any, List

def _ollama_base() -> str:
    return os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")

def _ollama_model(default_model: str = "phi3:3.8b") -> str:
    """
    Returns the configured model name. 
    Defaults to 'phi3:mini' (3.8B params) which is highly optimized for cpu/low-end gpu 
    and fast inference while maintaining good reasoning capabilities.
    Other good options: 'llama3.2:1b', 'gemma:2b', 'qwen:0.5b'.
    """
    return os.getenv("OLLAMA_MODEL", default_model)

def call_ollama(messages: List[Dict[str, str]], timeout_s: float = 8) -> str:
    payload = {
        "model": _ollama_model(),
        "messages": messages,
        "stream": False,
        "options": {
            "temperature": 0.2,
            "num_ctx": 2048
        }
    }
    resp = requests.post(f"{_ollama_base()}/api/chat", json=payload, timeout=timeout_s)
    if resp.status_code != 200:
        raise RuntimeError(f"Ollama error: {resp.status_code}")
    data = resp.json()
    return data.get("message", {}).get("content", "")

def build_live_prompt(context: Dict[str, Any]) -> List[Dict[str, str]]:
    system = (
        "You are a real-time cybersecurity monitoring assistant.\n"
        "Rules:\n"
        "- You operate in live mode.\n"
        "- You analyze streaming events.\n"
        "- You do not speculate or accuse.\n"
        "- You do not confirm attacks.\n"
        "- You provide short, actionable insights.\n"
        "- You never modify data or take actions.\n"
        "Return STRICT JSON ONLY with keys: summary, why, next_steps, confidence.\n"
        "Confidence must be one of: Low, Medium, High."
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": json.dumps(context, indent=2)}
    ]

def parse_live_output(content: str) -> Dict[str, Any]:
    try:
        parsed = json.loads(content)
        return {
            "summary": parsed.get("summary", ""),
            "why": parsed.get("why", ""),
            "next_steps": parsed.get("next_steps", []),
            "confidence": parsed.get("confidence", "Low")
        }
    except Exception:
        return {
            "summary": content.strip()[:400],
            "why": "",
            "next_steps": [],
            "confidence": "Low"
        }

def build_vuln_prompt(context: Dict[str, Any]) -> List[Dict[str, str]]:
    system = (
        "You are a local vulnerability triage assistant.\n"
        "Rules:\n"
        "- Use only the provided data.\n"
        "- Do not confirm attacks; assess risk only.\n"
        "- Produce short, actionable outcomes.\n"
        "Return STRICT JSON ONLY with keys: severity (Low/Medium/High/Critical), "
        "summary, rationale, recommended_actions (array of strings), confidence (Low/Medium/High)."
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": json.dumps(context, indent=2)}
    ]

def parse_vuln_output(content: str) -> Dict[str, Any]:
    try:
        parsed = json.loads(content)
        return {
            "severity": parsed.get("severity", "Low"),
            "summary": parsed.get("summary", ""),
            "rationale": parsed.get("rationale", ""),
            "recommended_actions": parsed.get("recommended_actions", []),
            "confidence": parsed.get("confidence", "Low")
        }
    except Exception:
        return {
            "severity": "Low",
            "summary": content.strip()[:400],
            "rationale": "",
            "recommended_actions": [],
            "confidence": "Low"
        }

def build_config_audit_prompt(filename: str, content: str) -> List[Dict[str, str]]:
    system = (
        "You are a Linux security auditor.\n"
        "Analyze the provided configuration file for security weaknesses.\n"
        "Focus on:\n"
        "- Insecure defaults\n"
        "- Deprecated settings\n"
        "- Missing hardening options\n"
        "Return STRICT JSON ONLY with keys: score (0-100), issues (list of objects with line_number, severity, description), summary."
    )
    user_content = f"File: {filename}\nContent:\n{content}"
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user_content}
    ]

def parse_config_audit_output(content: str) -> Dict[str, Any]:
    try:
        parsed = json.loads(content)
        return {
            "score": parsed.get("score", 100),
            "issues": parsed.get("issues", []),
            "summary": parsed.get("summary", "No analysis provided.")
        }
    except Exception:
        return {
            "score": 0,
            "issues": [],
            "summary": "Failed to parse AI response."
        }

def build_threat_prompt(context: Dict[str, Any]) -> List[Dict[str, str]]:
    system = (
        "You are a real-time behavioral threat analysis engine.\n"
        "Analyze the provided process or system event for malicious intent.\n"
        "Look for:\n"
        "- Shell code injection\n"
        "- Obfuscated commands (base64, etc)\n"
        "- Reverse shells (nc, bash -i)\n"
        "- Suspicious downloaders (curl|sh, wget|sh)\n"
        "Return STRICT JSON ONLY with keys: is_malicious (bool), severity (Low/Medium/High/Critical), "
        "classification (e.g. Reverse Shell, Downloader), reasoning, suggested_action (Kill/Block/Monitor)."
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": json.dumps(context, indent=2)}
    ]

def parse_threat_output(content: str) -> Dict[str, Any]:
    try:
        parsed = json.loads(content)
        return {
            "is_malicious": parsed.get("is_malicious", False),
            "severity": parsed.get("severity", "Low"),
            "classification": parsed.get("classification", "Unknown"),
            "reasoning": parsed.get("reasoning", ""),
            "suggested_action": parsed.get("suggested_action", "Monitor")
        }
    except Exception:
        # Fallback if JSON parsing fails - assume safe but log error
        return {
            "is_malicious": False,
            "severity": "Low",
            "classification": "Parse Error",
            "reasoning": "Output format invalid",
            "suggested_action": "Monitor"
        }
def build_log_anomaly_prompt(logs: List[str]) -> List[Dict[str, str]]:
    system = (
        "You are a security log analyst.\n"
        "Look for unusual patterns in the following logs:\n"
        "- Brute force attempts\n"
        "- Unusual sudo usage\n"
        "- Unexpected service restarts\n"
        "- Port scanning indicators\n"
        "Return STRICT JSON ONLY with keys: alerts (list of objects with type, severity, message, confidence), summary."
    )
    user_content = f"Logs:\n" + "\n".join(logs)
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user_content}
    ]

def parse_log_anomaly_output(content: str) -> Dict[str, Any]:
    try:
        parsed = json.loads(content)
        return {
            "alerts": parsed.get("alerts", []),
            "summary": parsed.get("summary", "Analysis complete.")
        }
    except Exception:
        return {
            "alerts": [],
            "summary": "Failed to parse log analysis."
        }
