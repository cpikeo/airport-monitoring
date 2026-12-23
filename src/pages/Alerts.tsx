import { useEffect, useMemo, useState } from 'react';
import { Bird, CircleHelp, Cone, Drone, Eye, FileSliders, Layers, Package, Plane, Plus, Truck, TriangleAlert, User, Wind, Check, Video, Crosshair, type LucideIcon } from 'lucide-react';
import { useStore } from '../store';
import { ListPage, type Column } from '../ds/ListPage';
import { Button, Kv, Section, StatusTag, RiskTag, Tag, Timeline, TONE, Ico, Panel, RecordCard, type Tone } from '../ds/ui';
import { Drawer, Modal } from '../ds/overlay';
import { FormModal, Field, Select, Textarea } from '../ds/forms';
import { IconChip, Mono, Time, Two } from '../ds/cells';
import { AirportMap } from '../ds/AirportMap';
import { C, Donut, HBars, Legend, Columns } from '../ds/charts';
import { cn, addMin } from '../lib/util';
import type { AlertActionKey, AlertCategory, AlertEvent, AlertStatus } from '../data/types';
import { MEASURES, PRIMARY_LABEL, STATUS_ACTIONS, isClosed, sortAlerts, type ActionMeta } from '../data/alertRules';

export const CAT_ICON: Record<AlertCategory, LucideIcon> = {
  异物侵入: Package, 人员入侵: User, 车辆入侵: Truck, 跑道滑行道异常: TriangleAlert, 其他地面事件: Cone,
  无人机入侵: Drone, 鸟类活动: Bird, 不明空中目标: CircleHelp, 其他低空异常: Wind,
};
const CATS: AlertCategory[] = ['异物侵入', '人员入侵', '车辆入侵', '跑道滑行道异常', '其他地面事件', '无人机入侵', '鸟类活动', '不明空中目标', '其他低空异常'];
const STATUSES: AlertStatus[] = ['待核实', '已确认', '处置中', '待复核', '已完成', '误报', '已排除'];
const PERM: Record<AlertStatus, string> = { 待核实: 'alert:verify', 已确认: 'alert:dispatch', 处置中: 'alert:dispose', 待复核: 'alert:review', 已完成: '', 误报: '', 已排除: '' };
const riskTone = (r: string): Tone => (r === '高' ? 'bad' : r === '中' ? 'warn' : 'ok');

