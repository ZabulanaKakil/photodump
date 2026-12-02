# Technical requirements

## Stack

- Google Apps Script, runtime V8. The web app executes as the deployer (`USER_DEPLOYING`) and is open to anyone (`ANYONE_ANONYMOUS`).
- Plain HTML, CSS, and JavaScript. No React. No npm packages in the page.
- Node 18+ built-ins for build, test, and the local preview server. No production dependencies.
- `@google/clasp` is the deploy CLI, run with `npx`. It is not part of the page.
- Time zone in the Apps Script manifest: `Asia/Dhaka`. Filenames still use the phone's clock, not the server clock.
- QR drawing uses the MIT-licensed Kazuhiko Arase generator vendored at `src/vendor/qrcode.js`. It is copied into the page by the build. It is not installed from npm.

## Commands

```
node --test
node build.mjs
node dev-server.mjs
npx @google/clasp login
npx @google/clasp create --title "Photo drop" --rootDir gas --type webapp
npx @google/clasp push
npx @google/clasp deploy --description "Photo drop"
```

Local preview: `node dev-server.mjs`, then open `http://127.0.0.1:4173`. The preview uses the same handlers as Apps Script, with an in-memory stand-in for Drive, and writes copies into `dev-uploads/`.

The public page is GitHub Pages, `https://zabulanakakil.github.io/photodump/`. `node build.mjs` writes that page to `index.html` at the repo root, and GitHub Pages serves the `main` branch root. Sends from that page post to the Apps Script web app, which writes the Drive folder. The Apps Script address still opens the same page for anyone who has it.

## Project structure

```
docs/                 Specs. These win over the code.
src/shared.js         Naming, limits, and handlers. No Drive calls.
src/server.js         Apps Script entry points and the Drive store.
src/client.js         The page.
src/styles.css
src/index.html
src/vendor/qrcode.js
test/                 Node tests for shared.js
build.mjs             Writes gas/ for clasp
dev-server.mjs        Local page and API
gas/                  Generated. Clasp pushes this directory.
```

Edit `src/`, then run `node build.mjs`. Do not hand-edit `gas/`.

## Code style

Functions are `function` declarations so Apps Script and the browser share one file. Names are verbs for actions (`handleUpload`) and nouns for values (`fileBase`). Server handlers return `{ ok: true, ... }` or `{ ok: false, code, message }`. They do not throw for guest mistakes. Drive failures are caught at the entry point and returned as `code: "DRIVE"`.

```javascript
function fileBase(displayName, hhmm, serial) {
  return sanitizeName(displayName) + "_" + hhmm + "_" + serial;
}
```

## How a send works

1. The browser decodes the photo. If it cannot, the guest sees the unsupported-file message and nothing is uploaded.
2. The browser draws it to a canvas, longest side 1600px, and exports JPEG at quality 0.8.
3. The browser posts one photo at a time: guest id, name, serial, `HHMM`, and the JPEG as base64.
4. The handler checks the name, the UUID, the serial, the time, the JPEG magic bytes, the 2 MB cap, and the 10-file cap.
5. The handler writes the file into folder `1mNIlLCpXCSOqkrjbkXynRSZN1Uvf6as3` and stores the guest contract in the Drive description.
6. The browser saves the returned file id and a 320px thumbnail in IndexedDB. The full JPEG is dropped from memory after a successful send.

Replace creates the new file first and trashes the old one only after the create succeeds. If the trash fails, the new file is trashed too, so the set does not gain a spare file.

## Boundaries

Always:

- Follow the six docs. Update the doc in the same change as the behaviour it describes.
- Validate on the server. The 10-photo cap and the guest-id check are server rules, not only browser rules.
- Keep the Drive folder id and any clasp credentials out of the client JavaScript.
- Run `node --test` and `node build.mjs` before treating a slice as done.

Ask first:

- A new library, a new colour or font, a schema change, or a second hosting target.
- Turning on an event PIN or an admin screen.

Never:

- Commit `.clasprc.json`, OAuth secrets, or the `dev-uploads/` photos.
- Let one guest trash or rename a file whose description guest id does not match.
- Put the original photo bytes in IndexedDB after a successful send.

## Testing

`node --test` covers naming, collisions, the 10-photo cap, replace, rename, trash, and a mismatched guest id, using an in-memory store.

The browser pass uses the local preview at 375px and at a desktop width: the welcome card, empty send, a real JPEG through the picker, preview, remove, reload, and delete. Drive itself is confirmed when the Apps Script deployment is logged in as the organiser.

## Deploy note

Clasp has to be logged in as `officialtanvirnahian@gmail.com` once. The manifest sets execute-as-me and anyone-anonymous. Guests never see a Google consent screen. A public GitHub Pages site is not the uploader, because it would have to hold the Drive credential.
