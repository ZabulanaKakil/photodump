# App flow

One page. The table card is the same page with `#table`. There is no account step.

## Welcome

The first time this browser opens the page, a card covers Collect. It stays until the guest confirms a name. This browser then remembers that the card is done, and the card does not open again. Escape does not close it, and a tap outside it does not close it.

The card explains the rules in this order:

1. This is a photo collection app.
2. Enter 10 best pictures.
3. Enter your name. The name field is in the card, with the label Name. Let's start does nothing until the name has a letter or number. The message is "Enter a name using letters or numbers."
4. You can add or remove any images you want. Just press Save changes after it. The words Save changes are bold and use a colour gradient.

Let's start writes the name into the Name field on Collect and into this browser's memory, then closes the card. Focus moves to that Name field. A later rename still uses the Name field on Collect. The card is the only place that asks for a name on a first visit.

## Collect

The guest lands on Collect. On a first visit the welcome card comes first.

1. They read the name label. On a first visit the name is already the one from the welcome card. They can still change it.
2. They tap Take photo (one shot, camera) or Choose from gallery (several photos, up to the slots left).
3. Each chosen photo appears in the contact-sheet grid immediately, with the caption "Preparing" until this phone has made the JPEG. The caption then shows the name it will get, such as `Tanvir_1221_01.jpg`. A file this phone cannot read is removed and the unsupported-file message shows.
4. On a photo they can:
   - Open a large preview.
   - Change it with the arrow button (pick a replacement). The serial stays.
   - Remove it with the X. A photo that is already in Drive is removed there too.
5. They tap Save changes. The button is bold and colourful, the same treatment as those words in the welcome card. If a photo is still being prepared, the tap is kept and the send starts as soon as preparation finishes. A modal shows a progress bar, "Sending photos", and how many of the set are done. Removing a photo, or Delete selected, uses the same modal with "Removing photo" or "Removing photos". While a send is running the button reads Sending or Preparing. When every photo is saved, the button reads Sent and the page shows Sent.
6. After a send, the captions show the real Drive names. This browser stores the guest id, the name, the file ids, the serials, and a small thumbnail.

Changing the name after a send does not rename Drive files until they tap Save changes. Adding a photo or replacing one does not write Drive until they tap Save changes. Removing a photo, or Delete selected, still removes it immediately.

After at least one photo is in Drive, each saved photo has a Select checkbox. Delete selected removes the checked files from Drive and from this phone.

## Event rail

A rail sits on the right, in the same pattern as the portfolio rail: glass circles in a vertical stack, each with a short label or count underneath. It shows how many guests have a photo in Drive, how many photos are in Drive, and Get this feature, which opens the GitHub project. Both numbers come from the folder, not from this phone. On a phone the rail stays vertical and is centered in the space above the send bar. The column keeps a right gutter, so the rail does not cover the name, the photos, or the empty-state sentence. When a count changes, that number pops once. The table card hides the rail.

## Event toast

A small card pops up at the top of the column, clear of the rail. It shows the same guest count, photo count, and Get this feature. Both numbers come from the folder, not from this phone.

The card slides and fades in when the counts first arrive, and again when either count changes. It collapses on its own after about six seconds. Dismiss hides it until the next change. It stays closed while the welcome card is open, and it does not cover the name field, the photos, or the empty-state sentence. The table card hides it.

## Table card

`#table`, or the Table card link, shows a sheet the organiser can print. The QR encodes the web app URL with no hash. Guests who open the QR land on Collect.

## Success paths

- Name plus one to ten photos, then Save changes: each file appears in Drive and the grid shows the saved name.
- Reload: the saved set comes back from this browser.
- Change, then Save changes: that slot's file is replaced, serial unchanged, time updated.
- X, or Delete selected: those files leave the Drive folder and the slot can be used again.
- Rename, then Save changes: every current file is renamed. Times and serials stay.
- Gallery selection larger than the slots left: the page keeps what fits and explains the 10 photo limit.

## Failure paths

- Save changes with an empty name: focus returns to the name field. Message: "Enter a name using letters or numbers." The button does not move.
- Save changes with no photos: "Add a photo from your camera or gallery."
- An 11th photo: "10 photos is the limit. Remove one to add another."
- A file the phone cannot prepare, including an unsupported HEIC: "This file is not supported by our system." The other photos stay.
- The send fails: "That photo did not send. Try again." Photos that already succeeded stay saved. The failed one stays ready to retry.
- The prepared photo is over 2 MB: "That photo is too large after preparing. Try another."
- Save changes when nothing changed: "Nothing new to send."
- Drive storage is full: "The event folder is full. Tell the organiser."
- The file is already gone from Drive: "That photo is no longer in the folder." The phone forgets it too, so the guest is not stuck.
- The browser is offline: "You are offline. These photos stay on this phone until you send them." Save changes is not disabled. A send attempted offline shows the same offline message.
- This browser cannot prove it owns a file: "This phone can no longer change that photo."
- This browser cannot store the memory of the set: "This phone could not remember the set. Keep this page open if you want to change these photos."

Name checks run when the field loses focus. After an error is showing, the message clears as soon as the name becomes valid.

## Time and serial

- `HHMM` is the phone clock at the moment that photo is sent, 24-hour, four digits. `00:05` is `0005`. `12:21` is `1221`.
- Serial is the lowest free number from `01` to `10`.
- Remove frees that serial. A later photo can reuse it.
- Replace keeps the serial.
