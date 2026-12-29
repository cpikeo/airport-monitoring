/** 端到端回归：node tests/e2e-api.mjs [baseUrl]。会复位演示数据。 */
const BASE = process.argv[2] ?? "http://localhost:3000";
let failed = 0, passed = 0;
const check = (name, ok, extra = "") => {
  ok ? passed++ : failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${extra}`}`);
};
async function call(token, path, body) {
  const r = await fetch(`${BASE}/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(token ? { "x-session": token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json() };
}
const login = async (account) => (await call(null, "login", { account, password: "Airport@2026", code: "582941" })).body.token;

const admin = await login("admin");
check("管理员登录", !!admin);
check("错误密码被拒", (await call(null, "login", { account: "admin", password: "x", code: "582941" })).status === 401);
check("未登录读取被拒", (await call(null, "state")).status === 401);
await call(admin, "reset", {});
const [tower, liu, zhao, viewer] = [await login("tower"), await login("liuyang"), await login("zhaomin"), await login("viewer")];

const state = async (t = admin) => (await call(t, "state")).body;
const form = (o = {}) => ({ unit: "", otherUnit: "", reason: "", otherReason: "", causes: [], start: "", end: "", people: [], vehicles: [], time: "", note: "", result: "", items: [], detail: "", code: "", unsafe: "", direction: "", position: "", answers: ["", "", ""], seen: [], killed: [], ...o });
let n = 0;
const run = async (t, id, action, f = {}, key) => {
  const s = await state(t);
  const j = s.board.jobs.find((x) => x.id === id);
  return call(t, "runway", { id, version: j?.history.length, action, form: form(f), key: key ?? `k${Date.now()}-${n++}` });
};
const min = (s) => s.now.slice(0, 16).replace(" ", "T");
const plus = (m, k) => new Date(Date.parse(m + "Z") + k * 60000).toISOString().slice(0, 16);
const ENTRY = ["航空器动态", "明确占用跑道时间", "明确进跑道路线", "打开跑道占用标识灯"];
const EXIT = ["关闭跑道占用标识灯"];
const job = async (id, t = admin) => (await state(t)).board.jobs.find((j) => j.id === id);

const s0 = await state();
check("种子业务与台账已载入", s0.board.jobs.length === 3 && s0.data.alerts.length >= 14);
check("申请人看不到审计日志与账号", (await state(liu)).data.logs.length === 0 && (await state(liu)).data.users.length === 0);
check("版本未变时返回轻量响应", (await call(admin, `state?since=${s0.version}`)).body.unchanged === true);

const alert = s0.data.alerts[0];
const upd = { op: "update", collection: "alerts", key: alert.id, data: { ...alert, status: "已确认" } };
check("查看人员不能改告警", (await call(viewer, "records", upd)).status === 403);
check("申请人不能改人员台账", (await call(liu, "records", { op: "delete", collection: "persons", key: "P-1001" })).status === 403);
check("任何人不能直接写审计日志", (await call(admin, "records", { op: "delete", collection: "logs", key: "9000" })).status === 403);
check("塔台可处置告警", (await call(tower, "records", upd)).status === 200);
check("重复编号创建被拒", (await call(admin, "records", { op: "create", collection: "alerts", key: alert.id, data: alert })).status === 409);

const patrol = s0.board.jobs.find((j) => j.patrol);
let r = await run(liu, undefined, "create");
check("非巡检人员不能新建巡检", r.status === 422, JSON.stringify(r.body));
r = await run(liu, patrol.id, "review", { result: "同意", items: ENTRY, people: ["P-1004"] });
check("申请人不能审批", r.status === 422);
r = await run(tower, patrol.id, "review", { result: "同意", items: ENTRY.slice(1), people: ["P-1004"] });
check("进入确认须逐项人工确认", r.status === 422);
r = await run(tower, patrol.id, "review", { result: "同意", items: ENTRY, people: ["P-1004"] });
check("塔台批准进入", r.status === 200, JSON.stringify(r.body));
check("批准后跑道锁定", (await state()).board.lock?.id === patrol.id);

let now = min(await state());
r = await run(liu, undefined, "pre", { unit: "场务", reason: "例行检查", start: plus(now, 5), end: plus(now, 60), people: ["P-1003"] });
check("锁定期间禁止新申请", r.status === 422 && /锁定/.test(r.body.error), r.body.error);

now = min(await state());
const k = "idem-1";
r = await run(zhao, patrol.id, "instruction", { time: now, direction: "19", position: "A" }, k);
check("登记进入跑道（含方向与等待位置）", r.status === 200, r.body.error);
r = await call(zhao, "runway", { id: patrol.id, version: 0, action: "instruction", form: form(), key: k });
check("相同幂等键不重复办理", r.status === 200 && r.body.id === patrol.id);
let s = await state();
const short = patrol.id.slice(0, 6).toUpperCase();
check("进出台账同步为进行中", s.data.runway.find((x) => x.id === `RWY-${short}`)?.status === "进行中");
for (const [a, f] of [["first", { result: "是" }], ["second", { result: "是" }], ["birds", { result: "是", seen: [{ name: "白鹭", count: 6, note: "" }], killed: [] }]]) {
  r = await run(zhao, patrol.id, a, f);
  check(`巡检步骤 ${a}`, r.status === 200, r.body.error);
}
now = min(await state());
r = await run(zhao, patrol.id, "exit", { items: ["道面正常、无异物"], result: "否", code: "5/5/5", time: now });
check("不适航须填写原因", r.status === 422);
r = await run(zhao, patrol.id, "exit", { items: ["道面正常、无异物"], result: "是", code: "6/6/6", time: now });
check("退出适航报告", r.status === 200, r.body.error);
check("确认退出前仍锁定", (await state()).board.lock?.id === patrol.id);
r = await run(tower, patrol.id, "review", { result: "确认退出", items: EXIT, people: ["P-1004"] });
check("塔台确认退出", r.status === 200, r.body.error);
check("解除锁定", !(await state()).board.lock);
now = min(await state());
r = await run(zhao, patrol.id, "handover", { result: "移交", time: now });
check("地面保护区移交", r.status === 200, r.body.error);
s = await state();
check("巡检业务已完成", (await job(patrol.id)).state === "已完成");
check("巡检台账同步且记录鸟情", s.data.patrol.find((x) => x.id === `PT-${short}`)?.findings === 6);

const pre = s.board.jobs.find((j) => j.state === "待预申请审批");
check("不同意须填原因", (await run(tower, pre.id, "review", { result: "不同意" })).status === 422);
check("驳回预申请", (await run(tower, pre.id, "review", { result: "不同意", note: "时段冲突" })).status === 200);
now = min(await state());
r = await run(liu, pre.id, "pre", { unit: "场务", reason: "例行检查", start: plus(now, 90), end: plus(now, 150), people: ["P-1003"] });
check("修改重提生成新记录", r.status === 200 && r.body.id !== pre.id, r.body.error);
check("原记录标记已重提", (await job(pre.id)).state === "已重提");
check("管理员操作日志已写入", (await state()).data.logs.some((l) => l.action === "地面保护区移交"));
check("查看人员不能复位", (await call(viewer, "reset", {})).status === 403);
check("管理员复位演示数据", (await call(admin, "reset", {})).status === 200);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
