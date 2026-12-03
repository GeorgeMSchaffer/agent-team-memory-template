# Wiki Operations Log

This file is an append-only, machine-parseable log recording all operations executed on the wiki (`DEC-0001`).

## Format Specification

Entries are appended in chronological order. Each entry heading adheres to the pattern:

`## [YYYY-MM-DD] <operation> | <title>`

Where:
- `YYYY-MM-DD`: ISO-8601 date of execution.
- `<operation>`: Exactly one of `ingest`, `query`, or `lint`.
- `<title>`: Brief descriptive title of the operation.

Followed by concise operational notes, affected files, sources ingested, or validation results.

---

## [2026-12-02] lint | Initialize repository and page contract
- Verified baseline structure for `raw/` and `wiki/` layers (`DEC-0001`).
- Confirmed template contracts and relative link integrity across all initial files (`DEC-0001`).

---

## Sources

- `DEC-0001`: Approved design for append-only machine-parseable wiki operations log specification.
