import { NextResponse } from "next/server";
import { writeState, type State } from "@/server/store";
import { COOKIE, cookieOptions, sameOrigin, sessionToken } from "@/server/session";
import { hashPassword, sixDigits, token, verifyPassword } from "@/server/crypto";
import { nowMinute } from "@/server/time";

const demo = process.env.DEMO_MODE !== "false";
type Out = { body: Record<string, unknown>; status?: number; session?: string };

function loginLog(s: State, account: string, method: string, ok: boolean, note: string, req: Request) {
  const user = s.users.find((u) => u.account === account);
  s.loginLogs.unshift({
    id: `L-${Date.now().toString(36)}${s.loginLogs.length}`, time: nowMinute(), account, name: user?.name ?? "—", method,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0] ?? "—", client: /Mobile/i.test(req.headers.get("user-agent") ?? "") ? "移动端浏览器" : "桌面浏览器",
    result: ok ? "成功" : "失败", note, ended: "",
  });
}
const fail = (error: string, status = 400): Out => ({ body: { error }, status });

export async function POST(req: Request) {
  if (!(await sameOrigin())) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
  const current = await sessionToken();
  try {
    const b = await req.json();
    const account = String(b.account ?? "").trim().slice(0, 40);
    // 失败记录需要落库，因此业务失败以返回值表达而非抛错回滚
    const out = await writeState<Out>((s) => {
      const now = Date.now();
      s.sessions = s.sessions.filter((x) => x.until > now);
      if (b.action === "logout") {
        const sess = s.sessions.find((x) => x.token === current);
        if (sess) {
          const log = s.loginLogs.find((l) => l.account === sess.account && l.result === "成功" && !l.ended);
          if (log) log.ended = nowMinute();
          s.sessions = s.sessions.filter((x) => x.token !== current);
        }
        return { body: { ok: true }, session: "" };
      }
      const user = s.users.find((u) => u.account === account);
      const cred = s.creds.find((c) => c.account === account);
      let otp = s.otps.find((o) => o.account === account);
      if (otp?.lockedUntil > now) return fail("尝试次数过多，请 10 分钟后再试", 429);
      const strike = (message: string, method: string) => {
        if (!otp) s.otps.push((otp = { account, fails: 0 }));
        otp.fails = (otp.fails ?? 0) + 1;
        if (otp.fails >= 5) Object.assign(otp, { fails: 0, lockedUntil: now + 600_000, code: "" });
        loginLog(s, account, method, false, message, req);
        return fail(message);
      };
      if (b.action === "password") {
        if (!user || !cred || !verifyPassword(String(b.password ?? ""), cred.salt, cred.hash)) return strike("账号或密码错误", "账号密码");
        if (!user.enabled) return strike("账号已禁用", "账号密码");
        if (cred.mustChange && cred.expires && cred.expires < nowMinute()) return strike("初始密码已过期，请联系管理员重置", "账号密码");
        if (!demo) return fail("短信网关未配置，无法发送验证码", 503);
        if (!otp) s.otps.push((otp = { account, fails: 0 }));
        if (!(otp.sentAt > now - 60_000 && otp.code)) Object.assign(otp, { code: sixDigits(), sentAt: now, until: now + 300_000 });
        const p = String(user.otpPhone ?? user.phone);
        return { body: { ok: true, phone: `${p.slice(0, 3)}****${p.slice(-4)}`, demoCode: otp.code, resendIn: Math.ceil((otp.sentAt + 60_000 - now) / 1000) } };
      }
      // verify / change：两步都要求密码与验证码同时有效
      if (!user?.enabled || !cred || !verifyPassword(String(b.password ?? ""), cred.salt, cred.hash)) return strike("账号或密码错误", "短信验证码");
      if (!otp?.code || otp.until < now) return fail("验证码已过期，请重新获取");
      if (otp.code !== String(b.code ?? "")) return strike("验证码错误", "短信验证码");
      if (cred.mustChange) {
        if (b.action !== "change") return { body: { needChange: true } };
        const next = String(b.newPassword ?? "");
        if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) return fail("新密码至少 8 位，且包含字母和数字");
        if (next !== b.confirmPassword) return fail("两次输入的新密码不一致");
        if (next === b.password) return fail("新密码不能与初始密码相同");
        Object.assign(cred, hashPassword(next), { mustChange: false, expires: "" });
      }
      s.otps = s.otps.filter((o) => o.account !== account);
      const t = token();
      s.sessions.push({ token: t, account, until: now + 8 * 3600_000 });
      user.lastLogin = nowMinute();
      loginLog(s, account, "密码 + 短信验证码", true, "", req);
      return { body: { ok: true }, session: t };
    });
    const res = NextResponse.json(out.body, { status: out.status ?? 200 });
    if (out.session !== undefined) {
      const options = await cookieOptions();
      res.cookies.set(COOKIE, out.session, out.session ? options : { ...options, maxAge: 0 });
    }
    return res;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "业务服务暂不可用" }, { status: 503 });
  }
}