export default function Alerts() {
  const { data, focusId, clearFocus, can, mutate, log, toast, stamp, user } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const [act, setAct] = useState<{ id: string; key?: AlertActionKey } | null>(null);
  const [rules, setRules] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => { if (focusId) { setSel(focusId); clearFocus(); } }, [focusId, clearFocus]);

  const rows = useMemo(() => sortAlerts(data.alerts), [data.alerts]);
  const zone = (id: string) => data.zones.find((z) => z.id === id);
  const open = data.alerts.filter((a) => !isClosed(a.status));
  const n = (s: AlertStatus) => data.alerts.filter((a) => a.status === s).length;
  const cur = data.alerts.find((a) => a.id === sel) ?? null;
  const actAlert = data.alerts.find((a) => a.id === act?.id) ?? null;

  const columns: Column<AlertEvent>[] = [
    { key: 'risk', title: '风险', width: 100, sort: (a, b) => 'hz'.indexOf(a.risk) - 'hz'.indexOf(b.risk), render: (a) => <RiskTag level={a.risk} /> },
    { key: 'event', title: '事件', width: 360, render: (a) => (
      <div className="flex items-center gap-3">
        <IconChip icon={CAT_ICON[a.category]} tone={a.domain === 'airspace' ? 'violet' : 'brand'} />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-medium text-ink">{a.title}<Tag tone={a.domain === 'airspace' ? 'violet' : 'info'} icon={a.domain === 'airspace' ? Plane : Layers}>{a.domain === 'airspace' ? '空中' : '地面'}</Tag></div>
          <div className="truncate text-[12px] text-ink-2">{a.desc}</div>
          <div className="num text-[11.5px] text-ink-3">{a.no}</div>
        </div>
      </div>
    ) },
    { key: 'target', title: '目标 / 区域', width: 190, render: (a) => <Two a={a.target} b={a.targetSub} /> },
    { key: 'at', title: '发现时间', width: 160, sort: (a, b) => a.at.localeCompare(b.at), render: (a) => <Time t={a.at} /> },
    { key: 'status', title: '处置状态', width: 110, render: (a) => <StatusTag status={a.status} /> },
    { key: 'source', title: '来源', width: 150, render: (a) => <Two a={a.source} b={a.sourceCode} mono /> },
    { key: 'assignee', title: '责任人', optional: true, width: 90, render: (a) => <span className="text-ink-2">{data.people.find((p) => p.id === a.assigneeId)?.name ?? '—'}</span> },
  ];

  const primary = (a: AlertEvent) => {
    const closed = isClosed(a.status);
    const ok = closed || can(PERM[a.status]);
    return (
      <Button size="sm" variant={closed || !ok ? 'secondary' : 'primary'} icon={closed || !ok ? Eye : undefined} className="min-w-[60px]"
        onClick={(e) => { e.stopPropagation(); if (closed || !ok) setSel(a.id); else setAct({ id: a.id }); }}>
        {closed || !ok ? '查看' : PRIMARY_LABEL[a.status]}
      </Button>
    );
  };

  const stats = () => {
    const byCat = CATS.map((c) => ({ label: c, value: data.alerts.filter((a) => a.category === c).length })).filter((x) => x.value);
    const hours = Array.from({ length: 12 }, (_, i) => i + 7);
    const byHour = hours.map((h) => ({ label: String(h).padStart(2, '0'), value: data.alerts.filter((a) => Number(a.at.slice(11, 13)) === h).length, sub: data.alerts.filter((a) => Number(a.at.slice(11, 13)) === h && a.risk === '高').length }));
    const byZone = data.zones.map((z) => ({ label: z.name, value: open.filter((a) => a.zoneId === z.id).length, color: z.level === '一级禁区' ? C.bad : z.level === '二级管控区' ? C.warn : C.brand }));
    const risk = (['高', '中', '低'] as const).map((r) => ({ label: `${r}风险`, value: data.alerts.filter((a) => a.risk === r).length, color: r === '高' ? C.bad : r === '中' ? C.warn : C.ok }));
    return (
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="风险等级分布" className="shadow-none"><div className="flex items-center gap-5"><Donut segments={risk} center={<><span className="num text-[26px] font-semibold leading-none">{data.alerts.length}</span><span className="text-[12px] text-ink-3">告警总量</span></>} /><Legend items={risk} /></div></Panel>
        <Panel title="事件类型分布" className="shadow-none"><HBars items={byCat.map((c) => ({ ...c, color: CATS.indexOf(c.label as AlertCategory) > 4 ? C.violet : C.brand }))} /></Panel>
        <Panel title="未闭环 · 区域分布" className="shadow-none"><HBars items={byZone.map((z) => ({ label: z.label, value: z.value, color: z.color }))} max={Math.max(3, ...byZone.map((z) => z.value))} /></Panel>
        <Panel title="事件时段分布" subtitle="07:00 – 18:00，红色为高风险" className="shadow-none lg:col-span-3"><Columns data={byHour} height={150} /></Panel>
      </div>
    );
  };

  return (
    <ListPage<AlertEvent>
      route="alerts" description="地面与空中安全事件的核实、派发、处置与复核全流程闭环"
      secondary={[{ label: '风险研判规则', icon: FileSliders, onClick: () => setRules(true) }]}
      primary={{ label: '人工上报', icon: Plus, onClick: () => setCreating(true) }}
      kpis={[
        { label: '告警总量', value: data.alerts.length, unit: '条', hint: `未闭环 ${open.length} 条`, tab: 'all' },
        { label: '待处理', value: n('待核实') + n('已确认'), unit: '条', tone: 'warn', hint: `待核实 ${n('待核实')} · 待派发 ${n('已确认')}` },
        { label: '处置中 / 待复核', value: n('处置中') + n('待复核'), unit: '条', tone: 'brand', hint: `处置中 ${n('处置中')} · 待复核 ${n('待复核')}` },
        { label: '高风险未闭环', value: open.filter((a) => a.risk === '高').length, unit: '条', tone: 'bad', hint: '需优先处理' },
      ]}
      tabs={[
        { key: 'all', label: '全部事件', filter: () => true },
        { key: 'ground', label: '地面事件', filter: (a) => a.domain === 'ground' },
        { key: 'air', label: '空中事件', filter: (a) => a.domain === 'airspace' },
        { key: 'stats', label: '分布统计', render: stats },
      ]}
      rows={rows} rowKey={(a) => a.id}
      searchPlaceholder="搜索事件编号、目标、区域、设备…" searchText={(a) => `${a.no}${a.title}${a.target}${a.targetSub}${a.sourceCode}${a.desc}`}
      filters={[
        { key: 'cat', label: '事件类型', options: CATS, match: (a, v) => a.category === v },
        { key: 'risk', label: '风险等级', options: ['高', '中', '低'], match: (a, v) => a.risk === v },
        { key: 'st', label: '处置状态', options: STATUSES, match: (a, v) => a.status === v },
        { key: 'zone', label: '管控区域', options: data.zones.map((z) => ({ value: z.id, label: z.name })), match: (a, v) => a.zoneId === v },
      ]}
      toggles={[{ key: 'open', label: '仅看未闭环', match: (a) => !isClosed(a.status) }]}
      columns={columns} selectedKey={sel} onRowClick={(a) => setSel(a.id)} rowAlert={(a) => a.risk === '高' && !isClosed(a.status)}
      actions={primary} actionsWidth={100}
      card={(a) => (
        <RecordCard icon={CAT_ICON[a.category]} tone={a.risk === '高' ? 'bad' : a.risk === '中' ? 'warn' : 'ok'} alert={a.risk === '高' && !isClosed(a.status)}
          title={`${a.title} · ${a.target}`} subtitle={a.no} tag={<RiskTag level={a.risk} />} onClick={() => setSel(a.id)}
          fields={[['区域', a.targetSub], ['发现时间', a.at.slice(5)], ['处置状态', <StatusTag key="s" status={a.status} dot={false} />], ['来源', a.sourceCode]]}
          footer={primary(a)} />
      )}
    >
      {creating && (
        <FormModal title="人工上报事件" description="用于巡检或现场人员发现、但感知系统未覆盖的安全事件。" submitText="提交上报" size="lg" onClose={() => setCreating(false)}
          fields={[
            { key: 'cat', label: '事件类型', type: 'select', required: true, options: CATS },
            { key: 'risk', label: '初判风险', type: 'select', required: true, options: ['高', '中', '低'] },
            { key: 'zone', label: '发生区域', type: 'select', required: true, options: data.zones.map((z) => ({ value: z.id, label: z.name })) },
            { key: 'target', label: '目标描述', required: true, placeholder: '例如：疑似金属螺栓' },
            { key: 'desc', label: '事件说明', type: 'textarea', required: true },
          ]}
          initial={{ risk: '中' }}
          onSubmit={(v) => {
            const z = zone(v.zone)!;
            const no = `ALT-20261218-${String(data.alerts.length + 1).padStart(3, '0')}`;
            const cat = v.cat as AlertCategory;
            const air = ['无人机入侵', '鸟类活动', '不明空中目标', '其他低空异常'].includes(cat);
            const at = stamp();
            const a: AlertEvent = {
              id: `alt-${Date.now()}`, no, category: cat, domain: air ? 'airspace' : 'ground', title: cat, desc: v.desc, risk: v.risk as AlertEvent['risk'], status: '待核实',
              target: v.target, targetSub: `${z.name}`, zoneId: z.id, surface: z.name, source: '人工上报', sourceCode: user.name, at,
              timeline: [{ id: 'tl0', time: at, operator: user.name, action: '人工上报', from: null, to: '待核实', note: v.desc }],
              evidence: [], factors: [{ label: '区域敏感度', value: `${z.name}（${z.level}）`, level: z.level === '一级禁区' ? '高' : z.level === '二级管控区' ? '中' : '低', basis: '依据管控区域等级' }],
            };
            mutate((d) => ({ ...d, alerts: [a, ...d.alerts] }));
            log('告警管理', '人工上报告警', no); toast(`${no} 已上报，进入待核实`);
          }}
        />
      )}
      {actAlert && <ActionModal alert={actAlert} initialKey={act?.key} onClose={() => setAct(null)} />}
      {cur && <AlertDrawer alert={cur} onClose={() => setSel(null)} onAct={(key) => setAct({ id: cur.id, key })} />}
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </ListPage>
  );
}

