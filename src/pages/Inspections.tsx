import { useState } from 'react';
import { ClipboardCheck, ClipboardList, Eye, Footprints, Plus, Radar, Bird, Wrench, Play, CheckCircle2, Undo2, Truck, Send, type LucideIcon } from 'lucide-react';
import { useStore } from '../store';
import { ListPage, type Column } from '../ds/ListPage';
import { Button, IconButton, Kv, Progress, RecordCard, Section, StatusTag, Timeline, TONE, type Tone } from '../ds/ui';
import { cn } from '../lib/util';
import { Drawer } from '../ds/overlay';
import { FormModal, Field, Textarea } from '../ds/forms';
import { IconChip, Mono, Time, Two } from '../ds/cells';
import type { Inspection, InspectionStatus } from '../data/types';
import { Modal } from '../ds/overlay';

const MODE_ICON: Record<Inspection['mode'], [LucideIcon, Tone]> = {
  雷达扫描: [Radar, 'brand'], 车载巡检: [Truck, 'info'], 徒步巡检: [Footprints, 'neutral'], 专项检修: [Wrench, 'warn'], 驱鸟巡视: [Bird, 'ok'],
};
const progressTone = (s: InspectionStatus): Tone => (s === '已完成' ? 'ok' : s === '待整改' ? 'warn' : s === '待复核' ? 'warn' : 'brand');

