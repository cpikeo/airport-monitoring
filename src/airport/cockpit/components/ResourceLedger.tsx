import { useApp } from "../../store";
import { access } from "@/domain/model";
import { done } from "@/domain/runway";

/** 空地资源台账：全部取自后台业务台账，点击直达对应管理页 */
export function ResourceLedger() {
  const { data, board, fmtNow } = useApp();
  const minute = fmtNow.slice(0, 16).replace(" ", "T");
  const admitted = (list: typeof data.badges, kind: "badge" | "terminal") => list.filter((d) => access(d, kind, data.grants, minute).status === "已准入").length;
  const offline = (list: typeof data.badges) => list.filter((d) => !d.online).length;
  const patrols = board.jobs.filter((j) => j.patrol);
  const items = [
    { href: "#/runway", label: "跑道业务", value: board.jobs.filter((j) => !done(j)).length, total: "在办", note: board.busy, bad: board.busy === "占用超时" },
    { href: "#/vehicles", label: "场务车辆", value: data.vehicles.length, total: "台", note: `${data.vehicles.filter((v) => v.reviewPending).length} 待复核`, bad: false },
    { href: "#/personnel", label: "在职人员", value: data.persons.filter((p) => p.status === "在职").length, total: `/${data.persons.length}`, note: "档案", bad: false },
    { href: "#/badges", label: "工牌准入", value: admitted(data.badges, "badge"), total: `/${data.badges.length}`, note: `${offline(data.badges)} 离线`, bad: false },
    { href: "#/terminals", label: "终端准入", value: admitted(data.terminals, "terminal"), total: `/${data.terminals.length}`, note: `${offline(data.terminals)} 离线`, bad: false },
    { href: "#/patrol", label: "场务巡检", value: patrols.filter((j) => j.state === "已完成").length, total: `/${patrols.length}`, note: `${patrols.filter((j) => !done(j)).length} 在办`, bad: false },
  ];
  return (
    <nav className="ck-ledger" aria-label="空地资源台账">
      {items.map((i) => (
        <a key={i.label} href={i.href}>
          <span>{i.label}</span>
          <b>
            {i.value}
            <em>{i.total}</em>
          </b>
          <small className={i.bad ? "bad" : ""}>{i.note}</small>
        </a>
      ))}
    </nav>
  );
}
