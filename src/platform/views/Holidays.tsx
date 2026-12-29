import { Send } from "lucide-react";
import { ListPage, type Column, type FormFieldDef } from "../components/ListPage";
import { Mono, StatusTag, TwoLine } from "../components/cells";
import { useCollection, useApp } from "../store";
import type { Holiday } from "../data/mock";

const FIELDS: FormFieldDef[] = [
  { key: "name", label: "名称", required: true },
  { key: "type", label: "类型", type: "select", options: ["节假日", "调休上班", "特殊管控日"] },
  { key: "start", label: "开始日期", type: "date", required: true },
  { key: "end", label: "结束日期", type: "date", required: true, validate: (v, all) => (all.start && v < all.start ? "结束日期不能早于开始日期" : undefined) },
  { key: "source", label: "来源", type: "select", options: ["正式放假通知", "机场内部安排", "历史迁移"] },
  { key: "reference", label: "依据文号 / 说明", required: true },
  { key: "note", label: "备注", type: "textarea" },
];

export default function Holidays() {
  const { rows, create, update, remove } = useCollection("holidays");
  const { toast } = useApp();
  const columns: Column<Holiday>[] = [
    { key: "name", title: "名称", width: 180, grow: true, locked: true, card: "title", render: (h) => <TwoLine title={h.name} sub={h.id} subMono /> },
    { key: "type", title: "类型", width: 110, render: (h) => h.type },
    { key: "range", title: "日期", width: 220, sort: (a, b) => a.start.localeCompare(b.start), render: (h) => <Mono>{h.start} → {h.end}</Mono> },
    { key: "source", title: "来源", width: 130, render: (h) => h.source },
    { key: "ref", title: "依据", width: 200, optional: true, render: (h) => h.reference },
    { key: "status", title: "状态", width: 90, card: "badge", render: (h) => <StatusTag s={h.status} /> },
  ];
  const pick = (v: Record<string, string>) => ({
    name: v.name, type: (v.type || "节假日") as Holiday["type"], start: v.start, end: v.end,
    source: (v.source || "正式放假通知") as Holiday["source"], reference: v.reference, note: v.note || "",
  });
  return (
    <ListPage<Holiday>
      data={rows}
      rowKey={(h) => h.id}
      columns={columns}
      tabs={[
        { key: "all", label: "全部", match: () => true },
        { key: "pub", label: "已发布", match: (h) => h.status === "已发布" },
        { key: "draft", label: "草稿", match: (h) => h.status === "草稿" },
      ]}
      searchPlaceholder="搜索名称、依据…"
      searchText={(h) => `${h.name} ${h.reference} ${h.id}`}
      addLabel="新增日期"
      addFields={FIELDS}
      onCreate={(v) => {
        const id = `HD-${v.start.slice(0, 4)}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
        void create({ id, ...pick(v), status: "草稿" }, { action: "新增节假日", object: id });
      }}
      editValues={(h) => ({ name: h.name, type: h.type, start: h.start, end: h.end, source: h.source, reference: h.reference, note: h.note })}
      onUpdate={(h, v) => void update({ ...h, ...pick(v), status: "草稿" }, { action: "修改节假日", object: h.id })}
      onDelete={(h) => void remove(h, { action: "删除节假日", object: h.id })}
      deleteName={(h) => h.name}
      rowActions={(h) => [
        {
          key: "publish", icon: Send, label: "发布", disabled: h.status === "已发布", reason: "已发布",
          onClick: () => void update({ ...h, status: "已发布" }, { action: "发布节假日", object: h.id }).then((ok) => ok && toast("已发布")),
        },
      ]}
    />
  );
}
