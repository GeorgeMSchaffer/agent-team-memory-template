# [INC-YYYYMMDD] Incident Title

<!--
Instructions for incident reviews:
1. Destination: wiki/incidents/<kebab-case-name>.md
2. Citations: Cite raw incident logs, postmortem notes, or monitoring captures (RAW-####).
3. Sensitive data exclusion: Do not include sensitive customer data, credentials, or PII.
-->

## Metadata
- **Date**: YYYY-MM-DD
- **Severity**: Low | Medium | High | Critical
- **Affected Components**: `../components/<component-slug>.md` (template placeholder)
- **Duration**: Incident start time to resolution time

## Summary
High-level summary of what happened, user impact, and final resolution.

## Impact
- Customer and user experience impact.
- Operational impact (error rates, latency spikes, service degradation).

## Timeline
- `HH:MM UTC`: Anomaly detected.
- `HH:MM UTC`: Triage and investigation initiated.
- `HH:MM UTC`: Mitigation applied.
- `HH:MM UTC`: Recovery confirmed.

## Root Cause
Detailed analysis of the underlying causes, triggers, and contributing factors.

## Resolution & Recovery
Steps taken to mitigate the immediate issue and restore healthy service state.

## Action Items & Lessons Learned
- [ ] Preventative action item 1.
- [ ] Preventative action item 2.

## Sources
<!-- Template placeholder: replace with actual source citations upon incident review creation -->
- `RAW-####` (template placeholder): Raw incident capture, postmortem document, or monitoring logs.

---
Navigation: [Wiki Index](../index.md) | [Wiki Overview](../overview.md)
