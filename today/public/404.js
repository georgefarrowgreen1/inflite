// A missing page can appear on any InFlite host, including before sign-in.
// Honour the saved light/dark choice without starting the application.
try {
  const saved = localStorage.getItem("inflite:appearance:v1");
  const appearance = (saved && JSON.parse(saved)?.appearance) || localStorage.getItem("today:appearance");
  if (appearance === "light" || appearance === "dark") {
    document.documentElement.dataset.theme = appearance;
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.content = appearance === "dark" ? "#101210" : "#f8f9f6";
    }
  }
} catch {}

const pauseArt = () => document.documentElement.toggleAttribute("data-motion-paused", document.hidden);
pauseArt();
document.addEventListener("visibilitychange", pauseArt);
document.addEventListener("DOMContentLoaded", () => {
  const back = document.querySelector("#back");
  if (!back) return;
  back.addEventListener("click", () => {
    if (history.length > 1 && document.referrer) history.back();
    else location.assign(document.querySelector("a.button.primary")?.href || "https://inflite.ai/");
  });
  back.hidden = false;
});
