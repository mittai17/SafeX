
from __future__ import annotations

import fnmatch
import logging
from pathlib import Path
from typing import Any, Dict, Iterable, List

import yaml

logger = logging.getLogger(__name__)


def _normalize_docs(docs: Iterable[Any]) -> List[Dict[str, Any]]:
    rules: List[Dict[str, Any]] = []
    for doc in docs:
        if not doc:
            continue
        if isinstance(doc, list):
            for item in doc:
                if isinstance(item, dict):
                    rules.append(item)
        elif isinstance(doc, dict):
            rules.append(doc)
    return rules


def _stringify(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, list):
        return " ".join(str(v) for v in value)
    return str(value)


def _match_pattern(value: str, pattern: Any) -> bool:
    if value == "":
        return False
    pattern_str = str(pattern)
    return fnmatch.fnmatchcase(value.lower(), pattern_str.lower())


def _match_selection(selection: Any, event: Dict[str, Any]) -> bool:
    if not isinstance(selection, dict):
        return False
    for field, expected in selection.items():
        if field not in event:
            return False
        value = _stringify(event.get(field))
        if isinstance(expected, list):
            if not any(_match_pattern(value, pat) for pat in expected):
                return False
        else:
            if not _match_pattern(value, expected):
                return False
    return True


def _evaluate_condition(condition: str, selections: Dict[str, Any], event: Dict[str, Any]) -> bool:
    cond = condition.strip()
    if cond == "selection" and "selection" in selections:
        return _match_selection(selections["selection"], event)
    if cond.startswith("1 of "):
        prefix = cond.replace("1 of ", "").strip()
        if prefix.endswith("*"):
            prefix = prefix[:-1]
        keys = [k for k in selections.keys() if k.startswith(prefix)]
        return any(_match_selection(selections[k], event) for k in keys)
    if " and " in cond:
        parts = [p.strip() for p in cond.split(" and ")]
        return all(_match_selection(selections.get(p), event) for p in parts)
    if " or " in cond:
        parts = [p.strip() for p in cond.split(" or ")]
        return any(_match_selection(selections.get(p), event) for p in parts)
    if cond in selections:
        return _match_selection(selections.get(cond), event)
    return False


class SigmaEngine:
    def __init__(self, rules_dir: str | Path | None = None):
        base_dir = Path(__file__).resolve().parents[2]
        self.rules_dir = Path(rules_dir) if rules_dir else base_dir / "rules"
        self.rules: List[Dict[str, Any]] = []
        self.load_rules()

    def load_rules(self) -> None:
        """Loads all YAML rules from the rules directory."""
        self.rules = []
        if not self.rules_dir.exists():
            logger.warning("Sigma rules directory not found: %s", self.rules_dir)
            return

        for pattern in ("*.yml", "*.yaml"):
            for path in self.rules_dir.rglob(pattern):
                try:
                    with path.open("r", encoding="utf-8") as handle:
                        docs = yaml.safe_load_all(handle)
                        self.rules.extend(_normalize_docs(docs))
                except Exception as exc:
                    logger.warning("Failed to load sigma rule %s: %s", path.name, exc)

        if self.rules:
            logger.info("Loaded %d Sigma rules into engine.", len(self.rules))

    def has_rules(self) -> bool:
        return bool(self.rules)

    def check_event(self, event: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        Checks a single event dictionary against loaded rules.
        Event must be flat or structured as expected by the rule.
        """
        results: List[Dict[str, Any]] = []
        for rule in self.rules:
            detection = rule.get("detection") or {}
            condition = detection.get("condition")
            if not condition:
                continue
            selections = {k: v for k, v in detection.items() if k != "condition"}
            if _evaluate_condition(str(condition), selections, event):
                results.append(
                    {
                        "title": rule.get("title") or rule.get("name") or "Sigma Rule Match",
                        "id": rule.get("id"),
                        "description": rule.get("description") or "",
                        "level": rule.get("level") or "",
                        "tags": rule.get("tags") or [],
                    }
                )
        return results


# Singleton instance
sigma_engine = SigmaEngine()
