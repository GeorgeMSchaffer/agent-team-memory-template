import hashlib
import shutil
import unittest
from pathlib import Path
from uuid import uuid4

from scripts import toolkit_model


class ToolkitModelTests(unittest.TestCase):
    def setUp(self):
        self.root = Path("tests") / ".tmp-toolkit-model" / uuid4().hex
        self.root.mkdir(parents=True, exist_ok=True)

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def write(self, relative: str, content: str) -> Path:
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        return path

    def test_parse_structured_record_reads_scalars_and_lists(self):
        record = toolkit_model.parse_structured_record(
            "---\n"
            "name: toolkit\n"
            "count: 2\n"
            "enabled: true\n"
            "notes: null\n"
            "tags:\n"
            "  - safe\n"
            "  - portable\n"
            "meta:\n"
            "  owner: team\n"
            "  retries: 3\n"
            "---\n",
            "memory.yml",
        )
        self.assertEqual(
            record.data,
            {
                "name": "toolkit",
                "count": 2,
                "enabled": True,
                "notes": None,
                "tags": ["safe", "portable"],
                "meta": {"owner": "team", "retries": 3},
            },
        )

    def test_parse_structured_record_rejects_duplicate_keys(self):
        with self.assertRaises(toolkit_model.ToolkitModelError) as ctx:
            toolkit_model.parse_structured_record(
                "---\nname: one\nname: two\n---\n",
                "dup.yml",
            )
        self.assertEqual(ctx.exception.code, "duplicate-key")

    def test_parse_structured_record_rejects_unsupported_yaml_tags(self):
        with self.assertRaises(toolkit_model.ToolkitModelError) as ctx:
            toolkit_model.parse_structured_record(
                "---\nname: !unsafe value\n---\n",
                "tag.yml",
            )
        self.assertEqual(ctx.exception.code, "unsupported-value")

    def test_parse_structured_record_rejects_missing_header_or_footer(self):
        with self.assertRaises(toolkit_model.ToolkitModelError) as ctx:
            toolkit_model.parse_structured_record("name: bad\n---\n", "bad.yml")
        self.assertEqual(ctx.exception.code, "missing-delimiter")

    def test_load_workstream_requires_stable_id_and_owned_files(self):
        bad = self.write(
            "workstreams/WS-0001/state.yml",
            "---\n"
            "workstream_id: bad\n"
            "owner: producer\n"
            "status: clarifying\n"
            "artifacts:\n"
            "  - workstreams/WS-0002/plan.md\n"
            "evidence:\n"
            "  - raw/RAW-0001-source.md\n"
            "approvals:\n"
            "  - DEC-0001\n"
            "next_action: Confirm scope\n"
            "---\n",
        )
        with self.assertRaises(toolkit_model.ToolkitModelError):
            toolkit_model.load_workstream(bad)

        good = self.write(
            "workstreams/WS-0001/state.yml",
            "---\n"
            "workstream_id: WS-0001\n"
            "owner: producer\n"
            "status: clarifying\n"
            "artifacts:\n"
            "  - workstreams/WS-0001/plan.md\n"
            "evidence:\n"
            "  - raw/RAW-0001-source.md\n"
            "approvals:\n"
            "  - DEC-0001\n"
            "next_action: Confirm scope\n"
            "---\n",
        )
        workstream = toolkit_model.load_workstream(good)
        self.assertEqual(workstream.workstream_id, "WS-0001")
        self.assertEqual(workstream.artifacts, ["workstreams/WS-0001/plan.md"])

    def test_load_approval_requires_attribution_and_artifact_fingerprint(self):
        artifact = self.write("workstreams/WS-0001/design.md", "# Design\n")
        approval = self.write(
            "workstreams/WS-0001/approvals/DEC-0001.yml",
            "---\n"
            "record_id: DEC-0001\n"
            "workstream_id: WS-0001\n"
            "artifact_path: workstreams/WS-0001/design.md\n"
            "artifact_sha256: deadbeef\n"
            "decision: approved\n"
            "approved_by: \n"
            "approved_at: 2026-12-03\n"
            "scope_summary: Accept design\n"
            "evidence:\n"
            "  - raw/RAW-0001-source.md\n"
            "---\n",
        )
        with self.assertRaises(toolkit_model.ToolkitModelError):
            toolkit_model.load_approval(approval)

        correct_hash = hashlib.sha256(artifact.read_bytes()).hexdigest()
        approval.write_text(
            "---\n"
            "record_id: DEC-0001\n"
            "workstream_id: WS-0001\n"
            "artifact_path: workstreams/WS-0001/design.md\n"
            "artifact_sha256: " + correct_hash + "\n"
            "decision: approved\n"
            "approved_by: Casey Reviewer\n"
            "approved_at: 2026-12-03\n"
            "scope_summary: Accept design\n"
            "evidence:\n"
            "  - raw/RAW-0001-source.md\n"
            "---\n",
            encoding="utf-8",
        )
        parsed = toolkit_model.load_approval(approval)
        self.assertEqual(parsed.record_id, "DEC-0001")
        self.assertEqual(parsed.artifact_sha256, correct_hash)

    def test_fingerprint_file_is_stable_and_content_sensitive(self):
        file_path = self.write("workstreams/WS-0001/plan.md", "abc")
        expected = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        self.assertEqual(toolkit_model.fingerprint_file(file_path), expected)
        file_path.write_text("abd", encoding="utf-8")
        self.assertNotEqual(toolkit_model.fingerprint_file(file_path), expected)


if __name__ == "__main__":
    unittest.main()
