const { chromium } = require("playwright");
const BASE = "http://127.0.0.1:3100";
async function open(account, password, viewport = { width: 1920, height: 1080 }, extra = {}) {
  const browser = open.browser ||= await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const context = await browser.newContext({ viewport, ...extra });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push("PAGEERROR " + e.message));
  page.on("console", (m) => m.type() === "error" && page.errors.push(m.text().slice(0, 200)));
  await page.goto(BASE);
  const api = (url, data) => page.evaluate(async ([url, data]) => { const r = await fetch(url, data ? { method: "POST", headers: { "content-type": "application/json", "x-app": "1" }, body: JSON.stringify(data) } : {}); return { status: r.status, body: await r.json() }; }, [url, data]);
  if (account) {
    const a = await api("/api/auth", { action: "password", account, password });
    const v = await api("/api/auth", { action: "verify", account, password, code: a.body.demoCode });
    if (v.status !== 200) throw new Error("login failed " + JSON.stringify([a, v]));
    await page.reload();
  }
  page.api = api;
  return page;
}
module.exports = { open, BASE };
