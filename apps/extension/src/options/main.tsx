import { WithAbout } from "../About.js";
import { themeReady } from "../ThemePicker.js";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@snappdong/ui/styles.css";
import { Options } from "./Options.js";

const root = document.getElementById("root");
if (root) {
  void themeReady.then(() =>
    createRoot(root).render(
      <StrictMode>
        <WithAbout settings>
          <Options />
        </WithAbout>
      </StrictMode>,
    ),
  );
}
