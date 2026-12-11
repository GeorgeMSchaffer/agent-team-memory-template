# Project Brief: Agent Team Memory Template

## Objective

Provide a reusable, host-neutral toolkit for agentic software delivery with
durable evidence, explicit product decisions, bounded agent roles, risk-scaled
verification, and a portable memory model.

## Users and outcomes

Developers and small teams use coding agents to move from rough requests to
scoped, approved, implemented, independently verified, and reviewable changes
without depending on one agent host or specification format.

## Confirmed scope

- Node.js 22 standard-library tooling.
- Git-backed raw evidence and canonical wiki memory.
- Multiple active workstreams with stable IDs.
- Structured human approvals and SHA-256 artifact fingerprints.
- Bounded Producer, Dev, QA, Reviewer, and specialist roles.
- Structural and readiness validation.
- Non-destructive bootstrap and a complete worked example.

## Explicit exclusions

- No hosted agent scheduler or autonomous merge/deploy service.
- No model or MCP tool allowlist.
- No dependency on OpenSpec, Superpowers, Copilot, or Claude.
- No production storage of personal data, secrets, or customer records.

## Constraints

- Durable artifacts remain portable Markdown and restricted structured records.
- Human decisions remain attributable.
- In-progress structural states are valid but cannot claim readiness.
- The target project keeps its own branch, security, deployment, and release
  policies.

## Evidence

- [Wiki contract](wiki/README.md): three-layer memory conventions.
- `docs/superpowers/specs/2026-12-03-agentic-delivery-toolkit-design.md`:
  approved portable delivery-toolkit design.

## Risk profile

This toolkit change is high-impact and high-uncertainty: it defines shared agent
behavior and durable data contracts. Independent review, QA, specialist review
when relevant, and readiness validation are required.

## Current state

- Workstream: implementation is currently following the approved v1 plan.
- Status: implementing.
- Runtime: Node.js 22 and `node:test`.
- Checks: `npm test`, wiki validation, structural validation, readiness
  validation for the worked example.
- Next action: complete the worked example, CI, and final repository readiness
  validation.
