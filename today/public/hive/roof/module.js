import { hiveMarkup } from "./template.js";
import { createHiveClient } from "../assets/app.js";

export const CONTRACT = 1;
export const BUILD = "8.4.1";
export const NEWS = "Hive Local is now just Hive. The day brief keeps trying when a check fails on a weak signal, its written summary drops stock advice, and the card is tidier, with its stats beside the day’s figure.";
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
