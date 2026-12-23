import { useState } from 'react';
import { Check, Download, Eye, LogOut, Plus, ShieldAlert, Truck, User, X } from 'lucide-react';
import { useStore } from '../store';
import { ListPage, type Column } from '../ds/ListPage';
import { Button, IconButton, Kv, RecordCard, Section, StatusTag, Tag, Timeline, toneOf } from '../ds/ui';
import { Drawer } from '../ds/overlay';
import { FormModal } from '../ds/forms';
import { Mono, Time, Two, WithIcon, downloadCsv } from '../ds/cells';
import type { AccessRecord } from '../data/types';
import { diffMin } from '../lib/util';

const isLive = (r: AccessRecord) => !r.exit && (r.status === '在场' || r.status === '异常告警');
const isAbnormal = (r: AccessRecord) => ['越界告警', '超时滞留', '未授权闯入'].includes(r.validation);

export default function RunwayAccess() {
  const { data, mutate, user, can, log, toast, stamp, navigate } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const nameOf = (r: AccessRecord) => r.targetType === 'person' ? data.people.find((p) => p.id === r.targetId)?.name ?? '—' : data.vehicles.find((v) => v.id === r.targetId)?.plate ?? '—';
  const zone = (id: string) => data.zones.find((z) => z.id === id)?.name ?? '—';
  const auth = (id: string | null) => data.auths.find((a) => a.id === id);
  const canApprove = can('access:approve');

  const patch = (id: string, p: Partial<AccessRecord>, action: string, no: string) => {
    mutate((d) => ({ ...d, access: d.access.map((r) => (r.id === id ? { ...r, ...p } : r)) }));
    log('跑道进出管理', action, no);
    toast(`${no} 已${action}`);
  };
  const approve = (r: AccessRecord) => patch(r.id, { status: '在场', validation: '已授权合规', approver: user.name }, '批准进场', r.no);
  const reject = (r: AccessRecord) => patch(r.id, { status: '已驳回', approver: user.name }, '驳回申请', r.no);
  const checkout = (r: AccessRecord) => patch(r.id, { status: '已离场', exit: stamp() }, '登记离场', r.no);

  const columns: Column<AccessRecord>[] = [
    { key: 'no', title: '记录编号', width: 170, sort: (a, b) => a.no.localeCompare(b.no), render: (r) => <Mono strong>{r.no}</Mono> },
    { key: 'target', title: '进出对象与感知终端', width: 230, render: (r) => <WithIcon icon={r.targetType === 'person' ? User : Truck} tone={r.targetType === 'person' ? 'brand' : 'info'} a={nameOf(r)} b={r.deviceCode} mono /> },
    { key: 'zone', title: '管控区域', width: 150, render: (r) => <Two a={zone(r.zoneId)} b={data.zones.find((z) => z.id === r.zoneId)?.level} /> },
    { key: 'time', title: '进入 / 离场时间', width: 180, sort: (a, b) => a.enter.localeCompare(b.enter), render: (r) => <Time t={r.enter} sub={r.exit ? `离 ${r.exit}` : undefined} /> },
    { key: 'purpose', title: '作业事由', optional: true, render: (r) => <span className="text-ink-2">{r.purpose}</span> },
    { key: 'validation', title: '授权校验', width: 130, render: (r) => <StatusTag status={r.validation} /> },
    { key: 'status', title: '当前状态', width: 120, render: (r) => <StatusTag status={r.status} /> },
  ];

  const csv = () => {
    downloadCsv('runway-access.csv', ['记录编号', '对象', '设备', '区域', '进入', '离场', '授权校验', '状态'],
      data.access.map((r) => [r.no, nameOf(r), r.deviceCode, zone(r.zoneId), r.enter, r.exit, r.validation, r.status]));
    toast('已导出进出记录 CSV', 'info');
  };

  const cur = data.access.find((r) => r.id === sel) ?? null;
  const rows = [...data.access].sort((a, b) => b.no.localeCompare(a.no));

  return (
    <ListPage<AccessRecord>
      route="runway-access" description="管控区域内人员与车辆的准入、在场与离场全过程核验"
      secondary={[{ label: '导出记录', icon: Download, onClick: csv }]}
      primary={{ label: '新建进出申请', icon: Plus, onClick: () => setCreating(true) }}
      kpis={[
        { label: '当前在场', value: data.access.filter(isLive).length, unit: '人/车', hint: `其中人员 ${data.access.filter((r) => isLive(r) && r.targetType === 'person').length} · 车辆 ${data.access.filter((r) => isLive(r) && r.targetType === 'vehicle').length}`, tab: 'live' },
        { label: '待审批申请', value: data.access.filter((r) => r.status === '待审批').length, unit: '项', tone: 'warn', hint: '需安保值班员审批', tab: 'pending' },
        { label: '越界与异常', value: data.access.filter(isAbnormal).length, unit: '起', tone: 'bad', hint: '含未授权闯入、越界告警', tab: 'abnormal' },
        { label: '今日进出累计', value: data.access.length, unit: '条', hint: `已离场 ${data.access.filter((r) => r.status === '已离场').length} 条` },
      ]}
      tabs={[
        { key: 'all', label: '全部进出记录', filter: () => true },
        { key: 'live', label: '实时在场', filter: isLive },
        { key: 'pending', label: '待审批申请', filter: (r) => r.status === '待审批' },
        { key: 'abnormal', label: '越界与异常', filter: isAbnormal },
      ]}
      rows={rows} rowKey={(r) => r.id}
      searchPlaceholder="搜索编号、人员、车牌或作业事由…" searchText={(r) => `${r.no}${nameOf(r)}${r.deviceCode}${r.purpose}`}
      filters={[
        { key: 'zone', label: '全部管控区域', options: data.zones.map((z) => ({ value: z.id, label: z.name })), match: (r, v) => r.zoneId === v },
        { key: 'type', label: '人员与车辆', options: [{ value: 'person', label: '仅人员' }, { value: 'vehicle', label: '仅车辆' }], match: (r, v) => r.targetType === v },
      ]}
      columns={columns} selectedKey={sel} onRowClick={(r) => setSel(r.id)} rowAlert={(r) => r.status === '异常告警'}
      actionsWidth={130}
      actions={(r) => (
        <>
          {r.status === '待审批' && canApprove && <>
            <IconButton icon={Check} label="批准" tone="ok" onClick={() => approve(r)} />
            <IconButton icon={X} label="驳回" tone="bad" onClick={() => reject(r)} />
          </>}
          {isLive(r) && <IconButton icon={LogOut} label="登记离场" tone="brand" onClick={() => checkout(r)} />}
          <IconButton icon={Eye} label="查看详情" onClick={() => setSel(r.id)} />
        </>
      )}
      card={(r) => (
        <RecordCard
          icon={r.targetType === 'person' ? User : Truck} tone={r.status === '异常告警' ? 'bad' : r.targetType === 'person' ? 'brand' : 'info'}
          title={nameOf(r)} subtitle={r.no} tag={<StatusTag status={r.status} />} alert={r.status === '异常告警'} onClick={() => setSel(r.id)}
          fields={[['管控区域', zone(r.zoneId)], ['感知终端', r.deviceCode], ['进入时间', r.enter.slice(5)], ['授权校验', <StatusTag key="v" status={r.validation} dot={false} />]]}
          footer={<>
            {isLive(r) && <Button size="sm" icon={LogOut} onClick={(e) => { e.stopPropagation(); checkout(r); }}>登记离场</Button>}
            <Button size="sm" variant="ghost" icon={Eye}>详情</Button>
          </>}
        />
      )}
    >
      {creating && (
        <FormModal title="新建进出申请" description="提交后进入待审批，审批通过将纳入实时在场监测。" submitText="提交申请" onClose={() => setCreating(false)}
          fields={[
            { key: 'target', label: '进出对象', type: 'select', required: true, span: 2, options: [...data.people.filter((p) => p.status === '在岗').map((p) => ({ value: `p:${p.id}`, label: `人员 · ${p.name}（${p.post}）` })), ...data.vehicles.filter((v) => v.run !== '维保中').map((v) => ({ value: `v:${v.id}`, label: `车辆 · ${v.plate}（${v.type}）` }))] },
            { key: 'zone', label: '管控区域', type: 'select', required: true, options: data.zones.map((z) => ({ value: z.id, label: z.name })) },
            { key: 'auth', label: '关联授权方案', type: 'select', options: data.auths.filter((a) => a.status === '已授权' || a.status === '待审批').map((a) => ({ value: a.id, label: a.name })) },
            { key: 'enter', label: '计划进入时间', required: true, placeholder: '2026-12-18 16:00:00' },
            { key: 'min', label: '预计停留（分钟）', type: 'number', required: true },
            { key: 'purpose', label: '作业事由', type: 'textarea', required: true },
          ]}
          initial={{ enter: '2026-12-18 16:00:00', min: '60' }}
          onSubmit={(v) => {
            const [k, id] = v.target.split(':');
            const rec: AccessRecord = {
              id: `ac-${Date.now()}`, no: `ACC-20261218-${String(43 + data.access.length - 7).padStart(3, '0')}`,
              targetType: k === 'p' ? 'person' : 'vehicle', targetId: id,
              deviceCode: k === 'p' ? data.badges.find((b) => b.id === data.people.find((p) => p.id === id)?.badgeId)?.code ?? '—' : data.terminals.find((t) => t.id === data.vehicles.find((x) => x.id === id)?.terminalId)?.code ?? '—',
              zoneId: v.zone, authId: v.auth || null, purpose: v.purpose, enter: v.enter, exit: null, expectedMin: Number(v.min),
              validation: '待校验', status: '待审批', applicant: user.name, approver: null,
            };
            mutate((d) => ({ ...d, access: [rec, ...d.access] }));
            log('跑道进出管理', '提交进出申请', rec.no);
            toast(`${rec.no} 已提交，等待审批`);
          }}
        />
      )}
      {cur && (
        <Drawer
          eyebrow={cur.no} title={nameOf(cur)} status={<StatusTag status={cur.status} />} onClose={() => setSel(null)}
          description={`${zone(cur.zoneId)} · ${cur.purpose}`}
          footer={<>
            {cur.validation !== '已授权合规' && cur.validation !== '待校验' && <Button icon={ShieldAlert} onClick={() => { setSel(null); navigate('alerts'); }}>前往告警处置</Button>}
            {cur.status === '待审批' && canApprove && <><Button variant="danger" icon={X} onClick={() => { reject(cur); }}>驳回</Button><Button variant="primary" icon={Check} onClick={() => approve(cur)}>批准进场</Button></>}
            {isLive(cur) && <Button variant="primary" icon={LogOut} onClick={() => checkout(cur)}>登记离场</Button>}
            {!isLive(cur) && cur.status !== '待审批' && <Button onClick={() => setSel(null)}>关闭</Button>}
          </>}
        >
          <Section title="进出信息">
            <Kv items={[
              ['对象类型', cur.targetType === 'person' ? '人员' : '车辆'], ['感知终端', <span key="d" className="num">{cur.deviceCode}</span>],
              ['管控区域', zone(cur.zoneId)], ['申请人', cur.applicant],
              ['进入时间', <span key="e" className="num">{cur.enter}</span>], ['离场时间', <span key="x" className="num">{cur.exit ?? '尚未离场'}</span>],
              ['预计停留', `${cur.expectedMin} 分钟`], ['审批人', cur.approver ?? '—'],
            ]} />
          </Section>
          <Section title="授权校验">
            <div className="flex items-start gap-3 rounded-lg border border-line bg-sunken p-3.5">
              <Tag tone={toneOf(cur.validation)} icon={cur.validation === '已授权合规' ? Check : ShieldAlert}>{cur.validation}</Tag>
              <div className="text-[12.5px] leading-5 text-ink-2">
                {auth(cur.authId) ? <>关联方案「{auth(cur.authId)!.name}」，通行时段 <span className="num">{auth(cur.authId)!.window}</span>，有效期至 <span className="num">{auth(cur.authId)!.to}</span>。</> : '未匹配到有效授权方案，系统已按未授权处理。'}
                {cur.validation === '超时滞留' || (isLive(cur) && diffMin(cur.enter, '2026-12-18 14:30:00') > cur.expectedMin) ? ' 已超过预计停留时长。' : ''}
              </div>
            </div>
          </Section>
          <Section title="过程记录">
            <Timeline items={[
              { id: '1', time: cur.enter.slice(5), title: '进入管控区域', body: `${cur.deviceCode} 感知到进入 ${zone(cur.zoneId)}`, tone: 'brand' },
              ...(cur.validation !== '已授权合规' && cur.validation !== '待校验' ? [{ id: '2', time: cur.enter.slice(5), title: cur.validation, body: '规则引擎触发告警，已推送至告警管理', tone: 'bad' as const }] : []),
              ...(cur.exit ? [{ id: '3', time: cur.exit.slice(5), title: '离开管控区域', tone: 'ok' as const }] : []),
            ]} />
          </Section>
        </Drawer>
      )}
    </ListPage>
  );
}
