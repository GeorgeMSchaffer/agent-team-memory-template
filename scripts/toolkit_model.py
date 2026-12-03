"""Restricted structured record parser and domain models."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any


_KEY = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*):(?:[ ](.*))?$")
_WS_ID = re.compile(r"^WS-\d{4}$")
_DEC_ID = re.compile(r"^DEC-\d{4}$")
_SHA256 = re.compile(r"^[0-9a-f]{64}$")


@dataclass(frozen=True)
class ToolkitModelError(Exception):
    code: str
    source: str
    message: str

    def __str__(self) -> str:
        return f"{self.code}: {self.source}: {self.message}"


@dataclass(frozen=True)
class StructuredRecord:
    source: str
    data: dict[str, Any]


@dataclass(frozen=True)
class Workstream:
    source: str
    workstream_id: str
    owner: str
    status: str
    artifacts: list[str]
    evidence: list[str]
    approvals: list[str]
    next_action: str


@dataclass(frozen=True)
class Approval:
    source: str
    record_id: str
    workstream_id: str
    artifact_path: str
    artifact_sha256: str
    decision: str
    approved_by: str
    approved_at: str
    scope_summary: str
    evidence: list[str]


def _fail(code: str, source: str, message: str) -> None:
    raise ToolkitModelError(code=code, source=source, message=message)


def _parse_scalar(raw: str, source: str) -> Any:
    value = raw.strip()
    if value in ("|", ">") or value.startswith(("|", ">")):
        _fail("unsupported-value", source, "multiline scalars are unsupported")
    if value.startswith(("!", "&", "*")) or "<<" in value:
        _fail("unsupported-value", source, "tags, anchors, and aliases are unsupported")
    if value == "null":
        return None
    if value == "true":
        return True
    if value == "false":
        return False
    if re.fullmatch(r"-?\d+", value):
        return int(value)
    return value


def parse_structured_record(text: str, source: str) -> StructuredRecord:
    if not text.startswith("---\n"):
        _fail("missing-delimiter", source, "record must start with ---")
    lines = text.splitlines()
    if len(lines) < 2:
        _fail("missing-delimiter", source, "record missing closing ---")
    if lines[-1] != "---":
        _fail("missing-delimiter", source, "record must end with ---")
    body = lines[1:-1]
    data: dict[str, Any] = {}
    index = 0
    while index < len(body):
        line = body[index]
        index += 1
        if not line.strip():
            continue
        if line.startswith(" "):
            _fail("unsupported-value", source, f"malformed indentation near: {line}")
        match = _KEY.match(line)
        if match is None:
            _fail("unsupported-value", source, f"invalid field syntax: {line}")
        key, inline = match.groups()
        if key in data:
            _fail("duplicate-key", source, f"duplicate key: {key}")
        if inline is not None and inline != "":
            data[key] = _parse_scalar(inline, source)
            continue

        children: list[str] = []
        while index < len(body) and body[index].startswith("  "):
            children.append(body[index])
            index += 1
        if not children:
            data[key] = ""
            continue
        if any(child.startswith("    ") for child in children):
            _fail("unsupported-value", source, "nested indentation deeper than one level")

        if all(child.startswith("  - ") for child in children):
            values = [_parse_scalar(child[4:], source) for child in children]
            if any(not isinstance(item, str) for item in values):
                _fail("unsupported-value", source, "lists only support string values")
            data[key] = values
            continue

        if any(child.startswith("  - ") for child in children):
            _fail("unsupported-value", source, "cannot mix list and mapping entries")

        mapped: dict[str, Any] = {}
        for child in children:
            mapped_match = _KEY.match(child[2:])
            if mapped_match is None:
                _fail("unsupported-value", source, f"invalid mapping line: {child}")
            child_key, child_value = mapped_match.groups()
            if child_key in mapped:
                _fail("duplicate-key", source, f"duplicate key: {key}.{child_key}")
            if child_value in (None, ""):
                _fail("unsupported-value", source, "nested collections are unsupported")
            mapped[child_key] = _parse_scalar(child_value, source)
        data[key] = mapped
    return StructuredRecord(source=source, data=data)


def _expect_keys(data: dict[str, Any], allowed: set[str], source: str) -> None:
    unknown = sorted(set(data) - allowed)
    if unknown:
        _fail("unknown-field", source, f"unknown fields: {', '.join(unknown)}")
    missing = sorted(allowed - set(data))
    if missing:
        _fail("missing-field", source, f"missing fields: {', '.join(missing)}")


def _expect_non_empty_string(data: dict[str, Any], key: str, source: str) -> str:
    value = data.get(key)
    if not isinstance(value, str) or not value.strip():
        _fail("invalid-field", source, f"{key} must be a non-empty string")
    return value.strip()


def _expect_string_list(data: dict[str, Any], key: str, source: str) -> list[str]:
    value = data.get(key)
    if not isinstance(value, list) or any(not isinstance(item, str) or not item for item in value):
        _fail("invalid-field", source, f"{key} must be a list of non-empty strings")
    return value


def load_workstream(path: Path) -> Workstream:
    source = str(path)
    record = parse_structured_record(path.read_text(encoding="utf-8"), source)
    fields = {
        "workstream_id",
        "owner",
        "status",
        "artifacts",
        "evidence",
        "approvals",
        "next_action",
    }
    _expect_keys(record.data, fields, source)
    workstream_id = _expect_non_empty_string(record.data, "workstream_id", source)
    if _WS_ID.fullmatch(workstream_id) is None:
        _fail("invalid-field", source, "workstream_id must match WS-####")
    artifacts = _expect_string_list(record.data, "artifacts", source)
    for artifact in artifacts:
        if not artifact.startswith(f"workstreams/{workstream_id}/"):
            _fail("invalid-field", source, f"artifact not owned by {workstream_id}: {artifact}")
    return Workstream(
        source=source,
        workstream_id=workstream_id,
        owner=_expect_non_empty_string(record.data, "owner", source),
        status=_expect_non_empty_string(record.data, "status", source),
        artifacts=artifacts,
        evidence=_expect_string_list(record.data, "evidence", source),
        approvals=_expect_string_list(record.data, "approvals", source),
        next_action=_expect_non_empty_string(record.data, "next_action", source),
    )


def _project_root_for(path: Path) -> Path:
    current = path.resolve()
    for candidate in [current.parent] + list(current.parents):
        if (candidate / "workstreams").exists():
            return candidate
    return path.parent


def fingerprint_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_approval(path: Path) -> Approval:
    source = str(path)
    record = parse_structured_record(path.read_text(encoding="utf-8"), source)
    required = {
        "record_id",
        "workstream_id",
        "artifact_path",
        "artifact_sha256",
        "decision",
        "approved_by",
        "approved_at",
        "scope_summary",
        "evidence",
    }
    _expect_keys(record.data, required, source)
    record_id = _expect_non_empty_string(record.data, "record_id", source)
    if _DEC_ID.fullmatch(record_id) is None:
        _fail("invalid-field", source, "record_id must match DEC-####")
    workstream_id = _expect_non_empty_string(record.data, "workstream_id", source)
    if _WS_ID.fullmatch(workstream_id) is None:
        _fail("invalid-field", source, "workstream_id must match WS-####")
    artifact_path = _expect_non_empty_string(record.data, "artifact_path", source)
    artifact_sha256 = _expect_non_empty_string(record.data, "artifact_sha256", source)
    if _SHA256.fullmatch(artifact_sha256) is None:
        _fail("invalid-field", source, "artifact_sha256 must be lowercase SHA-256")
    decision = _expect_non_empty_string(record.data, "decision", source)
    if decision not in ("approved", "rejected"):
        _fail("invalid-field", source, "decision must be approved or rejected")
    approved_by = _expect_non_empty_string(record.data, "approved_by", source)
    artifact_file = (_project_root_for(path) / artifact_path).resolve()
    if not artifact_file.is_file():
        _fail("missing-artifact", source, f"artifact does not exist: {artifact_path}")
    if fingerprint_file(artifact_file) != artifact_sha256:
        _fail("invalid-field", source, "artifact_sha256 does not match artifact content")
    return Approval(
        source=source,
        record_id=record_id,
        workstream_id=workstream_id,
        artifact_path=artifact_path,
        artifact_sha256=artifact_sha256,
        decision=decision,
        approved_by=approved_by,
        approved_at=_expect_non_empty_string(record.data, "approved_at", source),
        scope_summary=_expect_non_empty_string(record.data, "scope_summary", source),
        evidence=_expect_string_list(record.data, "evidence", source),
    )
