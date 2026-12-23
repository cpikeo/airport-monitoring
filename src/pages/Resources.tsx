import { useState } from 'react';
import { Ban, Battery, BatteryLow, ContactRound, Download, Eye, Link2, Pencil, Plus, Power, RadioTower, Truck, UserRound, Wifi } from 'lucide-react';
import { useStore } from '../store';
import { ListPage, type Column } from '../ds/ListPage';
import { Avatar, Button, IconButton, Progress, RecordCard, StatusTag, Tag, type Tone } from '../ds/ui';
import { FormModal } from '../ds/forms';
import { InfoDrawer } from '../ds/InfoDrawer';
import { Mono, Time, Two, WithIcon, downloadCsv } from '../ds/cells';
import type { Badge, Person, Terminal, Vehicle } from '../data/types';
import { agoText } from '../lib/util';

const TODAY = '2026-12-18';
const SOON = '2027-01-17';
const trainTag = (d: string) => (d < TODAY ? <Tag tone="bad">已过期 {d}</Tag> : d <= SOON ? <Tag tone="warn">即将到期 {d}</Tag> : <span className="num text-[12.5px] text-ink-2">{d}</span>);
const batTone = (b: number): Tone => (b < 20 ? 'bad' : b < 50 ? 'warn' : 'ok');

