# Build order

Database, then the owner deployment, then the upload API, then the browser memory, then the UI. Tick a step only when its check passes.

- [x] Specs: `docs/PRD.md`, `docs/AppFlow.md`, `docs/UI_Spec.md`, `docs/TRD.md`, `docs/Schema.md`, this file.
- [x] Drive contract: folder `1mNIlLCpXCSOqkrjbkXynRSZN1Uvf6as3` and the description JSON in `docs/Schema.md`, used by `src/server.js`.
- [x] Owner deploy: Version 3, deployed by `officialtanvirnahian@gmail.com`, loads Photo drop for anyone at `https://script.google.com/macros/s/AKfycbzYxa6iJP0WKROKeDfc5uObNhK3Sii3TWyucIeJzHd7oZ4bS6ttHOHjhn3S4q6oFrOB/exec`.
- [x] Upload API: create, replace, rename, trash, 10-file cap, guest-id check. `node --test` passes. The local preview writes `Name_HHMM_serial.jpg`. The same handler writes to Drive after the owner deploy.
- [x] Local cache: IndexedDB round-trip on the same browser, including reload, replace, rename, and delete.
- [x] Mobile UI: 375px-first column, camera, gallery, preview, X, change arrow, sticky send, errors, table-card QR.
- [x] Browser check: 375px and a desktop width against the local preview. A named JPEG was created, reloaded, renamed, and deleted. The live folder is confirmed once the Apps Script deployment exists.

## Out of scope

Accounts, a second device, an event PIN, an admin gallery, a native app, a second desktop layout.
