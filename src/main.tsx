import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AccessGate } from "./Access";
import { App } from "./App";
import { LockGate } from "./Lock";
import { consumeSetupLink } from "./github";
import "./styles.css";
import { applyPalette, applyTheme } from "./palette";
import { applyPlatform } from "./platform";

applyPlatform();
applyPalette();
applyTheme();

const fromLink = consumeSetupLink();

if (new URL(location.href).searchParams.has("r")) {
  const url = new URL(location.href);
  url.searchParams.delete("r");
  history.replaceState(history.state, "", url.toString());
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AccessGate>
      <LockGate>
        <App link={fromLink} />
      </LockGate>
    </AccessGate>
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
