import { emptyForm, last, locked, duration, overdue, display, validPermit, type Action, type Form, type Job } from "@/domain/runway";

export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const command = (job: Job | undefined, action: Action, form: Partial<Form>) => ({
  cmd: { id: job?.id, version: job?.history.length, action, form: { ...emptyForm(), ...form }, key: uid() },
});
export const hasEntered = (j: Job) => !!j.entered;
export function occupancy(j: Job, now: string) {
  const isLocked = locked(j);
  const remain = isLocked ? duration(now, j.end) : 0;
  const authState = !j.authorized ? "未授权" : j.released || now >= j.end ? "已结束" : validPermit(j, now) ? "有效" : "未生效";
  return {
    锁定: isLocked ? "已锁定" : "未锁定",
    剩余时间: isLocked ? (remain > 0 ? `${remain} 分钟` : `超时 ${overdue(j, now)} 分钟`) : "—",
    授权来源: j.authorized ? "塔台进入跑道申请确认" : "—",
    授权状态: authState,
    授权时段: j.authorized ? `${display(j.authorized)} 至 ${display(j.end)}` : "—",
    实际占用: j.entered ? `${duration(j.entered, j.released ?? now)} 分钟` : "—",
    退出确认时间: display(j.released),
    适航情况: last(j, "exit")?.data.result ?? "—",
    跑道状况代码: last(j, "exit")?.data.code ?? "—",
    地面保护区移交: last(j, "handover") ? `${last(j, "handover")!.data.result} · ${display(last(j, "handover")!.data.time)}` : "—",
  };
}
