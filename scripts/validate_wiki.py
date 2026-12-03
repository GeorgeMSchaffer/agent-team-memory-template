"""Validate the repository shape and references used by the LLM wiki."""

import argparse
import re
import sys
from datetime import date
from pathlib import Path


RAW_ID = re.compile(r"\bRAW-\d{4}\b")
RAW_FILENAME = re.compile(r"^RAW-(\d{4})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$")
KEBAB_FILENAME = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*\.md$")
LOG_ENTRY = re.compile(r"^## \[(\d{4}-\d{2}-\d{2})\] (ingest|query|lint) \| (\S(?:.*\S)?)$")
MARKDOWN_LINK = re.compile(r"!?\[[^\]]*\]\(\s*([^)]+?)\s*\)")
FRONTMATTER_FIELD = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*):[ \t]*(.*)$")
SOURCE_ID = re.compile(r"\b(?:RAW|DEC)-\d{4}\b")

EXPECTED_FRONTMATTER = (
    "id",
    "title",
    "captured_on",
    "original_source",
    "status",
    "superseded_by",
)

REQUIRED_FILES = (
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
)
EXAMPLES_REQUIRED_FILES = ("wiki/index.md", "wiki/log.md", "wiki/overview.md")
SCAFFOLD_WIKI_FILES = {"README.md", "index.md", "log.md", "overview.md"}
APPROVED_LOG_HEADINGS = {"## Sources", "## Format Specification"}


def _relative(path, root):
    return str(path.relative_to(root)).replace("\\", "/")


def _is_template(path, root):
    return "templates" in path.relative_to(root).parts


def _without_comments(text):
    return re.sub(r"<!--.*?-->", "", text, flags=re.DOTALL)


def _without_code(text):
    text = re.sub(r"```.*?(?:```|$)", "", text, flags=re.DOTALL)
    return re.sub(r"`[^`\n]*`", "", text)


def _read(path):
    try:
        return path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as exc:
        return None, str(exc)


def _frontmatter(text):
    if not text.startswith("---\n"):
        return None, "malformed raw frontmatter"
    closing = re.search(r"^---[ \t]*$", text[4:], flags=re.MULTILINE)
    if closing is None:
        return None, "malformed raw frontmatter"
    body = text[4:4 + closing.start()]
    fields = {}
    malformed = False
    for line in body.splitlines():
        if not line.strip():
            continue
        match = FRONTMATTER_FIELD.match(line)
        if match is None or match.group(1) in fields:
            malformed = True
            continue
        key, value = match.groups()
        value = value.strip()
        if len(value) >= 2 and value.startswith('"') and value.endswith('"'):
            value = value[1:-1]
        fields[key] = value
    if malformed:
        return None, "malformed raw frontmatter"
    return fields, None


def _validate_required(root, errors):
    for directory in ("raw", "wiki"):
        if not (root / directory).is_dir():
            errors.append("{}: missing required directory".format(directory))
    required = EXAMPLES_REQUIRED_FILES if root.name == "examples" else REQUIRED_FILES
    for relative in required:
        path = root / relative
        if not path.is_file():
            errors.append("{}: missing required file".format(relative))
    return root.name == "examples"


def _raw_sources(root, errors):
    sources = {}
    raw_dir = root / "raw"
    if not raw_dir.is_dir():
        return sources
    for path in sorted(raw_dir.rglob("*.md"), key=lambda item: _relative(item, root)):
        relative = _relative(path, root)
        if _is_template(path, root) or path.name == "README.md":
            continue
        filename_match = RAW_FILENAME.match(path.name)
        if filename_match is None:
            errors.append("{}: invalid raw filename".format(relative))
            continue
        text, problem = _read(path)
        if problem:
            errors.append("{}: cannot read file ({})".format(relative, problem))
            continue
        fields, frontmatter_problem = _frontmatter(text)
        if frontmatter_problem:
            errors.append("{}: {}".format(relative, frontmatter_problem))
            continue
        missing = [field for field in EXPECTED_FRONTMATTER if field not in fields]
        extra = sorted(set(fields) - set(EXPECTED_FRONTMATTER))
        if missing or extra:
            details = []
            if missing:
                details.append("missing " + ", ".join(missing))
            if extra:
                details.append("unexpected " + ", ".join(extra))
            errors.append("{}: invalid raw frontmatter fields ({})".format(relative, "; ".join(details)))

        identifier = fields.get("id", "")
        if not re.fullmatch(r"RAW-\d{4}", identifier or ""):
            errors.append("{}: invalid raw id".format(relative))
        else:
            filename_id = "RAW-{}".format(filename_match.group(1))
            if identifier != filename_id:
                errors.append("{}: filename {} does not match id {}".format(relative, filename_id, identifier))
        if not fields.get("title", "").strip():
            errors.append("{}: raw title is empty".format(relative))
        try:
            date.fromisoformat(fields.get("captured_on", ""))
        except ValueError:
            errors.append("{}: invalid captured_on".format(relative))
        if not fields.get("original_source", "").strip():
            errors.append("{}: raw original_source is empty".format(relative))
        if identifier in sources:
            errors.append("{}: duplicate raw id {}".format(relative, identifier))
        else:
            sources[identifier] = (path, fields)
    return sources


