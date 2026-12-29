import { useApp } from "../store";
import { MiniTable } from "./forms";
import { display, names, overdue } from "@/domain/runway";

export function TimeoutHistory() {
  const { board } = useApp();
  const rows = board.jobs.filter((j) => overdue(j, board.now) > 0);
  return (
    <MiniTable
      empty="暂无超时记录（仅显示本账号可见业务）"
      head={["单位 / 原因", "人员", "批准结束", "退出确认", "超时分钟", "状态"]}
      rows={rows.map((j) => [`${j.unit} · ${j.reason}`, names(j.people), display(j.end), display(j.released), overdue(j, board.now), j.released ? "已结束" : "持续中"])}
    />
  );
}
