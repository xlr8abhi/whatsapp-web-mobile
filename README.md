# WhatsApp Web Mobile

A Firefox extension that turns `https://web.whatsapp.com/` into a one-handed phone
layout for **Firefox for Android**.

WhatsApp Web is built for computers: a chat list and a chat side by side. This extension
reshapes that page with CSS and JavaScript. It runs on a normal Linked Device session, so
WhatsApp's own web app still does the encryption, login, media and sync. The Android app
is not modified.

## What it does

- **One screen at a time:** chat list or chat at full width, with a Back button. The
  phone's own Back works too.
- **Bottom bar** with Chats, Status and profile. Channels, Communities, Meta AI and Media
  are hidden.
- **Phone-sized** chat header, messages, albums, status viewer, send screen, settings and
  contact info.
- **Menus and popups** that would open off the side are moved back on screen.
- **Keyboard** opens only when you tap a text box.
- **Installs as an app** from Firefox's menu, with a dark status bar and its own icon.

## Quick start

```bash
python3 build.py          # packs extension/ into wa-web-mobile.xpi
node load-on-phone.mjs    # loads it into Firefox on a phone connected by USB
```

[CONFIG.md](CONFIG.md) covers phone and desktop setup. [DEVELOPING.md](DEVELOPING.md)
covers how it works and what is left to do.

## Limits

- **Temporary install:** regular Firefox removes the extension when it restarts, until it
  has been signed by Mozilla.
- **It can break:** WhatsApp changes its page without notice, which can break parts of
  the layout.
- **Account risk:** it uses the official web client, which is much lower risk than a
  modified app, but WhatsApp does not support changing its pages.
- **Calls** are out of scope. Use the WhatsApp app.

Not affiliated with WhatsApp or Meta. The name and logo belong to them.
