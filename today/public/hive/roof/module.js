import { hiveMarkup } from "./template.js";
import { createHiveClient } from "../assets/app.js";

export const CONTRACT = 1;
export const BUILD = "8.5.2";
export const NEWS = "On Today, Hive’s card is one card in the morning too: when the day’s card has a button, such as Ride Then, the button comes along into Hive’s card.";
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
