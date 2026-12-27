import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { consumeSetupLink, saveConfig } from "./github";
import "./styles.css";
import { applyPalette, applyTheme } from "./palette";
import { applyPlatform } from "./platform";

applyPlatform();
applyPalette();
applyTheme();

const fromLink = consumeSetupLink();
if (fromLink) saveConfig(fromLink);

if (new URL(location.href).searchParams.has("r")) {
  const url = new URL(location.href);
  url.searchParams.delete("r");
  history.replaceState(history.state, "", url.toString());
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
