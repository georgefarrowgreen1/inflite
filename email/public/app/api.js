// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// Talking to the server: its errors and uploads; and the Home Screen app's own fit, and the theme's colour.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
import { EMBED } from "./state.js";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// A message going with its files (or a draft with them): given up on only once its upload has stopped moving for half a
// minute, not after 20 seconds whatever (a few photos take longer than that to go up from a phone), by XMLHttpRequest,
// which says how far an upload's got as fetch can't; once it's all up, a minute for Mail's answer (sending it on takes
// a while too). → a Response, as fetch's
function upload(method, path, headers, body) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    let timer = 0;
    const giveUpIn = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => x.abort(), ms);
    };
    x.open(method, path);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = () => giveUpIn(30000);
    x.upload.onload = () => giveUpIn(60000);
    x.onload = () => (clearTimeout(timer), resolve(new Response(x.responseText || null, { status: x.status })));
    x.onerror = x.onabort = () => (clearTimeout(timer), reject(new Error("Not sent")));
    giveUpIn(30000);
    x.send(body);
  });
}

const STANDALONE = (() => {
  try {
    return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  } catch {
    return false;
  }
})();

// On the Home Screen, iOS can lay the page out shorter than the screen (the height a Safari toolbar would take), and
// can change its mind on its own (after a while away, or the keyboard), so the tab bar sits high with a band under
// it: there (an iPhone or iPad, filling the screen), Mail is always sized to the screen itself
// (not in the hub's frame, which is the size the hub's page gives it, never the screen's)
let viewH = () => window.innerHeight;
if (navigator.standalone === true && screen.width && screen.height && !EMBED) {
  const root = document.documentElement;
  const behindBar = () => { if (!matchMedia("(orientation: portrait)").matches) return true; const p = document.createElement("div"); p.style.cssText = "position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none"; document.body.appendChild(p); const t = p.offsetHeight; p.remove(); return t > 0; };
  const fit = () => {
    const portrait = matchMedia("(orientation: portrait)").matches;
    const w = portrait ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    const h = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    // (only when the window is the whole screen, not an iPad window beside another app)
    // (and only when the page itself fills it, running up behind the status bar: a link from another Home Screen app
    // opens in iOS's own small browser, still "standalone" but under its bar, with no status bar inset, where sized
    // to the screen the page ran off its foot, Sign in with it)
    const whole = Math.abs(window.innerWidth - w) < 2 && behindBar();
    root.classList.toggle("fullscreen-fix", whole);
    if (whole) root.style.setProperty("--screen-h", `${h}px`);
    if (window.scrollY) window.scrollTo(0, 0);
  };
  fit();
  viewH = () => (root.classList.contains("fullscreen-fix") ? document.body.clientHeight : window.innerHeight);
  for (const ev of ["resize", "pageshow", "focus"]) window.addEventListener(ev, fit);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && fit());
  window.addEventListener("orientationchange", () => setTimeout(fit, 300));
  // (the page now taller than iOS's window, it could be scrolled, by focus or script: kept where it belongs)
  window.addEventListener("scroll", () => {
    if (window.scrollY && root.classList.contains("fullscreen-fix")) window.scrollTo(0, 0);
  });
}

// The look, as the account has it (its page's Appearance, for every app on the site): Automatic, Light or Dark, kept
// in this browser too, so theme.js has it for the first frame next time
const THEME_COLOR = { dark: "#101210", light: "#f8f9f6" };
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
};

export { ApiError, isDark, STANDALONE, THEME_COLOR, upload, viewH };
