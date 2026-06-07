import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@snappdong/ui/styles.css";
import { Options } from "./Options.js";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Options />
    </StrictMode>,
  );
}
