import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import postcss, { type AtRule, type Rule } from "postcss";

const DARK = /\(\s*prefers-color-scheme:\s*dark\s*\)/;

function scope(selector: string, attr: string): string {
  const m = selector.match(/^(html|:root)((?:\[[^\]]*\]|:[\w-]+(?:\([^)]*\))?|\.[\w-]+)*)/);
  if (m) return `${m[0]}:where(${attr})${selector.slice(m[0].length)}`;
  return `:where(html${attr}) ${selector}`;
}

function rewrite(node: AtRule, attr: string) {
  node.walkRules((rule: Rule) => {
    if (rule.parent && rule.parent.type === "atrule" && /keyframes/.test((rule.parent as AtRule).name)) return;
    rule.selectors = rule.selectors.map((s) => scope(s.trim(), attr));
  });
}

function themeChoice(): Plugin {
  return {
    name: "theme-choice",
    enforce: "pre",
    transform(code, id) {
      if (!id.split("?")[0].endsWith("/src/styles.css")) return null;
      const root = postcss.parse(code);
      root.walkAtRules("media", (at) => {
        if (!DARK.test(at.params) || (at as AtRule & { done?: boolean }).done) return;
        const forced = at.clone();
        const rest = at.params.replace(DARK, "").replace(/^\s*and\s+|\s+and\s*$/g, "").trim();
        rewrite(at, ':not([data-tema="chiaro"])');
        (at as AtRule & { done?: boolean }).done = true;
        rewrite(forced, '[data-tema="scuro"]');
        if (rest) {
          forced.params = rest;
          (forced as AtRule & { done?: boolean }).done = true;
          at.after(forced);
        } else {
          at.after(forced.nodes ?? []);
        }
      });
      return { code: root.toString(), map: null };
    },
  };
}

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://api.github.com",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

function contentPolicy(): Plugin {
  return {
    name: "content-policy",
    apply: "build",
    transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" }],
  };
}

export default defineConfig({
  base: "./",
  plugins: [contentPolicy(), themeChoice(), react(), tailwindcss()],
  build: { target: "es2020", chunkSizeWarningLimit: 900 },
});
