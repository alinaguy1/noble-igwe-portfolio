/* Small persistent light/dark mode switch for the public portfolio. */
(() => {
  const KEY = "nobleigwe-theme";
  const root = document.documentElement;
  const saved = (() => { try { return localStorage.getItem(KEY); } catch (_) { return null; } })();
  if (saved === "light") root.dataset.theme = "light";

  function mount() {
    const nav = document.querySelector(".main-nav");
    if (!nav || nav.querySelector("[data-theme-toggle]")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "theme-toggle";
    button.setAttribute("data-theme-toggle", "");
    button.innerHTML = '<span class="theme-toggle-icon" aria-hidden="true">☼</span><span class="theme-toggle-label">Light mode</span>';
    button.setAttribute("aria-label", "Switch to light mode");
    button.addEventListener("click", () => {
      const light = root.dataset.theme !== "light";
      if (light) root.dataset.theme = "light";
      else delete root.dataset.theme;
      try { localStorage.setItem(KEY, light ? "light" : "dark"); } catch (_) {}
      button.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
      button.querySelector(".theme-toggle-icon").textContent = light ? "☾" : "☼";
      button.querySelector(".theme-toggle-label").textContent = light ? "Dark mode" : "Light mode";
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = light ? "#f7f7f5" : "#000000";
    });
    nav.append(button);
    if (root.dataset.theme === "light") {
      button.setAttribute("aria-label", "Switch to dark mode");
      button.querySelector(".theme-toggle-icon").textContent = "☾";
      button.querySelector(".theme-toggle-label").textContent = "Dark mode";
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
})();
