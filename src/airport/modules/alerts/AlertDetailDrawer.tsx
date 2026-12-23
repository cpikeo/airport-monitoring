import React from 'react';
import { DetailDrawer, DetailField, DetailFieldGrid, DetailSection, EntityLinkButton } from '../../components/common/Drawer';
import { Button } from '../../components/common/Button';
import { StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { AppIcon } from '../../design-system/icons';
import { useAirportStore } from '../../stores/AirportStoreContext';
import {
  ALERT_ACTIONS,
  CATEGORY_META,
  NEXT_STEP_HINT,
  RISK_CONFIG,
  getActionsForStatus,
  isAlertClosed,
} from '../../services/alertRules';
import type { AlertActionKey, AlertEvent, AlertEvidence, AlertTask } from '../../types/domain';
import { CategoryIcon, DemoNotice, DomainChip, RISK_COLOR, RiskBadge, StatusFlow, TrackMap } from './alertUi';

interface Props {
  alert: AlertEvent | null;
  onClose: () => void;
  onAction: (action: AlertActionKey) => void;
}

const mono = (v: React.ReactNode) => <span className="font-mono-data">{v}</span>;

const EVIDENCE_ICON: Record<AlertEvidence['kind'], 'crosshair' | 'route' | 'video' | 'camera' | 'radio'> = {
  通感点迹轨迹: 'crosshair',
  定位轨迹: 'route',
  视频抓拍: 'video',
  巡检照片: 'camera',
  处置照片: 'camera',
  雷达回波: 'radio',
};

const TASK_TONE: Record<AlertTask['status'], 'primary' | 'neutral' | 'success' | 'warning' | 'danger'> = {
  进行中: 'primary',
  已提交: 'warning',
  已转交: 'neutral',
  已退回: 'danger',
  已完成: 'success',
};

export const AlertDetailDrawer: React.FC<Props> = ({ alert, onClose, onAction }) => {
  const { state, hasPermission, getZoneName, getPersonnelName, getVehicleLabel, getBadgeCode, getTerminalCode, jumpToEntity } = useAirportStore();

  const footer = alert ? <DrawerFooter alert={alert} onAction={onAction} onClose={onClose} hasPermission={hasPermission} /> : null;

  return (
    <DetailDrawer
      open={!!alert}
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title={alert?.title ?? '告警详情'}
      subtitle={alert ? `${alert.alertNo} · 发现于 ${alert.triggeredAt}` : undefined}
      headerMeta={
        alert ? (
          <>
            <DomainChip domain={alert.domain} />
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#141F33]">
              <AppIcon name={CATEGORY_META[alert.category].icon} size={14} className="text-[#0F2A47]" />
              {alert.category}
            </span>
            <StatusTag label={alert.status} tone={mapStatusToTone(alert.status)} />
            <RiskBadge level={alert.risk.level} adjusted={!!alert.risk.overrideReason} />
            <DemoNotice />
          </>
        ) : null
      }
      footer={footer}
    >
      {alert ? (
        <>
          {/* 1. 当前处理进度与下一步 */}
          <section aria-label="处置进度" className="rounded-[10px] border border-[#E3E8F0] bg-white px-4 pb-3.5 pt-4">
            <StatusFlow status={alert.status} />
            <div className="mt-3 flex items-start gap-2 border-t border-[#EBEFF5] pt-3 text-[12.5px]">
              <AppIcon name="flag" size={14} className="mt-0.5 text-[#1A5FD0]" />
              <div className="min-w-0 flex-1">
                <span className="font-medium text-[#141F33]">下一步：</span>
                <span className="text-[#5A6578]">{NEXT_STEP_HINT[alert.status]}</span>
              </div>
              <div className="shrink-0 text-[#5A6578]">
                责任人：<span className="font-medium text-[#141F33]">{alert.assigneeId ? getPersonnelName(alert.assigneeId) : '未指派'}</span>
              </div>
            </div>
          </section>

          {/* 2. 事件概述与影响 */}
          <DetailSection title="事件概述" icon="fileText">
            <div className="space-y-2.5 rounded-[10px] border border-[#E3E8F0] bg-white px-4 py-3.5 text-[13px] leading-relaxed text-[#141F33]">
              <p>{alert.description}</p>
              <div className="flex items-start gap-2 rounded-[5px] bg-[#F4F6FA] px-2.5 py-2 text-[12.5px] text-[#5A6578]">
                <AppIcon name="target" size={14} className="mt-0.5" />
                <span>
                  <span className="font-medium text-[#141F33]">影响范围：</span>
                  {alert.impact}
                </span>
              </div>
            </div>
          </DetailSection>

          {/* 3. 风险研判 */}
          <DetailSection
            title="风险研判"
            icon="shieldAlert"
            rightAction={
              <span className="text-[11.5px] text-[#8E5B0B]">
                规则 {alert.risk.ruleVersion} · {RISK_CONFIG.confirmed ? '已确认' : '演示默认，待运行部门确认'}
              </span>
            }
          >
            <div className="overflow-hidden rounded-[10px] border border-[#E3E8F0] bg-white">
              <div className="flex items-center justify-between gap-3 border-b border-[#EBEFF5] px-4 py-3" style={{ boxShadow: `inset 3px 0 0 ${RISK_COLOR[alert.risk.level]}` }}>
                <div>
                  <div className="text-[11.5px] text-[#828B9B]">当前生效等级</div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <RiskBadge level={alert.risk.level} />
                    {alert.risk.level !== alert.risk.autoLevel ? (
                      <span className="text-[12px] text-[#5A6578]">系统建议为「{alert.risk.autoLevel}风险」</span>
                    ) : (
                      <span className="text-[12px] text-[#5A6578]">与系统建议一致</span>
                    )}
                  </div>
                </div>
                {alert.risk.overrideReason ? (
                  <div className="max-w-[55%] text-right text-[12px] text-[#5A6578]">
                    <div className="font-medium text-[#141F33]">{alert.risk.overriddenBy} 调整</div>
                    {alert.risk.overrideReason}
                  </div>
                ) : null}
              </div>
              <table className="w-full text-[12.5px]">
                <tbody className="divide-y divide-[#EBEFF5]">
                  {alert.risk.factors.map((f) => (
                    <tr key={f.key} className={f.level === null ? 'bg-[#F8FAFC]' : ''}>
                      <th scope="row" className="w-[112px] px-4 py-2 text-left align-top font-medium text-[#5A6578]">
                        {f.label}
                      </th>
                      <td className="py-2 pr-2 align-top">
                        <div className="text-[#141F33]">{f.value}</div>
                        <div className="text-[11.5px] text-[#828B9B]">{f.basis}</div>
                      </td>
                      <td className="w-[76px] px-3 py-2 text-right align-top">
                        {f.level ? <StatusTag label={f.level} tone={f.level === '高' ? 'danger' : f.level === '中' ? 'warning' : 'info'} icon="gauge" /> : <span className="text-[11.5px] text-[#828B9B]">不参与</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DetailSection>

          {/* 4. 目标与监测信息：按事件体系分别组织 */}
          {alert.domain === 'ground' && alert.ground ? (
            <GroundSection alert={alert} zoneName={getZoneName(alert.zoneId)}>
              {alert.ground.targetKind === 'personnel' && alert.ground.targetId ? (
                <div className="mt-3 space-y-2">
                  <EntityLinkButton icon="personnel" tone="primary" label={`人员：${getPersonnelName(alert.ground.targetId)}`} sublabel="查看人员档案" onClick={() => jumpToEntity('personnel', alert.ground!.targetId!)} />
                  {alert.ground.deviceId ? (
                    <EntityLinkButton icon="badgeContact" label={`工牌：${getBadgeCode(alert.ground.deviceId)}`} sublabel="查看工牌与定位状态" onClick={() => jumpToEntity('badges', alert.ground!.deviceId!)} />
                  ) : null}
                </div>
              ) : null}
              {alert.ground.targetKind === 'vehicle' && alert.ground.targetId ? (
                <div className="mt-3 space-y-2">
                  <EntityLinkButton icon="vehicle" tone="primary" label={`车辆：${getVehicleLabel(alert.ground.targetId)}`} sublabel="查看车辆档案" onClick={() => jumpToEntity('vehicles', alert.ground!.targetId!)} />
                  {alert.ground.deviceId ? (
                    <EntityLinkButton icon="terminalTower" label={`车载终端：${getTerminalCode(alert.ground.deviceId)}`} sublabel="查看终端状态" onClick={() => jumpToEntity('terminals', alert.ground!.deviceId!)} />
                  ) : null}
                </div>
              ) : null}
              {alert.ground.relatedAccessId ? (
                <div className="mt-2">
                  <EntityLinkButton
                    icon="logIn"
                    label={`关联进出登记：${state.runwayAccessRecords.find((r) => r.id === alert.ground!.relatedAccessId)?.recordNo ?? alert.ground.relatedAccessId}`}
                    sublabel="核对授权方案与进出时间窗"
                    onClick={() => jumpToEntity('runway-access', alert.ground!.relatedAccessId!)}
                  />
                </div>
              ) : null}
            </GroundSection>
          ) : null}

          {alert.domain === 'airspace' && alert.airspace ? <AirspaceSection alert={alert} zoneName={getZoneName(alert.zoneId)} /> : null}

          {/* 5. 位置与轨迹 */}
          <DetailSection title={alert.domain === 'airspace' ? '空域位置与轨迹' : '发生位置'} icon="mapPin">
            <TrackMap zones={state.zones} alert={alert} />
          </DetailSection>

          {/* 6. 监测证据 */}
          <DetailSection title="监测证据" icon="camera">
            <ul className="space-y-2">
              {alert.evidence.map((ev) => (
                <li
                  key={ev.id}
                  className={`flex items-start gap-3 rounded-[8px] border px-3.5 py-2.5 ${ev.available ? 'border-[#E3E8F0] bg-white' : 'border-dashed border-[#D5DCE8] bg-[#F8FAFC]'}`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-[6px] border ${ev.available ? 'border-[#C6DAF8] bg-[#EAF2FE] text-[#1A5FD0]' : 'border-[#E3E8F0] bg-white text-[#A9B4C6]'}`}>
                    <AppIcon name={EVIDENCE_ICON[ev.kind]} size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-[#141F33]">{ev.title}</span>
                      {!ev.available ? <StatusTag label="待接入" tone="neutral" icon="clock" /> : null}
                    </div>
                    <div className="mt-0.5 text-[12px] text-[#828B9B]">
                      {ev.kind} · 来源 {ev.source} · {mono(ev.capturedAt)}
                    </div>
                    {ev.note ? <div className="mt-1 text-[12px] text-[#5A6578]">{ev.note}</div> : null}
                  </div>
                </li>
              ))}
            </ul>
          </DetailSection>

          {/* 7. 处置任务 */}
          <DetailSection title="处置任务" icon="taskList">
            {alert.tasks.length === 0 ? (
              <div className="rounded-[8px] border border-dashed border-[#D5DCE8] bg-[#F8FAFC] px-4 py-5 text-center text-[12.5px] text-[#828B9B]">
                尚未派发处置任务
              </div>
            ) : (
              <ul className="space-y-2">
                {[...alert.tasks].reverse().map((t) => (
                  <li key={t.id} className="rounded-[10px] border border-[#E3E8F0] bg-white px-4 py-3 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#141F33]">
                        <AppIcon name="personnel" size={14} className="text-[#5A6578]" />
                        {getPersonnelName(t.assigneeId)}
                      </span>
                      <StatusTag label={t.status} tone={TASK_TONE[t.status]} />
                    </div>
                    <p className="mt-1.5 text-[#141F33]">{t.requirement}</p>
                    <div className="mt-1 text-[12px] text-[#828B9B]">
                      下达 {mono(t.createdAt)}
                      {t.dueAt ? <> · 要求完成 {mono(t.dueAt)}</> : ' · 未设置时限'}
                    </div>
                    {t.resultNote ? (
                      <div className="mt-2 rounded-[5px] bg-[#F4F6FA] px-2.5 py-2 text-[#5A6578]">
                        <span className="font-medium text-[#141F33]">处置结果：</span>
                        {t.resultNote}
                        {t.measures?.length ? <div className="mt-1 flex flex-wrap gap-1">{t.measures.map((m) => <span key={m} className="rounded-[4px] border border-[#E3E8F0] bg-white px-1.5 py-0.5 text-[11.5px]">{m}</span>)}</div> : null}
                        {t.attachments?.length ? (
                          <div className="mt-1 flex flex-wrap gap-2 text-[11.5px] text-[#828B9B]">
                            {t.attachments.map((f) => (
                              <span key={f.name} className="inline-flex items-center gap-1"><AppIcon name="paperclip" size={14} />{f.name}</span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          {/* 8. 处理记录 */}
          <DetailSection title="处理记录" icon="log" rightAction={<span className="text-[11.5px] text-[#828B9B]">只增不改 · 共 {alert.timeline.length} 条</span>}>
            <ol className="relative space-y-0 border-l border-[#D5DCE8] pl-5">
              {[...alert.timeline].reverse().map((tl, i) => (
                <li key={tl.id} className="relative pb-4 last:pb-0">
                  <span
                    aria-hidden
                    className={`absolute -left-[26px] top-1 grid h-[11px] w-[11px] place-items-center rounded-full border-2 bg-white ${i === 0 ? 'border-[#1A5FD0]' : 'border-[#BEC7D6]'}`}
                  />
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[13px] font-medium text-[#141F33]">{tl.action}</span>
                    {tl.fromStatus && tl.fromStatus !== tl.toStatus ? (
                      <span className="text-[12px] text-[#828B9B]">{tl.fromStatus} → {tl.toStatus}</span>
                    ) : null}
                    <span className="ml-auto font-mono-data text-[11.5px] text-[#828B9B]">{tl.time}</span>
                  </div>
                  <div className="text-[12px] text-[#5A6578]">{tl.operator}</div>
                  {tl.note ? <p className="mt-1 text-[12.5px] leading-relaxed text-[#141F33]">{tl.note}</p> : null}
                </li>
              ))}
            </ol>
          </DetailSection>
        </>
      ) : null}
    </DetailDrawer>
  );
};

const GroundSection: React.FC<{ alert: AlertEvent; zoneName: string; children?: React.ReactNode }> = ({ alert, zoneName, children }) => {
  const g = alert.ground!;
  const kind = g.targetKind === 'personnel' ? '人员' : g.targetKind === 'vehicle' ? '车辆' : g.targetKind === 'object' ? '异物 / 遗留物' : '身份不明目标';
  return (
    <DetailSection title="目标与监测信息" icon="layers" rightAction={<span className="text-[11.5px] text-[#828B9B]">地面事件</span>}>
      <DetailFieldGrid>
        <DetailField label="发生区域" value={zoneName} />
        <DetailField label="位置类型" value={g.surface} />
        <DetailField label="具体位置" value={alert.locationDetail} spanFull />
        <DetailField label="目标类别" value={kind} />
        <DetailField label="授权状态" value={g.authorization === '不适用' ? '—（无授权概念）' : <StatusTag label={g.authorization} tone={g.authorization === '有有效授权' ? 'success' : g.authorization === '授权范围不符' ? 'warning' : 'danger'} />} />
        {g.objectDesc ? <DetailField label="目标描述" value={g.objectDesc} /> : null}
        {g.objectSizeCm ? <DetailField label="估计尺寸（cm）" value={mono(g.objectSizeCm)} /> : null}
        {g.dwellSeconds != null ? <DetailField label="持续 / 停留时长" value={mono(`${Math.floor(g.dwellSeconds / 60)} 分 ${g.dwellSeconds % 60} 秒`)} /> : null}
        <DetailField label="监测来源" value={alert.source} />
        <DetailField label="来源设备" value={mono(alert.sourceDevice)} />
      </DetailFieldGrid>
      {children}
    </DetailSection>
  );
};

const AirspaceSection: React.FC<{ alert: AlertEvent; zoneName: string }> = ({ alert, zoneName }) => {
  const a = alert.airspace!;
  return (
    <DetailSection title="目标与监测参数" icon="airspace" rightAction={<span className="text-[11.5px] text-[#828B9B]">空中事件</span>}>
      <DetailFieldGrid>
        <DetailField label="空域类型" value={a.protectionArea} />
        <DetailField label="监测覆盖区域" value={zoneName} />
        <DetailField label="空域位置" value={alert.locationDetail} spanFull />
        <DetailField label="目标分类" value={a.targetClass} />
        {a.confidence != null ? <DetailField label="识别置信度" value={mono(`${Math.round(a.confidence * 100)}%`)} /> : <DetailField label="识别置信度" value={<span className="text-[#828B9B]">系统未提供</span>} />}
        <DetailField label="分类依据" value={a.classifyBasis} spanFull />
        <DetailField label="目标坐标（经 / 纬）" value={mono(`${a.longitude.toFixed(4)}°E, ${a.latitude.toFixed(4)}°N`)} />
        <DetailField label="高度" value={mono(`${a.altitudeM} m`)} />
        <DetailField label="速度 / 航向" value={mono(`${a.speedMs.toFixed(1)} m/s · ${a.headingDeg}°`)} />
        <DetailField label="运动状态" value={a.motion} />
        <DetailField label="距跑道距离" value={mono(`${a.distanceToRunwayM} m`)} />
        <DetailField label="持续时间" value={mono(`${Math.floor(a.durationSec / 60)} 分 ${a.durationSec % 60} 秒`)} />
        {a.groupSize ? <DetailField label="群体规模" value={`约 ${a.groupSize} 只`} /> : null}
        <DetailField label="身份信息" value={a.identityKnown ? '已获取' : <span className="text-[#8E5B0B]">未获取{a.identityNote ? `（${a.identityNote}）` : ''}</span>} />
        <DetailField label="监测来源" value={alert.source} />
        <DetailField label="来源设备" value={mono(alert.sourceDevice)} />
      </DetailFieldGrid>
      <p className="mt-2 text-[11.5px] text-[#828B9B]">坐标、置信度等参数仅在系统实际提供时展示；示例为演示数据。</p>
    </DetailSection>
  );
};

const DrawerFooter: React.FC<{
  alert: AlertEvent;
  onAction: (a: AlertActionKey) => void;
  onClose: () => void;
  hasPermission: (c: string) => boolean;
}> = ({ alert, onAction, onClose, hasPermission }) => {
  const all = getActionsForStatus(alert.status);
  // 主操作 = 推动流程前进的动作（tone=primary）；转交 / 排除 / 误报 等为次要或风险动作
  const allowed = all
    .filter((k) => hasPermission(ALERT_ACTIONS[k].permission))
    .sort((a, b) => Number(ALERT_ACTIONS[b].tone === 'primary') - Number(ALERT_ACTIONS[a].tone === 'primary'));
  const blocked = all.length > allowed.length;
  const [primary, ...rest] = allowed;
  return (
    <>
      <div className="mr-auto min-w-0 text-[12px] text-[#828B9B]">
        {isAlertClosed(alert.status)
          ? '事件已结束，记录仅供查阅'
          : blocked && allowed.length === 0
            ? '当前账号无此阶段的操作权限'
            : blocked
              ? '部分操作需要更高权限'
              : ''}
      </div>
      <Button variant="outline" onClick={onClose}>
        关闭
      </Button>
      {[...rest].reverse().map((k) => (
        <Button key={k} variant={ALERT_ACTIONS[k].tone === 'danger' ? 'danger' : 'outline'} icon={ALERT_ACTIONS[k].icon} onClick={() => onAction(k)}>
          {ALERT_ACTIONS[k].label}
        </Button>
      ))}
      {primary ? (
        <Button variant={ALERT_ACTIONS[primary].tone === 'danger' ? 'danger' : 'primary'} icon={ALERT_ACTIONS[primary].icon} onClick={() => onAction(primary)}>
          {ALERT_ACTIONS[primary].label}
        </Button>
      ) : null}
    </>
  );
};

export { CategoryIcon };
