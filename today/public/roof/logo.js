// InFlite's icon: the ground behind the mark, as chosen in Appearance and kept on this device.
// app.css draws every mark in the shell from html[data-logo]; the browser's own icons are set here.
const key = "inflite:logo";
export const logos = Object.freeze([["porcelain","Porcelain"],["daybreak","Daybreak"],["petal","Petal"]]);
const known = value => logos.some(([id]) => id === value);
const root = document.documentElement, dark = matchMedia("(prefers-color-scheme: dark)");

function read() {
  try { return localStorage.getItem(key); } catch { return null; }
}
let choice = read();
export const logoPreference = () => known(choice) ? choice : "porcelain";

function sync() {
  const logo = logoPreference(), mode = root.dataset.theme || (dark.matches ? "dark" : "light");
  root.dataset.logo = logo;
  // The Home Screen keeps one picture, taken as InFlite is added there, so it's always the light one.
  for (const [rel,href] of [["icon",`/logo/${logo}-${mode}.svg`],["apple-touch-icon",`/logo/${logo}-180.png`]]) {
    const link = document.querySelector(`link[rel="${rel}"]`);
    if (link && link.getAttribute("href") !== href) link.setAttribute("href",href);
  }
}
export function setLogo(value) {
  if (!known(value)) return;
  choice = value;
  try { localStorage.setItem(key,value); } catch {}
  sync();
}
addEventListener("inflite:appearance",sync);
dark.addEventListener("change",sync);
addEventListener("storage",event => {
  if (event.storageArea !== localStorage || (event.key && event.key !== key)) return;
  choice = read();
  sync();
  dispatchEvent(new Event("inflite:logo-storage"));
});
sync();
