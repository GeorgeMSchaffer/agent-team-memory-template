# agent-team-memory-template

Reusable Markdown memory and delivery template for agentic development teams.

## Resume active work

Read [HANDOFF.md](HANDOFF.md) before continuing the current implementation.
It records the current branch state, verified commands, exclusions, two
remaining review blockers, and the exact next action.

## Runtime

The executable toolkit uses Node.js 22 or newer and the built-in Node.js test
runner. It has no external runtime dependencies.

## Commands

```powershell
npm test
npm run validate:wiki
npm run validate:toolkit
npm run validate:example:structural
npm run validate:example:readiness
```

`validate:toolkit` checks structure in the current repository and permits valid
in-progress workstreams. Use readiness mode explicitly before implementation or
integration:

```powershell
node scripts\validate-toolkit.mjs --root . --mode readiness --target implementing --workstream WS-0001
node scripts\validate-toolkit.mjs --root . --mode readiness --target integrating --workstream WS-0001
```

The target is required and checks that transition's prerequisites as well as
earlier gates. Omitting `--workstream` checks every live workstream and fails
on an empty selection. A blocked workstream cannot pass readiness.

## Adopt the toolkit

1. Create or choose the target repository.
2. Preview the files that will be created:
   ```powershell
   npm run bootstrap -- --destination C:\path\to\target --dry-run
   ```
3. Copy the toolkit without overwriting existing files:
   ```powershell
   npm run bootstrap -- --destination C:\path\to\target
   ```
4. Fill in the generic `PROJECT_BRIEF.md` and capture the request in `raw/`
   using `raw/templates/source.md`.
5. Copy `templates/workstream.md` into `workstreams/WS-0001/state.yml`, create
   `intake.md`, point the state at the real raw file, and record the exact next
   action and risk rationale. Leave approvals, triggers, blockers, and revision
   empty until needed.
6. In the target repository, run structural validation while clarifying:
   ```powershell
   node scripts\validate-toolkit.mjs --root . --mode structural
   ```
7. Run the readiness commands above at their respective gates.

Bootstrap preserves existing files, including `.gitattributes`; if the target
already has one, merge the LF rules yourself before fingerprinting artifacts.
Do not run bootstrap in a directory whose ancestors can be replaced by an
untrusted process. The portable Node filesystem API cannot lock the directory
hierarchy; exclusive creation does prevent overwriting a concurrent file.

The [end-to-end example](examples/end-to-end/README.md) shows a captured request,
open question, approved decision, implementation handoff, independent review,
QA, and canonical memory update.
The [incomplete example](examples/incomplete/README.md) passes structural
validation but cannot pass implementation readiness.

## Memory model

- `raw/` stores immutable source evidence.
- `wiki/` stores canonical synthesized knowledge.
- `docs/superpowers/specs/` records the approved product direction.
- `docs/superpowers/plans/` records implementation plans.

The v1 toolkit is defined by the approved design and implementation plan stored
in `docs/superpowers/specs/` and `docs/superpowers/plans/`.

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
