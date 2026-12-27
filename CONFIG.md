# Setup

## Requirements

- Python 3, to build
- Node.js (tested with 24) and `adb`, to load it on a phone. `load-on-phone.mjs` looks for
  `~/Android/Sdk/platform-tools/adb` first, then `adb` on the `PATH`
- Firefox for Android, or a desktop Firefox-based browser

Build first, and again after every change:

```bash
python3 build.py
```

## Phone (Firefox for Android)

1. Turn on USB debugging in Android's developer options and connect the phone.
2. In Firefox, turn on **Settings > Remote debugging via USB** and leave Firefox open.
3. Load the extension. Tap **Allow** if the phone asks.

   ```bash
   node load-on-phone.mjs --check   # only checks that Firefox is reachable
   node load-on-phone.mjs           # loads or reloads the extension
   ```
4. Open or refresh `https://web.whatsapp.com`. Leave **Desktop site** off.
5. Choose to log in with your phone number. In the WhatsApp app, go to **Linked Devices >
   Link a Device > Link with phone number instead** and enter the code. A QR code cannot
   be scanned from the same phone.

The extension is gone once Firefox restarts, so load it again if the desktop layout comes
back. Turn off remote debugging when you are finished.

**Other extensions:** turn off any User-Agent switcher for this site. It overrides the
identity this extension sets.

### Install as an app

With the extension loaded, refresh the page, then choose **Add app to Home screen** in
Firefox's menu. Firefox saves the colour and icon at that point, so after changing either
one, remove the icon and add it again.

## Desktop (Firefox, Zen)

1. Open `about:debugging#/runtime/this-firefox` and click **Load Temporary Add-on...**.
2. Pick `wa-web-mobile.xpi`, not `manifest.json`. Flatpak browsers such as Zen only get
   the one file you pick, so the extension would load without its scripts.
3. Open `https://web.whatsapp.com/` and press `Ctrl+Shift+M`. Use `360 x 710` at DPR 3.

After a rebuild, remove the extension, load it again and refresh the page. Check the
version number shown in `about:debugging`.

The phone layout applies at every window width, so remove the extension to get the
normal desktop layout back.