/* ═══════════════ 人员管理 ═══════════════ */
export function PersonnelPage() {
  const { data, mutate, log, toast } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const [form, setForm] = useState<Person | 'new' | null>(null);
  const dept = (id: string) => data.departments.find((d) => d.id === id)?.name ?? '—';
  const badge = (id: string | null) => data.badges.find((b) => b.id === id);
  const cur = data.people.find((p) => p.id === sel) ?? null;
  const toggle = (p: Person) => {
    const next = p.status === '停用' ? '在岗' : '停用';
    mutate((d) => ({ ...d, people: d.people.map((x) => (x.id === p.id ? { ...x, status: next } : x)) }));
    log('人员管理', next === '停用' ? '停用人员' : '启用人员', p.empNo); toast(`${p.name} 已${next === '停用' ? '停用' : '启用'}`);
  };
  const columns: Column<Person>[] = [
    { key: 'name', title: '人员', width: 200, sort: (a, b) => a.empNo.localeCompare(b.empNo), render: (p) => <div className="flex items-center gap-3"><Avatar name={p.name} size={32} /><Two a={p.name} b={p.empNo} mono /></div> },
    { key: 'dept', title: '部门 / 岗位', width: 190, render: (p) => <Two a={dept(p.deptId)} b={p.post} /> },
    { key: 'type', title: '人员类型', width: 130, render: (p) => <Tag tone={p.type === '机场正式员工' ? 'brand' : p.type === '外包保障人员' ? 'warn' : 'info'}>{p.type}</Tag> },
    { key: 'phone', title: '联系电话', width: 130, render: (p) => <Mono>{p.phone}</Mono> },
    { key: 'badge', title: '定位工牌', width: 140, render: (p) => (badge(p.badgeId) ? <span className="inline-flex items-center gap-1.5"><Mono strong>{badge(p.badgeId)!.code}</Mono><StatusTag status={badge(p.badgeId)!.online} /></span> : <span className="text-ink-4">未绑定</span>) },
    { key: 'train', title: '安全培训有效期', width: 170, sort: (a, b) => a.trainingUntil.localeCompare(b.trainingUntil), render: (p) => trainTag(p.trainingUntil) },
    { key: 'status', title: '状态', width: 90, render: (p) => <StatusTag status={p.status} /> },
  ];
  return (
    <ListPage<Person>
      route="personnel" description="机场内部、外包、监管及航司协作人员台账与工牌绑定"
      secondary={[{ label: '导出台账', icon: Download, onClick: () => { downloadCsv('personnel.csv', ['工号', '姓名', '部门', '岗位', '类型', '电话', '状态'], data.people.map((p) => [p.empNo, p.name, dept(p.deptId), p.post, p.type, p.phone, p.status])); toast('已导出人员台账', 'info'); } }]}
      primary={{ label: '新增人员', icon: Plus, onClick: () => setForm('new') }}
      kpis={[
        { label: '人员总数', value: data.people.length, unit: '人', hint: `停用/休假 ${data.people.filter((p) => p.status !== '在岗').length} 人` },
        { label: '在岗人员', value: data.people.filter((p) => p.status === '在岗').length, unit: '人', tone: 'ok', hint: '可授权进入管控区域' },
        { label: '已绑定工牌', value: data.people.filter((p) => p.badgeId).length, unit: '人', tone: 'brand', hint: `未绑定 ${data.people.filter((p) => !p.badgeId).length} 人` },
        { label: '培训到期预警', value: data.people.filter((p) => p.trainingUntil <= SOON).length, unit: '人', tone: 'warn', hint: '30 天内到期或已过期' },
      ]}
      tabs={[
        { key: 'all', label: '全部人员', filter: () => true },
        { key: 'staff', label: '机场正式员工', filter: (p) => p.type === '机场正式员工' },
        { key: 'vendor', label: '外包保障人员', filter: (p) => p.type === '外包保障人员' },
        { key: 'coop', label: '监管与协作', filter: (p) => p.type === '监管检查人员' || p.type === '航司协作人员' },
      ]}
      rows={data.people} rowKey={(p) => p.id} searchPlaceholder="搜索姓名、工号、电话、岗位…" searchText={(p) => `${p.name}${p.empNo}${p.phone}${p.post}`}
      filters={[
        { key: 'dept', label: '全部部门', options: data.departments.filter((d) => d.parentId).map((d) => ({ value: d.id, label: d.name })), match: (p, v) => p.deptId === v },
        { key: 'st', label: '全部状态', options: ['在岗', '休假', '停用'], match: (p, v) => p.status === v },
      ]}
      columns={columns} onRowClick={(p) => setSel(p.id)} selectedKey={sel} actionsWidth={110}
      actions={(p) => <><IconButton icon={Pencil} label="编辑" onClick={() => setForm(p)} /><IconButton icon={p.status === '停用' ? Power : Ban} label={p.status === '停用' ? '启用' : '停用'} tone={p.status === '停用' ? 'ok' : 'bad'} onClick={() => toggle(p)} /><IconButton icon={Eye} label="详情" onClick={() => setSel(p.id)} /></>}
      card={(p) => <RecordCard icon={UserRound} title={p.name} subtitle={p.empNo} tag={<StatusTag status={p.status} />} onClick={() => setSel(p.id)} fields={[['部门', dept(p.deptId)], ['岗位', p.post], ['人员类型', p.type], ['工牌', badge(p.badgeId)?.code ?? '未绑定']]} />}
    >
      {form && (
        <FormModal title={form === 'new' ? '新增人员' : `编辑人员 · ${form.name}`} submitText="保存" onClose={() => setForm(null)}
          initial={form === 'new' ? { type: '机场正式员工', status: '在岗', trainingUntil: '2027-12-31' } : { name: form.name, empNo: form.empNo, deptId: form.deptId, post: form.post, type: form.type, phone: form.phone, status: form.status, trainingUntil: form.trainingUntil }}
          fields={[
            { key: 'name', label: '姓名', required: true }, { key: 'empNo', label: '工号', required: true },
            { key: 'deptId', label: '所属部门', type: 'select', required: true, options: data.departments.filter((d) => d.parentId).map((d) => ({ value: d.id, label: d.name })) },
            { key: 'post', label: '岗位', required: true },
            { key: 'type', label: '人员类型', type: 'select', required: true, options: ['机场正式员工', '外包保障人员', '监管检查人员', '航司协作人员'] },
            { key: 'phone', label: '联系电话', type: 'tel', required: true },
            { key: 'status', label: '状态', type: 'select', required: true, options: ['在岗', '休假', '停用'] },
            { key: 'trainingUntil', label: '安全培训有效期至', type: 'date', required: true },
          ]}
          onSubmit={(v) => {
            if (form === 'new') mutate((d) => ({ ...d, people: [...d.people, { id: `p-${Date.now()}`, badgeId: null, ...v } as Person] }));
            else mutate((d) => ({ ...d, people: d.people.map((x) => (x.id === form.id ? { ...x, ...v } as Person : x)) }));
            log('人员管理', form === 'new' ? '新增人员' : '编辑人员', v.empNo); toast(`${v.name} 已保存`);
          }}
        />
      )}
      {cur && (
        <InfoDrawer eyebrow={cur.empNo} title={cur.name} status={<StatusTag status={cur.status} />} description={`${dept(cur.deptId)} · ${cur.post}`} onClose={() => setSel(null)}
          actions={<Button variant="primary" icon={Pencil} onClick={() => { setSel(null); setForm(cur); }}>编辑</Button>}
          sections={[
            { title: '基本信息', items: [['人员类型', cur.type], ['联系电话', <span key="p" className="num">{cur.phone}</span>], ['所属部门', dept(cur.deptId)], ['岗位', cur.post]] },
            { title: '安全培训', items: [['有效期至', trainTag(cur.trainingUntil)]] },
            { title: '定位工牌', items: badge(cur.badgeId) ? [['工牌编号', badge(cur.badgeId)!.code], ['在线状态', <StatusTag key="s" status={badge(cur.badgeId)!.online} />], ['电量', `${badge(cur.badgeId)!.battery}%`], ['最近上报', <span key="r" className="num">{badge(cur.badgeId)!.lastReport}</span>]] : [['工牌', '未绑定，请前往工牌管理发放']] },
          ]}
        />
      )}
    </ListPage>
  );
}

