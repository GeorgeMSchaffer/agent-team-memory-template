# Incomplete Toolkit Example

This independent fictional example stops while clarifying a settings request.
The [intake](workstreams/WS-0001/intake.md) names the unresolved default and the
next action. There is no design or implementation approval.

```powershell
node scripts\validate-toolkit.mjs --root examples\incomplete --scope example --mode structural
node scripts\validate-toolkit.mjs --root examples\incomplete --scope example --mode readiness --target implementing
```

Run from the toolkit root. The first command passes; the second must fail.
