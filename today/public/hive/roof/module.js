import { hiveMarkup } from "./template.js";
import { createHiveClient } from "../assets/app.js";

export const CONTRACT = 1;
export const BUILD = "9.3.2";
export const NEWS = "Hive 9.3: Hive sees. Read the text in a photo on this device, correct it, and save it as a note or an event; dates like 9 January are now read as that date; and Share sends an answer to the share sheet.";
export const SECTIONS = [["conversations", "Conversations"]];

export function mount(root, fw) {
  // This is trusted application markup. User/model text is rendered with DOM
  // text nodes in the client; no model content enters this template.
  const template = document.createElement("template");
  template.innerHTML = hiveMarkup();
  root.replaceChildren(template.content.cloneNode(true));
  root.classList.add("hive-app", "hive-native", "session-check");
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", "Hive conversations");
  root.querySelector(".hive-sky")?.remove();
  const header = root.querySelector(".hive-header");
  if (header) { header.hidden = true; header.setAttribute("aria-hidden", "true"); }
  return createHiveClient(root, { fw });
}