/* ═══════════════ 工牌管理 ═══════════════ */
export function BadgesPage() {
  const { data, mutate, log, toast, navigate } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const [issuing, setIssuing] = useState<Badge | null>(null);
  const [creating, setCreating] = useState(false);
  const holder = (b: Badge) => data.people.find((p) => p.id === b.holderId);
  const zone = (id: string | null) => data.zones.find((z) => z.id === id)?.name ?? '—';
  const st = (id: string) => data.stations.find((s) => s.id === id)?.code ?? '—';
  const cur = data.badges.find((b) => b.id === sel) ?? null;
  const active = data.badges.filter((b) => b.issue === '已发放');
  const columns: Column<Badge>[] = [
    { key: 'code', title: '工牌', width: 200, sort: (a, b) => a.code.localeCompare(b.code), render: (b) => <WithIcon icon={ContactRound} tone={b.online === '在线' ? 'ok' : b.online === '异常' ? 'warn' : 'neutral'} a={b.code} b={b.model} mono /> },
    { key: 'holder', title: '持有人', width: 120, render: (b) => <span className={holder(b) ? 'text-ink' : 'text-ink-4'}>{holder(b)?.name ?? '未分配'}</span> },
    { key: 'online', title: '在线状态', width: 100, render: (b) => <StatusTag status={b.online} /> },
    { key: 'battery', title: '电量', width: 120, sort: (a, b) => a.battery - b.battery, render: (b) => <Progress value={b.battery} tone={batTone(b.battery)} /> },
    { key: 'signal', title: '信号强度', width: 100, render: (b) => <Mono>{b.online === '离线' && b.lastReport === '—' ? '—' : `${b.signal} dBm`}</Mono> },
    { key: 'where', title: '接入基站 / 区域', width: 170, render: (b) => <Two a={st(b.stationId)} b={zone(b.zoneId)} mono /> },
    { key: 'last', title: '最近上报', width: 150, render: (b) => <Time t={b.lastReport === '—' ? null : b.lastReport} sub={b.lastReport === '—' ? undefined : agoText(b.lastReport)} /> },
    { key: 'issue', title: '发放状态', width: 110, render: (b) => <StatusTag status={b.issue} /> },
  ];
  return (
    <ListPage<Badge>
      route="badges" description="5G-A 定位工牌的发放、绑定、在线与电量监测"
      primary={{ label: '新增工牌', icon: Plus, onClick: () => setCreating(true) }}
      kpis={[
        { label: '工牌总数', value: data.badges.length, unit: '枚', hint: `已发放 ${active.length} · 库存 ${data.badges.filter((b) => b.issue === '库存待发').length}` },
        { label: '在线率', value: `${Math.round((active.filter((b) => b.online === '在线').length / Math.max(1, active.length)) * 100)}%`, tone: 'ok', hint: `在线 ${active.filter((b) => b.online === '在线').length} / 已发放 ${active.length}`, tab: 'online' },
        { label: '低电量', value: data.badges.filter((b) => b.battery < 20 && b.issue === '已发放').length, unit: '枚', tone: 'warn', hint: '电量低于 20%' },
        { label: '离线 / 异常', value: active.filter((b) => b.online !== '在线').length, unit: '枚', tone: 'bad', hint: '需排查设备或人员状态', tab: 'abnormal' },
      ]}
      tabs={[
        { key: 'all', label: '全部工牌', filter: () => true },
        { key: 'online', label: '在线', filter: (b) => b.online === '在线' },
        { key: 'abnormal', label: '离线与异常', filter: (b) => b.issue === '已发放' && b.online !== '在线' },
        { key: 'stock', label: '库存与停用', filter: (b) => b.issue !== '已发放' },
      ]}
      rows={data.badges} rowKey={(b) => b.id} searchPlaceholder="搜索工牌编号、持有人、型号…" searchText={(b) => `${b.code}${b.model}${holder(b)?.name ?? ''}`}
      filters={[{ key: 'zone', label: '全部区域', options: data.zones.map((z) => ({ value: z.id, label: z.name })), match: (b, v) => b.zoneId === v }, { key: 'model', label: '全部型号', options: ['BS-W5 通感工牌', 'BS-W3 基础工牌'], match: (b, v) => b.model === v }]}
      columns={columns} onRowClick={(b) => setSel(b.id)} selectedKey={sel} actionsWidth={96}
      actions={(b) => <>{b.issue === '库存待发' && <IconButton icon={Link2} label="发放并绑定" tone="brand" onClick={() => setIssuing(b)} />}<IconButton icon={Eye} label="详情" onClick={() => setSel(b.id)} /></>}
      card={(b) => <RecordCard icon={b.battery < 20 ? BatteryLow : Battery} tone={b.online === '在线' ? 'ok' : b.online === '异常' ? 'warn' : 'neutral'} title={b.code} subtitle={b.model} tag={<StatusTag status={b.online} />} onClick={() => setSel(b.id)} fields={[['持有人', holder(b)?.name ?? '未分配'], ['电量', `${b.battery}%`], ['区域', zone(b.zoneId)], ['最近上报', b.lastReport.slice(5)]]} />}
    >
      {issuing && (
        <FormModal title={`发放工牌 ${issuing.code}`} description="选择持有人后即时绑定，并纳入定位监测。" submitText="确认发放" size="sm" onClose={() => setIssuing(null)}
          fields={[{ key: 'p', label: '持有人', type: 'select', required: true, options: data.people.filter((p) => !p.badgeId && p.status === '在岗').map((p) => ({ value: p.id, label: `${p.name} · ${p.post}` })) }]}
          onSubmit={(v) => {
            mutate((d) => ({ ...d, badges: d.badges.map((b) => (b.id === issuing.id ? { ...b, holderId: v.p, issue: '已发放' } : b)), people: d.people.map((p) => (p.id === v.p ? { ...p, badgeId: issuing.id } : p)) }));
            log('工牌管理', '发放工牌', issuing.code); toast(`${issuing.code} 已发放`);
          }} />
      )}
      {creating && (
        <FormModal title="新增工牌" submitText="入库" size="sm" onClose={() => setCreating(false)}
          fields={[{ key: 'code', label: '工牌编号', required: true, placeholder: 'T-051' }, { key: 'model', label: '型号', type: 'select', required: true, options: ['BS-W5 通感工牌', 'BS-W3 基础工牌'] }]}
          onSubmit={(v) => { mutate((d) => ({ ...d, badges: [...d.badges, { id: `b-${Date.now()}`, code: v.code, model: v.model, holderId: null, online: '离线', battery: 100, signal: -100, stationId: 'bs-04', zoneId: null, lastReport: '—', issue: '库存待发' }] })); log('工牌管理', '新增工牌', v.code); toast(`${v.code} 已入库`); }} />
      )}
      {cur && (
        <InfoDrawer eyebrow={cur.model} title={cur.code} status={<StatusTag status={cur.online} />} description={holder(cur) ? `持有人：${holder(cur)!.name} · ${holder(cur)!.post}` : '当前未分配持有人'} onClose={() => setSel(null)}
          actions={holder(cur) && <Button icon={UserRound} onClick={() => { setSel(null); navigate('personnel'); }}>查看持有人</Button>}
          sections={[
            { title: '运行状态', cols: 3, items: [['电量', <Tag key="b" tone={batTone(cur.battery)}>{cur.battery}%</Tag>], ['信号强度', <span key="s" className="num">{cur.signal} dBm</span>], ['发放状态', <StatusTag key="i" status={cur.issue} />]] },
            { title: '接入与位置', items: [['接入基站', st(cur.stationId)], ['所在区域', zone(cur.zoneId)], ['最近上报', <span key="r" className="num">{cur.lastReport}</span>], ['数据来源', '模拟适配器']] },
            ...(cur.online !== '在线' && cur.issue === '已发放' ? [{ title: '异常提示', content: <div className="rounded-lg bg-warn-50 p-3.5 text-[12.5px] leading-5 text-warn-600">{cur.battery < 20 ? '电量过低，设备可能因断电失联，请提醒持有人更换电池。' : '心跳超时或信号异常，请核查持有人是否在覆盖范围内。'}</div> }] : []),
          ]}
        />
      )}
    </ListPage>
  );
}

