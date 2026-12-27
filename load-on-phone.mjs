#!/usr/bin/env node
// Loads wa-web-mobile.xpi into Firefox for Android over USB as a temporary add-on.
// Needs: Firefox open on the phone, with Settings > Remote debugging via USB turned on.
// Usage: node load-on-phone.mjs          load (or reload) the extension
//        node load-on-phone.mjs --check  only check that Firefox is reachable
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import net from "node:net";
import { fileURLToPath } from "node:url";

const XPI = fileURLToPath(new URL("wa-web-mobile.xpi", import.meta.url));
const REMOTE = "/data/local/tmp/wa-web-mobile.xpi";
const sdkAdb = `${homedir()}/Android/Sdk/platform-tools/adb`;
const ADB = existsSync(sdkAdb) ? sdkAdb : "adb";
const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", timeout: 20000 }).trim();

let port;
function finish(message, code = 0) {
  if (port) try { adb("forward", "--remove", `tcp:${port}`); } catch {}
  console.log(message);
  process.exit(code);
}

const socketName = adb("shell", "cat /proc/net/unix")
  .split("\n")
  .map((l) => l.trim().split(/\s+/).pop())
  .find((n) => /org\.mozilla\.firefox\/.*firefox-debugger-socket$/.test(n));
if (!socketName) finish("NOT READY: open Firefox on the phone and turn on Settings > Remote debugging via USB.", 2);

const target = socketName.startsWith("@")
  ? `localabstract:${socketName.slice(1)}`
  : `localfilesystem:${socketName}`;
port = adb("forward", "tcp:0", target);
if (process.argv.includes("--check")) finish("READY: Firefox is reachable over USB.");

adb("push", XPI, REMOTE);
adb("shell", "chmod", "644", REMOTE);

setTimeout(() => finish("TIMED OUT: if the phone asks to allow the connection, tap Allow and run this again.", 1), 60000);
const conn = net.connect(Number(port), "127.0.0.1");
conn.on("error", (e) => finish(`FAILED: ${e.message}`, 1));
conn.on("close", () => finish("FAILED: Firefox closed the connection (was it denied on the phone?)", 1));
const send = (packet) => {
  const json = Buffer.from(JSON.stringify(packet));
  conn.write(Buffer.concat([Buffer.from(`${json.length}:`), json]));
};

let buffer = Buffer.alloc(0);
let addonsActor;
conn.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  for (;;) {
    const colon = buffer.indexOf(":");
    if (colon < 0) return;
    const length = Number(buffer.subarray(0, colon));
    if (buffer.length < colon + 1 + length) return;
    const packet = JSON.parse(buffer.subarray(colon + 1, colon + 1 + length));
    buffer = buffer.subarray(colon + 1 + length);
    if (packet.error) finish(`FAILED: ${packet.error}: ${packet.message}`, 1);
    else if (packet.applicationType) send({ to: "root", type: "getRoot" });
    else if (packet.addonsActor && !addonsActor) {
      addonsActor = packet.addonsActor;
      send({ to: addonsActor, type: "installTemporaryAddon", addonPath: REMOTE });
    } else if (packet.addon) finish(`LOADED: ${packet.addon.id}. Now open or refresh https://web.whatsapp.com on the phone.`);
  }
});
