(() => {
  "use strict";

  const ROOT = document.documentElement;
  const BACK_BTN_ID = "wa-mobile-back-btn";
  const CHAT_ROW =
    '#pane-side :is([role="row"], [role="listitem"], [data-testid^="list-item"], [data-testid="cell-frame-container"])';

  // Bottom bar entries to leave out. Labels are WhatsApp's English ones; the
  // second pattern covers internal names, for buttons without a label.
  const HIDDEN_NAV = /\b(channels?|communit(y|ies)|meta ai|media)\b/i;
  const HIDDEN_NAV_ID = /newsletter|channel|communit|meta-?ai|media/i;

  let pane = null;
  // True while our extra history entry exists, so the phone's Back button
  // leaves the chat instead of leaving WhatsApp.
  let historyGuard = false;
  // Title of a chat WhatsApp refused to close; we show the list over it.
  let hiddenChat = null;
  // Last seen state, to tell which of a chat and a left drawer opened last.
  let leftWasOpen = false;
  let lastTitle = "";
  // True when Contact/Group Info was opened from the avatar dialog's "i" button,
  // so closing Info returns straight to the chat list instead of the chat page.
  let infoOpenedFromAvatar = false;

  function ensureViewportMeta() {
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "viewport";
      document.head.appendChild(meta);
    }
    meta.content =
      "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover";
  }

  const chatHeader = () => document.querySelector("#main header");

  function chatTitle() {
    const title = document.querySelector(
      '#main [data-testid="conversation-info-header-chat-title"]'
    );
    return title ? title.textContent : "";
  }

  const infoCard = () =>
    document.querySelector('[data-testid="drawer-right"] span > *');

  const leftDrawer = () =>
    document.querySelector('[data-testid="drawer-left"] span > *');

  const middleDrawer = () => {
    const el = document.querySelector('[data-testid="drawer-middle"] span > *');
    return el && el.getBoundingClientRect().width > 0 ? el : null;
  };

  function pressEscape(target) {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true,
      })
    );
  }

  function closeInfoCard() {
    // The first header button is the card's own close (or sub-page back) button.
    const btn = document.querySelector(
      '[data-testid="drawer-right"] header :is(button, [role="button"])'
    );
    if (btn) btn.click();
    else pressEscape(infoCard());
  }

  // False when something (e.g. the photo viewer) covers the chat.
  function chatIsOnTop() {
    const btn = document.getElementById(BACK_BTN_ID);
    if (!btn) return false;
    const r = btn.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return Boolean(hit && btn.contains(hit));
  }

  // A question from WhatsApp, such as "Discard selection?".
  const dialogOpen = () =>
    [
      ...document.querySelectorAll(
        '[role="dialog"], [role="alertdialog"], [aria-modal="true"], [data-testid*="popup"]'
      ),
    ].some((el) => el.getBoundingClientRect().width > 0);

  function closeChat(attempt = 1) {
    // With the send screen open, Back only leaves that screen.
    const wasClear = chatIsOnTop() && !dialogOpen() && !middleDrawer();
    pressEscape(document.querySelector("#main") || document.body);
    setTimeout(() => {
      // If something now covers the chat, it needs an answer: another Escape would dismiss it.
      if (chatHeader() && wasClear && chatIsOnTop() && !dialogOpen()) {
        // The first Escape may only have cancelled a reply; try once more.
        if (attempt < 2) return closeChat(attempt + 1);
        hiddenChat = chatTitle();
      }
      syncPane();
      ensureHistoryGuard();
    }, 400);
  }

  async function closeInfoAndChat() {
    ROOT.setAttribute("data-wa-mobile-skip-chat", "");
    try {
      if (infoCard()) {
        closeInfoCard();
        await waitFor(() => !infoCard(), 800, 40);
      }
      await sleep(120);
      if (chatHeader()) {
        pressEscape(document.querySelector("#main") || document.body);
        if (!(await waitFor(() => !chatHeader(), 400, 40))) {
          pressEscape(document.querySelector("#main") || document.body);
          await waitFor(() => !chatHeader(), 500, 40);
        }
      }
      if (chatHeader()) hiddenChat = chatTitle();
    } finally {
      ROOT.removeAttribute("data-wa-mobile-skip-chat");
      syncPane();
    }
  }

  function goBack() {
    if (document.getElementById("wa-mobile-avatar-fullscreen")) {
      closeAvatarFullscreen();
      return;
    }
    if (document.getElementById("wa-mobile-avatar-modal")) {
      closeAvatarModal();
      return;
    }
    if (infoCard()) {
      if (infoOpenedFromAvatar) {
        infoOpenedFromAvatar = false;
        closeInfoAndChat();
      } else {
        closeInfoCard();
        setTimeout(ensureHistoryGuard, 150);
      }
    } else {
      closeChat();
    }
  }

  function ensureHistoryGuard() {
    if (pane === "chat" && !historyGuard) {
      historyGuard = true;
      history.pushState({ waMobileChat: true }, "");
    }
  }

  function ensureBackButton() {
    const header = chatHeader();
    if (!header || header.querySelector(`#${BACK_BTN_ID}`)) return;

    const btn = document.createElement("button");
    btn.id = BACK_BTN_ID;
    btn.type = "button";
    btn.setAttribute("aria-label", "Back to chats");
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l1.4 1.4L7.8 11H20v2H7.8l5.6 5.6L12 20l-8-8 8-8z"/></svg>';
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      goBack();
    });

    header.insertBefore(btn, header.firstChild);
  }

  function syncNav() {
    const items = document.querySelectorAll(
      ':is([data-testid="navbar-primary-section"], [data-testid="navbar-footer-section"]) > div > div'
    );
    for (const item of items) {
      const read = (...attrs) =>
        [item, ...item.querySelectorAll("*")]
          .flatMap((el) => attrs.map((a) => el.getAttribute(a) || ""))
          .join(" ")
          .trim();
      const label = read("aria-label", "title");
      const hide = label
        ? HIDDEN_NAV.test(label)
        : HIDDEN_NAV_ID.test(read("data-testid", "data-icon"));
      item.toggleAttribute("data-wa-mobile-nav-hidden", hide);
    }
  }

  function syncPane() {
    if (dpFetchActive) return;
    const open = Boolean(chatHeader());
    if (hiddenChat !== null && (!open || chatTitle() !== hiddenChat)) {
      hiddenChat = null;
    }

    const next = open && hiddenChat === null ? "chat" : "list";
    if (next !== pane) {
      pane = next;
      ROOT.setAttribute("data-wa-mobile-pane", pane);

      if (pane === "chat") {
        ensureHistoryGuard();
      } else {
        infoOpenedFromAvatar = false;
        if (historyGuard) {
          historyGuard = false;
          ignoringPopstate++;
          history.back();
        }
      }
    }

    syncLeftDrawer(open ? chatTitle() : "");
    if (open) ensureBackButton();
  }

  // Status, Channels etc. open in the left drawer. A chat opened from there covers it;
  // a drawer opened while already in a chat covers the chat.
  function syncLeftDrawer(title) {
    const leftOpen = Boolean(leftDrawer());
    const sameChat = title !== "" && title === lastTitle;
    if (pane !== "chat" || !leftOpen || !sameChat) {
      ROOT.removeAttribute("data-wa-mobile-left-on-top");
    } else if (!leftWasOpen) {
      ROOT.setAttribute("data-wa-mobile-left-on-top", "");
    }
    leftWasOpen = leftOpen;
    lastTitle = title;
  }

  // Containers WhatsApp renders menus, submenus and other popups into.
  function popupHosts() {
    const screen = document.querySelector('[data-testid="wa-web-main-screen"]');
    if (!screen || !screen.parentElement) return [];
    const panes = screen.firstElementChild ? [...screen.firstElementChild.children] : [];
    return [
      ...[...screen.parentElement.children].filter((el) => el !== screen),
      ...panes.filter(
        (el) =>
          !el.matches('header, [data-testid^="drawer-"]') &&
          !el.querySelector('#side, #main, [data-testid^="drawer-"]')
      ),
    ];
  }

  // Popups are placed for a desktop window; slide any that run off the side back in.
  function fitPopups() {
    for (const host of popupHosts()) {
      for (const el of host.querySelectorAll("*")) {
        const r = el.getBoundingClientRect();
        if (r.width < 100 || r.height < 40 || r.width >= innerWidth) continue;

        const shift = parseFloat(el.dataset.waMobileShift) || 0;
        const left = r.left - shift;
        const right = r.right - shift;
        const fits = left >= 0 && right <= innerWidth;
        if (fits && !shift) continue;

        const style = getComputedStyle(el);
        if (!/absolute|fixed/.test(style.position) || style.visibility === "hidden") continue;
        // Fully off-screen boxes are parked there on purpose, unless they are menus.
        const onScreen = right > 0 && left < innerWidth;
        if (!onScreen && !el.matches('[role="menu"], :has([role^="menuitem"])')) continue;
        if (isClipped(el, host)) continue;

        const gap = Math.min(8, (innerWidth - r.width) / 2);
        const next = fits
          ? 0
          : Math.round(right > innerWidth ? innerWidth - gap - right : gap - left);
        if (next === shift) continue;
        el.dataset.waMobileShift = next;
        el.style.translate = next ? `${next}px` : "";
      }
    }
  }

  // Content inside a scroller (emoji rows, carousels) may overflow legitimately.
  function isClipped(el, host) {
    for (let p = el.parentElement; p && p !== host.parentElement; p = p.parentElement) {
      if (getComputedStyle(p).overflowX !== "visible") return true;
    }
    return false;
  }

  // Mark full-width page sections whose content starts more than 14px in, so CSS
  // can bring them to 14px. Works by size, so it covers pages we never looked at.
  const PAGE_INSET = 14;
  function trimInsets() {
    const drawers = document.querySelectorAll(
      '[data-testid="drawer-left"], [data-testid="drawer-right"]'
    );
    for (const drawer of drawers) {
      const page = drawer.offsetWidth;
      if (!page) continue;
      for (const el of drawer.querySelectorAll("div:not([data-wa-mobile-inset]), section:not([data-wa-mobile-inset])")) {
        if (el.offsetWidth < page - 40 || el.closest("header")) continue;
        const s = getComputedStyle(el);
        const [ml, mr, pl, pr] = [s.marginLeft, s.marginRight, s.paddingLeft, s.paddingRight].map(parseFloat);
        if (ml < 0 || mr < 0 || el.offsetWidth + ml + mr < page - 1) continue;
        const sides = [
          pl > 0 && ml + pl > PAGE_INSET && "left",
          pr > 0 && mr + pr > PAGE_INSET && "right",
        ].filter(Boolean);
        if (sides.length) el.setAttribute("data-wa-mobile-inset", sides.join(" "));
      }
    }
  }

  let fitTimers = null;
  function scheduleLayoutFixes() {
    if (fitTimers) return;
    // Repeat after WhatsApp's open animation, when the final size is known.
    fitTimers = [0, 120, 350].map((ms, i) =>
      setTimeout(() => {
        if (i === 2) fitTimers = null;
        fitPopups();
        trimInsets();
      }, ms)
    );
  }

  // --- On-screen keyboard: only for a text box the user tapped ---
  // WhatsApp focuses text boxes by itself, as on a computer. inputmode="none" lets it,
  // without the keyboard; tapping a box lifts that until the user moves on.
  const TOUCH = matchMedia("(pointer: coarse)").matches;
  const TEXT_BOX =
    '[contenteditable="true"], textarea, input:not([type]), input[type="text"], input[type="search"]';
  let typingIn = null;
  let typingChat = "";
  let fullHeight = innerHeight;

  function quietTextBoxes() {
    if (typingIn && (!typingIn.isConnected || chatTitle() !== typingChat)) typingIn = null;
    for (const box of document.querySelectorAll(TEXT_BOX)) {
      if (box !== typingIn && box.getAttribute("inputmode") !== "none") {
        box.dataset.waMobileInputmode = box.getAttribute("inputmode") || "";
        box.setAttribute("inputmode", "none");
      }
    }
  }

  // The tapped text box, also when the tap lands on its placeholder or padding.
  function textBoxAt(target) {
    if (target.closest(TEXT_BOX)) return target.closest(TEXT_BOX);
    if (target.closest('button, [role="button"]')) return null;
    for (let el = target, i = 0; el && i < 6; el = el.parentElement, i++) {
      if (el.offsetHeight > 160) return null;
      const boxes = el.querySelectorAll(TEXT_BOX);
      if (boxes.length) return boxes.length === 1 ? boxes[0] : null;
    }
    return null;
  }

  function startTyping(box) {
    typingIn = box;
    typingChat = chatTitle();
    if (box.getAttribute("inputmode") === "none") {
      const original = box.dataset.waMobileInputmode;
      if (original) box.setAttribute("inputmode", original);
      else box.removeAttribute("inputmode");
    }
    quietTextBoxes();
  }

  // WhatsApp closes its menus when the screen resizes, which the keyboard causes. So
  // close the keyboard first, then pass the tap on.
  function opensPanel(button) {
    if (!button || !button.closest("#main footer")) return false;
    const icon = [...button.querySelectorAll("title")].map((t) => t.textContent).join(" ");
    return button.getAttribute("aria-haspopup") === "menu" || /smiley|sticker|emoji/i.test(icon);
  }

  let passingOn = false;
  function closeKeyboardFirst(event) {
    const button = event.target.closest("button");
    if (passingOn || innerHeight > fullHeight - 120 || !opensPanel(button)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    typingIn = null;
    quietTextBoxes();
    if (document.activeElement) document.activeElement.blur();

    const started = Date.now();
    const timer = setInterval(() => {
      const closed = innerHeight > fullHeight - 120;
      if (!closed && Date.now() - started < 1000) return;
      clearInterval(timer);
      setTimeout(() => {
        passingOn = true;
        button.click();
        passingOn = false;
      }, 150);
    }, 50);
  }

  if (TOUCH) {
    document.addEventListener(
      "pointerdown",
      (e) => {
        const box = textBoxAt(e.target);
        if (box) startTyping(box);
      },
      true
    );
    document.addEventListener("focusin", quietTextBoxes, true);
    document.addEventListener(
      "focusout",
      (e) => {
        const box = e.target;
        if (box !== typingIn) return;
        // Sending a message moves focus away and back; keep the keyboard for that.
        setTimeout(() => {
          if (box === typingIn && document.activeElement !== box) {
            typingIn = null;
            quietTextBoxes();
          }
        }, 1000);
      },
      true
    );
    document.addEventListener("click", closeKeyboardFirst, true);
    let width = innerWidth;
    window.addEventListener("resize", () => {
      fullHeight = innerWidth === width ? Math.max(fullHeight, innerHeight) : innerHeight;
      width = innerWidth;
    });
    quietTextBoxes();
  }

  // Capture phase + stopImmediatePropagation so WhatsApp's own popstate handler
  // does not also navigate the underlying page back when we close a dialog/modal.
  window.addEventListener(
    "popstate",
    (e) => {
      if (ignoringPopstate > 0) {
        ignoringPopstate--;
        e.stopImmediatePropagation();
        return;
      }
      if (document.getElementById(AVATAR_FS_ID)) {
        fsHistoryGuard = false;
        e.stopImmediatePropagation();
        closeAvatarFullscreen(true);
        return;
      }
      if (document.getElementById(AVATAR_MODAL_ID)) {
        modalHistoryGuard = false;
        e.stopImmediatePropagation();
        closeAvatarModal(false, true);
        return;
      }
      const waDialog = activeWaDialog();
      if (waDialog) {
        waDialogHistoryGuard = false;
        e.stopImmediatePropagation();
        closeWaDialog(waDialog);
        return;
      }
      const leftBack = activeLeftDrawerBackBtn();
      if (leftBack) {
        leftDrawerHistoryGuard = false;
        e.stopImmediatePropagation();
        leftBack.click();
        // If another sub-page with a Back button is still open, re-arm the guard.
        setTimeout(syncLeftDrawerGuard, 150);
        return;
      }
      if (pane !== "chat") return; // our own history.back() above
      historyGuard = false;
      ensureHistoryGuard(); // so a quick second Back does not leave WhatsApp
      goBack();
    },
    true
  );

  // --- Sent/received GIFs: Firefox for Android leaves GIF <video> paused at readyState 0 ---
  function syncGifs() {
    for (const v of document.querySelectorAll('#main [data-testid="chat_thread_gif_video"] video')) {
      const src = v.currentSrc || v.src || "";
      if (!src || v.dataset.waMobileGifSrc === src) continue;
      v.dataset.waMobileGifSrc = src;
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.autoplay = true;
      if (v.paused && v.readyState === 0) v.play().catch(() => {});
    }
  }

  // --- New chat drawer: place a Phone number row above "Message yourself" ---
  const DIALPAD_ROW_ID = "wa-mobile-dialpad-row";
  function syncNewChatDialpad() {
    const drawer = document.querySelector('[data-testid="new-chat-drawer"]');
    if (!drawer) return;
    const realBtn = drawer.querySelector('header button[aria-label="Phone number"]');
    const meRow = drawer.querySelector('[data-testid="message-yourself-row"]');
    if (!realBtn || !meRow) return;
    if (drawer.querySelector(`#${DIALPAD_ROW_ID}`)) return;

    const row = document.createElement("button");
    row.id = DIALPAD_ROW_ID;
    row.type = "button";
    const iconSvg = realBtn.querySelector("svg");
    row.innerHTML =
      '<span class="wa-mobile-dialpad-icon"></span><span class="wa-mobile-dialpad-label">Phone number</span>';
    if (iconSvg) row.firstChild.appendChild(iconSvg.cloneNode(true));
    row.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      realBtn.click();
    });

    const anchor = meRow.parentElement && meRow.parentElement.parentElement ? meRow.parentElement : meRow;
    anchor.parentElement.insertBefore(row, anchor);
  }

  // --- Camera: add a front/rear switch button when "Take photo" video stream is active ---
  const CAM_SWITCH_ID = "wa-mobile-cam-switch-btn";
  let camFacing = "environment";
  let switchingCam = false;

  function activeCameraVideo() {
    for (const v of document.querySelectorAll("video")) {
      if (v.closest("#main") || v.closest('[data-testid="chat_thread_gif_video"]')) continue;
      const stream = v.srcObject || (v.wrappedJSObject && v.wrappedJSObject.srcObject);
      if (!stream || typeof stream.getVideoTracks !== "function") continue;
      const tracks = stream.getVideoTracks();
      if (tracks.length && tracks[0].readyState === "live" && v.getBoundingClientRect().width > 120) {
        return v;
      }
    }
    return null;
  }

  async function switchCamera() {
    if (switchingCam) return;
    const video = activeCameraVideo();
    if (!video || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    switchingCam = true;
    try {
      const oldStream = video.srcObject || (video.wrappedJSObject && video.wrappedJSObject.srcObject);
      const oldTrack = oldStream && oldStream.getVideoTracks && oldStream.getVideoTracks()[0];
      const settings = oldTrack && oldTrack.getSettings ? oldTrack.getSettings() : {};
      const current = settings.facingMode || camFacing;
      const next = current === "user" ? "environment" : "user";

      if (oldStream && oldStream.getTracks) {
        for (const t of oldStream.getTracks()) t.stop();
      }
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: next } },
        audio: false,
      });
      camFacing = next;
      if (video.wrappedJSObject) {
        video.wrappedJSObject.srcObject = newStream;
      } else {
        video.srcObject = newStream;
      }
      video.style.transform = next === "user" ? "scaleX(-1)" : "";
      video.play().catch(() => {});
    } catch {
      // Leave camera untouched if the requested facing mode is unavailable.
    } finally {
      switchingCam = false;
    }
  }

  function syncCameraSwitch() {
    const video = activeCameraVideo();
    let btn = document.getElementById(CAM_SWITCH_ID);
    if (!video) {
      if (btn) btn.remove();
      return;
    }
    if (btn) return;
    btn = document.createElement("button");
    btn.id = CAM_SWITCH_ID;
    btn.type = "button";
    btn.setAttribute("aria-label", "Switch camera");
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">' +
      '<path d="M20 5h-3.17L15 3H9L7.17 5H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm-5 11.5V14H9v2.5L5.5 13 9 9.5V12h6V9.5l3.5 3.5-3.5 3.5z"/>' +
      "</svg>";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      switchCamera();
    });
    document.body.appendChild(btn);
  }

  // --- Chat avatar quick-preview dialog (like WhatsApp Android) ---
  const AVATAR_MODAL_ID = "wa-mobile-avatar-modal";
  const AVATAR_FS_ID = "wa-mobile-avatar-fullscreen";
  const hqAvatarCache = new Map();
  let dpFetchActive = false;
  let dpFetchToken = 0;
  let activeViewerImg = null;
  let modalHistoryGuard = false;
  let fsHistoryGuard = false;
  let waDialogHistoryGuard = false;
  let leftDrawerHistoryGuard = false;
  let ignoringPopstate = 0;

  function activeLeftDrawerBackBtn() {
    if (pane !== "list") return null;
    const dl = leftDrawer();
    if (!dl) return null;
    return dl.querySelector(
      'header button[aria-label="Back"], header [role="button"][aria-label="Back"]'
    );
  }

  function syncLeftDrawerGuard() {
    if (dpFetchActive) return;
    const open = Boolean(activeLeftDrawerBackBtn());
    if (open && !leftDrawerHistoryGuard) {
      leftDrawerHistoryGuard = true;
      history.pushState({ waMobileLeft: true }, "");
    } else if (!open && leftDrawerHistoryGuard) {
      leftDrawerHistoryGuard = false;
      ignoringPopstate++;
      history.back();
    }
  }

  // Any visible WhatsApp modal dialog (excluding our own avatar modal/fullscreen).
  function activeWaDialog() {
    const els = [
      ...document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
    ].filter(
      (el) =>
        el.id !== AVATAR_MODAL_ID &&
        el.id !== AVATAR_FS_ID &&
        el.getBoundingClientRect().width > 0
    );
    return els.length ? els[els.length - 1] : null;
  }

  function closeWaDialog(dialog) {
    const btn = dialog.querySelector(
      'button[aria-label="Close"], [role="button"][aria-label="Close"], button[aria-label="Back"], button[aria-label="Cancel"]'
    );
    if (btn) btn.click();
    else pressEscape(dialog);
  }

  function syncWaDialogGuard() {
    if (dpFetchActive) return;
    const open = Boolean(activeWaDialog());
    if (open && !waDialogHistoryGuard) {
      waDialogHistoryGuard = true;
      history.pushState({ waMobileDialog: true }, "");
    } else if (!open && waDialogHistoryGuard) {
      waDialogHistoryGuard = false;
      ignoringPopstate++;
      history.back();
    }
  }

  function popGuard(flag) {
    if (!flag) return;
    ignoringPopstate++;
    history.back();
  }

  function closeAvatarFullscreen(fromPopstate = false) {
    const fs = document.getElementById(AVATAR_FS_ID);
    if (fs) fs.remove();
    if (fsHistoryGuard) {
      fsHistoryGuard = false;
      if (!fromPopstate) popGuard(true);
    }
  }

  function showAvatarFullscreen(name, imgSrc) {
    closeAvatarFullscreen();
    if (!fsHistoryGuard) {
      fsHistoryGuard = true;
      history.pushState({ waMobileFs: true }, "");
    }
    const fs = document.createElement("div");
    fs.id = AVATAR_FS_ID;
    fs.setAttribute("role", "dialog");
    fs.setAttribute("aria-label", name || "Profile photo");

    const header = document.createElement("div");
    header.className = "wa-avatar-fs-header";
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.setAttribute("aria-label", "Back");
    backBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">' +
      '<path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>' +
      "</svg>";
    backBtn.addEventListener("click", () => closeAvatarFullscreen());

    const title = document.createElement("span");
    title.textContent = name || "";
    header.append(backBtn, title);

    const body = document.createElement("div");
    body.className = "wa-avatar-fs-body";
    const img = document.createElement("img");
    img.src = imgSrc;
    img.alt = name || "";
    body.appendChild(img);
    body.addEventListener("click", (e) => {
      if (e.target === body) closeAvatarFullscreen();
    });

    fs.append(header, body);
    document.body.appendChild(fs);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function waitFor(fn, timeoutMs = 4000, stepMs = 60) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const value = fn();
      if (value) return value;
      await sleep(stepMs);
    }
    return null;
  }

  function findViewerOverlay(img) {
    for (let el = img; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.position === "fixed" && (parseInt(cs.zIndex, 10) || 0) >= 400) {
        return el;
      }
    }
    return null;
  }

  async function blobImgToDataUrl(img) {
    try {
      const res = await fetch(img.src);
      const blob = await res.blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      return canvas.toDataURL("image/jpeg", 0.92);
    }
  }

  function closeViewerIfOpen(viewerImg) {
    const overlay = viewerImg ? findViewerOverlay(viewerImg) : null;
    const closeBtn =
      overlay && overlay.querySelector('button[aria-label="Close"], [role="button"][aria-label="Close"]');
    if (closeBtn) closeBtn.click();
    else if (viewerImg) pressEscape(viewerImg);
  }

  function clickChatRow(row) {
    const target =
      row.querySelector('[data-testid="cell-frame-container"] > div:nth-child(2)') ||
      row.querySelector("span[title]") ||
      row;
    target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    target.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    target.click();
  }

  async function fetchHqAvatar(row, thumbSrc, imgEl, token) {
    if (!thumbSrc) return;
    if (hqAvatarCache.has(thumbSrc)) {
      imgEl.src = hqAvatarCache.get(thumbSrc);
      return;
    }

    const cancelled = () => token !== dpFetchToken;
    dpFetchActive = true;
    ROOT.setAttribute("data-wa-mobile-fetching-dp", "");
    let viewerImg = null;
    let openedChat = false;
    let openedDrawer = false;

    try {
      const prevBlobs = new Set(
        [...document.querySelectorAll('img[src^="blob:"]')].map((i) => i.src)
      );

      // 1. Open chat via official path.
      openedChat = true;
      clickChatRow(row);
      const infoBtn = await waitFor(() =>
        document.querySelector('#main [data-testid="conversation-info-header-button"]')
      );
      if (!infoBtn || cancelled()) return;

      // 2. Open Contact/Group Info drawer.
      openedDrawer = true;
      infoBtn.click();
      const viewPhotoBtn = await waitFor(() =>
        document.querySelector(
          '[data-testid="drawer-right"] button[aria-label="View photo"], [data-testid="drawer-right"] [role="button"][aria-label="View photo"]'
        )
      );
      if (!viewPhotoBtn || cancelled()) return;

      // 3. Open official HQ photo viewer and grab the loaded blob image.
      viewPhotoBtn.click();
      viewerImg = await waitFor(() => {
        for (const i of document.querySelectorAll('img[src^="blob:"]')) {
          if (prevBlobs.has(i.src)) continue;
          if (i.complete && i.naturalWidth >= 150) return i;
        }
        return null;
      }, 5000);
      activeViewerImg = viewerImg;
      if (!viewerImg || cancelled()) return;

      const dataUrl = await blobImgToDataUrl(viewerImg);
      if (!dataUrl || cancelled()) return;

      hqAvatarCache.set(thumbSrc, dataUrl);
      if (imgEl.isConnected) imgEl.src = dataUrl;
    } catch {
      // Keep the thumbnail if anything fails.
    } finally {
      if (token === dpFetchToken) {
        if (viewerImg) {
          closeViewerIfOpen(viewerImg);
          await sleep(120);
        }
        if (openedDrawer && infoCard()) {
          closeInfoCard();
          await waitFor(() => !infoCard(), 600, 50);
          await sleep(100);
        }
        if (openedChat && chatHeader()) {
          pressEscape(document.querySelector("#main") || document.body);
          if (!(await waitFor(() => !chatHeader(), 400, 50))) {
            pressEscape(document.querySelector("#main") || document.body);
            await waitFor(() => !chatHeader(), 500, 50);
          }
        }
        dpFetchActive = false;
        activeViewerImg = null;
        ROOT.removeAttribute("data-wa-mobile-fetching-dp");
        syncPane();
      }
    }
  }

  function closeAvatarModal(keepBackground = false, fromPopstate = false) {
    const hadFs = fsHistoryGuard;
    fsHistoryGuard = false;
    closeAvatarFullscreen(true);
    const modal = document.getElementById(AVATAR_MODAL_ID);
    if (modal) modal.remove();
    const hadModal = modalHistoryGuard;
    modalHistoryGuard = false;
    if (keepBackground) {
      // User tapped Message or Info: reuse the modal's history entry for the chat
      // instead of calling history.go(-1) concurrently with opening the chat.
      if (hadModal && !historyGuard) historyGuard = true;
      if (hadFs) {
        ignoringPopstate++;
        history.back();
      }
      if (activeViewerImg) {
        closeViewerIfOpen(activeViewerImg);
        activeViewerImg = null;
      }
      dpFetchToken++;
      dpFetchActive = false;
      ROOT.removeAttribute("data-wa-mobile-fetching-dp");
    } else {
      const toPop = (hadFs ? 1 : 0) + (hadModal && !fromPopstate ? 1 : 0);
      if (toPop > 0) {
        // history.go(-N) fires a single popstate event.
        ignoringPopstate++;
        history.go(-toPop);
      }
    }
  }

  function openChatRow(row, openInfo) {
    clickChatRow(row);
    if (!openInfo) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const infoBtn = document.querySelector(
        '#main [data-testid="conversation-info-header-button"], #main [data-testid="conversation-info-header-content"]'
      );
      if (infoBtn) {
        clearInterval(timer);
        if (!infoCard()) setTimeout(() => infoBtn.click(), 80);
      } else if (Date.now() - started > 3000) {
        clearInterval(timer);
      }
    }, 60);
  }

  function showAvatarModal(row, name, imgSrc) {
    closeAvatarModal();
    const modal = document.createElement("div");
    modal.id = AVATAR_MODAL_ID;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-label", name || "Contact photo");

    const card = document.createElement("div");
    card.className = "wa-avatar-card";

    const media = document.createElement("div");
    media.className = "wa-avatar-media";
    let imgEl = null;
    if (imgSrc) {
      imgEl = document.createElement("img");
      imgEl.src = hqAvatarCache.get(imgSrc) || imgSrc;
      imgEl.alt = name || "";
      imgEl.addEventListener("click", (e) => {
        e.stopPropagation();
        showAvatarFullscreen(name, imgEl.currentSrc || imgEl.src);
      });
      media.appendChild(imgEl);
    } else {
      const initials = document.createElement("div");
      initials.className = "wa-avatar-initials";
      initials.textContent = (name || "?")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0] || "")
        .join("")
        .toUpperCase();
      media.appendChild(initials);
    }

    const title = document.createElement("div");
    title.className = "wa-avatar-title";
    title.textContent = name || "";
    media.appendChild(title);

    const actions = document.createElement("div");
    actions.className = "wa-avatar-actions";

    const msgBtn = document.createElement("button");
    msgBtn.type = "button";
    msgBtn.setAttribute("aria-label", "Message");
    msgBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">' +
      '<path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-2 12H6v-2h12v2zm0-3H6V9h12v2zm0-3H6V6h12v2z"/>' +
      "</svg>";
    msgBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      infoOpenedFromAvatar = false;
      closeAvatarModal(true);
      if (infoCard()) closeInfoCard();
      openChatRow(row, false);
    });

    const infoBtn = document.createElement("button");
    infoBtn.type = "button";
    infoBtn.setAttribute("aria-label", "Info");
    infoBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">' +
      '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>' +
      "</svg>";
    infoBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      infoOpenedFromAvatar = true;
      closeAvatarModal(true);
      openChatRow(row, true);
    });

    actions.append(msgBtn, infoBtn);
    card.append(media, actions);
    modal.appendChild(card);

    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeAvatarModal();
    });
    document.body.appendChild(modal);
    if (!modalHistoryGuard) {
      modalHistoryGuard = true;
      history.pushState({ waMobileModal: true }, "");
    }

    if (imgEl && !hqAvatarCache.has(imgSrc)) {
      const token = ++dpFetchToken;
      fetchHqAvatar(row, imgSrc, imgEl, token);
    }
  }

  const AVATAR_HIT = '#pane-side [data-testid="cell-frame-container"] > div:first-child';
  let avatarDown = null;

  // WhatsApp opens chats on pointerdown/mousedown, not just click. Stop those on the
  // avatar without calling preventDefault on pointerdown so list scrolling still works.
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
    document.addEventListener(
      type,
      (e) => {
        if (pane !== "list") return;
        if (!e.target.closest(AVATAR_HIT)) return;
        if (type === "pointerdown") avatarDown = { x: e.clientX, y: e.clientY };
        if (type === "mousedown" || type === "mouseup") e.preventDefault();
        e.stopImmediatePropagation();
      },
      true
    );
  }

  document.addEventListener(
    "click",
    (e) => {
      if (pane !== "list") return;
      const avatarBox = e.target.closest(AVATAR_HIT);
      if (!avatarBox) return;
      const down = avatarDown;
      avatarDown = null;
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
      const row = avatarBox.closest(CHAT_ROW);
      if (!row) return;
      const img = avatarBox.querySelector("img");
      const rawSrc = img ? img.currentSrc || img.src || "" : "";
      const imgSrc = rawSrc && !rawSrc.startsWith("data:image/gif") ? rawSrc : "";
      const titleEl = row.querySelector("span[title]");
      const name = titleEl ? titleEl.getAttribute("title") : "";
      e.preventDefault();
      e.stopImmediatePropagation();
      showAvatarModal(row, name, imgSrc);
    },
    true
  );

  // Closing Contact Info via its own header button when opened from avatar "i"
  // should also skip the chat page and return straight to the chat list.
  document.addEventListener(
    "click",
    (e) => {
      if (!infoOpenedFromAvatar || !e.isTrusted) return;
      const btn = e.target.closest('[data-testid="drawer-right"] header :is(button, [role="button"])');
      if (!btn) return;
      infoOpenedFromAvatar = false;
      closeInfoAndChat();
    },
    true
  );

  // Close avatar viewer/preview on real user Escape (ignore our synthetic Escape in fetchHqAvatar).
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !e.isTrusted) return;
    if (document.getElementById(AVATAR_FS_ID)) closeAvatarFullscreen();
    else if (document.getElementById(AVATAR_MODAL_ID)) closeAvatarModal();
  });

  // Reopening the chat we are hiding changes nothing in the page, so watch for the tap.
  document.addEventListener(
    "click",
    (e) => {
      if (hiddenChat !== null && e.target.closest(CHAT_ROW)) {
        hiddenChat = null;
        setTimeout(syncPane, 0);
      }
    },
    true
  );

  ensureViewportMeta();
  syncPane();
  syncNav();
  syncGifs();
  syncNewChatDialpad();
  syncCameraSwitch();
  syncWaDialogGuard();
  syncLeftDrawerGuard();
  scheduleLayoutFixes();

  new MutationObserver(() => {
    syncPane();
    syncNav();
    syncGifs();
    syncNewChatDialpad();
    syncCameraSwitch();
    syncWaDialogGuard();
    syncLeftDrawerGuard();
    if (TOUCH) quietTextBoxes();
    scheduleLayoutFixes();
  }).observe(document.body, {
    childList: true,
    subtree: true,
  });
})();
