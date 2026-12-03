import contextlib
import io
import tempfile
import unittest
from pathlib import Path

from scripts import validate_wiki


class ValidateWikiTests(unittest.TestCase):
    def write(self, root, relative, content):
        path = root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")

    def valid_root(self):
        root = Path(tempfile.mkdtemp())
        for relative in (
            "raw/README.md",
            "raw/templates/source.md",
            "wiki/README.md",
            "wiki/index.md",
            "wiki/log.md",
            "wiki/overview.md",
            "wiki/templates/component.md",
            "wiki/templates/concept.md",
            "wiki/templates/decision.md",
            "wiki/templates/incident.md",
            "wiki/templates/open-question.md",
        ):
            self.write(root, relative, "# " + relative + "\n")
        self.write(
            root,
            "raw/RAW-0001-source.md",
            "---\n"
            "id: RAW-0001\n"
            "title: Source\n"
            "captured_on: 2026-01-01\n"
            "original_source: notes\n"
            "status: active\n"
            "superseded_by: null\n"
            "---\n"
            "# Source\n",
        )
        self.write(
            root,
            "wiki/page.md",
            "# A Page\n\nA fact from RAW-0001. See [overview](overview.md).\n\n"
            "## Sources\n- RAW-0001\n",
        )
        self.write(
            root,
            "wiki/log.md",
            "# Log\n\n## [2026-01-01] lint | Initial check\n\n## Sources\n- DEC-0001\n",
        )
        return root

    def test_valid_main_root_has_no_errors(self):
        root = self.valid_root()
        self.assertEqual(validate_wiki.validate_root(root), [])

    def test_reports_missing_links_and_unknown_raw_citations_in_path_order(self):
        root = self.valid_root()
        self.write(
            root,
            "wiki/z-page.md",
            "# Z Page\n\nRAW-9999\n[missing](does-not-exist.md)\n\n## Sources\n- RAW-9999\n",
        )
        self.write(
            root,
            "wiki/a-page.md",
            "# A Page\n\nRAW-8888\n[missing](also-missing.md)\n\n## Sources\n- RAW-8888\n",
        )
        errors = validate_wiki.validate_root(root)
        self.assertEqual(
            [Path(error.split(":", 1)[0]).name for error in errors[:4]],
            ["a-page.md", "a-page.md", "z-page.md", "z-page.md"],
        )
        self.assertTrue(any("RAW-8888" in error for error in errors))
        self.assertTrue(any("also-missing.md" in error for error in errors))

    def test_ignores_template_placeholders_and_angle_bracket_examples(self):
        root = self.valid_root()
        self.write(
            root,
            "wiki/templates/example.md",
            "# [RAW-9999] Example\n\n<RAW-8888> <DEC-7777> [link](<target.md>)\n",
        )
        self.write(
            root,
            "wiki/example.md",
            "# Live Example\n\nUse `<RAW-7777>` and `<DEC-7777>` as placeholders.\n\n"
            "## Sources\n- DEC-0001\n",
        )
        self.assertEqual(validate_wiki.validate_root(root), [])

    def test_checks_supersession_chains_duplicates_and_log_order(self):
        root = self.valid_root()
        self.write(
            root,
            "raw/RAW-0001-source.md",
            "---\n"
            "id: RAW-0001\n"
            "title: Source\n"
            "captured_on: 2026-01-01\n"
            "original_source: notes\n"
            "status: superseded\n"
            "superseded_by: RAW-0002\n"
            "---\n",
        )
        self.write(
            root,
            "raw/RAW-0002-new.md",
            "---\n"
            "id: RAW-0002\n"
            "title: New\n"
            "captured_on: 2026-01-02\n"
            "original_source: notes\n"
            "status: superseded\n"
            "superseded_by: RAW-0001\n"
            "---\n",
        )
        self.write(root, "wiki/duplicate.md", "# A Page\n\n## Sources\n- DEC-0001\n")
        self.write(
            root,
            "wiki/log.md",
            "# Log\n\n## [2026-02-01] lint | Later\n"
            "## [2026-01-01] lint | Earlier\n"
            "## [not-a-date] lint | Broken\n",
        )
        errors = validate_wiki.validate_root(root)
        self.assertTrue(any("supersession cycle" in error for error in errors))
        self.assertTrue(any("duplicate normalized title" in error for error in errors))
        self.assertTrue(any("out of order" in error for error in errors))
        self.assertTrue(any("malformed log entry" in error for error in errors))

    def test_examples_root_does_not_require_main_template_files(self):
        root = Path(tempfile.mkdtemp()) / "examples"
        for relative in ("raw/README.md", "wiki/index.md", "wiki/log.md", "wiki/overview.md"):
            self.write(root, relative, "# {}\n".format(relative))
        self.write(root, "wiki/log.md", "# Log\n\n## [2026-01-01] lint | Example\n")
        self.write(root, "example.md", "# Example\n\n## Sources\n- DEC-0001\n")
        source = self.valid_root() / "raw/RAW-0001-source.md"
        self.write(root, "raw/RAW-0001-source.md", source.read_text(encoding="utf-8"))
        self.assertEqual(validate_wiki.validate_root(root), [])

    def test_cli_returns_zero_for_valid_root_and_one_for_invalid_root(self):
        root = self.valid_root()
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(validate_wiki.main(["--root", str(root)]), 0)
        self.write(root, "wiki/broken.md", "# Broken\n[nope](missing.md)\n")
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(validate_wiki.main(["--root", str(root)]), 1)
        self.assertIn("missing.md", output.getvalue())

    def test_examples_root_requires_core_files_and_one_live_raw_source(self):
        root = Path(tempfile.mkdtemp()) / "examples"
        for relative in ("raw/README.md", "wiki/index.md", "wiki/log.md", "wiki/overview.md"):
            self.write(root, relative, "# {}\n".format(relative))
        self.write(root, "wiki/log.md", "# Log\n\n## [2026-01-01] lint | Example\n")
        self.assertIn(
            "raw: examples root requires at least one live raw source",
            validate_wiki.validate_root(root),
        )
        self.write(root, "wiki/templates/not-required.md", "# Template\n")
        self.write(root, "raw/RAW-0001-source.md", self.valid_root().joinpath(
            "raw/RAW-0001-source.md"
        ).read_text(encoding="utf-8"))
        self.assertEqual(validate_wiki.validate_root(root), [])

    def test_examples_root_reports_missing_core_files(self):
        root = Path(tempfile.mkdtemp()) / "examples"
        self.write(root, "raw/RAW-0001-source.md", self.valid_root().joinpath(
            "raw/RAW-0001-source.md"
        ).read_text(encoding="utf-8"))
        errors = validate_wiki.validate_root(root)
        self.assertIn("wiki/index.md: missing required file", errors)
        self.assertIn("wiki/log.md: missing required file", errors)
        self.assertIn("wiki/overview.md: missing required file", errors)

    def test_relative_image_links_and_live_citations_are_validated(self):
        root = self.valid_root()
        self.write(root, "wiki/image.png", "not really an image")
        self.write(
            root,
            "wiki/links.md",
            "# Links\n\n[ok](index.md) ![image](image.png) "
            "[web](https://example.test) [placeholder](<target.md>)\n"
            "![missing](missing.png)\n\n## Sources\n- DEC-0001\n",
        )
        errors = validate_wiki.validate_root(root)
        self.assertIn("wiki/links.md: broken relative link missing.png", errors)
        self.write(root, "README.md", "RAW-9999\n`RAW-8888`\n<RAW-7777>\n")
        errors = validate_wiki.validate_root(root)
        self.assertTrue(any("README.md: citation RAW-9999" in error for error in errors))
        self.assertFalse(any("RAW-8888" in error for error in errors))
        self.assertFalse(any("RAW-7777" in error for error in errors))

    def test_generated_pages_require_sources_with_raw_or_decision_citation(self):
        root = self.valid_root()
        self.write(root, "wiki/no-sources.md", "# No Sources\n")
        self.write(root, "wiki/empty-sources.md", "# Empty Sources\n\n## Sources\n")
        self.write(root, "wiki/decision-source.md", "# Decision Source\n\n## Sources\n- DEC-0001\n")
        errors = validate_wiki.validate_root(root)
        self.assertIn("wiki/no-sources.md: missing ## Sources section", errors)
        self.assertIn(
            "wiki/empty-sources.md: ## Sources has no RAW-#### or DEC-#### citation",
            errors,
        )
        self.assertFalse(any("decision-source.md" in error for error in errors))

    def test_raw_frontmatter_filename_id_and_supersession_contracts(self):
        root = self.valid_root()
        self.write(
            root,
            "raw/RAW-0002-Bad_Name.md",
            self.valid_root().joinpath("raw/RAW-0001-source.md").read_text(encoding="utf-8"),
        )
        self.write(
            root,
            "raw/RAW-0003-other.md",
            "---\n"
            "id: RAW-0004\n"
            "title: Source\n"
            "captured_on: not-a-date\n"
            "original_source: notes\n"
            "status: active\n"
            "superseded_by: RAW-0002\n"
            "extra: value\n"
            "---\n",
        )
        errors = validate_wiki.validate_root(root)
        self.assertIn("raw/RAW-0002-Bad_Name.md: invalid raw filename", errors)
        self.assertTrue(any("filename RAW-0003 does not match id RAW-0004" in error for error in errors))
        self.assertTrue(any("invalid raw frontmatter fields" in error for error in errors))
        self.assertTrue(any("invalid captured_on" in error for error in errors))
        self.assertTrue(any("active source has superseded_by" in error for error in errors))

        root = self.valid_root()
        source = self.valid_root().joinpath("raw/RAW-0001-source.md").read_text(encoding="utf-8")
        self.write(root, "raw/RAW-0001-source.md", source.replace(
            "status: active\nsuperseded_by: null",
            "status: superseded\nsuperseded_by: RAW-0002",
        ))
        self.assertTrue(any(
            "supersession target RAW-0002 does not exist" in error
            for error in validate_wiki.validate_root(root)
        ))

    def test_duplicate_titles_kebab_names_and_strict_log_headings(self):
        root = self.valid_root()
        self.write(root, "wiki/first-page.md", "# Same Title\n\n## Sources\n- DEC-0001\n")
        self.write(root, "wiki/second-page.md", "# Same Title\n\n## Sources\n- DEC-0001\n")
        self.write(root, "wiki/Bad_Page.md", "# Bad Filename\n\n## Sources\n- DEC-0001\n")
        self.write(
            root,
            "wiki/log.md",
            "# Log\n"
            "## [2026-02-01] lint | Later\n"
            "## [2026-01-01] lint | Earlier\n"
            "## [2026-02-30] lint | Invalid date\n"
            "## [2026-01-01] invalid | Bad kind\n"
            "## Other heading\n"
            "## Sources\n"
            "## Format Specification\n",
        )
        errors = validate_wiki.validate_root(root)
        self.assertTrue(any("duplicate normalized title" in error for error in errors))
        self.assertIn("wiki/Bad_Page.md: wiki filename is not kebab-case", errors)
        self.assertTrue(any("log entries out of order" in error for error in errors))
        self.assertTrue(any("malformed log entry" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
