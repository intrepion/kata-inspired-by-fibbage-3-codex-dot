# Authored application coverage

Use Node 24 or newer and the isolated tools lock:

```sh
npm ci --prefix tools/coverage --ignore-scripts --no-audit
node tools/coverage/run.mjs
```

An optional output filename writes detailed counters (must not already exist).
This report includes all five authored JavaScript and TypeScript runtime files:
the room controller, solo controller, game rules, prompts and local server.
The HTTP test uses an ephemeral IPv4 loopback port. The controller tests exercise
the original entry modules with synthetic DOM and transport inputs; this does
not replace the browser suite or confirm rendering in a browser. The coverage
runner leaves the existing workflows, build, deploy, and thresholds unchanged.