def _validate_supersession(sources, root, errors):
    for identifier in sorted(sources):
        path, fields = sources[identifier]
        relative = _relative(path, root)
        status = fields.get("status")
        successor = fields.get("superseded_by")
        if status not in ("active", "superseded"):
            errors.append("{}: invalid raw status".format(relative))
        if status == "active" and successor != "null":
            errors.append("{}: active source has superseded_by".format(relative))
        if status == "superseded":
            if not re.fullmatch(r"RAW-\d{4}", successor or ""):
                errors.append("{}: superseded source has invalid successor".format(relative))
            elif successor not in sources:
                errors.append("{}: supersession target {} does not exist".format(relative, successor))
        seen = set()
        current = identifier
        while current in sources:
            if current in seen:
                errors.append("{}: supersession cycle".format(relative))
                break
            seen.add(current)
            next_id = sources[current][1].get("superseded_by")
            if not next_id or next_id == "null":
                break
            if next_id not in sources:
                break
            current = next_id


def _validate_links_and_citations(root, sources, errors):
    markdown = sorted(root.rglob("*.md"), key=lambda item: _relative(item, root))
    for path in markdown:
        if _is_template(path, root):
            continue
        text, problem = _read(path)
        relative = _relative(path, root)
        if problem:
            errors.append("{}: cannot read file ({})".format(relative, problem))
            continue
        content = _without_code(_without_comments(text))
        for match in MARKDOWN_LINK.finditer(content):
            target = match.group(1).strip()
            if target.startswith("<") and target.endswith(">"):
                continue
            if target.startswith(("#", "/", "//")):
                continue
            if re.match(r"^[A-Za-z][A-Za-z0-9+.-]*:", target):
                continue
            target = target.split("#", 1)[0].split("?", 1)[0].strip()
            if " " in target:
                target = target.split(None, 1)[0]
            if not target:
                continue
            resolved = (path.parent / target).resolve()
            try:
                resolved.relative_to(root)
            except ValueError:
                is_broken = True
            else:
                is_broken = not resolved.is_file()
            if is_broken:
                errors.append("{}: broken relative link {}".format(relative, target))
        citation_content = re.sub(r"<[^>]*>", "", content)
        for identifier in sorted(set(RAW_ID.findall(citation_content))):
            if identifier not in sources:
                errors.append("{}: citation {} does not reference a real raw source".format(relative, identifier))


def _validate_sources_sections(root, errors):
    wiki = root / "wiki"
    if not wiki.is_dir():
        return
    for path in sorted(wiki.rglob("*.md"), key=lambda item: _relative(item, root)):
        if _is_template(path, root) or path.name in SCAFFOLD_WIKI_FILES:
            continue
        text, problem = _read(path)
        if problem:
            continue
        lines = _without_code(_without_comments(text)).splitlines()
        source_index = next(
            (index for index, line in enumerate(lines) if line.strip() == "## Sources"),
            None,
        )
        relative = _relative(path, root)
        if source_index is None:
            errors.append("{}: missing ## Sources section".format(relative))
            continue
        section = []
        for line in lines[source_index + 1:]:
            if re.match(r"^#{1,2}\s", line):
                break
            section.append(line)
        if not SOURCE_ID.search(re.sub(r"<[^>]*>", "", "\n".join(section))):
            errors.append("{}: ## Sources has no RAW-#### or DEC-#### citation".format(relative))


def _normalize_title(title):
    return re.sub(r"[^a-z0-9]+", " ", title.casefold()).strip()


def _validate_titles(root, errors):
    titles = {}
    wiki = root / "wiki"
    if not wiki.is_dir():
        return
    for path in sorted(wiki.rglob("*.md"), key=lambda item: _relative(item, root)):
        if _is_template(path, root):
            continue
        relative = _relative(path, root)
        if path.name not in SCAFFOLD_WIKI_FILES and not KEBAB_FILENAME.match(path.name):
            errors.append("{}: wiki filename is not kebab-case".format(relative))
        text, problem = _read(path)
        if problem:
            continue
        title = next(
            (line[2:].strip() for line in _without_comments(text).splitlines()
             if line.startswith("# ") and line[2:].strip()),
            None,
        )
        if not title:
            continue
        normalized = _normalize_title(title)
        if normalized in titles:
            errors.append(
                "{}: duplicate normalized title {!r} (also {})".format(
                    relative, normalized, titles[normalized]
                )
            )
        else:
            titles[normalized] = _relative(path, root)


def _validate_log(root, errors):
    path = root / "wiki" / "log.md"
    if not path.is_file():
        return
    text, problem = _read(path)
    if problem:
        return
    previous = None
    for line in text.splitlines():
        if not line.startswith("## "):
            continue
        if line in APPROVED_LOG_HEADINGS:
            continue
        match = LOG_ENTRY.match(line)
        if not match:
            errors.append("wiki/log.md: malformed log entry {}".format(line))
            continue
        try:
            current = date.fromisoformat(match.group(1))
        except ValueError:
            errors.append("wiki/log.md: malformed log entry {}".format(line))
            continue
        if previous is not None and current < previous:
            errors.append("wiki/log.md: log entries out of order")
        previous = current


def validate_root(root):
    """Return stable, path-ordered validation errors for *root*."""
    root = Path(root).resolve()
    errors = []
    is_examples = _validate_required(root, errors)
    sources = _raw_sources(root, errors)
    if is_examples and not sources:
        errors.append("raw: examples root requires at least one live raw source")
    _validate_supersession(sources, root, errors)
    _validate_links_and_citations(root, sources, errors)
    _validate_sources_sections(root, errors)
    _validate_titles(root, errors)
    _validate_log(root, errors)
    return sorted(set(errors), key=lambda error: (error.split(":", 1)[0], error))


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True)
    args = parser.parse_args(argv)
    errors = validate_root(args.root)
    for error in errors:
        print(error)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
