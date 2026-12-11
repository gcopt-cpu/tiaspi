/** Renders the app icons (public/icon-192.png, icon-512.png) with Playwright: original frame + the letter U+2C80. */
import { chromium } from "@playwright/test";
import fs from "node:fs";
const font = fs.readFileSync("node_modules/@fontsource/noto-sans-coptic/files/noto-sans-coptic-coptic-400-normal.woff2").toString("base64");
const letter = String.fromCodePoint(0x2c80);
const html = (s) => `<html><body style="margin:0"><style>@font-face{font-family:C;src:url(data:font/woff2;base64,${font})}</style>
<div style="width:${s}px;height:${s}px;background:#f6f1e7;display:grid;place-items:center;position:relative">
<svg viewBox="0 0 88 88" style="position:absolute;inset:${s * 0.08}px"><rect x="6" y="6" width="76" height="76" fill="none" stroke="#9a2617" stroke-width="2.4"/><rect x="11" y="11" width="66" height="66" fill="none" stroke="#9a2617" stroke-width="1"/></svg>
<span lang="cop" style="font-family:C;font-size:${s * 0.5}px;color:#9a2617;position:relative;top:-${s * 0.03}px">${letter}</span></div></body></html>`;
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
for (const s of [192, 512]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(html(s));
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `public/icon-${s}.png` });
}
await b.close();
console.log("icons written");
