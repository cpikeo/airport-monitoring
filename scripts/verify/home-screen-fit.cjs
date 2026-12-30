const { open } = require("./lib.cjs");

(async () => {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch("http://127.0.0.1:3100/api/health"); if (r.ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  const page = await open("admin", "Admin@2026", { width: 1440, height: 900 });
  page.errors.length = 0;
  await page.evaluate(() => { sessionStorage.clear(); location.hash = "#/"; });
  await page.waitForTimeout(1800);

  const results = [];
  for (const vp of [{ width: 1280, height: 800 }, { width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1600, height: 900 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(800);
    const m = await page.evaluate(() => {
      const scroller = document.querySelector("main > div.overflow-auto");
      const sr = scroller.getBoundingClientRect();
      const panels = [...document.querySelectorAll("main section")].map((s) => {
        const r = s.getBoundingClientRect();
        return {
          label: (s.getAttribute("aria-label") || s.querySelector("h2")?.textContent || "").slice(0, 14),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          h: Math.round(r.height),
          ovY: s.scrollHeight - s.clientHeight,
          ovX: s.scrollWidth - s.clientWidth,
        };
      });
      const trend = panels.find((p) => p.label === "告警态势分析");
      const dev = panels.find((p) => p.label === "设备在线与准入健康");
      const todo = panels.find((p) => p.label === "我的风险与待办");
      const queue = panels.find((p) => p.label === "最新告警队列");
      // 队列滚动体检查
      const queueBody = [...document.querySelectorAll("main section")].find((s) => s.querySelector("h2")?.textContent === "最新告警队列")?.querySelector(".divide-y");
      const qOvY = queueBody ? queueBody.scrollHeight - queueBody.clientHeight : 999;
      // 图例最后一项是否在面板内
      const donutSvg = document.querySelector('main svg[aria-label="今日告警类别分布环形图"]');
      const donutPanel = donutSvg?.closest("div.grid > div");
      const legendLis = donutPanel ? [...donutPanel.querySelectorAll("li")] : [];
      const lastLegendBottom = legendLis.length ? legendLis[legendLis.length - 1].getBoundingClientRect().bottom : 0;
      const legendInside = donutPanel ? lastLegendBottom <= donutPanel.getBoundingClientRect().bottom + 1 : false;
      return {
        vpH: window.innerHeight,
        pageScrollY: scroller.scrollHeight - scroller.clientHeight,
        expectedBottom: window.innerHeight - 16,
        devBottom: dev?.bottom,
        queueBottom: queue?.bottom,
        alignDiff: dev && queue ? Math.abs(dev.bottom - queue.bottom) : 999,
        trendTop: trend?.top,
        todoTop: todo?.top,
        topAlignDiff: trend && todo ? Math.abs(trend.top - todo.top) : 999,
        trendOvY: trend?.ovY,
        todoOvY: todo?.ovY,
        qOvY,
        legendCount: legendLis.length,
        legendInside,
        ovX: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    await page.screenshot({ path: `docs/evidence/final/home-fit-final-${vp.width}x${vp.height}.png`, animations: "disabled" });
    const pass = m.pageScrollY <= 0 && m.alignDiff <= 1 && Math.abs(m.queueBottom - m.expectedBottom) <= 1 && m.topAlignDiff <= 1 && m.trendOvY <= 1 && m.todoOvY <= 1 && m.legendCount === 5 && m.legendInside && m.ovX === 0 && m.qOvY <= 2;
    results.push({ vp: `${vp.width}x${vp.height}`, pass, ...m });
  }

  // 交互验证：数据表切换、预警类别筛选（仅前端筛选，不触发写库）
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "数据表" }).click();
  await page.waitForTimeout(400);
  const tableViewOk = await page.locator('table[aria-label="最近 30 天告警数据表"]').isVisible();
  await page.screenshot({ path: "docs/evidence/final/home-fit-tableview-1440.png", animations: "disabled" });
  await page.getByRole("button", { name: "趋势与分布" }).click();
  await page.waitForTimeout(400);
  const chartBackOk = await page.locator('svg[aria-label="今日告警类别分布环形图"]').isVisible();
  results.push({ name: "数据表与图表切换", pass: tableViewOk && chartBackOk });

  // 移动端 390
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.waitForTimeout(2200);
  const m390 = await page.evaluate(() => ({ ovX: document.documentElement.scrollWidth - window.innerWidth, cards: document.querySelectorAll("main section").length }));
  await page.screenshot({ path: "docs/evidence/final/home-fit-final-390.png", animations: "disabled" });
  results.push({ vp: "390x844", pass: m390.ovX === 0 && m390.cards >= 4, ...m390 });

  const pass = results.every((r) => r.pass) && page.errors.length === 0;
  console.log(JSON.stringify({ pass, errors: page.errors, results }, null, 2));
  await page.context().close();
  process.exit(pass ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
