// Firefox for Android only: background.js changes the User-Agent WhatsApp's servers
// see; this changes the one its page scripts read, before any of them run.
(() => {
  "use strict";

  // Firefox may already present a desktop userAgent here (e.g. "Desktop site") while
  // appVersion still says Android, so check both.
  if (!/Android/.test(navigator.userAgent + navigator.appVersion)) return;

  const version = (navigator.userAgent.match(/Firefox\/([\d.]+)/) || [])[1] || "140.0";
  const values = {
    userAgent: `Mozilla/5.0 (X11; Linux x86_64; rv:${version}) Gecko/20100101 Firefox/${version}`,
    appVersion: "5.0 (X11)",
    platform: "Linux x86_64",
    oscpu: "Linux x86_64",
  };

  const proto = window.wrappedJSObject.Navigator.prototype;
  for (const [name, value] of Object.entries(values)) {
    const descriptor = new window.wrappedJSObject.Object();
    descriptor.get = exportFunction(() => value, window);
    descriptor.configurable = true;
    descriptor.enumerable = true;
    window.wrappedJSObject.Object.defineProperty(proto, name, descriptor);
  }
})();