/* ═══════════════ 车辆管理 ═══════════════ */
export function VehiclesPage() {
  const { data, mutate, log, toast } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const [form, setForm] = useState<Vehicle | 'new' | null>(null);
  const dept = (id: string) => data.departments.find((d) => d.id === id)?.name ?? '—';
  const term = (id: string | null) => data.terminals.find((t) => t.id === id);
  const cur = data.vehicles.find((v) => v.id === sel) ?? null;
  const columns: Column<Vehicle>[] = [
    { key: 'plate', title: '车辆', width: 210, sort: (a, b) => a.plate.localeCompare(b.plate), render: (v) => <WithIcon icon={Truck} tone={v.run === '运行中' ? 'brand' : 'neutral'} a={v.plate} b={v.code} mono /> },
    { key: 'type', title: '车辆类型', width: 130, render: (v) => v.type },
    { key: 'dept', title: '所属部门', width: 150, render: (v) => dept(v.deptId) },
    { key: 'driver', title: '驾驶员', width: 100, render: (v) => v.driver },
    { key: 'term', title: '车载终端', width: 190, render: (v) => (term(v.terminalId) ? <span className="inline-flex items-center gap-1.5"><Mono strong>{term(v.terminalId)!.code}</Mono><StatusTag status={term(v.terminalId)!.online} /></span> : <span className="text-ink-4">未绑定</span>) },
    { key: 'insp', title: '年检有效期', width: 160, sort: (a, b) => a.inspectionUntil.localeCompare(b.inspectionUntil), render: (v) => trainTag(v.inspectionUntil) },
    { key: 'run', title: '运行状态', width: 100, render: (v) => <StatusTag status={v.run} /> },
  ];
  return (
    <ListPage<Vehicle>
      route="vehicles" description="飞行区作业车辆台账、驾驶员及车载终端绑定"
      primary={{ label: '新增车辆', icon: Plus, onClick: () => setForm('new') }}
      kpis={[
        { label: '车辆总数', value: data.vehicles.length, unit: '辆', hint: `${new Set(data.vehicles.map((v) => v.type)).size} 种车型` },
        { label: '运行中', value: data.vehicles.filter((v) => v.run === '运行中').length, unit: '辆', tone: 'brand', hint: '当前在飞行区作业', tab: 'run' },
        { label: '终端绑定率', value: `${Math.round((data.vehicles.filter((v) => v.terminalId).length / data.vehicles.length) * 100)}%`, tone: 'ok', hint: `未绑定 ${data.vehicles.filter((v) => !v.terminalId).length} 辆` },
        { label: '年检预警', value: data.vehicles.filter((v) => v.inspectionUntil <= SOON).length, unit: '辆', tone: 'warn', hint: '30 天内到期或已过期' },
      ]}
      tabs={[{ key: 'all', label: '全部车辆', filter: () => true }, ...(['运行中', '待命', '维保中'] as const).map((s) => ({ key: s === '运行中' ? 'run' : s, label: s, filter: (v: Vehicle) => v.run === s }))]}
      rows={data.vehicles} rowKey={(v) => v.id} searchPlaceholder="搜索车牌、编号、驾驶员…" searchText={(v) => `${v.plate}${v.code}${v.driver}`}
      filters={[{ key: 'type', label: '全部车型', options: ['场务巡道车', '消防救援车', '驱鸟作业车', '灯光维护车', '旅客摆渡车', '机务保障车'], match: (v, x) => v.type === x }, { key: 'dept', label: '全部部门', options: data.departments.filter((d) => d.parentId).map((d) => ({ value: d.id, label: d.name })), match: (v, x) => v.deptId === x }]}
      columns={columns} onRowClick={(v) => setSel(v.id)} selectedKey={sel} actionsWidth={90}
      actions={(v) => <><IconButton icon={Pencil} label="编辑" onClick={() => setForm(v)} /><IconButton icon={Eye} label="详情" onClick={() => setSel(v.id)} /></>}
      card={(v) => <RecordCard icon={Truck} tone={v.run === '运行中' ? 'brand' : 'neutral'} title={v.plate} subtitle={v.code} tag={<StatusTag status={v.run} />} onClick={() => setSel(v.id)} fields={[['车型', v.type], ['驾驶员', v.driver], ['终端', term(v.terminalId)?.code ?? '未绑定'], ['年检至', v.inspectionUntil]]} />}
    >
      {form && (
        <FormModal title={form === 'new' ? '新增车辆' : `编辑车辆 · ${form.plate}`} submitText="保存" onClose={() => setForm(null)}
          initial={form === 'new' ? { type: '场务巡道车', run: '待命', inspectionUntil: '2027-12-31' } : { plate: form.plate, code: form.code, type: form.type, deptId: form.deptId, driver: form.driver, terminalId: form.terminalId ?? '', run: form.run, inspectionUntil: form.inspectionUntil }}
          fields={[
            { key: 'plate', label: '车牌号', required: true }, { key: 'code', label: '车辆编号', required: true },
            { key: 'type', label: '车辆类型', type: 'select', required: true, options: ['场务巡道车', '消防救援车', '驱鸟作业车', '灯光维护车', '旅客摆渡车', '机务保障车'] },
            { key: 'deptId', label: '所属部门', type: 'select', required: true, options: data.departments.filter((d) => d.parentId).map((d) => ({ value: d.id, label: d.name })) },
            { key: 'driver', label: '驾驶员', required: true },
            { key: 'terminalId', label: '绑定终端', type: 'select', options: data.terminals.filter((t) => !t.vehicleId || (form !== 'new' && t.id === form.terminalId)).map((t) => ({ value: t.id, label: t.code })) },
            { key: 'run', label: '运行状态', type: 'select', required: true, options: ['运行中', '待命', '维保中'] },
            { key: 'inspectionUntil', label: '年检有效期至', type: 'date', required: true },
          ]}
          onSubmit={(v) => {
            const id = form === 'new' ? `v-${Date.now()}` : form.id;
            const item = { id, ...v, terminalId: v.terminalId || null } as Vehicle;
            mutate((d) => ({
              ...d,
              vehicles: form === 'new' ? [...d.vehicles, item] : d.vehicles.map((x) => (x.id === id ? item : x)),
              terminals: d.terminals.map((t) => (t.id === item.terminalId ? { ...t, vehicleId: id } : t.vehicleId === id ? { ...t, vehicleId: null } : t)),
            }));
            log('车辆管理', form === 'new' ? '新增车辆' : '编辑车辆', v.plate); toast(`${v.plate} 已保存`);
          }}
        />
      )}
      {cur && (
        <InfoDrawer eyebrow={cur.code} title={cur.plate} status={<StatusTag status={cur.run} />} description={`${cur.type} · ${dept(cur.deptId)}`} onClose={() => setSel(null)}
          actions={<Button variant="primary" icon={Pencil} onClick={() => { setSel(null); setForm(cur); }}>编辑</Button>}
          sections={[
            { title: '车辆信息', items: [['驾驶员', cur.driver], ['年检有效期', trainTag(cur.inspectionUntil)]] },
            { title: '车载终端', items: term(cur.terminalId) ? [['终端编号', term(cur.terminalId)!.code], ['在线状态', <StatusTag key="o" status={term(cur.terminalId)!.online} />], ['信号', `${term(cur.terminalId)!.quality} · ${term(cur.terminalId)!.rssi} dBm`], ['最近心跳', <span key="h" className="num">{term(cur.terminalId)!.heartbeat}</span>]] : [['终端', '未绑定，该车辆进入管控区域时无法被定位']] },
          ]}
        />
      )}
    </ListPage>
  );
}

