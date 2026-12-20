// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// Settings: each address's colour; and whether this phone or browser can have notifications.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
import { S } from "./state.js";

// ---------------------------------------------------------------------------
// Settings: your addresses on the domain (each one's name, colour, where its mail goes, whether it notifies, the
// default), what happens to mail to any other address, and your signature. A sheet of pages, as iOS Settings has it
// (parts/sheets.js, loaded as it's first opened; the profile menu, opened, asks for it ahead).
// ---------------------------------------------------------------------------

const ADDR_COLORS = { blue: "#2f6cf0", green: "#1fa75a", orange: "#f08a1c", pink: "#e8457f", purple: "#8a5cf0", teal: "#1b9e9a", grey: "#6b7389" };
// (the signature for mail from an address: its own, else the one for every address)
const sigFor = (email) => (S.me?.addresses || []).find((a) => a.email === String(email || "").toLowerCase())?.signature || S.me?.signature || "";
const addrColor = (email) => ADDR_COLORS[(S.me?.addresses || []).find((a) => a.email === String(email || "").toLowerCase())?.color] || null;

// ---------------------------------------------------------------------------
// Notifications: new mail from people (and conversations back from Later), on this phone or browser.
// On iPhone and iPad, only Mail opened from the Home Screen can have them.
// ---------------------------------------------------------------------------

const PUSH_OK = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export { ADDR_COLORS, addrColor, PUSH_OK, sigFor };
