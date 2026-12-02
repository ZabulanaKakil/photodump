# Build order

Database, then the owner deployment, then the upload API, then the browser memory, then the UI. Tick a step only when its check passes.

- [x] Specs: `docs/PRD.md`, `docs/AppFlow.md`, `docs/UI_Spec.md`, `docs/TRD.md`, `docs/Schema.md`, this file.
- [x] Drive contract: folder `1mNIlLCpXCSOqkrjbkXynRSZN1Uvf6as3` and the description JSON in `docs/Schema.md`, used by `src/server.js`.
- [x] Owner deploy: The public page is `https://zabulanakakil.github.io/photodump/`. Sends from that page go to the Apps Script web app, version 6, run as `officialtanvirnahian@gmail.com`.
- [x] Upload API: create, replace, rename, trash, 10-file cap, guest-id check. `node --test` passes. The local preview writes `Name_HHMM_serial.jpg`. The same handler writes to Drive after the owner deploy.
- [x] Local cache: IndexedDB round-trip on the same browser, including reload, replace, rename, and delete.
- [x] Mobile UI: 375px-first column, camera, gallery, preview, X, change arrow, sticky send, errors, table-card QR.
- [x] Browser check: 375px and a desktop width against the local preview. A named JPEG was created, reloaded, renamed, and deleted. The live folder is confirmed once the Apps Script deployment exists.
- [x] Welcome card: first visit only, name required, Escape does not dismiss it, Save changes is the bold dock button that writes the current set.
- [x] Save changes button: matte black, bold white type. Sent stays the blue accent button.
- [x] Event notice: a short top popup when the Drive counts change. The counts and Get this feature stay on the rail.
- [x] Event rail: frosted circles fixed over the full-width column, with count badges on the circles.

## Out of scope

Accounts, a second device, an event PIN, an admin gallery, a native app, a second desktop layout.
