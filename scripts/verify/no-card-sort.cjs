const { open } = require("./lib.cjs");

(async () => {
  const routes = ["/runway", "/patrol", "/alerts", "/badges", "/terminals", "/vehicles", "/auth-plans", "/personnel", "/users", "/roles", "/permissions", "/logs", "/holidays"];
  const page = await open("admin", "Admin@2026", { width: 1440, height: 900 });
  const out = [];
  for (const r of routes) {
    await page.evaluate(() => sessionStorage.clear());
    await page.evaluate((route) => { location.hash = "#" + route; }, r);
    await page.waitForTimeout(1000);
    // 切换到卡片视图（有「卡片视图」切换按钮的列表页）
    const cardSwitch = page.locator('button[aria-label="卡片视图"]').first();
    let switched = false;
    if (await cardSwitch.count()) {
      await cardSwitch.click();
      await page.waitForTimeout(450);
      switched = true;
    }
    const m = await page.evaluate(() => ({
      ariaSortSelects: document.querySelectorAll('[aria-label="卡片排序"]').length,
      textHits: (document.querySelector("main")?.innerText || "").split("\n").filter((s) => s.trim() === "卡片排序").length,
      cards: document.querySelectorAll("main article").length,
      ov: document.documentElement.scrollWidth - window.innerWidth,
    }));
    if (r === "/badges") await page.screenshot({ path: "docs/evidence/final/no-card-sort-badges-1440.png", animations: "disabled" });
    out.push({ route: r, switched, ...m, pass: m.ariaSortSelects === 0 && m.textHits === 0 && m.ov === 0 && (!switched || m.cards > 0) });
  }
  // 390 窄屏默认卡片模式复核
  await page.setViewportSize({ width: 390, height: 844 });
  for (const r of ["/badges", "/alerts", "/vehicles"]) {
    await page.evaluate((route) => { sessionStorage.clear(); location.hash = "#" + route; }, r);
    await page.waitForTimeout(1000);
    const m = await page.evaluate(() => ({
      ariaSortSelects: document.querySelectorAll('[aria-label="卡片排序"]').length,
      textHits: (document.querySelector("main")?.innerText || "").split("\n").filter((s) => s.trim() === "卡片排序").length,
      cards: document.querySelectorAll("main article").length,
      ov: document.documentElement.scrollWidth - window.innerWidth,
    }));
    if (r === "/badges") await page.screenshot({ path: "docs/evidence/final/no-card-sort-badges-390.png", animations: "disabled" });
    out.push({ route: "mobile" + r, ...m, pass: m.ariaSortSelects === 0 && m.textHits === 0 && m.cards > 0 && m.ov === 0 });
  }
  const pass = out.every((x) => x.pass) && page.errors.length === 0;
  console.log(JSON.stringify({ pass, errors: page.errors, results: out }, null, 2));
  await page.context().close();
  process.exit(pass ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
