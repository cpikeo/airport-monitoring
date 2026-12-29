const { open, BASE } = require("./lib.cjs");
const out = [];
const check = (n, ok, info = "") => out.push(`${ok ? "PASS" : "FAIL"} ${n} ${ok ? "" : info}`);
const step = async (n, fn) => { try { await fn(); } catch (e) { check(n, false, e.message.split("\n").slice(0, 3).join(" ")); } };
(async () => {
  const a = await open(null, null, { width: 1366, height: 768 });
  const st = async (p) => (await p.api("/api/state")).body;
  await step("login UI + first password change", async () => {
    await a.getByLabel("登录账号").fill("newuser");
    await a.locator('input[autocomplete="current-password"]').fill("Init@2026");
    await a.getByRole("button", { name: "下一步" }).click();
    const code = await a.locator("b.num.text-sm").innerText();
    await a.getByLabel("手机验证码").fill(code);
    await a.getByRole("button", { name: "验证并登录" }).click();
    await a.locator('input[autocomplete="new-password"]').first().fill("NewPass2026");
    await a.locator('input[autocomplete="new-password"]').nth(1).fill("NewPass2026");
    await a.getByRole("button", { name: "保存并登录" }).click();
    await a.getByText("今日预警概览").waitFor({ timeout: 8000 });
    check("login UI + first password change", true);
    await a.goto(`${BASE}/#/users`); await a.getByText("没有访问权限").waitFor({ timeout: 5000 });
    check("unauthorised admin page blocked", true);
  });
  const m = await open("apply", "Demo@2026", { width: 390, height: 844 }, { isMobile: true, hasTouch: true });
  await step("mobile pre-application via UI", async () => {
    // 先确保无锁定
    await m.goto(`${BASE}/#/mobile`); await m.waitForTimeout(800);
    const before = (await st(m)).board.jobs.length;
    const locked = !!(await st(m)).board.lock;
    if (locked) {
      check("locked runway disables pre-apply tile", await m.getByRole("button", { name: /跑道预申请 跑道锁定/ }).isDisabled());
      return;
    }
    await m.getByRole("button", { name: "跑道预申请", exact: true }).click();
    await m.getByRole("button", { name: "场务", exact: true }).click();
    await m.getByRole("button", { name: "例行检查" }).click();
    const now = (await st(m)).board.now; const t = (x) => new Date(Date.parse(now + "Z") + x * 60000).toISOString().slice(0, 16);
    await m.getByLabel("开始时间").fill(t(30)); await m.getByLabel("结束时间").fill(t(60));
    await m.getByRole("button", { name: "请选择作业人员" }).click();
    await m.locator("label", { hasText: "刘洋" }).locator("input").check();
    await m.getByRole("button", { name: /确定/ }).click();
    await m.getByRole("button", { name: "提交跑道预申请" }).click(); await m.waitForTimeout(1500);
    check("mobile pre-application via UI", (await st(m)).board.jobs.length === before + 1);
  });
  await step("mobile draft preserved", async () => {
    await m.goto(`${BASE}/#/mobile`); await m.reload(); await m.waitForTimeout(800);
    const tile = m.getByRole("button", { name: "跑道预申请", exact: true });
    if (!(await tile.count())) return;
    await tile.click(); await m.getByRole("button", { name: "车队" }).click();
    await m.getByRole("button", { name: "返回" }).click(); await tile.click();
    check("mobile draft preserved", (await m.getByRole("button", { name: "车队" }).getAttribute("aria-pressed")) === "true");
  });
  const admin = await open("admin", "Admin@2026", { width: 1366, height: 768 });
  await step("admin add person with account", async () => {
    await admin.goto(`${BASE}/#/personnel`); await admin.getByRole("button", { name: "新增人员" }).click();
    const d = admin.getByRole("dialog");
    await d.getByLabel("姓名").fill("测试员"); await d.getByLabel("工号").fill("BS9001"); await d.getByLabel("联系电话").fill("13900001111");
    await d.locator("select").selectOption("场务保障部"); await d.getByLabel("岗位").fill("场务巡检员");
    await d.getByRole("checkbox", { name: "同时创建系统账号" }).click(); await d.getByLabel("系统用户名").fill("tester1");
    await d.getByRole("button", { name: "确定" }).click();
    await admin.getByText("一次性初始密码").waitFor({ timeout: 8000 });
    check("admin add person with account", true);
    await admin.getByRole("button", { name: "我已记录" }).click();
  });
  await step("admin mark alert handled via UI", async () => {
    await admin.goto(`${BASE}/#/alerts`); await admin.waitForTimeout(800);
    const before = (await st(admin)).data.alerts.filter((x) => x.status === "已关闭").length;
    await admin.getByRole("button", { name: "标记已处置" }).and(admin.locator(":enabled")).first().click();
    await admin.getByRole("dialog").getByRole("button", { name: "确定" }).click(); await admin.waitForTimeout(1500);
    check("admin mark alert handled via UI", (await st(admin)).data.alerts.filter((x) => x.status === "已关闭").length === before + 1);
  });
  await step("plan publish via UI", async () => {
    await admin.goto(`${BASE}/#/auth-plans`); await admin.waitForTimeout(800);
    await admin.getByRole("button", { name: "预览发布" }).and(admin.locator(":enabled")).first().click();
    await admin.getByRole("dialog").getByRole("button", { name: "发布", exact: true }).click(); await admin.waitForTimeout(1500);
    check("plan publish via UI", (await st(admin)).data.plans.some((p) => p.code === "PLAN-002" && p.state === "已发布"));
  });
  for (const r of ["", "runway", "badges", "departments", "holidays"]) {
    await admin.goto(`${BASE}/#/${r}`); await admin.waitForTimeout(900);
    const o = await admin.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`1366 no page overflow /${r}`, o <= 1, o);
    if (r === "runway") await admin.screenshot({ path: "/tmp/a-runway.png" });
  }
  await step("tower approval in cockpit UI", async () => {
    const t = await open("tower", "Demo@2026");
    await t.goto(`${BASE}/#/cockpit`); await t.locator(".ck-ops").waitFor({ timeout: 20000 });
    const before = (await st(t)).board.jobs.filter((j) => j.state === "待预申请审批").length;
    await t.locator(".ck-queue", { hasText: "预申请进入跑道审批" }).click();
    await t.locator(".ck-opspanel").getByRole("checkbox", { name: "同意", exact: true }).click();
    await t.locator(".ck-opspanel").getByRole("button", { name: "提交审批" }).click(); await t.waitForTimeout(2500);
    check("tower approval in cockpit UI", (await st(t)).board.jobs.filter((j) => j.state === "待预申请审批").length === before - 1);
    await t.screenshot({ path: "/tmp/ck9.png" });
  });
  await step("logout ends session", async () => {
    await admin.api("/api/auth", { action: "logout" });
    check("logout ends session", (await admin.api("/api/state")).status === 401);
  });
  console.log(out.join("\n"));
  const errs = [a, m, admin].flatMap((p) => p.errors).filter((e) => !/401|400|arcgisonline|Failed to load resource/.test(e));
  console.log("console errors:", errs.slice(0, 5));
  await (await open.browser).close();
})();
