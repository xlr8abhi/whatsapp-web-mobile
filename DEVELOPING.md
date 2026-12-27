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
An extra history entry lets the phone's Back do the same.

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
| Send screen for photos | Measured on the phone |
| Back that waits for WhatsApp's questions | Tested on a mock page, needs checking on the phone |
| Keyboard only on tap, paperclip menu | Tested on a mock page, needs checking on the phone |
| Home screen icon | Needs checking on the phone |
| Message and chat menus by touch (they rely on hover on a computer) | Not tested |
| Voice notes, documents, polls, locations, contact cards | Not tested |
| Your own status | Not tested |
| Signing by Mozilla, for a permanent install | To do |
| Light theme colour for the installed app | To do |
