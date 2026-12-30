const { open } = require("./lib.cjs");

(async () => {
  const page = await open("admin", "Admin@2026", { width: 1440, height: 900 });
  page.on("response", (res) => { if (res.status() >= 400) console.log("HTTP_ERR", res.status(), res.url()); });
  await page.evaluate(() => { sessionStorage.clear(); location.hash = "#/logs"; });
  await page.waitForSelector('main table[aria-label="系统日志列表"]');
  await page.waitForTimeout(900);
  const results = [];

  // 1. 桌面列表视图
  const tableM = await page.evaluate(() => {
    const t = document.querySelector('main table[aria-label="系统日志列表"]');
    const tabs = [...document.querySelectorAll('main [role="tab"]')].map((x) => ({ text: x.textContent.trim(), selected: x.getAttribute("aria-selected") }));
    const opBtns = [...t.querySelectorAll("tbody tr")].flatMap((tr) => [...tr.querySelectorAll("td:last-child button")]);
    return {
      tabs,
      rows: t.querySelectorAll("tbody tr").length,
      filterBtn: !!document.querySelector('main button[aria-label="筛选"]'),
      colBtn: !!document.querySelector('main button[aria-label="列配置"]'),
      cardSwitch: !!document.querySelector('main button[aria-label="卡片视图"]'),
      searchPh: document.querySelector('main input[type="search"], main input[placeholder*="操作"]')?.getAttribute("placeholder") || "",
      detailCount: document.querySelectorAll('main table button[aria-label="查看详情"]').length,
      detailPureIcon: opBtns.every((b) => b.textContent.trim() === "" && b.getBoundingClientRect().width === 28),
      exportText: [...document.querySelectorAll("#page-header-actions button")].map((b) => b.textContent.trim()).join("|"),
      oldFilterBarGone: !(document.querySelector("main")?.innerText || "").includes("筛选出"),
      ov: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  await page.screenshot({ path: "docs/evidence/final/logs-listpage-table-1440.png", animations: "disabled" });
  results.push({ name: "日志列表视图", pass: tableM.rows > 0 && tableM.filterBtn && tableM.colBtn && tableM.cardSwitch && tableM.detailCount > 0 && tableM.detailPureIcon && tableM.oldFilterBarGone && tableM.ov === 0 && tableM.tabs.length === 2, ...tableM });

  // 2. 打开筛选栏并筛选「失败」
  await page.locator('main button[aria-label="筛选"]').click();
  await page.waitForTimeout(300);
  const filterFormOpen = await page.locator('form[aria-label="列表筛选条件"]').isVisible();
  await page.screenshot({ path: "docs/evidence/final/logs-listpage-filter-1440.png", animations: "disabled" });
  await page.locator('main button[aria-label="筛选"]').click();
  await page.waitForTimeout(250);

  // 3. 详情抽屉（点查看详情图标）
  await page.locator('main table button[aria-label="查看详情"]').first().click();
  await page.waitForTimeout(450);
  const detailOpen = await page.locator('[role="dialog"]').filter({ hasText: "日志详情" }).count() > 0;
  await page.screenshot({ path: "docs/evidence/final/logs-listpage-detail-1440.png", animations: "disabled" });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);
  const detailClosed = await page.locator('[role="dialog"]').count() === 0;
  results.push({ name: "筛选与详情", pass: filterFormOpen && detailOpen && detailClosed, filterFormOpen, detailOpen, detailClosed });

  // 4. 桌面卡片视图
  await page.locator('main button[aria-label="卡片视图"]').click();
  await page.waitForTimeout(500);
  const cardM = await page.evaluate(() => {
    const cards = [...document.querySelectorAll("main article")];
    const cbtns = cards.flatMap((c) => [...c.querySelectorAll("button")]);
    return {
      cards: cards.length,
      detailIcons: document.querySelectorAll('main article button[aria-label="查看详情"]').length,
      iconOnly: cbtns.every((b) => b.textContent.trim() === "" && Math.round(b.getBoundingClientRect().width) === 28),
      hasCardSort: (document.querySelector("main")?.innerText || "").includes("卡片排序"),
      colConfigHidden: !document.querySelector('main button[aria-label="列配置"]'),
    };
  });
  await page.screenshot({ path: "docs/evidence/final/logs-listpage-card-1440.png", animations: "disabled" });
  results.push({ name: "日志卡片视图", pass: cardM.cards > 0 && cardM.detailIcons === cardM.cards && cardM.iconOnly && !cardM.hasCardSort && cardM.colConfigHidden, ...cardM });

  // 5. 切到登录日志页签（在卡片视图下切换）再切回列表
  await page.locator('main [role="tab"]').filter({ hasText: "登录日志" }).click();
  await page.waitForTimeout(500);
  const loginCardM = await page.evaluate(() => ({
    cards: document.querySelectorAll("main article").length,
    tabSelected: [...document.querySelectorAll('main [role="tab"]')].find((x) => x.textContent.includes("登录日志"))?.getAttribute("aria-selected"),
    accountShown: document.querySelector("main")?.innerText.includes("admin"),
  }));
  await page.screenshot({ path: "docs/evidence/final/logs-listpage-login-card-1440.png", animations: "disabled" });
  await page.locator('main button[aria-label="列表视图"]').click();
  await page.waitForTimeout(400);
  const loginTableHeaders = await page.locator("main table thead th").allInnerTexts();
  results.push({ name: "登录日志页签卡片与列表", pass: loginCardM.cards > 0 && loginCardM.tabSelected === "true" && loginTableHeaders.some((h) => h.includes("客户端")), ...loginCardM, headers: loginTableHeaders });

  // 6. 移动端 390 默认卡片 + 列表
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { sessionStorage.clear(); location.hash = "#/logs"; });
  await page.reload();
  await page.waitForTimeout(2200);
  const m390 = await page.evaluate(() => ({
    cards: document.querySelectorAll("main article").length,
    detailIcons: document.querySelectorAll('main article button[aria-label="查看详情"]').length,
    ov: document.documentElement.scrollWidth - window.innerWidth,
  }));
  await page.screenshot({ path: "docs/evidence/final/logs-listpage-390.png", animations: "disabled" });
  results.push({ name: "日志移动端", pass: m390.cards > 0 && m390.detailIcons === m390.cards && m390.ov === 0, ...m390 });

  const pass = results.every((r) => r.pass) && page.errors.length === 0;
  console.log(JSON.stringify({ pass, errors: page.errors, results }, null, 2));
  await page.context().close();
  process.exit(pass ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
