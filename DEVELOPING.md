# Developing

## Files

| File | Role |
| :--- | :--- |
| `extension/manifest.json` | Manifest V2, for desktop and Android Firefox. Bump `version` with each change. |
| `extension/content.css` | The layout. |
| `extension/content.js` | Tracks what is open, and handles Back, the bottom bar, popups, margins and the keyboard. |
| `extension/desktop-ua.js` | Android only: gives the page's scripts a desktop Firefox identity before they run. |
| `extension/background.js` | Android only: sends the same identity in requests, and sets the installed app's colour and icon. |
| `extension/app-icon.png` | Home screen icon. |
| `build.py` | Packs `extension/` into `wa-web-mobile.xpi`. |
| `load-on-phone.mjs` | Loads the package into Firefox for Android over USB. |

## How it works

**Selectors.** WhatsApp's class names are generated and change between releases. Use
`data-testid`, `role`, ids and structure (`:has()`) instead.

**State.** `content.js` watches the page and sets attributes that `content.css` uses:

| Attribute | Meaning |
| :--- | :--- |
| `data-wa-mobile-pane` on `<html>` | `list` or `chat`: which one fills the screen |
| `data-wa-mobile-left-on-top` on `<html>` | A left drawer was opened from inside a chat, so it covers the chat |
| `data-wa-mobile-nav-hidden` | A bottom bar entry to hide |
| `data-wa-mobile-inset` | A page section whose side margins are trimmed to 14px |
| `data-wa-mobile-shift` | How far a popup was moved to fit |
| `data-wa-mobile-skip-chat` on `<html>` | Hides `#main` while closing avatar-opened Contact Info straight back to the list |

**Drawers.** WhatsApp puts most other screens in drawers beside the chat:

| Drawer | Holds |
| :--- | :--- |
| `drawer-left` | Status, settings, new chat |
| `drawer-middle` | The send screen for photos, or an empty desktop column |
| `drawer-right` | Contact and group info |

Closed drawers stay in the page, so they have to be hidden or they take up space.

**Back.** WhatsApp has no call to close a chat, so Back sends it an Escape key. It closes
an info card first, tries a second time if the first Escape only cancelled a reply, and
shows the list anyway if the chat will not close. It must not send a second Escape while
WhatsApp is asking something ("Discard selection?"), because that dismisses the question.
A capture-phase `popstate` handler with `stopImmediatePropagation()` ensures the phone's
Back closes the full-screen avatar viewer, avatar dialog, or any open WhatsApp
`[role="dialog"]` without also navigating the underlying page back. When Contact Info is
opened from the avatar dialog's Info button, closing it skips the chat page and returns
straight to the chat list.

**Back from Archived.** With Archived open, Escape closes it before the chat, so
`closeChatOnly()` uses WhatsApp's internal `WAWebCmd.closeChat` instead. If that fails,
Back falls back to Escape and `reopenArchived()`.

**Avatar preview.** Tapping a chat row's avatar in the main or Archived list intercepts
`pointerdown`/`mousedown`/`pointerup`/`mouseup`/`click` (without blocking scroll) and
opens `#wa-mobile-avatar-modal` immediately with the thumbnail. `fullPhotoUrl()` then
reads that one chat's full photo address from WhatsApp's internal `ProfilePicThumb`
collection, and it is swapped in once loaded. No chat is opened. If WhatsApp renames
that module, the thumbnail stays. Tapping the image opens `#wa-mobile-avatar-fullscreen`.

**GIFs & Camera.** `syncGifs()` marks chat GIF `<video>` elements `muted`, `loop`,
`playsInline`, `autoplay` and calls `.play()` once per `src` so they do not stay black on
Firefox for Android. `syncCameraSwitch()` adds a front/rear toggle button whenever a live
non-chat camera stream is active, stopping the previous track before opening the new one.

**New chat dialpad.** The header `Phone number` button in `new-chat-drawer` is hidden with
CSS, and `syncNewChatDialpad()` inserts a matching row above `Message yourself` that
forwards clicks to it.

**Bottom bar.** Entries are hidden by name, in `HIDDEN_NAV`. The names are English. They
are hidden, not removed, because WhatsApp manages those elements itself.

**Keyboard.** WhatsApp focuses text boxes by itself. On touch screens they get
`inputmode="none"` until tapped. WhatsApp's menus appear to close when the screen resizes,
so the keyboard is closed before the paperclip or smiley menu opens.

**Installed app.** Firefox takes the status bar colour and icon from WhatsApp's web app
manifest. `background.js` rewrites that file as it loads. The colour is fixed to
WhatsApp's dark theme.

## Status

| Feature | State |
| :--- | :--- |
| Single-pane layout, bottom bar | Working on the phone |
| Desktop identity on Android | Working on the phone |
| Installed app with dark status bar | Working on the phone |
| Send screen for photos and GIFs (full-width centered caption) | Verified on the phone |
| Modal dialogs (compact mobile width, Create poll inline header Send & shrink-wrap) | Verified on the phone |
| Floating emoji picker (Text status & Send screen) | Verified on the phone |
| Text status default font size (`32px`) | Verified on the phone |
| New chat `Phone number` row above `Message yourself` | Verified on the phone |
| Sent/received GIF auto-play & loop | Verified on the phone |
| Avatar quick-preview dialog, full-size photo without opening the chat, full-screen viewer, Back & Info flow | Working on the phone |
| Device Back for WhatsApp modals (without backing underlying page) | Working on the phone |
| Back that waits for WhatsApp's questions | Tested on a mock page, needs checking on the phone |
| Keyboard only on tap, paperclip menu | Tested on a mock page, needs checking on the phone |
| Home screen icon | Needs checking on the phone |
| Camera front/rear switch button | Added, needs checking on the phone |
| Message and chat menus by touch (they rely on hover on a computer) | Not tested |
| Voice notes, documents, locations, contact cards | Not tested |
| Your own status | Not tested |
| Signing by Mozilla, for a permanent install | To do |
| Light theme colour for the installed app | To do |
