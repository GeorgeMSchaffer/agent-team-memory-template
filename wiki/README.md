# LLM Wiki Synthesis Layer (`wiki/`)

The `wiki/` directory contains the synthesized, canonical, interlinked knowledge base compiled from raw source inputs (`DEC-0001`). It is maintained collaboratively by autonomous LLM agents and human software engineers.

## Core Architecture Principles

1. **Three-Layer Model**:
   - `raw/`: Immutable ground-truth input archive.
   - `wiki/`: Canonical synthesized knowledge graph with verified source citations.
   - `AGENTS.md`: Operational instructions and agent contracts.
2. **One Canonical Page per Concept**:
   - Every discrete domain concept, component, or architectural decision has exactly one authoritative page.
   - Always extend or refine an existing page rather than creating duplicate or overlapping pages.
3. **Mandatory Source Citations**:
   - Every factual claim, invariant, or architectural statement must cite a raw source identifier (`RAW-####`) or an explicit decision reference (`DEC-####`).
   - Every wiki page must conclude with a `## Sources` section enumerating all cited sources.
4. **Preserve Contradictions and Uncertainty**:
   - When raw sources conflict or facts remain uncertain, never invent a resolution or smooth over discrepancies.
   - Document both perspectives explicitly and file an open question in `wiki/open-questions/`.
5. **Portable Markdown (No Obsidian Lock-in)**:
   - Use standard CommonMark / GitHub-Flavored Markdown.
   - All links must be standard relative Markdown links (e.g., `[Wiki Index](index.md)`).
   - Do not rely on Obsidian-specific wikilinks (`[[page]]`) without standard Markdown link syntax.
6. **Strict Naming & Path Conventions**:
   - All filenames must use lowercase kebab-case (e.g., `service-level-objectives.md`).
   - All internal links must be relative paths with `.md` extensions.
7. **Sensitive Data Exclusion**:
   - Prohibit all secrets, credentials, API keys, personal data (PII), and customer production data.

## Directory Structure

```
wiki/
├── README.md               # This contract document
├── index.md                # Global topic index and navigation hub
├── overview.md             # High-level architecture and system landscape
├── log.md                  # Append-only parseable operations log
├── concepts/               # Canonical domain and architectural concepts
├── components/             # Subsystems, services, and modules
├── decisions/              # Architectural Decision Records (ADRs)
├── incidents/              # Postmortems and incident reviews
├── open-questions/         # Unresolved questions, conflicts, and gaps
└── templates/              # Standardized page templates and schemas
```

## Wiki Operations

Autonomous agents and engineers interact with the wiki through three primary operations:

### 1. Ingest
- Read new or updated sources from [`raw/`](../raw/README.md).
- Determine whether each concept/component is new or extends an existing canonical page.
- Update or create canonical pages, adding explicit citations to the `RAW-####` source IDs.
- Update [`wiki/index.md`](index.md) to register new pages.
- Append a parseable entry to [`wiki/log.md`](log.md) recording the ingest operation.

### 2. Query
- Traverse [`wiki/overview.md`](overview.md) and [`wiki/index.md`](index.md) to locate canonical knowledge.
- Read canonical pages, inspecting their `## Sources` to trace claims back to `raw/`.
- Synthesize durable answers. If a query yields reusable insights, record them in the wiki and log in [`wiki/log.md`](log.md).

### 3. Lint
- Check link integrity: confirm every relative Markdown link resolves to an existing file.
- Verify citations: confirm all cited `RAW-####` and `DEC-####` identifiers exist.
- Verify supersession: check that superseded raw sources point to valid successors.
- Check duplicate concepts: ensure no duplicate normalized page titles exist.
- Validate log ordering: ensure [`wiki/log.md`](log.md) entries follow the required heading format and are strictly chronological.

## Log Entry Contract

All operations recorded in [`wiki/log.md`](log.md) must follow this exact heading structure:

```
## [YYYY-MM-DD] ingest|query|lint | title
```

- `YYYY-MM-DD`: ISO-8601 date.
- `ingest|query|lint`: Exactly one of the three supported operation keywords.
- `title`: Concise summary of the operation.

## Page Templates

All wiki pages should follow the structure defined in their respective templates:
- [Concept Template](templates/concept.md) — For domain and architectural concepts.
- [Component Template](templates/component.md) — For services, modules, and subsystems.
- [Decision Template](templates/decision.md) — For Architectural Decision Records.
- [Incident Template](templates/incident.md) — For postmortems and failure analyses.
- [Open Question Template](templates/open-question.md) — For unresolved questions and source contradictions.

## Navigation Links

- [Wiki Index](index.md)
- [System Overview](overview.md)
- [Operations Log](log.md)
- [Raw Sources Archive](../raw/README.md)

## Sources

- `DEC-0001`: Approved design for standalone LLM wiki repository architecture, three-layer model, and operational contracts.
