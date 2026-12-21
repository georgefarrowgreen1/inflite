import { hiveMarkup } from "./template.js";
import { createHiveClient } from "../assets/app.js";

export const CONTRACT = 1;
export const BUILD = "10.1.1";
export const NEWS = "Sync between your devices: your History and memories on your iPhone, iPad and Mac, end to end encrypted, so InFlite can’t read them. Turn it on in Hive settings and keep the recovery key it shows you. Add a device with the recovery key, or approve it from one that already syncs by matching words on both screens.";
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
