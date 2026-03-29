# Sonos Now Playing for TRMNL (Private Plugin)

TRMNL private plugin scaffold for Sonos "Now Playing" using Sonos OAuth + Sonos Control API directly.

No third-party relay API is required for v1.

## Project Contents

- [src/sonos-now-playing.ts](/Users/jseiv/Developer/sonos-now-playing-trmnl/src/sonos-now-playing.ts): TypeScript logic (fetching, selection, normalization)
- [src/sonos-now-playing.runtime.mjs](/Users/jseiv/Developer/sonos-now-playing-trmnl/src/sonos-now-playing.runtime.mjs): Node-runnable runtime copy for local simulation/tests
- [trmnl/template.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.liquid): e-ink-friendly markup
- [trmnl/template.alt.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.alt.liquid): framework-style alternative with `layout_mode` prep (`auto|standard|compact`)
- [trmnl/template.half-horizontal.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.half-horizontal.liquid): half-horizontal ready shell
- [trmnl/template.half-vertical.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.half-vertical.liquid): half-vertical ready shell
- [trmnl/template.quadrant.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.quadrant.liquid): quadrant ready shell
- [trmnl/settings.schema.json](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/settings.schema.json): suggested settings schema
- [docs/TRMNL_SETUP.md](/Users/jseiv/Developer/sonos-now-playing-trmnl/docs/TRMNL_SETUP.md): TRMNL-only setup runbook

## Important Constraint

TRMNL polling UI appears to be static request config. That means runtime dynamic chaining (`households -> groups -> find speaker -> playback`) is not guaranteed in a single poll cycle.

Practical v1: setup-time discovery, then pinned `group_id` polling.

## Local Validation

### 1) Run offline tests

```bash
npm run test:offline
```

### 2) Simulate template model from fixtures

```bash
npm run simulate:offline
```

Custom fixture paths:

```bash
node scripts/simulate-trmnl-pinned-group.mjs \
  --playback tests/fixtures/playback.paused.json \
  --metadata tests/fixtures/metadata.sparse.radio.json \
  --idle-mode message \
  --is-grouped true
```

### 3) Live simulation (optional)

```bash
SONOS_ACCESS_TOKEN=... SONOS_GROUP_ID=... npm run simulate:live
```

### 4) Capture live fixture snapshots (optional)

```bash
SONOS_ACCESS_TOKEN=... SONOS_HOUSEHOLD_ID=... SONOS_GROUP_ID=... npm run fixtures:capture
```

This writes JSON under `tests/fixtures/live-capture/` for repeatable offline regression tests.
