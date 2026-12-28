import { useApp } from "../../store";

/** 空地资源台账：全部取自后台业务台账，点击直达对应管理页 */
export function ResourceLedger() {
  const { data } = useApp();
  const occupying = data.runway.filter((r) => r.status !== "已离开");
  const illegal = occupying.filter((r) => r.status !== "进行中").length;
  const items = [
    {
      href: "#/runway",
      label: "跑道进出",
      value: occupying.length,
      total: "占用",
      note: illegal ? `${illegal} 项异常` : "授权作业",
      bad: illegal > 0,
    },
    {
      href: "#/vehicles",
      label: "场务车辆",
      value: data.vehicles.filter((v) => v.status !== "离线").length,
      total: `/${data.vehicles.length}`,
      note: `${data.vehicles.filter((v) => v.status === "告警").length} 告警`,
      bad: data.vehicles.some((v) => v.status === "告警"),
    },
    {
      href: "#/personnel",
      label: "在岗人员",
      value: data.persons.filter((p) => p.status === "在岗").length,
      total: `/${data.persons.length}`,
      note: `${data.persons.filter((p) => p.status === "授权到期").length} 授权到期`,
      bad: data.persons.some((p) => p.status === "授权到期"),
    },
    {
      href: "#/terminals",
      label: "车载终端",
      value: data.terminals.filter((t) => t.status === "在线").length,
      total: `/${data.terminals.length}`,
      note: `${data.terminals.filter((t) => t.status === "异常").length} 异常`,
      bad: data.terminals.some((t) => t.status === "异常"),
    },
    {
      href: "#/patrol",
      label: "场务巡检",
      value: data.patrol.filter((p) => p.status === "已完成").length,
      total: `/${data.patrol.length}`,
      note: `${data.patrol.filter((p) => p.status === "执行中").length} 执行中`,
      bad: false,
    },
    {
      href: "#/auth-plans",
      label: "生效授权",
      value: data.authPlans.filter((p) => p.status === "生效中").length,
      total: "项",
      note: `${data.authPlans.filter((p) => p.status === "待生效").length} 待生效`,
      bad: false,
    },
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
