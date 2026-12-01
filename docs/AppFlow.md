# App flow

One page. The table card is the same page with `#table`. There is no account step.

## Collect

The guest lands on Collect.

1. They read the name label and enter the name that should appear on the files.
2. They tap Take photo (one shot, camera) or Choose from gallery (several photos, up to the slots left).
3. Each chosen photo appears in the contact-sheet grid immediately, with the caption "Preparing" until this phone has made the JPEG. The caption then shows the name it will get, such as `Tanvir_1221_01.jpg`. A file this phone cannot read is removed and the unsupported-file message shows.
4. On a photo they can:
   - Open a large preview.
   - Change it with the arrow button (pick a replacement). The serial stays.
   - Remove it with the X. A photo that is already in Drive is removed there too.
5. They tap Send photos. If a photo is still being prepared, the tap is kept and the send starts as soon as preparation finishes. A modal shows a progress bar, "Sending photos", and how many of the set are done. Removing a photo, or Delete selected, uses the same modal with "Removing photo" or "Removing photos". When every photo is saved, the button reads Sent and the page shows Sent.
6. After a send, the captions show the real Drive names. This browser stores the guest id, the name, the file ids, the serials, and a small thumbnail.

Changing the name after a send does not rename Drive files until they tap Send changes.

After at least one photo is in Drive, each saved photo has a Select checkbox. Delete selected removes the checked files from Drive and from this phone.

## Event rail

A rail sits on the right, in the same pattern as the portfolio rail: a circle with a count underneath. It shows how many guests have a photo in Drive, and how many photos are in Drive. Both numbers come from the folder, not from this phone. Under them, Get this feature opens the GitHub project. On a narrow phone the rail lies in a row above the send bar.

## Table card

`#table`, or the Table card link, shows a sheet the organiser can print. The QR encodes the web app URL with no hash. Guests who open the QR land on Collect.

## Success paths

- Name plus one to ten photos, then Send: each file appears in Drive and the grid shows the saved name.
- Reload: the saved set comes back from this browser.
- Change, then Send changes: that slot's file is replaced, serial unchanged, time updated.
- X, or Delete selected: those files leave the Drive folder and the slot can be used again.
- Rename, then Send changes: every current file is renamed. Times and serials stay.
- Gallery selection larger than the slots left: the page keeps what fits and explains the 10 photo limit.

## Failure paths

- Send with an empty name: focus returns to the name field. Message: "Enter a name using letters or numbers." The button does not move.
- Send with no photos: "Add a photo from your camera or gallery."
- An 11th photo: "10 photos is the limit. Remove one to add another."
- A file the phone cannot prepare, including an unsupported HEIC: "This file is not supported by our system." The other photos stay.
- The send fails: "That photo did not send. Try again." Photos that already succeeded stay saved. The failed one stays ready to retry.
- The prepared photo is over 2 MB: "That photo is too large after preparing. Try another."
- Send when nothing changed: "Nothing new to send."
- Drive storage is full: "The event folder is full. Tell the organiser."
- The file is already gone from Drive: "That photo is no longer in the folder." The phone forgets it too, so the guest is not stuck.
- The browser is offline: "You are offline. These photos stay on this phone until you send them." Send is not disabled. A send attempted offline shows the same offline message.
- This browser cannot prove it owns a file: "This phone can no longer change that photo."
- This browser cannot store the memory of the set: "This phone could not remember the set. Keep this page open if you want to change these photos."

Name checks run when the field loses focus. After an error is showing, the message clears as soon as the name becomes valid.

## Time and serial

- `HHMM` is the phone clock at the moment that photo is sent, 24-hour, four digits. `00:05` is `0005`. `12:21` is `1221`.
- Serial is the lowest free number from `01` to `10`.
- Remove frees that serial. A later photo can reuse it.
- Replace keeps the serial.
