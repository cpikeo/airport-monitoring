import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, Radar } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../store";
import { Button, Field, Input, Icon } from "../components/ui";

export function LoginForm({ onDone, mobile }: { onDone: () => void; mobile?: boolean }) {
  const { refresh } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [f, setF] = useState({ account: "", password: "", code: "", newPassword: "", confirmPassword: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<{ phone: string; demoCode: string } | null>(null);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const big = mobile ? "!h-11 !text-base" : "";

  const run = async (action: string) => {
    setError("");
    setBusy(true);
    try {
      const r = await api("/api/auth", { action, ...f });
      if (action === "password") {
        setHint(r);
        setWait(r.resendIn);
        setStep(2);
      } else if (r.needChange) setStep(3);
      else {
        await refresh();
        onDone();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === 1) return f.account.trim() && f.password ? void run("password") : setError("请输入账号和密码");
    if (step === 2) return /^\d{6}$/.test(f.code) ? void run("verify") : setError("请输入 6 位短信验证码");
    if (f.newPassword.length < 8 || !/[A-Za-z]/.test(f.newPassword) || !/\d/.test(f.newPassword)) return setError("新密码至少 8 位，且包含字母和数字");
    if (f.newPassword !== f.confirmPassword) return setError("两次输入的新密码不一致，请核对后重新输入");
    return void run("change");
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {step === 1 && (
        <>
          <Field label="登录账号" required><Input className={big} autoComplete="username" value={f.account} onChange={set("account")} /></Field>
          <Field label="登录密码" required>
            <span className="relative block">
              <Input className={`pr-10 ${big}`} type={show ? "text" : "password"} autoComplete="current-password" value={f.password} onChange={set("password")} />
              <button type="button" aria-label={show ? "隐藏密码" : "显示密码"} onClick={() => setShow(!show)} className="absolute right-0.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded text-ink-500 hover:bg-wash hover:text-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"><Icon icon={show ? EyeOff : Eye} /></button>
            </span>
          </Field>
        </>
      )}
      {step === 2 && hint && (
        <>
          <p className="text-[13px] text-ink-600">验证码发送至账号绑定手机 <b className="num">{hint.phone}</b>，5 分钟内有效。</p>
          <Field label="手机验证码" required><Input className={`num tracking-[0.4em] ${big}`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={f.code} onChange={set("code")} autoFocus /></Field>
          <div className="flex items-center justify-between rounded-md border border-warn-dot/30 bg-warn-bg px-3 py-2 text-xs text-warn">
            <span>演示模式（无短信网关）验证码：<b className="num text-sm">{hint.demoCode}</b></span>
            <button type="button" disabled={wait > 0 || busy} onClick={() => void run("password")} className="underline disabled:no-underline disabled:opacity-60">{wait > 0 ? `${wait}s 后重发` : "重新发送"}</button>
          </div>
        </>
      )}
      {step === 3 && (
        <>
          <p className="text-[13px] text-ink-600">首次登录须设置新密码（至少 8 位，含字母和数字）。</p>
          <Field label="新密码" required><Input className={big} type="password" autoComplete="new-password" value={f.newPassword} onChange={set("newPassword")} /></Field>
          <Field label="确认新密码" required><Input className={big} type="password" autoComplete="new-password" value={f.confirmPassword} onChange={set("confirmPassword")} /></Field>
        </>
      )}
      {error && <p id="login-error" role="alert" className="rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-xs leading-5 text-danger">{error}</p>}
      <Button type="submit" variant="primary" loading={busy} className={`w-full ${mobile ? "!h-11 !text-base" : "!h-10"}`}>{busy ? "请稍候…" : step === 1 ? "下一步" : step === 2 ? "验证并登录" : "保存并登录"}</Button>
      {step > 1 && <button type="button" className="w-full rounded py-1.5 text-xs text-ink-600 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500" onClick={() => { setStep(1); setError(""); setF({ ...f, code: "" }); }}>返回账号密码</button>}
    </form>
  );
}

export default function Login() {
  const { navigate } = useApp();
  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-[1.35fr_1fr]">
      <div className="relative hidden overflow-hidden bg-navy-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-md bg-white text-navy-900"><Icon icon={Radar} size="lg" /></span><div><div className="font-semibold tracking-wide">保山云瑞机场</div><div className="text-xs text-navy-300">ZPBS / BSD · RWY 01/19</div></div></div>
        {/* 跑道真方位 11.83° 的构图 */}
        <svg viewBox="0 0 600 600" className="pointer-events-none absolute inset-0 h-full w-full opacity-60" aria-hidden>
          <g transform="rotate(11.83 300 300)">
            <rect x="286" y="-40" width="28" height="680" fill="none" stroke="#2a4d7b" />
            <line x1="300" y1="-40" x2="300" y2="640" stroke="#8ea3bf" strokeDasharray="18 14" />
            {[70, 130, 190].map((w) => <rect key={w} x={300 - w / 2} y="-40" width={w} height="680" fill="none" stroke="#1a3a63" />)}
            <text x="300" y="548" fill="#b6c4d8" fontSize="20" textAnchor="middle" className="num">01</text>
            <text x="300" y="70" fill="#b6c4d8" fontSize="20" textAnchor="middle" className="num">19</text>
          </g>
        </svg>
        <div className="relative max-w-md">
          <h1 className="text-3xl font-semibold leading-snug">5G-A 防侵入监测平台</h1>
          <p className="mt-2 text-sm text-navy-200">空地一体 · 跑道安全业务与数字孪生统一身份认证</p>
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h2 className="mb-5 text-xl font-semibold text-ink-900">统一身份认证</h2>
          <LoginForm onDone={() => navigate("/portal")} />
          <p className="mt-6 border-t border-line pt-3 text-xs leading-5 text-ink-500">演示账号（SIMULATED）：管理员 <b className="num">admin / Admin@2026</b>；塔台 tower、申请/巡检 apply、告警处置 operator、监测 watch，密码均 <b className="num">Demo@2026</b>；首次改密 newuser / Init@2026。</p>
        </div>
      </div>
    </div>
  );
}
