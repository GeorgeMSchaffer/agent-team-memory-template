# agent-team-memory-template

Reusable Markdown memory and delivery template for agentic development teams.

## Runtime

The executable toolkit uses Node.js 22 or newer and the built-in Node.js test
runner. It has no external runtime dependencies.

## Current commands

```powershell
npm test
node scripts\validate-wiki.mjs --root .
```

## Memory model

- `raw/` stores immutable source evidence.
- `wiki/` stores canonical synthesized knowledge.
- `docs/superpowers/specs/` records the approved product direction.
- `docs/superpowers/plans/` records implementation plans.

The repository is still implementing the complete workflow contracts, workstream
gates, bootstrap support, and toolkit readiness validation described in the
[implementation plan](docs/superpowers/plans/2026-12-03-agentic-delivery-toolkit-implementation.md).

## Agent team

- [Operating contract](AGENTS.md)
- [Producer](agents/producer.md)
- [Dev](agents/dev.md)
- [QA](agents/qa.md)
- [Reviewer](agents/reviewer.md)

Agents share portable Markdown state. The runtime host can be Copilot, Claude,
or another compatible coding agent. The repository does not prescribe an
external model or tool configuration.

## Specification formats

The repository is format-neutral. OpenSpec, Superpowers SDD, and other
specification workflows may own the representation of a spec. The durable
delivery contract remains the approved specification plus its plan, tasks,
workstream state, human approvals, validation evidence, and final memory update.
