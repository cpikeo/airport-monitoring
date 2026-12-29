import { useState } from "react";
import { useApp } from "../../store";
import { FormDialog, type DialogSpec } from "../../components/forms";
import { JobDetail } from "../../components/JobViews";
import { grantFields } from "../../views/Devices";
import { access, liveGrants } from "@/domain/model";
import type { AlertItem } from "../../data/mock";

/** 告警目标的身份与准入授权卡：仅按名称/呼号匹配台账，匹配不到时如实标 MISSING */
export function AccessCard({ a }: { a: AlertItem }) {
  const { data, fmtNow, has, op, board } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  if (a.type !== "person" && a.type !== "vehicle") return null;
  const minute = fmtNow.slice(0, 16).replace(" ", "T");
  const kind = a.type === "person" ? "badge" : "terminal";
  const person = data.persons.find((p) => a.target.includes(p.name));
  const vehicle = data.vehicles.find((v) => a.target.includes(v.callSign));
  const owner = a.type === "person" ? person : vehicle;
  const device = owner && (kind === "badge" ? data.badges : data.terminals).find((d) => d.bind === owner.id);
  const state = device && access(device, kind, data.grants, minute);
  const grant = device && liveGrants(data.grants, kind, device.no, minute)[0];
  const operator = has("security-operator");
  const modes = [has(`${kind}-grant-plan`) && "方案授权", has(`${kind}-grant-temp`) && "临时授权"].filter(Boolean) as string[];
  const plans = data.plans.filter((p) => p.state === "已发布" && (p.category === "通用" || p.category === (kind === "badge" ? "人员" : "车辆")));
  const rows: [string, string][] = !owner
    ? [["台账匹配", "MISSING · 目标未匹配到档案"]]
    : [
        ...(a.type === "person" && person
          ? ([["姓名 / 人员编号", `${person.name} · ${person.empNo}`], ["岗位 / 部门", `${person.position} · ${person.dept}`], ["联系电话", person.phone], ["工牌编号", device?.no ?? "未绑定"]] as [string, string][])
          : ([["车辆呼号 / 类型", `${vehicle!.callSign} · ${vehicle!.type}`], ["所属部门", vehicle!.dept], ["定位终端", device?.no ?? "未绑定"]] as [string, string][])),
        ["准入状态", state?.status ?? "未准入"],
        ["授权方式 / 区域", grant ? `${grant.mode} · ${grant.areas}` : "—"],
        ["生效时段 / 授权人", grant ? `${grant.start.replace("T", " ")} ~ ${grant.end.replace("T", " ")} · ${grant.by}` : "—"],
      ];
  const job = owner && board.jobs.find((j) => !j.released && [...j.people, ...j.vehicles].some((m) => m.id === owner.id));
  return (
    <div className="ck-access">
      <h4>{a.type === "person" ? "人员" : "车辆"}身份与准入</h4>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {device && operator && modes.length > 0 && (
        <div className="ck-actions">
          {grant ? (
            <button type="button" className="ghost" onClick={() => setDlg({ title: `取消授权 ${device.no}`, danger: true, fields: [{ key: "reason", label: "撤销原因", type: "textarea" }], onSubmit: async (v) => (await op("device.revoke", { id: grant.id, reason: v.reason }, "授权已取消")) !== false })}>取消授权</button>
          ) : (
            <button type="button" className="ghost" onClick={() => setDlg({ title: `准入授权 ${device.no}`, initial: { mode: modes[0], minutes: "30", areas: "跑道禁区" }, fields: grantFields(plans, modes), onSubmit: async (v) => (await op("device.grant", { kind, no: device.no, ...v }, "授权已下发（模拟适配器）")) !== false })}>授权</button>
          )}
        </div>
      )}
      {job && (
        <div className="ck-actions">
          <button type="button" className="ghost" onClick={() => setDlg({ title: `关联跑道作业 · ${job.unit} ${job.reason}`, width: 760, submitLabel: "关闭", note: <JobDetail job={job} />, onSubmit: () => true })}>查看关联跑道作业</button>
        </div>
      )}
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </div>
  );
}