/* ───────────── 处置动作弹窗 ───────────── */
function ActionModal({ alert, initialKey, onClose }: { alert: AlertEvent; initialKey?: AlertActionKey; onClose: () => void }) {
  const { alertAction, data, stamp } = useStore();
  const metas = STATUS_ACTIONS[alert.status];
  const [key, setKey] = useState<AlertActionKey>(initialKey ?? (metas.find((m) => m.primary) ?? metas[0]).key);
  const meta = metas.find((m) => m.key === key) as ActionMeta;
  const [note, setNote] = useState('');
  const [assignee, setAssignee] = useState(alert.assigneeId ?? '');
  const [req, setReq] = useState(alert.requirement ?? '');
  const [due, setDue] = useState('60');
  const [measures, setMeasures] = useState<string[]>([]);
  const [tried, setTried] = useState(false);

  const invalid = (meta.noteRequired && !note.trim()) || (meta.needAssignee && !assignee) || (meta.needMeasures && measures.length === 0) || (key === 'dispatch' && !req.trim());
  const submit = () => {
    setTried(true);
    if (invalid) return;
    alertAction(alert.id, key, { note, assigneeId: assignee || undefined, requirement: req, measures, dueAt: addMin(stamp(), Number(due)) });
    onClose();
  };
  return (
    <Modal title={`${PRIMARY_LABEL[alert.status]}告警`} description={`${alert.no} · ${alert.title} · ${alert.target}`} onClose={onClose}
      footer={<><Button onClick={onClose}>取消</Button><Button variant={meta.danger ? 'danger' : 'primary'} onClick={submit}>{meta.label}</Button></>}>
      <div className="flex flex-col gap-4">
        {metas.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {metas.map((m) => (
              <button key={m.key} onClick={() => setKey(m.key)} className={cn('h-8 rounded-full border px-3.5 text-[13px] font-medium transition-colors', key === m.key ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink-2 hover:border-ink-4')}>{m.label}</button>
            ))}
          </div>
        )}
        <div className="flex items-start gap-2 rounded-lg bg-sunken px-3.5 py-2.5 text-[12.5px] leading-5 text-ink-2">
          <StatusTag status={alert.status} />{meta.to && <><span className="mt-0.5 text-ink-4">→</span><StatusTag status={meta.to} /></>}<span className="ml-1">{meta.hint}</span>
        </div>
        {meta.needAssignee && (
          <Field label={key === 'dispatch' ? '责任人' : '转交给'} required error={tried && !assignee ? '请选择人员' : undefined}>
            <Select value={assignee} onChange={setAssignee} placeholder="请选择" options={data.people.filter((p) => p.status === '在岗').map((p) => ({ value: p.id, label: `${p.name} · ${p.post}` }))} />
          </Field>
        )}
        {key === 'dispatch' && <>
          <Field label="处置要求" required error={tried && !req.trim() ? '请填写处置要求' : undefined}><Textarea value={req} onChange={(e) => setReq(e.target.value)} placeholder="明确到场动作、通报对象与完成标准" /></Field>
          <Field label="完成时限"><Select value={due} onChange={setDue} options={[{ value: '30', label: '30 分钟内' }, { value: '60', label: '1 小时内' }, { value: '120', label: '2 小时内' }, { value: '240', label: '4 小时内' }]} /></Field>
        </>}
        {meta.needMeasures && (
          <Field label="已采取措施（可多选）" required error={tried && measures.length === 0 ? '请至少选择一项措施' : undefined}>
            <div className="flex flex-wrap gap-2">
              {MEASURES[alert.domain].map((m) => {
                const on = measures.includes(m);
                return <button key={m} onClick={() => setMeasures(on ? measures.filter((x) => x !== m) : [...measures, m])} className={cn('h-7 rounded-full border px-3 text-[12.5px]', on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink-2 hover:border-ink-4')}>{m}</button>;
              })}
            </div>
          </Field>
        )}
        <Field label={meta.noteRequired ? '说明（必填）' : '备注'} required={meta.noteRequired} error={tried && meta.noteRequired && !note.trim() ? '请填写说明，将写入审计时间线' : undefined}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="补充现场情况、判定依据或处置结果" />
        </Field>
      </div>
    </Modal>
  );
}

/* ───────────── 详情抽屉 ───────────── */
function AlertDrawer({ alert: a, onClose, onAct }: { alert: AlertEvent; onClose: () => void; onAct: (k: AlertActionKey) => void }) {
  const { data, can } = useStore();
  const z = data.zones.find((x) => x.id === a.zoneId)!;
  const who = data.people.find((p) => p.id === a.assigneeId);
  const metas = STATUS_ACTIONS[a.status];
  const allowed = !PERM[a.status] || can(PERM[a.status]);
  const secondary = metas.filter((m) => !m.primary);
  const primary = metas.find((m) => m.primary);
  const pos = { x: z.rect.x + z.rect.w / 2, y: z.rect.y + z.rect.h / 2 };
  return (
    <Drawer size="lg" eyebrow={a.no} title={`${a.title} · ${a.target}`} status={<><RiskTag level={a.risk} /><StatusTag status={a.status} /></>} description={a.desc} onClose={onClose}
      footer={<>
        <Button onClick={onClose}>关闭</Button>
        {allowed && secondary.map((m) => <Button key={m.key + m.label} variant={m.danger ? 'danger' : 'secondary'} onClick={() => onAct(m.key)}>{m.label}</Button>)}
        {allowed && primary && <Button variant="primary" icon={Check} onClick={() => onAct(primary.key)}>{primary.label}</Button>}
        {!allowed && metas.length > 0 && <span className="mr-2 text-[12px] text-ink-3">当前角色无「{PRIMARY_LABEL[a.status]}」权限</span>}
      </>}>
      <div className="grid grid-cols-5 border-b border-line-soft">
        <div className="col-span-3 px-6 py-5">
          <h4 className="mb-3 text-[13px] font-semibold">事件概览</h4>
          <Kv items={[
            ['事件类型', <span key="c" className="inline-flex items-center gap-1.5"><Ico icon={CAT_ICON[a.category]} size={14} />{a.category}</span>],
            ['事件域', a.domain === 'airspace' ? '空中事件' : '地面事件'],
            ['发现时间', <span key="t" className="num">{a.at}</span>], ['感知来源', `${a.source}（${a.sourceCode}）`],
            ['发生区域', `${z.name} · ${a.surface}`], ['目标', `${a.target}${a.altitude ? ` · 高 ${a.altitude} m` : ''}`],
          ]} />
        </div>
        <div className="col-span-2 border-l border-line-soft bg-sunken p-3">
          <div className="h-[168px] overflow-hidden rounded-lg border border-line bg-[#f4f7fb]"><AirportMap zones={data.zones} stations={data.stations} compact showLabels={false} objects={[{ id: a.id, kind: a.domain === 'airspace' ? 'drone' : 'fod', label: a.target, x: pos.x, y: pos.y, risk: a.risk }]} highlightZone={a.zoneId} /></div>
          <div className="mt-1.5 text-center text-[11px] text-ink-3">示意平面图（演示数据，非 GIS 测绘）</div>
        </div>
      </div>
      <Section title="风险研判" extra={<span className="text-[12px] text-ink-3">规则版本 DEMO-0.3 · <span className="text-warn-600">规则待机场确认</span></span>}>
        <div className="overflow-hidden rounded-lg border border-line">
          {a.factors.map((f) => (
            <div key={f.label} className="flex items-center gap-3 border-b border-line-soft px-3.5 py-2.5 last:border-b-0">
              <span className="w-20 text-[12.5px] text-ink-3">{f.label}</span>
              <span className="flex-1 text-[13px] text-ink">{f.value}<span className="block text-[11.5px] text-ink-3">{f.basis}</span></span>
              {f.level ? <Tag tone={riskTone(f.level)}>{f.level}</Tag> : <Tag>未参与</Tag>}
            </div>
          ))}
          <div className="flex items-center gap-3 bg-sunken px-3.5 py-2.5">
            <span className="w-20 text-[12.5px] font-medium text-ink">综合等级</span><span className="flex-1 text-[12px] text-ink-3">取各因子最高等级，可由安全总监人工调整</span><RiskTag level={a.risk} />
          </div>
        </div>
      </Section>
      {(a.assigneeId || a.requirement) && (
        <Section title="处置任务">
          <div className={cn('rounded-lg border p-3.5', TONE.brand.ring, 'border-brand-100 bg-brand-50/40')}>
            <Kv cols={3} items={[['责任人', who ? `${who.name} · ${who.post}` : '—'], ['完成时限', <span key="d" className="num">{a.dueAt ?? '—'}</span>], ['已采取措施', a.measures?.join('、') || '—']]} />
            {a.requirement && <p className="mt-3 text-[12.5px] leading-5 text-ink-2"><b className="font-medium text-ink">处置要求：</b>{a.requirement}</p>}
            {a.resultNote && <p className="mt-1 text-[12.5px] leading-5 text-ink-2"><b className="font-medium text-ink">处置结果：</b>{a.resultNote}</p>}
          </div>
        </Section>
      )}
      <Section title="证据与轨迹">
        <ul className="grid gap-2">
          {a.evidence.length === 0 && <li className="text-[12.5px] text-ink-3">无关联证据</li>}
          {a.evidence.map((e) => (
            <li key={e.id} className="flex items-center gap-3 rounded-lg border border-line px-3.5 py-2.5">
              <IconChip icon={e.kind === '视频抓拍' ? Video : Crosshair} tone={e.available ? 'brand' : 'neutral'} size={30} />
              <div className="min-w-0 flex-1"><div className="text-[13px] font-medium text-ink">{e.title}</div><div className="truncate text-[12px] text-ink-3">{e.note ?? e.source}</div></div>
              {e.available ? <Mono>{e.at.slice(11)}</Mono> : <Tag>待接入</Tag>}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="处置时间线">
        <Timeline items={[...a.timeline].reverse().map((t) => ({ id: t.id, time: t.time.slice(5), title: t.action, tone: t.to === '已完成' ? 'ok' as const : t.to === '误报' || t.to === '已排除' ? 'neutral' as const : t.from ? 'brand' as const : 'warn' as const,
          meta: <><span className="text-[12px] text-ink-3">{t.operator}</span>{t.from && <span className="text-[11.5px] text-ink-3">{t.from} → {t.to}</span>}</>, body: t.note }))} />
      </Section>
    </Drawer>
  );
}

function RulesModal({ onClose }: { onClose: () => void }) {
  const rows: [string, string, string, string][] = [
    ['区域敏感度', '一级禁区 → 高；二级管控区 → 中；三级工作区 → 低', '按管控区域等级', '待确认'],
    ['空域高度', '低于 120 m → 高；其余 → 中', '空中事件适用', '待确认'],
    ['停留时长', '超过 10 分钟 → 高；其余 → 中', '地面事件适用', '待确认'],
    ['目标类别', '无人机、人员入侵、跑道滑行道异常、不明空中目标 → 高', '基础风险', '待确认'],
    ['授权状态', '无有效授权或授权范围不符 → 高', '人员 / 车辆入侵', '待确认'],
  ];
  return (
    <Modal title="风险研判规则" description="综合等级取各因子最高等级。以下为演示默认值，需机场运行部门确认后生效。" size="lg" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>知道了</Button>}>
      <table className="w-full text-[13px]">
        <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">因子</th><th className="pb-2 font-medium">规则</th><th className="pb-2 font-medium">适用</th><th className="pb-2 font-medium">状态</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-line-soft"><td className="py-2.5 pr-3 font-medium">{r[0]}</td><td className="py-2.5 pr-3 text-ink-2">{r[1]}</td><td className="py-2.5 pr-3 text-ink-3">{r[2]}</td><td className="py-2.5"><Tag tone="warn">{r[3]}</Tag></td></tr>)}</tbody>
      </table>
    </Modal>
  );
}