export default function Inspections() {
  const { data, mutate, log, toast, user, stamp, can } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [rectify, setRectify] = useState<Inspection | null>(null);
  const [note, setNote] = useState('');

  const who = (id: string) => data.people.find((p) => p.id === id)?.name ?? '—';
  const veh = (id: string | null) => data.vehicles.find((v) => v.id === id)?.plate ?? '徒步';
  const rows = [...data.inspections].sort((a, b) => b.no.localeCompare(a.no));
  const count = (s: InspectionStatus) => data.inspections.filter((i) => i.status === s).length;
  const doneRate = Math.round((count('已完成') / Math.max(1, data.inspections.length)) * 100);

  const patch = (id: string, p: Partial<Inspection>, action: string, no: string) => {
    mutate((d) => ({ ...d, inspections: d.inspections.map((i) => (i.id === id ? { ...i, ...p, updatedAt: stamp() } : i)) }));
    log('场务巡检管理', action, no);
    toast(`${no} ${action}`);
  };
  const setItem = (i: Inspection, itemId: string, result: '正常' | '异常') => {
    const checklist = i.checklist.map((c) => (c.id === itemId ? { ...c, result } : c));
    const progress = Math.round((checklist.filter((c) => c.result !== '待检查').length / checklist.length) * 100);
    mutate((d) => ({ ...d, inspections: d.inspections.map((x) => (x.id === i.id ? { ...x, checklist, progress: Math.max(progress, x.progress) } : x)) }));
  };
  const submit = (i: Inspection) => {
    if (i.checklist.some((c) => c.result === '待检查')) { toast('请先完成全部检查项', 'warn'); return; }
    const bad = i.checklist.filter((c) => c.result === '异常');
    if (bad.length) patch(i.id, { status: '待整改', progress: 100 > i.progress ? 100 : i.progress, issue: bad.map((b) => b.label).join('、') + ' 存在异常' }, '提交巡检结果（发现异常，转待整改）', i.no);
    else patch(i.id, { status: '已完成', progress: 100 }, '提交巡检结果（全部正常，已完成）', i.no);
  };

  const columns: Column<Inspection>[] = [
    { key: 'no', title: '任务编号', width: 160, sort: (a, b) => a.no.localeCompare(b.no), render: (r) => <Mono strong>{r.no}</Mono> },
    { key: 'title', title: '巡检任务与路线', width: 300, render: (r) => <Two a={<span className="whitespace-normal">{r.title}</span>} b={r.route} /> },
    { key: 'mode', title: '巡检方式', width: 120, render: (r) => { const [I, t] = MODE_ICON[r.mode]; return <div className="flex items-center gap-2"><IconChip icon={I} tone={t} size={28} /><span className="text-ink-2">{r.mode}</span></div>; } },
    { key: 'who', title: '执行人 / 配属车辆', width: 150, render: (r) => <Two a={who(r.assigneeId)} b={veh(r.vehicleId)} /> },
    { key: 'slot', title: '计划时段', width: 150, sort: (a, b) => (a.date + a.slot).localeCompare(b.date + b.slot), render: (r) => <Time t={r.date} sub={r.slot} /> },
    { key: 'progress', title: '执行进度', width: 150, render: (r) => <Progress value={r.progress} tone={progressTone(r.status)} /> },
    { key: 'status', title: '任务状态', width: 110, render: (r) => <StatusTag status={r.status} /> },
  ];

  const quick = (r: Inspection) => {
    if (r.status === '待执行') return <IconButton icon={Play} label="开始执行" tone="brand" onClick={() => patch(r.id, { status: '执行中' }, '开始执行', r.no)} />;
    if (r.status === '待整改') return <IconButton icon={Wrench} label="提交整改" tone="brand" onClick={() => { setRectify(r); setNote(''); }} />;
    if (r.status === '待复核' && can('inspection:issue')) return <IconButton icon={CheckCircle2} label="复核通过" tone="ok" onClick={() => patch(r.id, { status: '已完成', progress: 100, reviewer: user.name }, '复核通过', r.no)} />;
    return null;
  };

  const cur = data.inspections.find((i) => i.id === sel) ?? null;

  return (
    <ListPage<Inspection>
      route="inspections" description="飞行区场务巡检任务的下发、执行、整改与复核闭环"
      primary={can('inspection:issue') ? { label: '下发巡检任务', icon: Plus, onClick: () => setCreating(true) } : undefined}
      kpis={[
        { label: '巡检计划总数', value: data.inspections.length, unit: '项', hint: '今日及未闭环历史任务' },
        { label: '任务完成率', value: `${doneRate}%`, tone: 'ok', hint: `已完成 ${count('已完成')} / ${data.inspections.length}`, tab: '已完成' },
        { label: '执行中任务', value: count('执行中'), unit: '项', tone: 'brand', hint: '现场作业进行中', tab: '执行中' },
        { label: '待整改 / 待复核', value: count('待整改') + count('待复核'), unit: '项', tone: 'warn', hint: `待整改 ${count('待整改')} · 待复核 ${count('待复核')}`, tab: '待整改' },
      ]}
      tabs={[
        { key: 'all', label: '全部任务', filter: () => true },
        ...(['待执行', '执行中', '待整改', '待复核', '已完成'] as InspectionStatus[]).map((s) => ({ key: s, label: s, filter: (r: Inspection) => r.status === s })),
      ]}
      rows={rows} rowKey={(r) => r.id}
      searchPlaceholder="搜索任务编号、名称、路线或执行人…" searchText={(r) => `${r.no}${r.title}${r.route}${who(r.assigneeId)}`}
      filters={[
        { key: 'mode', label: '全部巡检方式', options: ['雷达扫描', '车载巡检', '徒步巡检', '专项检修', '驱鸟巡视'], match: (r, v) => r.mode === v },
        { key: 'zone', label: '全部管控区域', options: data.zones.map((z) => ({ value: z.id, label: z.name })), match: (r, v) => r.zoneIds.includes(v) },
      ]}
      columns={columns} selectedKey={sel} onRowClick={(r) => setSel(r.id)} actionsWidth={110}
      actions={(r) => <>{quick(r)}<IconButton icon={r.status === '已完成' ? Eye : ClipboardList} label="任务详情" onClick={() => setSel(r.id)} /></>}
      card={(r) => {
        const [I, t] = MODE_ICON[r.mode];
        return (
          <RecordCard icon={I} tone={t} title={<span className="whitespace-normal leading-5">{r.title}</span>} subtitle={r.no} tag={<StatusTag status={r.status} />} onClick={() => setSel(r.id)}
            fields={[['执行人', who(r.assigneeId)], ['配属车辆', veh(r.vehicleId)], ['计划时段', `${r.date.slice(5)} ${r.slot}`], ['进度', `${r.progress}%`]]} />
        );
      }}
    >
      {creating && (
        <FormModal title="下发巡检任务" description="任务下发后将推送至执行人的移动端。" submitText="下发任务" size="lg" onClose={() => setCreating(false)}
          fields={[
            { key: 'title', label: '任务名称', required: true, span: 2, placeholder: '例如：晚班跑道道面与 FOD 巡检' },
            { key: 'route', label: '巡检路线', required: true, placeholder: '例如：01-19 主跑道全线' },
            { key: 'mode', label: '巡检方式', type: 'select', required: true, options: ['雷达扫描', '车载巡检', '徒步巡检', '专项检修', '驱鸟巡视'] },
            { key: 'zone', label: '巡检区域', type: 'select', required: true, options: data.zones.map((z) => ({ value: z.id, label: z.name })) },
            { key: 'assignee', label: '执行人', type: 'select', required: true, options: data.people.filter((p) => p.deptId === 'dept-airfield' || p.deptId === 'dept-eng').map((p) => ({ value: p.id, label: p.name })) },
            { key: 'vehicle', label: '配属车辆', type: 'select', options: data.vehicles.filter((v) => v.run !== '维保中').map((v) => ({ value: v.id, label: v.plate })) },
            { key: 'date', label: '计划日期', type: 'date', required: true },
            { key: 'slot', label: '计划时段', required: true, placeholder: '18:00 - 19:00' },
          ]}
          initial={{ date: '2026-12-18', slot: '18:00 - 19:00' }}
          onSubmit={(v) => {
            const n = data.inspections.length + 4;
            const t: Inspection = {
              id: `in-${Date.now()}`, no: `INS-20261218-${String(n).padStart(2, '0')}`, title: v.title, route: v.route, mode: v.mode as Inspection['mode'],
              zoneIds: [v.zone], date: v.date, slot: v.slot, assigneeId: v.assignee, vehicleId: v.vehicle || null, status: '待执行', progress: 0,
              checklist: [{ id: 'c1', label: '道面及标志线状态', result: '待检查' }, { id: 'c2', label: 'FOD 与遗留物', result: '待检查' }, { id: 'c3', label: '助航灯光与设施', result: '待检查' }],
              issue: null, rectification: null, reviewer: null, updatedAt: stamp(),
            };
            mutate((d) => ({ ...d, inspections: [t, ...d.inspections] }));
            log('场务巡检管理', '下发巡检任务', t.no); toast(`${t.no} 已下发至 ${who(v.assignee)}`);
          }}
        />
      )}
      {rectify && (
        <Modal title="提交整改说明" description={`${rectify.no} · ${rectify.issue ?? ''}`} size="md" onClose={() => setRectify(null)}
          footer={<><Button onClick={() => setRectify(null)}>取消</Button><Button variant="primary" icon={Send} disabled={!note.trim()} onClick={() => { patch(rectify.id, { status: '待复核', rectification: note }, '提交整改，转待复核', rectify.no); setRectify(null); }}>提交整改</Button></>}>
          <Field label="整改措施与结果" required><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="描述整改动作、完成时间及现场复核情况" /></Field>
        </Modal>
      )}
      {cur && (
        <Drawer eyebrow={cur.no} title={cur.title} status={<StatusTag status={cur.status} />} description={`${cur.route} · ${cur.date} ${cur.slot}`} size="md" onClose={() => setSel(null)}
          footer={<>
            <Button onClick={() => setSel(null)}>关闭</Button>
            {cur.status === '待执行' && <Button variant="primary" icon={Play} onClick={() => patch(cur.id, { status: '执行中' }, '开始执行', cur.no)}>开始执行</Button>}
            {cur.status === '执行中' && <Button variant="primary" icon={ClipboardCheck} onClick={() => submit(cur)}>提交巡检结果</Button>}
            {cur.status === '待整改' && <Button variant="primary" icon={Wrench} onClick={() => { setRectify(cur); setNote(''); }}>提交整改</Button>}
            {cur.status === '待复核' && can('inspection:issue') && <>
              <Button variant="danger" icon={Undo2} onClick={() => patch(cur.id, { status: '待整改' }, '复核退回，转待整改', cur.no)}>退回整改</Button>
              <Button variant="primary" icon={CheckCircle2} onClick={() => patch(cur.id, { status: '已完成', progress: 100, reviewer: user.name }, '复核通过', cur.no)}>复核通过</Button>
            </>}
          </>}>
          <Section title="任务信息">
            <Kv items={[['巡检方式', cur.mode], ['执行人', who(cur.assigneeId)], ['配属车辆', veh(cur.vehicleId)], ['巡检区域', cur.zoneIds.map((z) => data.zones.find((x) => x.id === z)?.code).join(' / ')], ['复核人', cur.reviewer ?? '—'], ['最近更新', <span key="u" className="num">{cur.updatedAt}</span>]]} />
            <div className="mt-4"><Progress value={cur.progress} tone={progressTone(cur.status)} /></div>
          </Section>
          <Section title="检查清单" extra={<span className="text-[12px] text-ink-3">{cur.checklist.filter((c) => c.result !== '待检查').length}/{cur.checklist.length} 已检</span>}>
            <ul className="divide-y divide-line-soft rounded-lg border border-line">
              {cur.checklist.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] text-ink">{c.label}</div>
                    {c.note && <div className="text-[12px] text-warn-600">{c.note}</div>}
                  </div>
                  {cur.status === '执行中' ? (
                    <div className="flex rounded-ctl bg-slate-100 p-0.5 text-[12px]">
                      {(['正常', '异常'] as const).map((r) => (
                        <button key={r} onClick={() => setItem(cur, c.id, r)} className={cn('h-6 rounded-[5px] px-2.5 font-medium', c.result === r ? (r === '正常' ? 'bg-ok-600 text-white' : 'bg-bad-600 text-white') : 'text-ink-3 hover:text-ink')}>{r}</button>
                      ))}
                    </div>
                  ) : <StatusTag status={c.result} />}
                </li>
              ))}
            </ul>
          </Section>
          {(cur.issue || cur.rectification) && (
            <Section title="问题与整改">
              {cur.issue && <div className={cn('mb-3 rounded-lg p-3 text-[13px]', TONE.warn.bg, TONE.warn.text)}><b className="font-semibold">发现问题：</b>{cur.issue}</div>}
              {cur.rectification && <div className={cn('rounded-lg p-3 text-[13px]', TONE.ok.bg, TONE.ok.text)}><b className="font-semibold">整改结果：</b>{cur.rectification}</div>}
            </Section>
          )}
          <Section title="流转记录">
            <Timeline items={[
              { id: 'a', time: cur.date.slice(5), title: '任务下发', body: `下发至 ${who(cur.assigneeId)}，计划 ${cur.slot}`, tone: 'brand' },
              ...(cur.status !== '待执行' ? [{ id: 'b', time: cur.slot.slice(0, 5), title: '开始执行', tone: 'brand' as const }] : []),
              ...(cur.issue ? [{ id: 'c', time: '', title: '上报异常', body: cur.issue, tone: 'warn' as const }] : []),
              ...(cur.rectification ? [{ id: 'd', time: '', title: '提交整改', body: cur.rectification, tone: 'info' as const }] : []),
              ...(cur.status === '已完成' ? [{ id: 'e', time: cur.updatedAt.slice(5, 16), title: '复核完成', body: `复核人 ${cur.reviewer ?? '—'}`, tone: 'ok' as const }] : []),
            ]} />
          </Section>
        </Drawer>
      )}
    </ListPage>
  );
}
