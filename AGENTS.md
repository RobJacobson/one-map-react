# Instructions for one-map-react contributors and agents

What to read and when:

- **Before implementation:** the [library boundary](docs/architecture.md) and [testing](docs/testing.md).
- **First-party code, tests, scripts, and examples:** the [shared coding style](https://github.com/RobJacobson/react-style-guide/blob/v0.1.0/coding-style.md).
- **New apps or requested migrations:** the [default architecture](https://github.com/RobJacobson/react-style-guide/blob/v0.1.0/default-architecture.md).
- **Markdown:** the [shared documentation style](https://github.com/RobJacobson/react-style-guide/blob/v0.1.0/documentation-style.md). Put the directory tree in `FILES.md`. Use the [mapping names](#mapping-names) below.

**Renderer runs.** Follow the [renderer approval rules](docs/testing.md#on-a-device-or-in-a-browser), including the same run launched through another script. Routine formatting, documentation, type, unit, mocked adapter/component, library build, and package/selection checks may run during development. Inspect an aggregate command so it does not launch a browser, Metro, or a native build.

On a requested commit, use a one-line Conventional Commit subject, a blank line, and a bullet-point summary of the major changes.

## Mapping names

Use **backend** for the selected implementation and **platform** for web, iOS, or Android. Name a specific SDK when describing renderer behavior.

Use these names: one-map-react, RNMapbox (`@rnmapbox/maps`), MapLibre React Native (`@maplibre/maplibre-react-native`), react-map-gl, Mapbox GL JS, and MapLibre GL JS. Preserve upstream API spelling.

For a nontrivial difference, use a four-column table in this order: RNMapbox, MapLibre React Native, react-map-gl, proposed one-map-react API. The last column states whether the difference is a rename, a data conversion, a behavioral adaptation, a fallback, or an unsupported feature. Link the inspected source or official documentation beside each material claim.

A missing React wrapper component does not prove the renderer lacks the capability.

## Framework filename exceptions

Package public entry files keep kebab-case names that match their export paths: `mapbox-native.tsx`, `maplibre-native.tsx`, `mapbox-web.tsx`, and `maplibre-web.tsx`. The example-map acceptance platform modules keep `acceptance.native.tsx` and `acceptance.web.tsx` for Metro and package export resolution. App entry exceptions live in [apps/web/AGENTS.md](apps/web/AGENTS.md) and [apps/expo/AGENTS.md](apps/expo/AGENTS.md).

React Native host UI lives under `adapters/shared-native` so `adapters/shared` stays free of `react-native` imports. `facade/index` omits `native-map` so type-only package entry declarations do not pull `react-native`. Web tests that need a pure helper from `mapbox-native` or `maplibre-native` import that owning file directly when the folder index would load a native SDK. `packages/example-map/src/scenarios/` has no folder index: each module is an independently lazy-loaded acceptance scene.

## Audit and fix completion

An audit authorizes investigation and a report. Change code only when a fix is requested. Preserve the full intended behavior with the smallest change that does so.

- Map workflows, state transitions, and resource ownership across callers and adapters. Check overlap, stale results, replacement, cancellation, failure, and teardown against the contract.
- Report concrete correctness and contract failures. Do not fill a finding quota.
- Fix the root cause on every affected path and search for the same pattern elsewhere. Add a regression that fails before the fix and passes after, review new failure modes, and run applicable routine checks.
- Before claiming completion, account for every finding and path: fixed and verified (name the checks), implemented but unverified, still open, and outside scope. State any gap between the request and the inspected or tested behavior. Passing checks cover only the behavior they exercise. A check you did not run stays unverified.
