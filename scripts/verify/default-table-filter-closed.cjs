const { open } = require("./lib.cjs");

(async () => {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch("http://127.0.0.1:3100/api/health"); if (r.ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  const page = await open("admin", "Admin@2026", { width: 1440, height: 900 });
  page.errors.length = 0;
  // 需要进入 ListPage 的桌面路由（日志/节假日无卡片切换，但日志也已接入 ListPage）
  const routes = ["/runway", "/patrol", "/alerts", "/badges", "/terminals", "/vehicles", "/auth-plans", "/personnel", "/users", "/roles", "/permissions", "/logs"];
  const results = [];

  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    for (const r of routes) {
      await page.evaluate(() => sessionStorage.clear());
      await page.evaluate((route) => { location.hash = "#" + route; }, r);
      await page.reload();
      await page.waitForTimeout(1500);
      const m = await page.evaluate(() => {
        const table = document.querySelector("main table");
        const filterForm = document.querySelector('form[aria-label="列表筛选条件"]');
        const tableViewBtn = document.querySelector('main button[aria-label="列表视图"]');
        const cardViewBtn = document.querySelector('main button[aria-label="卡片视图"]');
        const filterBtn = document.querySelector('main button[aria-label="筛选"]');
        return {
          filterOpen: !!filterForm && filterForm.offsetParent !== null,
          hasTable: !!table && table.offsetParent !== null,
          cards: document.querySelectorAll("main article").length,
          tablePressed: tableViewBtn ? tableViewBtn.getAttribute("aria-pressed") : null,
          cardPressed: cardViewBtn ? cardViewBtn.getAttribute("aria-pressed") : null,
          filterExpanded: filterBtn ? filterBtn.getAttribute("aria-expanded") : null,
          ovX: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      // 日志页以外的列表页均要求默认列表表格可见
      const expectTable = r !== "/logs" || true;
      const pass = !m.filterOpen && m.filterExpanded === "false" && m.hasTable === expectTable && m.ovX === 0;
      results.push({ vp: vp.width, route: r, pass, ...m });
    }
    await page.evaluate(() => { sessionStorage.clear(); location.hash = "#/badges"; });
    await page.reload();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `docs/evidence/final/default-table-closed-badges-${vp.width}.png`, animations: "disabled" });
    if (vp.width === 1440) {
      await page.evaluate(() => { location.hash = "#/runway"; });
      await page.waitForTimeout(1200);
      await page.screenshot({ path: "docs/evidence/final/default-table-closed-runway-1440.png", animations: "disabled" });
      // 展开筛选与切换卡片仍可正常交互
      await page.locator('main button[aria-label="筛选"]').click();
      await page.waitForTimeout(300);
      const openedAfterClick = await page.locator('form[aria-label="列表筛选条件"]').isVisible();
      await page.locator('main form[aria-label="列表筛选条件"] button').filter({ hasText: "收起" }).click();
      await page.waitForTimeout(300);
      const closedAfterClick = !(await page.locator('form[aria-label="列表筛选条件"]').count()) || !(await page.locator('form[aria-label="列表筛选条件"]').isVisible());
      await page.locator('main button[aria-label="卡片视图"]').click();
      await page.waitForTimeout(400);
      const cardsAfterSwitch = await page.locator("main article").count();
      results.push({ name: "交互切换验证", pass: openedAfterClick && closedAfterClick && cardsAfterSwitch > 0, openedAfterClick, closedAfterClick, cardsAfterSwitch });
    }
  }

  const pass = results.every((r) => r.pass) && page.errors.length === 0;
  console.log(JSON.stringify({ pass, total: results.length, failed: results.filter((r) => !r.pass), errors: page.errors }, null, 2));
  await page.context().close();
  process.exit(pass ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
