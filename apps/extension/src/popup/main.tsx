import { themeReady } from "../ThemePicker.js";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@snappdong/ui/styles.css";
import { App } from "./App.js";

// In the popped-out window (?popout=1), present the UI centered like a webpage
// instead of a corner-pinned popup. Set before first paint to avoid a flash.
try {
  if (new URLSearchParams(location.search).has("popout")) {
    document.documentElement.classList.add("dd-popout");
  }
} catch {
  /* ignore */
}

const root = document.getElementById("root");
if (root) {
  void themeReady.then(() =>
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  );
}
