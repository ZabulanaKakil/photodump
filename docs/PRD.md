# Photo drop

## Objective

Guests at an event scan a QR code on the table, give a name, and send up to 10 photos from the phone camera or gallery. The files land in the organiser's Google Drive. The same phone and browser can change or remove that set later. Guests do not create accounts and do not sign in to Google.

Success looks like this:

- A guest opens the page from the QR, enters a name, adds between 1 and 10 photos, and sees a preview of each one before sending.
- Each saved file is a JPEG named `Name_HHMM_serial.jpg`, for example `Tanvir_1221_01.jpg`. The time is the phone's local time when that photo is sent. The serial is `01` through `10`, using the lowest free slot.
- Replacing a photo keeps its serial and takes the new time. Changing the name renames every file still in the set and keeps each file's time and serial. Removing a photo frees its slot.
- After a successful send, this browser remembers the set. Reloading the page shows it again. Another phone cannot change it.
- The organiser finds the files in the Drive folder `1mNIlLCpXCSOqkrjbkXynRSZN1Uvf6as3`.

## Users

- Guest: anyone who scans the code. No login.
- Organiser: the owner of `officialtanvirnahian@gmail.com`, who looks at the Drive folder. There is no admin screen.

## Product facts

- Source repo: https://github.com/ZabulanaKakil/photodump
- Drive folder: https://drive.google.com/drive/folders/1mNIlLCpXCSOqkrjbkXynRSZN1Uvf6as3
- The live page is a Google Apps Script web app executed as the organiser and open to anyone with the link.
- The page asks the browser for the camera or the photo library only when the guest taps Take photo or Choose from gallery.

## Scope

In:

- Name, camera, gallery, preview, send, replace, remove, rename, and delete-selected on the same device.
- A first-visit welcome card. It explains the rules, asks for the name once, and stays dismissed on this browser.
- A printable table card with a QR code of the live page.
- A side rail, in the same pattern as the portfolio rail: a vertical stack of glass circles on the right with the Drive guest count, the Drive photo count, and Get this feature. On a phone it stays on the right, and the column keeps a gutter so it does not cover the empty state.
- A compact event toast at the top of Collect with the same counts and Get this feature. It appears when those counts first load or change, then collapses.
- A progress modal while photos are sending or being removed.
- Phone-first layout that still works on a laptop file picker.

Out:

- Accounts, passwords, and editing from a second phone.
- An event PIN.
- An admin gallery. The organiser uses Drive.
- A native app, an install prompt, or a second desktop layout.
- Keeping original full-size photos on the phone after a successful send.
- Video, or any file that is not a photo the browser can turn into a JPEG.

## Known limits

- Clearing this browser's site data starts a new set and shows the welcome card again. The old files stay in Drive and can no longer be edited from the page.
- Anyone with the link can upload. Each browser is capped at 10 photos. The server accepts prepared JPEGs only, each at most 2 MB.
- Two guests with the same name in the same minute would share a filename. Drive keeps both. The second file gets a short extra, such as `Tanvir_1221_01_k4.jpg`.
- A photo the browser cannot decode, including some HEIC files, is refused with "This file is not supported by our system."
- Free Gmail storage is 15 GB. Photos are reduced on the phone (longest side 1600px, JPEG) before upload.
