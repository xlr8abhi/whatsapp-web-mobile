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

  function goBack() {
    if (infoCard()) {
      closeInfoCard();
      setTimeout(ensureHistoryGuard, 150);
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
      } else if (historyGuard) {
        historyGuard = false;
        history.back();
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

  window.addEventListener("popstate", () => {
    if (pane !== "chat") return; // our own history.back() above
    historyGuard = false;
    ensureHistoryGuard(); // so a quick second Back does not leave WhatsApp
    goBack();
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
  scheduleLayoutFixes();

  new MutationObserver(() => {
    syncPane();
    syncNav();
    if (TOUCH) quietTextBoxes();
    scheduleLayoutFixes();
  }).observe(document.body, {
    childList: true,
    subtree: true,
  });
})();
