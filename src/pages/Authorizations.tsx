import { useState } from 'react';
import { Check, Eye, FileCheck2, Plus, Send, ShieldOff, X } from 'lucide-react';
import { useStore } from '../store';
import { ListPage, type Column } from '../ds/ListPage';
import { Button, IconButton, RecordCard, StatusTag, Tag, Timeline } from '../ds/ui';
import { FormModal } from '../ds/forms';
import { InfoDrawer } from '../ds/InfoDrawer';
import { Mono, Two, WithIcon } from '../ds/cells';
import type { AuthScheme, AuthStatus } from '../data/types';

export default function Authorizations() {
  const { data, mutate, log, toast, user, stamp, can } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const cur = data.auths.find((a) => a.id === sel) ?? null;
  const zones = (a: AuthScheme) => a.zoneIds.map((z) => data.zones.find((x) => x.id === z)?.code).join(' · ');
  const names = (a: AuthScheme) => [...a.personIds.map((p) => data.people.find((x) => x.id === p)?.name), ...a.vehicleIds.map((v) => data.vehicles.find((x) => x.id === v)?.plate)].filter(Boolean).join('、');
  const canApprove = can('auth:approve');

  const move = (a: AuthScheme, status: AuthStatus, action: string, remark = '') => {
    mutate((d) => ({ ...d, auths: d.auths.map((x) => (x.id === a.id ? { ...x, status, approver: ['已授权', '已驳回'].includes(status) ? user.name : x.approver, trail: [...x.trail, { time: stamp(), operator: user.name, action, remark }] } : x)) }));
    log('授权方案管理', action, a.code); toast(`${a.code} ${action}`);
  };

  const columns: Column<AuthScheme>[] = [
    { key: 'name', title: '授权方案', width: 270, sort: (a, b) => a.code.localeCompare(b.code), render: (a) => <WithIcon icon={FileCheck2} tone={a.status === '已授权' ? 'ok' : a.status === '待审批' ? 'warn' : 'neutral'} a={a.name} b={a.code} mono /> },
    { key: 'target', title: '授权对象', width: 200, render: (a) => <Two a={<span className="flex items-center gap-1.5"><Tag tone="info">{a.targetType}</Tag><span className="num text-[12.5px] text-ink-2">{a.personIds.length + a.vehicleIds.length} 个</span></span>} b={names(a)} /> },
    { key: 'zones', title: '授权区域', width: 150, render: (a) => <Mono>{zones(a)}</Mono> },
    { key: 'win', title: '通行时段 / 有效期', width: 190, render: (a) => <Two a={<span className="num">{a.window}</span>} b={`${a.from} ~ ${a.to}`} mono /> },
    { key: 'people', title: '申请人 / 审批人', width: 130, render: (a) => <Two a={a.applicant} b={a.approver ?? '待审批'} /> },
    { key: 'status', title: '状态', width: 100, render: (a) => <StatusTag status={a.status} /> },
  ];

  return (
    <ListPage<AuthScheme>
      route="authorizations" description="人员与车辆进入管控区域的授权方案、通行时段与审批留痕"
      primary={{ label: '新建授权方案', icon: Plus, onClick: () => setCreating(true) }}
      kpis={[
        { label: '授权方案总数', value: data.auths.length, unit: '个', hint: '含草稿与历史方案' },
        { label: '当前生效', value: data.auths.filter((a) => a.status === '已授权').length, unit: '个', tone: 'ok', hint: '覆盖 5 个管控区域', tab: 'active' },
        { label: '待审批', value: data.auths.filter((a) => a.status === '待审批').length, unit: '个', tone: 'warn', hint: '需安全总监审批', tab: 'pending' },
        { label: '已失效 / 驳回', value: data.auths.filter((a) => ['已过期', '已驳回', '已撤销'].includes(a.status)).length, unit: '个', tone: 'bad', hint: '过期、驳回或撤销', tab: 'inactive' },
      ]}
      tabs={[
        { key: 'all', label: '全部方案', filter: () => true },
        { key: 'active', label: '已授权', filter: (a) => a.status === '已授权' },
        { key: 'pending', label: '待审批', filter: (a) => a.status === '待审批' },
        { key: 'draft', label: '草稿', filter: (a) => a.status === '草稿' },
        { key: 'inactive', label: '已失效', filter: (a) => ['已过期', '已驳回', '已撤销'].includes(a.status) },
      ]}
      rows={data.auths} rowKey={(a) => a.id} searchPlaceholder="搜索方案名称、编号、申请人…" searchText={(a) => `${a.name}${a.code}${a.applicant}${names(a)}`}
      filters={[{ key: 'type', label: '全部对象类型', options: ['人员', '车辆', '混合'], match: (a, v) => a.targetType === v }, { key: 'zone', label: '全部区域', options: data.zones.map((z) => ({ value: z.id, label: z.name })), match: (a, v) => a.zoneIds.includes(v) }]}
      columns={columns} onRowClick={(a) => setSel(a.id)} selectedKey={sel} actionsWidth={120}
      actions={(a) => <>
        {a.status === '待审批' && canApprove && <><IconButton icon={Check} label="审批通过" tone="ok" onClick={() => move(a, '已授权', '审批通过')} /><IconButton icon={X} label="驳回" tone="bad" onClick={() => move(a, '已驳回', '审批驳回')} /></>}
        {a.status === '草稿' && <IconButton icon={Send} label="提交审批" tone="brand" onClick={() => move(a, '待审批', '提交审批')} />}
        <IconButton icon={Eye} label="详情" onClick={() => setSel(a.id)} />
      </>}
      card={(a) => <RecordCard icon={FileCheck2} tone={a.status === '已授权' ? 'ok' : 'warn'} title={<span className="whitespace-normal">{a.name}</span>} subtitle={a.code} tag={<StatusTag status={a.status} />} onClick={() => setSel(a.id)} fields={[['授权区域', zones(a)], ['通行时段', a.window], ['有效期', `${a.from.slice(5)} ~ ${a.to.slice(5)}`], ['申请人', a.applicant]]} />}
    >
      {creating && (
        <FormModal title="新建授权方案" description="保存为草稿后，提交审批即进入安全总监审批队列。" size="lg" submitText="保存草稿" onClose={() => setCreating(false)}
          fields={[
            { key: 'name', label: '方案名称', required: true, span: 2 },
            { key: 'targetType', label: '对象类型', type: 'select', required: true, options: ['人员', '车辆', '混合'] },
            { key: 'window', label: '每日通行时段', required: true, placeholder: '06:00 - 22:00' },
            { key: 'from', label: '生效日期', type: 'date', required: true }, { key: 'to', label: '失效日期', type: 'date', required: true },
            { key: 'zones', label: '授权区域', type: 'multi', required: true, options: data.zones.map((z) => ({ value: z.id, label: z.code })) },
            { key: 'persons', label: '授权人员', type: 'multi', options: data.people.filter((p) => p.status === '在岗').map((p) => ({ value: p.id, label: p.name })) },
            { key: 'vehicles', label: '授权车辆', type: 'multi', options: data.vehicles.map((v) => ({ value: v.id, label: v.plate })) },
            { key: 'reason', label: '申请事由', type: 'textarea', required: true },
          ]}
          initial={{ targetType: '混合', window: '06:00 - 22:00', from: '2026-12-19', to: '2027-12-18' }}
          onSubmit={(v) => {
            const a: AuthScheme = {
              id: `au-${Date.now()}`, code: `AUTH-2026-${String(34 + data.auths.length - 6).padStart(3, '0')}`, name: v.name, zoneIds: v.zones.split(',').filter(Boolean),
              targetType: v.targetType as AuthScheme['targetType'], personIds: v.persons.split(',').filter(Boolean), vehicleIds: v.vehicles.split(',').filter(Boolean),
              window: v.window, from: v.from, to: v.to, status: '草稿', applicant: user.name, approver: null, reason: v.reason,
              trail: [{ time: stamp(), operator: user.name, action: '创建草稿', remark: '' }],
            };
            mutate((d) => ({ ...d, auths: [a, ...d.auths] })); log('授权方案管理', '创建授权方案', a.code); toast(`${a.code} 已保存为草稿`);
          }}
        />
      )}
      {cur && (
        <InfoDrawer size="md" eyebrow={cur.code} title={cur.name} status={<StatusTag status={cur.status} />} description={cur.reason} onClose={() => setSel(null)}
          actions={<>
            {cur.status === '已授权' && canApprove && <Button variant="danger" icon={ShieldOff} onClick={() => move(cur, '已撤销', '撤销授权', '人工撤销')}>撤销授权</Button>}
            {cur.status === '草稿' && <Button variant="primary" icon={Send} onClick={() => move(cur, '待审批', '提交审批')}>提交审批</Button>}
            {cur.status === '待审批' && canApprove && <><Button variant="danger" icon={X} onClick={() => move(cur, '已驳回', '审批驳回')}>驳回</Button><Button variant="primary" icon={Check} onClick={() => move(cur, '已授权', '审批通过')}>审批通过</Button></>}
          </>}
          sections={[
            { title: '授权范围', items: [['对象类型', cur.targetType], ['授权区域', zones(cur)], ['授权对象', names(cur) || '—'], ['每日通行时段', <span key="w" className="num">{cur.window}</span>], ['有效期', <span key="v" className="num">{cur.from} ~ {cur.to}</span>], ['申请人 / 审批人', `${cur.applicant} / ${cur.approver ?? '—'}`]] },
            { title: '审批留痕', content: <Timeline items={[...cur.trail].reverse().map((t, i) => ({ id: String(i), time: t.time.slice(5, 16), title: t.action, meta: <span className="text-[12px] text-ink-3">{t.operator}</span>, body: t.remark || undefined, tone: t.action.includes('通过') ? 'ok' as const : t.action.includes('驳回') || t.action.includes('撤销') ? 'bad' as const : 'brand' as const }))} /> },
          ]}
        />
      )}
    </ListPage>
  );
}
