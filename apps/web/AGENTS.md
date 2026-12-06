# Web example contributor guide

[`src/main.tsx`](src/main.tsx) mounts [`App`](src/App.tsx) for Vite. Shared screens and scenarios live in [`packages/example-map`](../../packages/example-map/src). Backend maps come from `@one-map/example-map/web`.

**Framework entry exception:** Vite’s browser entry is `src/main.tsx`. Do not add `src/index.ts` as a barrel that re-exports the app; that would fight the Vite entry graph.

Run `bun run check` and `bun run typecheck:apps` from the repository root for routine verification. See the [example commands and launch settings](../../README.md#examples) for development. Follow the [renderer approval rules](../../docs/testing.md#on-a-device-or-in-a-browser) before starting a browser suite.
