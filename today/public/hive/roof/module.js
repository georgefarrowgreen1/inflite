import { hiveMarkup } from "./template.js";
import { createHiveClient } from "../assets/app.js";

export const CONTRACT = 1;
export const BUILD = "8.6.1";
export const NEWS = "Hive’s card on Today, fixed and in Liquid Glass: the figure and its words no longer run into the facts beside them, a fact the headline already says isn’t shown again, and Details is a glass button.";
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
