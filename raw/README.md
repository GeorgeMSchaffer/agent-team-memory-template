# Raw Source Layer (`raw/`)

The `raw/` directory is the immutable archive of all source documents captured for the LLM Wiki. It serves as the foundational, auditable ground-truth layer from which all canonical wiki pages are synthesized.

## Inputs Supported (v1)

The wiki supports the following input formats in v1:
1. **Markdown and Plain Text (`.md`, `.txt`)**: Meeting notes, RFCs, design docs, transcripts, discussion exports, and specifications captured directly as text.
2. **Local Binary Assets (PDFs, Images)**: Architecture diagrams, whitepapers, presentations, or screenshots stored in `raw/assets/` and referenced by a companion source Markdown file in `raw/`.
3. **Web Pages and URLs**: Captured into local Markdown snapshots before ingestion (external live URLs are not persistent dependencies).

## File Naming and RAW-#### Identifiers

Every raw source file in this directory must strictly follow this naming convention:

```
RAW-####-<kebab-case-descriptor>.md
```

- **ID Prefix**: `RAW-` followed by a zero-padded, four-digit sequential integer (e.g., `RAW-0001`, `RAW-0002`, `RAW-0010`).
- **Sequential & Monotonic**: IDs increment sequentially and are never reused or reordered.
- **Descriptor**: Short lowercase kebab-case slug describing the source content.
- Example: `RAW-0001-observability-baseline.md`.

## Frontmatter Schema

Every raw source document must start with YAML frontmatter containing exactly these six fields:

```yaml
---
id: RAW-0001
title: "Observability Baseline Architecture"
captured_on: 2026-12-02
original_source: "https://internal.wiki.example.com/observability"
status: active
superseded_by: null
---
```

### Field Definitions

| Field | Type | Description |
|---|---|---|
| `id` | String | Canonical raw identifier matching `RAW-####`. |
| `title` | String | Concise, human-readable title of the captured material. |
| `captured_on` | String | ISO-8601 date (`YYYY-MM-DD`) when the source was captured. |
| `original_source` | String | Provenance descriptor: URL, file path, meeting name, or author. |
| `status` | String | Lifecycle state: `active` or `superseded`. |
| `superseded_by` | String \| null | When `status` is `superseded`, the `RAW-####` ID of the replacing document; `null` otherwise. |

## Source Immutability Contract

1. **Content and Provenance Immutability**: Once a raw source file is ingested into the wiki, its source content, body text, captured provenance (`id`, `title`, `captured_on`, `original_source`), and filename never change. Never overwrite an existing raw source or alter its content in place to reflect updated system knowledge.
2. **Supersession Metadata Exception**: After ingestion, the only permitted in-place modification to an existing raw source file is updating the required lifecycle metadata fields (`status` and `superseded_by`) in its YAML frontmatter when it is superseded by a newer source. Source content and provenance remain strictly untouched. Any substantive correction, update, or replacement of knowledge must be captured as a new `RAW-####` source file.
3. **Pre-Ingestion Transfer Mistake Exception**: In-place edits to source content are permitted **only** before the document has been ingested into the wiki, and solely to repair mechanical transfer mistakes (e.g., character encoding glitch, copy-paste truncation).
4. **No Overwrites**: Never overwrite or delete an existing raw source file.

## Versioned Correction Workflow

When facts, specifications, or architectures described in an existing raw source change, follow this versioned correction procedure:

1. **Capture New Source**: Create a new raw source file with the next sequential ID (e.g., `RAW-0002-observability-v2.md`).
2. **Set Active Frontmatter**: Set `status: active` and `superseded_by: null` in the new file. Reference the prior source in the text if relevant.
3. **Mark Prior Source Superseded (Metadata Exception)**: In the original file (`RAW-0001`), update only the frontmatter lifecycle fields:
   ```yaml
   status: superseded
   superseded_by: RAW-0002
   ```
   Do not modify the source content, captured date, provenance, or title.
4. **Update Wiki Synthesis**: Ingest the new source into the `wiki/` layer, updating canonical pages to reflect the new state, citing both sources where historical continuity matters, and logging the operation in [`wiki/log.md`](../wiki/log.md).

## Sensitive Data Exclusion

Never commit the following data to `raw/`:
- Secrets, credentials, API tokens, passwords, private keys, or certificates.
- Personally Identifiable Information (PII) or personal contact details.
- Production customer data or sensitive business records.

## Templates and Assets

- Template for new raw sources: [Source Template](templates/source.md)
- Storage for binary assets: `raw/assets/`
- Compiling into the wiki: see [Wiki Contract](../wiki/README.md) and [Wiki Index](../wiki/index.md)
