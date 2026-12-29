import { useState, type FormEvent } from "react";
import { api, setToken } from "../lib/api";
import { DEMO_ACCOUNTS, DEMO_CODE, DEMO_PASSWORD, ROLE_DEFS } from "../lib/roles";
import { Button, Input } from "./ui";
import { cn } from "../utils/cn";

/** 三端统一登录：账号密码 + 验证码（演示验证码固定，未接短信网关） */
export default function Login({ onDone }: { onDone: () => void }) {
  const [account, setAccount] = useState("admin");
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [code, setCode] = useState(DEMO_CODE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ token: string }>("login", { account, password, code });
      setToken(r.token);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] bg-paper">
      <div className="hidden w-[44%] flex-col justify-between bg-navy-900 p-12 text-white lg:flex">
        <div className="num text-[13px] tracking-[0.2em] text-navy-300">ZPBS · BSD · RWY 01/19</div>
        <div>
          {/* 跑道作为版面主轴：与大屏、移动端同一识别 */}
          <div className="relative mb-10 h-10 border-y border-navy-600">
            <div className="absolute inset-x-16 top-1/2 border-t-2 border-dashed border-navy-300/60" />
            <span className="num absolute left-3 top-2 text-lg">01</span>
            <span className="num absolute right-3 top-2 text-lg">19</span>
          </div>
          <h1 className="text-[28px] font-semibold leading-snug">保山云瑞机场<br />5G-A 防侵入监测平台</h1>
          <p className="mt-3 max-w-sm text-[13px] leading-6 text-navy-200">指挥大屏、管理后台与移动办理共用一套业务数据、状态规则与权限。</p>
        </div>
        <div className="text-[12px] text-navy-300">演示环境 · 数据为模拟数据，不用于运行决策</div>
      </div>
      <form onSubmit={submit} className="m-auto w-full max-w-[380px] space-y-4 p-6">
        <div>
          <h2 className="text-xl font-semibold text-ink-900">登录</h2>
          <p className="mt-1 text-[13px] text-ink-500">选择演示身份可体验不同权限</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {DEMO_ACCOUNTS.map((a) => (
            <button
              key={a.account}
              type="button"
              onClick={() => { setAccount(a.account); setPassword(DEMO_PASSWORD); }}
              className={cn(
                "rounded-md border px-3 py-2 text-left text-[13px] transition-colors",
                account === a.account ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line bg-white text-ink-700 hover:border-line-strong",
              )}
            >
              <div className="font-medium">{a.name}</div>
              <div className="text-[11px] text-ink-500">{ROLE_DEFS[a.role].label}</div>
            </button>
          ))}
        </div>
        <label className="block text-xs text-ink-500">账号<Input className="mt-1 !h-10" value={account} onChange={(e) => setAccount(e.target.value)} autoComplete="username" required /></label>
        <label className="block text-xs text-ink-500">密码<Input className="mt-1 !h-10" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
        <label className="block text-xs text-ink-500">验证码（演示固定值 {DEMO_CODE}）<Input className="mt-1 !h-10" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} required /></label>
        {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="!h-10 w-full" disabled={busy}>{busy ? "登录中…" : "登录"}</Button>
      </form>
    </div>
  );
}