/* ═══════════════ 车载终端管理 ═══════════════ */
export function TerminalsPage() {
  const { data, mutate, log, toast } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const [binding, setBinding] = useState<Terminal | null>(null);
  const [creating, setCreating] = useState(false);
  const veh = (id: string | null) => data.vehicles.find((v) => v.id === id);
  const zone = (id: string | null) => data.zones.find((z) => z.id === id)?.name ?? '—';
  const st = (id: string) => data.stations.find((s) => s.id === id)?.code ?? '—';
  const cur = data.terminals.find((t) => t.id === sel) ?? null;
  const q: Record<string, Tone> = { 优: 'ok', 良: 'brand', 弱: 'warn', 离线: 'neutral' };
  const columns: Column<Terminal>[] = [
    { key: 'code', title: '终端', width: 230, sort: (a, b) => a.code.localeCompare(b.code), render: (t) => <WithIcon icon={RadioTower} tone={t.online === '在线' ? 'ok' : t.online === '异常' ? 'warn' : 'neutral'} a={t.code} b={t.model} mono /> },
    { key: 'veh', title: '绑定车辆', width: 150, render: (t) => (veh(t.vehicleId) ? <Two a={veh(t.vehicleId)!.plate} b={veh(t.vehicleId)!.type} /> : <span className="text-ink-4">未绑定</span>) },
    { key: 'online', title: '在线状态', width: 100, render: (t) => <StatusTag status={t.online} /> },
    { key: 'quality', title: '信号质量', width: 130, render: (t) => <span className="inline-flex items-center gap-2"><Tag tone={q[t.quality]}>{t.quality}</Tag><Mono>{t.online === '离线' && t.rssi <= -100 ? '—' : `${t.rssi} dBm`}</Mono></span> },
    { key: 'power', title: '供电', width: 130, render: (t) => <span className="text-ink-2">{t.power}</span> },
    { key: 'where', title: '接入基站 / 区域', width: 170, render: (t) => <Two a={st(t.stationId)} b={zone(t.zoneId)} mono /> },
    { key: 'hb', title: '最近心跳', width: 150, render: (t) => <Time t={t.heartbeat === '—' ? null : t.heartbeat} sub={t.heartbeat === '—' ? undefined : agoText(t.heartbeat)} /> },
  ];
  return (
    <ListPage<Terminal>
      route="terminals" description="车载 5G-A 通感终端的绑定、信号质量与心跳监测"
      primary={{ label: '新增终端', icon: Plus, onClick: () => setCreating(true) }}
      kpis={[
        { label: '终端总数', value: data.terminals.length, unit: '台', hint: `已绑定车辆 ${data.terminals.filter((t) => t.vehicleId).length} 台` },
        { label: '在线率', value: `${Math.round((data.terminals.filter((t) => t.online === '在线').length / data.terminals.length) * 100)}%`, tone: 'ok', hint: `在线 ${data.terminals.filter((t) => t.online === '在线').length} 台`, tab: 'online' },
        { label: '信号异常', value: data.terminals.filter((t) => t.online === '异常').length, unit: '台', tone: 'warn', hint: '信号弱或供电异常', tab: 'abnormal' },
        { label: '离线', value: data.terminals.filter((t) => t.online === '离线').length, unit: '台', tone: 'bad', hint: '含库存未启用设备', tab: 'offline' },
      ]}
      tabs={[
        { key: 'all', label: '全部终端', filter: () => true },
        { key: 'online', label: '在线', filter: (t) => t.online === '在线' },
        { key: 'abnormal', label: '异常', filter: (t) => t.online === '异常' },
        { key: 'offline', label: '离线', filter: (t) => t.online === '离线' },
      ]}
      rows={data.terminals} rowKey={(t) => t.id} searchPlaceholder="搜索终端编号、型号、绑定车牌…" searchText={(t) => `${t.code}${t.model}${veh(t.vehicleId)?.plate ?? ''}`}
      filters={[{ key: 'q', label: '全部信号质量', options: ['优', '良', '弱', '离线'], match: (t, v) => t.quality === v }, { key: 'zone', label: '全部区域', options: data.zones.map((z) => ({ value: z.id, label: z.name })), match: (t, v) => t.zoneId === v }]}
      columns={columns} onRowClick={(t) => setSel(t.id)} selectedKey={sel} actionsWidth={96}
      actions={(t) => <>{!t.vehicleId && <IconButton icon={Link2} label="绑定车辆" tone="brand" onClick={() => setBinding(t)} />}<IconButton icon={Eye} label="详情" onClick={() => setSel(t.id)} /></>}
      card={(t) => <RecordCard icon={Wifi} tone={t.online === '在线' ? 'ok' : t.online === '异常' ? 'warn' : 'neutral'} title={t.code} subtitle={t.model} tag={<StatusTag status={t.online} />} onClick={() => setSel(t.id)} fields={[['绑定车辆', veh(t.vehicleId)?.plate ?? '未绑定'], ['信号', `${t.quality} ${t.rssi} dBm`], ['基站', st(t.stationId)], ['最近心跳', t.heartbeat.slice(5)]]} />}
    >
      {binding && (
        <FormModal title={`绑定车辆 · ${binding.code}`} submitText="确认绑定" size="sm" onClose={() => setBinding(null)}
          fields={[{ key: 'v', label: '车辆', type: 'select', required: true, options: data.vehicles.filter((v) => !v.terminalId).map((v) => ({ value: v.id, label: `${v.plate} · ${v.type}` })) }]}
          onSubmit={(v) => { mutate((d) => ({ ...d, terminals: d.terminals.map((t) => (t.id === binding.id ? { ...t, vehicleId: v.v } : t)), vehicles: d.vehicles.map((x) => (x.id === v.v ? { ...x, terminalId: binding.id } : x)) })); log('车载终端管理', '绑定车辆', binding.code); toast(`${binding.code} 已绑定车辆`); }} />
      )}
      {creating && (
        <FormModal title="新增终端" submitText="入库" size="sm" onClose={() => setCreating(false)}
          fields={[{ key: 'code', label: '终端编号', required: true, placeholder: 'OBU-5GA-108' }, { key: 'model', label: '型号', type: 'select', required: true, options: ['OBU-X2 车载通感终端', 'OBU-X1 车载终端'] }]}
          onSubmit={(v) => { mutate((d) => ({ ...d, terminals: [...d.terminals, { id: `t-${Date.now()}`, code: v.code, model: v.model, vehicleId: null, online: '离线', quality: '离线', rssi: -100, power: '库存', stationId: 'bs-04', zoneId: null, heartbeat: '—' }] })); log('车载终端管理', '新增终端', v.code); toast(`${v.code} 已入库`); }} />
      )}
      {cur && (
        <InfoDrawer eyebrow={cur.model} title={cur.code} status={<StatusTag status={cur.online} />} description={veh(cur.vehicleId) ? `已绑定 ${veh(cur.vehicleId)!.plate}（${veh(cur.vehicleId)!.type}）` : '未绑定车辆'} onClose={() => setSel(null)}
          sections={[
            { title: '链路质量', cols: 3, items: [['信号质量', <Tag key="q" tone={q[cur.quality]}>{cur.quality}</Tag>], ['RSSI', <span key="r" className="num">{cur.rssi} dBm</span>], ['供电', cur.power]] },
            { title: '接入与位置', items: [['接入基站', st(cur.stationId)], ['所在区域', zone(cur.zoneId)], ['最近心跳', <span key="h" className="num">{cur.heartbeat}</span>], ['数据来源', '模拟适配器']] },
            ...(cur.online !== '在线' && cur.vehicleId ? [{ title: '故障与告警记录', content: <div className="rounded-lg bg-warn-50 p-3.5 text-[12.5px] leading-5 text-warn-600">{cur.online === '异常' ? `${cur.heartbeat.slice(11)} 信号弱（${cur.rssi} dBm）且供电电压偏低，建议检查车载电源与天线。` : `${cur.heartbeat.slice(5)} 起心跳中断，车辆无法被定位，进入管控区域将触发未授权告警。`}</div> }] : []),
          ]}
        />
      )}
    </ListPage>
  );
}
