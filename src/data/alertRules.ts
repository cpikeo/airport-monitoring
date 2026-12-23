import type { AlertActionKey, AlertStatus, AlertEvent, RiskLevel } from './types';

export const CLOSED: AlertStatus[] = ['已完成', '误报', '已排除'];
export const isClosed = (s: AlertStatus) => CLOSED.includes(s);
export const RISK_ORDER: Record<RiskLevel, number> = { 高: 0, 中: 1, 低: 2 };

export interface ActionMeta {
  key: AlertActionKey; label: string; to?: AlertStatus; primary?: boolean;
  hint: string; needAssignee?: boolean; needMeasures?: boolean; noteRequired?: boolean; danger?: boolean;
}

/** 告警状态机：待核实 → 已确认 → 处置中 → 待复核 → 已完成；核实阶段可判定为 误报 / 已排除 */
export const STATUS_ACTIONS: Record<AlertStatus, ActionMeta[]> = {
  待核实: [
    { key: 'confirm', label: '确认告警', to: '已确认', primary: true, hint: '确认事件真实存在，进入待派发。' },
    { key: 'mark-false', label: '判定误报', to: '误报', hint: '感知或定位异常导致的误触发，关闭告警。', noteRequired: true, danger: true },
    { key: 'exclude', label: '判定排除', to: '已排除', hint: '事件真实但已无风险（如目标已离开）。', noteRequired: true },
  ],
  已确认: [
    { key: 'dispatch', label: '派发处置', to: '处置中', primary: true, hint: '指定责任人与处置要求。', needAssignee: true },
    { key: 'transfer', label: '转交核实人', hint: '转交他人继续跟进，不改变状态。', needAssignee: true },
  ],
  处置中: [
    { key: 'submit-disposal', label: '提交处置结果', to: '待复核', primary: true, hint: '填写处置措施与结果说明。', needMeasures: true },
    { key: 'transfer', label: '转交责任人', hint: '转交他人继续处置，不改变状态。', needAssignee: true },
  ],
  待复核: [
    { key: 'review-pass', label: '复核通过', to: '已完成', primary: true, hint: '处置结果符合要求，事件闭环。' },
    { key: 'review-return', label: '退回重办', to: '处置中', hint: '处置不达标，退回责任人。', noteRequired: true, danger: true },
  ],
  已完成: [], 误报: [], 已排除: [],
};

export const PRIMARY_LABEL: Record<AlertStatus, string> = {
  待核实: '核实', 已确认: '派发', 处置中: '处置', 待复核: '复核', 已完成: '查看', 误报: '查看', 已排除: '查看',
};

export const MEASURES: Record<'ground' | 'airspace', string[]> = {
  ground: ['现场拾取清除', '现场劝离/带离', '核对身份与授权', '设置临时警示', '通报塔台/运行指挥', '扫道复查', '追溯来源并登记'],
  airspace: ['通报塔台/运行指挥', '通报公安/警务联动', '驱鸟作业车出动', '持续跟踪并留存轨迹', '现场寻找操控者', '记录鸟种与数量'],
};

export function sortAlerts(list: AlertEvent[]) {
  return [...list].sort((a, b) => {
    const ca = isClosed(a.status) ? 1 : 0;
    const cb = isClosed(b.status) ? 1 : 0;
    if (ca !== cb) return ca - cb;
    if (RISK_ORDER[a.risk] !== RISK_ORDER[b.risk]) return RISK_ORDER[a.risk] - RISK_ORDER[b.risk];
    return b.at.localeCompare(a.at);
  });
}
