# Schema

There is no database and no user table. Three stores hold the product.

## Drive folder

- Folder id: `1mNIlLCpXCSOqkrjbkXynRSZN1Uvf6as3`
- Account: `officialtanvirnahian@gmail.com`
- The id is a constant in `src/server.js`. The browser does not receive it.
- One folder for this event. Files sit in that folder, not in per-guest subfolders, so the organiser can download one directory.

## File

Each photo is a Drive file.

- Name: `Name_HHMM_serial.jpg` or, on a clash, `Name_HHMM_serial_xx.jpg`. `xx` is two characters from `abcdefghijkmnopqrstuvwxyz23456789`.
- MIME type: `image/jpeg`.
- Bytes: the prepared JPEG, at most 2,000,000 decoded bytes. The handler rejects a file whose first bytes are not `FF D8`.
- Description, JSON, this contract and nothing else:

```json
{
  "v": 1,
  "guestId": "550e8400-e29b-41d4-a716-446655440000",
  "serial": "01",
  "displayName": "Tanvir",
  "hhmm": "1221",
  "uploadedAt": "2026-12-01T06:21:00.000Z"
}
```

- `guestId` is a UUID version 4 created in the browser. Trash, replace, and rename run only when the caller's guest id equals this field.
- `displayName` is the sanitized name: letters and digits only, spaces removed, 1 to 24 characters.
- `serial` is `01` through `10`.
- `hhmm` is the phone's four-digit local time, matching the filename.
- `uploadedAt` is the server clock, ISO-8601. It is not used in the filename.

A guest may hold at most 10 files whose descriptions carry that guest id and which are not trashed. Replace does not increase the count.

## Browser memory

IndexedDB database `photodrop`, version 1, object store `session`, key `current`.

```json
{
  "guestId": "550e8400-e29b-41d4-a716-446655440000",
  "displayName": "Tanvir",
  "files": [
    {
      "serial": "01",
      "fileId": "drive-file-id",
      "filename": "Tanvir_1221_01.jpg",
      "hhmm": "1221",
      "thumb": "data:image/jpeg;base64,..."
    }
  ]
}
```

`thumb` is a JPEG data URL no wider than 320px. The store is written after a successful send, rename, replace, or delete. Unsent photo bytes stay in page memory only.

If IndexedDB is unavailable, the page still sends, and it tells the guest that this phone will not remember the set.

## Welcome memory

`localStorage` key `photodrop-welcome`. This is the only place that records whether the welcome card has been confirmed. IndexedDB still holds the guest set.

```json
{
  "done": true,
  "displayName": "Tanvir"
}
```

- `done` is true after Let's start accepts a name. The card stays closed on later visits. Clearing site data removes the key, so the card shows again.
- `displayName` is the name as typed, trimmed, at most 24 characters. The Name field on Collect starts with this value when IndexedDB has no name yet. The sanitized name in IndexedDB is still the one written onto files.
- The card confirm also writes that sanitized name into the IndexedDB session when this browser has no saved files yet, so a reload before the first send keeps the name.

## Auth

Guests have no account. The only identity is the guest id in this browser plus the matching Drive description. The Apps Script project runs as the organiser. That deployment identity is the only Google login in the system.
