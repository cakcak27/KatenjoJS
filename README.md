# KatenjoJS — Milestone 1 (Native Window)

Target: **Node.js 26+** dan **Tcl/Tk 9.0+**.
Binary dicari berurutan: `KATENJO_WISH` → `wish9.0` → `wish9` → `wish`; versi < 9.0 ditolak dengan pesan jelas.
- Debian/Ubuntu (rilis baru) & Fedora 42+: paket `tk9.0` / `tk`
- macOS: `brew install tcl-tk` (formula terbaru = 9.x)
- Windows: Magicsplat Tcl/Tk 9 / BAWT
- Uji sementara di Tk 8.6: `KATENJO_MIN_TK=8.6 npm test` atau `createApp({ minTkVersion: '8.6' })`

```bash
npm run example        # Hello KatenjoJS
npm test               # Linux headless: xvfb-run -a npm test
```

## Protokol IPC (dikunci sejak M1)
| Arah | Format |
|---|---|
| JS → Tcl | `C <id> <b64 script>` |
| Tcl → JS | `R <id> ok\|err <b64>` / `E <b64 name> <b64 data>` / `READY` |

Payload base64(UTF-8): newline & unicode aman. Semua nilai dari JS wajib lewat `tcl()` / `` tclScript`...` ``.
