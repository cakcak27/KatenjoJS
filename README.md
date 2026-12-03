# KatenjoJS

Lightweight desktop GUI framework for **Node.js 26+** built on **Tcl/Tk 9**. Written in TypeScript.

```bash
npm install @katenjojs/core    # Tk 9 for your OS/CPU is installed automatically
```

```ts
import { createApp } from '@katenjojs/core';
const app = await createApp({ title: 'Hello KatenjoJS', width: 480, height: 320 });
app.on('close', () => app.quit());
```

## How Tk 9 is bundled

Same pattern as esbuild / sharp: prebuilt binaries are split into per-platform packages listed in
`optionalDependencies`. npm only installs the one whose `os`/`cpu` match the machine.

| Package | Binary |
|---|---|
| `@katenjojs/tk-win32-x64` | `tk/bin/wish90.exe` |
| `@katenjojs/tk-linux-x64` / `-arm64` | `tk/bin/wish9.0` (rpath `$ORIGIN/../lib`) |
| `@katenjojs/tk-darwin-x64` / `-arm64` | `tk/bin/wish9.0` (Aqua, `@executable_path` dylibs) |

Resolution order at runtime: `createApp({ wish })` → `KATENJO_WISH` → bundled package → known install
locations (Windows: Magicsplat `%LOCALAPPDATA%\Apps\Tcl90`, `%ProgramFiles%\Tcl90`) → `wish9.0` / `wish90` / `wish` on PATH. Versions below 9.0 are rejected with a clear message.
Set `KATENJO_NO_SYSTEM_TK=1` to forbid falling back to a system Tk.

Linux note: the bundled Tk links to system X11/Xft/fontconfig, which every desktop distro has.

## Development

npm workspaces monorepo:

```
packages/core/     @katenjojs/core: the published library (src/, test/)
examples/          @katenjojs/examples: private, imports "@katenjojs/core" like a real user would
npm/tk-<os>-<cpu>/ @katenjojs/tk-*: prebuilt Tk platform packages, generated + filled by CI
scripts/           platform package generator, Tk build script
```

`npm/tk-*` are intentionally **not** workspaces: npm refuses to install workspaces whose
`os`/`cpu` do not match the machine (`EBADPLATFORM`).

```bash
npm install                      # links packages/core into node_modules/@katenjojs/core
npm run typecheck                # all workspaces
npm run example                  # examples/hello.ts, runs TypeScript directly (Node 26 type stripping)
npm test                         # Linux headless: xvfb-run -a npm test
KATENJO_MIN_TK=8.6 npm test      # temporarily allow a local Tk 8.6
npm run build                    # emits packages/core/dist (.js + .d.ts) for publishing
```

Inside the repo, `import '@katenjojs/core'` resolves to `packages/core/src/index.ts` through the
`katenjojs-source` export condition (`node --conditions=katenjojs-source`, `customConditions` in
`tsconfig.base.json`), so no build is needed. Published consumers get `dist/`.

Until the platform packages are published, point to a local Tk 9:
- Windows: install Magicsplat Tcl/Tk 9, then
  `export KATENJO_WISH="/c/Program Files/Tcl90/bin/wish90.exe"` (Git Bash)
- macOS: `brew install tcl-tk`  ·  Linux: build or install Tk 9 (`wish9.0`)

## Releasing (builds Tk 9 for 5 platforms in CI)

1. `npm version <x.y.z> -w @katenjojs/core` then `npm run gen:platforms`
   (syncs platform package versions + `optionalDependencies` from `packages/core/package.json`)
2. Commit, `git tag v<x.y.z>`, `git push --follow-tags` → `.github/workflows/build-tk.yml` builds
   Tcl/Tk from source on each runner (`scripts/build-tk.sh`), then publishes the platform packages
   and `@katenjojs/core`.
3. Requires the `NPM_TOKEN` secret and the `@katenjojs` npm scope.

## IPC protocol

| Direction | Format |
|---|---|
| JS → Tcl | `C <id> <b64 script>` |
| Tcl → JS | `R <id> ok\|err <b64>` / `E <b64 name> <b64 data>` / `READY <tk-version>` |

Payload is base64(UTF-8). All JS values must go through `tcl()` / `` tclScript`...` ``.

## License

KatenjoJS is [MIT](LICENSE) licensed. The prebuilt platform packages redistribute Tcl/Tk 9 (BSD-style
Tcl/Tk License) and a few small runtime libraries; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Each platform package ships the full license texts in its `licenses/` directory.

Shipping an app built with KatenjoJS? Read [OPEN_SOURCE_POLICY.md](OPEN_SOURCE_POLICY.md): include
`THIRD_PARTY_NOTICES.md` and `licenses/` with your distribution. No source code disclosure or fee is
required.
