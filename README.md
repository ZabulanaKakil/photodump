# Photo drop

Guests scan a table card, send up to 10 photos, and the files land in the organiser's Google Drive as `Name_HHMM_serial.jpg`. The same phone can change or remove that set later.

Specs live in `docs/`. Edit `src/`, then build the Apps Script project:

```
node --test
node build.mjs
node dev-server.mjs
```

The preview runs at http://127.0.0.1:4173. The public page is https://zabulanakakil.github.io/photodump/. Deploy the Drive side with `npx @google/clasp login`, then `npx @google/clasp push` and `npx @google/clasp deploy`.
