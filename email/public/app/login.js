// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// Login: the account's page, the verifier, the gate, and the flight scene.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
const MAIL_PAGE = location.hostname === "email.inflite.ai" ? "https://inflite.ai/mail/standalone/" : location.origin + "/";
const VERIFIER_KEY = "inflite:signin-verifier";

const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const GATE = {
  signin: {
    text: "",
    button: "Sign in",
  },
  reauth: {
    text: "Mail asks you to confirm it’s you every 12 hours.",
    button: "Confirm it’s you",
  },
  notadmin: {
    text: "Mail is only for the site’s admin.",
    button: "Use another account",
  },
  passkey: {
    text: "Add a passkey to your account to use Mail, as Admin needs.",
    button: "Open your account",
  },
  // (Mail, or the account, couldn't be reached as Mail opened: not signed out, so nothing to sign in to)
  offline: {
    text: "",
    button: "Try Again",
  },
};

// The scene at the foot of the welcome: three bands of cloud, far to near, and a dotted route over them with a paper
// plane flying along it, round and round (at rest a third of the way along, for anyone who asks for less motion)
function flightScene() {
  const W = 1200, H = 460;
  const band = (base, amps, seed) => (x) => base - amps.reduce((y, a, i) => y + a * Math.sin(x / [210, 83, 37][i] + seed * (i + 1)), 0);
  const line = (f) => Array.from({ length: 61 }, (_, i) => `${i ? "L" : "M"}${((i / 60) * W).toFixed(1)} ${f((i / 60) * W).toFixed(1)}`).join("");
  const fill = (f, cls) => `<path class="${cls}" d="${line(f)}L${W} ${H}L0 ${H}Z"/>`;
  const route = "M-60 300C150 210 330 330 560 250S930 150 1260 230";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wrap = document.createElement("div");
  wrap.innerHTML = `<svg class="flight" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs><linearGradient id="f-route" x1="0" x2="1"><stop offset="0" stop-color="#6fb1ff"/><stop offset=".55" stop-color="#8f7bff"/><stop offset="1" stop-color="#c58bff"/></linearGradient>
      <radialGradient id="f-glow"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".4" stop-color="#8fb8ff" stop-opacity=".45"/><stop offset="1" stop-color="#6a7bff" stop-opacity="0"/></radialGradient></defs>
      ${fill(band(300, [40, 16, 7], 0.4), "f-far")}${fill(band(352, [44, 18, 8], 1.9), "f-mid")}${fill(band(404, [46, 20, 9], 3.7), "f-near")}
      <path class="f-route" id="f-path" d="${route}"/>
      <g class="f-plane"${still ? ' transform="translate(420 268) rotate(-12)"' : ""}>
        <circle r="30" fill="url(#f-glow)"/>
        <path class="f-paper" d="M16 0-14-11-8 0-14 11Z"/><path class="f-fold" d="M16 0-8 0"/>
        ${still ? "" : '<animateMotion dur="11s" begin="2.2s" repeatCount="indefinite" rotate="auto" fill="freeze"><mpath href="#f-path"/></animateMotion>'}
      </g></svg>`;
  return wrap.firstElementChild;
}

export { b64url, flightScene, GATE, MAIL_PAGE, VERIFIER_KEY };
