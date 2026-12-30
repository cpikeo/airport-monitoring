const { open } = require("./lib.cjs");
const fs = require("fs");

(async () => {
  const results = [];
  const shotDir = "docs/evidence/final";
  const page = await open("admin", "Admin@2026", { width: 1440, height: 900 });
  page.failedUrls = [];
  page.on("requestfailed", (req) => page.failedUrls.push(`${req.url()} -> ${req.failure()?.errorText}`));

  const routes = [
    { path: "/badges", name: "工牌" },
    { path: "/alerts", name: "告警" },
    { path: "/runway", name: "跑道" },
    { path: "/auth-plans", name: "方案" },
    { path: "/vehicles", name: "车辆" },
  ];

  for (const r of routes) {
    await page.evaluate(() => sessionStorage.clear());
    await page.evaluate((p) => { location.hash = "#" + p; }, r.path);
    await page.waitForSelector('main table tbody tr', { timeout: 15000 });
    await page.waitForTimeout(900);
    const m = await page.evaluate(() => {
      const table = document.querySelector("main table");
      if (!table) return { hasTable: false };
      const heads = [...table.querySelectorAll("thead th")];
      const ai = heads.findIndex((h) => h.textContent.trim() === "操作");
      if (ai < 0) return { hasTable: true, hasOpCol: false };
      const rows = [...table.querySelectorAll("tbody tr")].slice(0, 10);
      const btns = rows.flatMap((tr) => {
        const tds = tr.querySelectorAll("td");
        return [...tds[ai].querySelectorAll("button")];
      });
      const noText = btns.every((b) => b.textContent.trim() === "");
      const allLabeled = btns.every((b) => (b.getAttribute("aria-label") || "").trim().length > 0);
      const allSvg = btns.every((b) => !!b.querySelector("svg"));
      const allSize7 = btns.every((b) => Math.round(b.getBoundingClientRect().width) === 28 && Math.round(b.getBoundingClientRect().height) === 28);
      const detailBtn = tdsFirstDetail(rows, ai);
      function tdsFirstDetail(rs, idx) {
        for (const tr of rs) {
          const b = tr.querySelectorAll("td")[idx]?.querySelector('button[aria-label="查看详情"]');
          if (b) return b;
        }
        return null;
      }
      return {
        hasTable: true,
        hasOpCol: true,
        btnCount: btns.length,
        detailCount: rows.map((tr) => tr.querySelectorAll("td")[ai].querySelectorAll('button[aria-label="查看详情"]').length).reduce((a, b) => a + b, 0),
        noText,
        allLabeled,
        allSvg,
        allSize7,
        actionColW: Math.round(heads[ai].getBoundingClientRect().width),
        ov: document.documentElement.scrollWidth - window.innerWidth,
        detailBtnInViewport: detailBtn ? detailBtn.getBoundingClientRect().right <= window.innerWidth : true,
      };
    });
    // 点击详情图标 -> 抽屉打开 -> Escape 关闭
    await page.locator('main table tbody button[aria-label="查看详情"]').first().click();
    await page.waitForTimeout(450);
    const drawerOpen = await page.locator('[role="dialog"]').count() > 0;
    if (r.path === "/badges") await page.screenshot({ path: `${shotDir}/icon-actions-badges-detail-1440.png`, animations: "disabled" });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(350);
    const drawerClosed = await page.locator('[role="dialog"]').count() === 0;
    // 悬停提示
    let tipText = "";
    const firstActionBtn = page.locator('main table tbody tr').first().locator('td:last-child button:not([disabled])').first();
    await firstActionBtn.hover();
    await page.waitForTimeout(420);
    tipText = (await page.locator('[role="tooltip"]').allInnerTexts()).join(" | ");
    await page.mouse.move(2, 2);
    await page.screenshot({ path: `${shotDir}/icon-actions-${r.path.slice(1)}-1440.png`, animations: "disabled" });
    results.push({ name: r.name, route: r.path, pass: m.hasTable && m.hasOpCol && m.btnCount > 0 && m.noText && m.allLabeled && m.allSvg && m.allSize7 && m.ov === 0 && drawerOpen && drawerClosed && tipText.length > 0 && page.errors.length === 0, ...m, drawerOpen, drawerClosed, tipText, errors: page.errors.slice() });
  }

  // 卡片视图图标化验证
  await page.evaluate(() => sessionStorage.clear());
  await page.evaluate(() => { location.hash = "#/badges"; });
  await page.waitForTimeout(1000);
  await page.locator('[role="radiogroup"] button, [role="group"] button').filter({ hasText: "卡片视图" }).first().click().catch(async () => {
    await page.getByRole("button", { name: "卡片视图" }).click();
  });
  await page.waitForTimeout(600);
  const cardM = await page.evaluate(() => {
    const cards = [...document.querySelectorAll("article")].slice(0, 6);
    const btns = cards.flatMap((c) => [...c.querySelectorAll("button")]);
    return {
      cardCount: cards.length,
      btnCount: btns.length,
      noText: btns.every((b) => b.textContent.trim() === ""),
      allSize7: btns.every((b) => Math.round(b.getBoundingClientRect().width) === 28),
      detailCount: cards.map((c) => c.querySelectorAll('button[aria-label="查看详情"]').length).reduce((a, b) => a + b, 0),
    };
  });
  await page.screenshot({ path: `${shotDir}/icon-actions-card-view-1440.png`, animations: "disabled" });
  results.push({ name: "卡片视图", pass: cardM.cardCount > 0 && cardM.noText && cardM.allSize7 && cardM.detailCount === cardM.cardCount && page.errors.length === 0, ...cardM });

  // 部门组织树表格图标化
  await page.evaluate(() => sessionStorage.clear());
  await page.evaluate(() => { location.hash = "#/departments"; });
  await page.waitForTimeout(1500);
  const deptM = await page.evaluate(() => {
    const t = document.querySelector('table[aria-label="部门组织树表格"]');
    if (!t) return { found: false };
    const btns = [...t.querySelectorAll("tbody tr")].slice(0, 5).flatMap((tr) => [...tr.querySelectorAll("td:last-child button")]);
    const textBtns = [...t.querySelectorAll("tbody td:last-child button")].filter((b) => b.textContent.trim() !== "");
    return { found: true, sampleBtns: btns.length, textBtnCount: textBtns.length, allSvg: btns.every((b) => !!b.querySelector("svg")) };
  });
  await page.screenshot({ path: `${shotDir}/icon-actions-dept-tree-1440.png`, animations: "disabled" });
  results.push({ name: "部门组织树", pass: deptM.found && deptM.sampleBtns > 0 && deptM.textBtnCount === 0 && deptM.allSvg, ...deptM });

  // 移动端 390
  await page.setViewportSize({ width: 390, height: 844 });
  for (const p of ["/badges", "/alerts"]) {
    await page.evaluate((route) => { sessionStorage.clear(); location.hash = "#" + route; }, p);
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('main button[aria-label="查看详情"]')];
      return { detailCount: btns.length, allIcon: btns.every((b) => b.textContent.trim() === "") && btns.every((b) => Math.round(b.getBoundingClientRect().width) === 28), ov: document.documentElement.scrollWidth - window.innerWidth };
    });
    await page.screenshot({ path: `${shotDir}/icon-actions-${p.slice(1)}-390.png`, animations: "disabled" });
    results.push({ name: `移动 ${p}`, pass: m.detailCount > 0 && m.allIcon && m.ov === 0 && page.errors.length === 0, ...m });
  }

  console.log(JSON.stringify({ failedUrls: page.failedUrls.slice(0, 10), results }, null, 2));
  fs.writeFileSync("docs/evidence/final/verify-row-icons.json", JSON.stringify(results, null, 2));
  await page.context().close();
  process.exit(results.every((r) => r.pass) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
