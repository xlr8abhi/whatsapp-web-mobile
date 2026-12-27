// Firefox for Android only: send a desktop User-Agent to web.whatsapp.com so it
// serves the full web client without the manual "Desktop site" toggle.
// Desktop browsers already get the full client, so their requests are untouched.
if (/Android/.test(navigator.userAgent + navigator.appVersion)) {
  // Reuse the real browser version so the spoofed UA never goes stale.
  const version = (navigator.userAgent.match(/Firefox\/([\d.]+)/) || [])[1] || "140.0";
  const DESKTOP_UA = `Mozilla/5.0 (X11; Linux x86_64; rv:${version}) Gecko/20100101 Firefox/${version}`;

  browser.webRequest.onBeforeSendHeaders.addListener(
    (details) => {
      const headers = details.requestHeaders.map((h) =>
        h.name.toLowerCase() === "user-agent"
          ? { name: h.name, value: DESKTOP_UA }
          : h
      );
      return { requestHeaders: headers };
    },
    { urls: ["https://web.whatsapp.com/*"] },
    ["blocking", "requestHeaders"]
  );

  // Installed as an app, Firefox colours the status bar and splash screen from the
  // manifest, which is always light. Use the colour of WhatsApp's dark header.
  const APP_COLOR = "#161717";

  // Android gets no usable home screen icon from WhatsApp's list (its only
  // "maskable" one is an SVG), so offer a PNG of the same logo, inlined.
  const appIcon = fetch(browser.runtime.getURL("app-icon.png"))
    .then((response) => response.blob())
    .then(
      (blob) =>
        new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        })
    );

  browser.webRequest.onBeforeRequest.addListener(
    ({ requestId }) => {
      const filter = browser.webRequest.filterResponseData(requestId);
      const chunks = [];
      filter.ondata = ({ data }) => chunks.push(data);
      filter.onstop = async () => {
        const original = new Blob(chunks);
        try {
          const manifest = JSON.parse(await original.text());
          manifest.theme_color = APP_COLOR;
          manifest.background_color = APP_COLOR;
          manifest.icons = [
            { src: await appIcon, sizes: "512x512", type: "image/png", purpose: "any maskable" },
          ];
          filter.write(new TextEncoder().encode(JSON.stringify(manifest)));
        } catch {
          filter.write(await original.arrayBuffer());
        }
        filter.close();
      };
    },
    { urls: ["https://web.whatsapp.com/data/manifest.json*"] },
    ["blocking"]
  );
}
