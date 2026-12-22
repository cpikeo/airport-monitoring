/**
 * 告警业务规则中心（单一事实来源）
 *
 * 这里集中定义：事件分类体系、状态机与动作、风险研判规则、来源清单。
 * 重要说明：
 * - 状态机（待核实→已确认→处置中→待复核→已完成，及 误报/已排除）为产品层统一流程；
 * - 风险研判矩阵、处置时限等「机场运行制度」尚无正式依据，下列数值均为【演示默认配置】，
 *   必须由机场运行部门确认后修改 RISK_CONFIG，界面会持续标注「规则待确认」，不得视为正式运行规则。
 */
import type {
  AirspaceAlertType,
  AlertActionKey,
  AlertCategory,
  AlertDomain,
  AlertEvent,
  AlertRisk,
  AlertSource,
  AlertStatus,
  ControlledZone,
  GroundAlertType,
  RiskFactor,
  RiskLevel,
} from '../types/domain';
import type { AppIconName } from '../design-system/icons';

/* ───────────────────────── 分类体系 ───────────────────────── */

export const GROUND_TYPES: GroundAlertType[] = ['异物侵入', '人员入侵', '车辆入侵', '跑道滑行道异常', '其他地面事件'];
export const AIRSPACE_TYPES: AirspaceAlertType[] = ['无人机入侵', '鸟类活动', '不明空中目标', '其他低空异常'];

export interface CategoryMeta {
  domain: AlertDomain;
  icon: AppIconName;
  description: string;
  /** 处置措施候选（可配置）；提交处置时多选，不预设为强制流程 */
  measures: string[];
}

export const CATEGORY_META: Record<AlertCategory, CategoryMeta> = {
  异物侵入: {
    domain: 'ground',
    icon: 'fod',
    description: '跑道、滑行道、机坪上的垃圾、FOD、遗留物及其他地面障碍物',
    measures: ['现场拾取清除', '设置临时警示', '通报塔台/运行指挥', '扫道复查', '追溯来源并登记'],
  },
  人员入侵: {
    domain: 'ground',
    icon: 'personnel',
    description: '未经授权人员进入限制区域、跑道及其他敏感区域',
    measures: ['现场劝离/带离', '核对身份与证件', '通报安保部门', '追溯授权与培训记录', '补充通行授权'],
  },
  车辆入侵: {
    domain: 'ground',
    icon: 'vehicle',
    description: '未经授权车辆进入限制区域、违规驶入或异常停留',
    measures: ['引导车辆驶离', '核对车辆授权', '通报塔台/运行指挥', '暂扣通行证件', '追溯驾驶员'],
  },
  跑道滑行道异常: {
    domain: 'ground',
    icon: 'runwayAbnormal',
    description: '跑道、滑行道出现区域占用或异常目标',
    measures: ['现场核查', '通报塔台/运行指挥', '设置临时警示', '扫道复查', '申请运行限制（由运行部门决定）'],
  },
  其他地面事件: {
    domain: 'ground',
    icon: 'trafficCone',
    description: '依据现有监测能力扩展的其他地面安全事件',
    measures: ['现场核查', '通报责任部门', '设备排查', '记录留档'],
  },
  无人机入侵: {
    domain: 'airspace',
    icon: 'drone',
    description: '无人机进入监测区域、异常飞行或持续活动',
    measures: ['通报塔台/运行指挥', '通报公安/警务联动', '现场寻找操控者', '持续跟踪并留存轨迹', '启动反制流程（由有资质单位执行）'],
  },
  鸟类活动: {
    domain: 'airspace',
    icon: 'bird',
    description: '鸟类出现、鸟群活动及其他鸟击风险相关事件',
    measures: ['驱鸟作业车出动', '通报塔台/运行指挥', '持续监视鸟情', '记录鸟种与数量', '场内栖息地排查'],
  },
  不明空中目标: {
    domain: 'airspace',
    icon: 'unknownTarget',
    description: '无法明确分类的空中移动目标',
    measures: ['持续跟踪', '人工目视核实', '通报塔台/运行指挥', '补充识别手段', '记录留档'],
  },
  其他低空异常: {
    domain: 'airspace',
    icon: 'airspace',
    description: '以系统实际具备的感知与识别能力为准的其他低空异常',
    measures: ['持续跟踪', '现场核查', '通报责任部门', '记录留档'],
  },
};

export const DOMAIN_META: Record<AlertDomain, { label: string; short: string; icon: AppIconName; description: string; types: AlertCategory[] }> = {
  ground: {
    label: '地面事件',
    short: '地面',
    icon: 'layers',
    description: '跑道、滑行道、机坪、飞行区及周界',
    types: GROUND_TYPES,
  },
  airspace: {
    label: '空中事件',
    short: '空中',
    icon: 'airspace',
    description: '机场净空保护区、低空空域及周边空域',
    types: AIRSPACE_TYPES,
  },
};

export const ALERT_SOURCES: Array<{ value: AlertSource; description: string; icon: AppIconName }> = [
  { value: '5G-A 通感基站', description: '通感一体化基站感知（地面目标 / 低空目标）', icon: 'terminalTower' },
  { value: '工牌定位', description: '人员工牌上报的定位与区域判定', icon: 'badgeContact' },
  { value: '车载终端定位', description: '车载终端上报的定位与区域判定', icon: 'vehicle' },
  { value: '巡检上报', description: '场务巡检过程中人工发现并上报', icon: 'inspection' },
  { value: '人工上报', description: '值班人员或第三方电话/对讲上报', icon: 'userCheck' },
];

/* ───────────────────────── 状态机与动作 ───────────────────────── */

export const ALERT_STATUS_FLOW: AlertStatus[] = ['待核实', '已确认', '处置中', '待复核', '已完成'];
export const ALERT_TERMINAL_RESULTS: AlertStatus[] = ['误报', '已排除'];
export const ALERT_ALL_STATUSES: AlertStatus[] = [...ALERT_STATUS_FLOW, ...ALERT_TERMINAL_RESULTS];
export const ALERT_CLOSED_STATUSES: AlertStatus[] = ['已完成', '误报', '已排除'];

export const isAlertClosed = (s: AlertStatus) => ALERT_CLOSED_STATUSES.includes(s);

export interface AlertActionDef {
  label: string;
  icon: AppIconName;
  from: AlertStatus;
  to: AlertStatus;
  permission: 'action:alert-handle' | 'action:alert-review';
  tone: 'primary' | 'danger' | 'secondary';
  description: string;
  noteLabel: string;
  noteRequired: boolean;
  needsAssignee?: boolean;
  needsMeasures?: boolean;
  allowRiskAdjust?: boolean;
  allowAttachments?: boolean;
  needsDueAt?: boolean;
  confirmText: string;
}

export const ALERT_ACTIONS: Record<AlertActionKey, AlertActionDef> = {
  confirm: {
    label: '确认属实',
    icon: 'checkCircle',
    from: '待核实',
    to: '已确认',
    permission: 'action:alert-handle',
    tone: 'primary',
    description: '核实证据后确认事件属实；可结合现场情况调整风险等级（需填写原因）。',
    noteLabel: '核实说明',
    noteRequired: true,
    allowRiskAdjust: true,
    confirmText: '确认后事件进入「已确认」，下一步需派发处置责任人。',
  },
  'mark-false': {
    label: '判定误报',
    icon: 'circleSlash',
    from: '待核实',
    to: '误报',
    permission: 'action:alert-handle',
    tone: 'danger',
    description: '感知结果与实际不符（如识别错误、设备异常），事件结束并保留记录用于规则优化。',
    noteLabel: '误报原因',
    noteRequired: true,
    confirmText: '判定误报后事件将结束，不可再变更状态。',
  },
  exclude: {
    label: '排除事件',
    icon: 'ban',
    from: '待核实',
    to: '已排除',
    permission: 'action:alert-handle',
    tone: 'secondary',
    description: '事件真实发生但无需处置（如目标已离开、已有合规授权）。',
    noteLabel: '排除依据',
    noteRequired: true,
    confirmText: '排除后事件将结束，不可再变更状态。',
  },
  dispatch: {
    label: '派发处置',
    icon: 'dispatch',
    from: '已确认',
    to: '处置中',
    permission: 'action:alert-handle',
    tone: 'primary',
    description: '指定处置责任人并下达处置要求。',
    noteLabel: '处置要求',
    noteRequired: true,
    needsAssignee: true,
    needsDueAt: true,
    confirmText: '派发后事件进入「处置中」，责任人将负责现场处置并提交结果。',
  },
  transfer: {
    label: '转交',
    icon: 'transfer',
    from: '处置中',
    to: '处置中',
    permission: 'action:alert-handle',
    tone: 'secondary',
    description: '将当前处置任务转交给其他责任人，原任务保留记录。',
    noteLabel: '转交原因',
    noteRequired: true,
    needsAssignee: true,
    confirmText: '转交后新责任人接管任务，原责任人记录保留。',
  },
  'submit-disposal': {
    label: '提交处置结果',
    icon: 'upload',
    from: '处置中',
    to: '待复核',
    permission: 'action:alert-handle',
    tone: 'primary',
    description: '填写已采取的处置措施与结果，提交复核。',
    noteLabel: '处置结果说明',
    noteRequired: true,
    needsMeasures: true,
    allowAttachments: true,
    confirmText: '提交后事件进入「待复核」，需由具有复核权限的人员确认。',
  },
  'review-pass': {
    label: '复核通过并关闭',
    icon: 'checkAll',
    from: '待复核',
    to: '已完成',
    permission: 'action:alert-review',
    tone: 'primary',
    description: '确认处置到位，事件闭环归档。',
    noteLabel: '复核结论',
    noteRequired: true,
    confirmText: '关闭后事件归档为「已完成」，不可再变更。',
  },
  'review-return': {
    label: '退回重新处置',
    icon: 'undo',
    from: '待复核',
    to: '处置中',
    permission: 'action:alert-review',
    tone: 'danger',
    description: '处置不到位，退回责任人重新处置。',
    noteLabel: '退回原因',
    noteRequired: true,
    confirmText: '退回后事件重新进入「处置中」。',
  },
};

/** 按状态机推导的合法动作；与服务端守卫共用同一份定义 */
export function getActionsForStatus(status: AlertStatus): AlertActionKey[] {
  return (Object.keys(ALERT_ACTIONS) as AlertActionKey[]).filter((k) => ALERT_ACTIONS[k].from === status);
}

export const NEXT_STEP_HINT: Record<AlertStatus, string> = {
  待核实: '请查看监测证据，核实事件是否属实。',
  已确认: '事件已确认，请指定责任人并派发处置。',
  处置中: '责任人正在处置，完成后提交处置结果。',
  待复核: '处置结果待复核，请确认是否闭环。',
  已完成: '事件已闭环归档。',
  误报: '事件已判定为误报，仅作留痕。',
  已排除: '事件已排除，仅作留痕。',
};

/* ───────────────────────── 风险研判 ───────────────────────── */

/**
 * 【演示默认配置 · 待机场运行部门确认】
 * 采用「区域后果等级 × 目标异常性」风险矩阵（航空安全管理常用的严重度×可能性思路），
 * 最终等级 = 矩阵查表结果；人工核实时可调整并必须填写原因。
 * 凡未配置（null）的阈值不参与研判，并在详情中标注「未配置」。
 */
export const RISK_CONFIG = {
  version: 'DEMO-0.1',
  confirmed: false,
  /** 矩阵：matrix[后果等级 1..3][异常性 1..3] */
  matrix: {
    3: { 1: '中', 2: '高', 3: '高' },
    2: { 1: '低', 2: '中', 3: '高' },
    1: { 1: '低', 2: '低', 3: '中' },
  } as Record<1 | 2 | 3, Record<1 | 2 | 3, RiskLevel>>,
  /** 地面：停留时长阈值（秒）。null=未配置，不参与研判 */
  groundDwellEscalateSec: null as number | null,
  /** 空中：距跑道距离升级阈值（米）。null=未配置 */
  airspaceDistanceEscalateM: null as number | null,
  /** 空中：鸟群规模升级阈值（只）。null=未配置 */
  birdFlockEscalateCount: null as number | null,
};

const LEVEL_ORDER: Record<RiskLevel, number> = { 低: 1, 中: 2, 高: 3 };
export const riskRank = (l: RiskLevel) => LEVEL_ORDER[l];
const bump = (l: RiskLevel): RiskLevel => (l === '低' ? '中' : '高');

const ZONE_CONSEQUENCE: Record<ControlledZone['level'], 1 | 2 | 3> = { 一级禁区: 3, 二级管控区: 2, 三级工作区: 1 };
const matrixLevel = (c: 1 | 2 | 3, a: 1 | 2 | 3): RiskLevel => RISK_CONFIG.matrix[c][a];
const consequenceText = (c: 1 | 2 | 3) => (c === 3 ? '后果严重' : c === 2 ? '后果较重' : '后果一般');
const anomalyText = (a: 1 | 2 | 3) => (a === 3 ? '高异常' : a === 2 ? '中异常' : '低异常');
const scaleLevel = (n: 1 | 2 | 3): RiskLevel => (n === 3 ? '高' : n === 2 ? '中' : '低');

type AssessInput = Pick<AlertEvent, 'domain' | 'category' | 'ground' | 'airspace'>;

export function assessRisk(input: AssessInput, zone: ControlledZone | undefined): AlertRisk {
  const factors: RiskFactor[] = [];
  let consequence: 1 | 2 | 3 = 2;
  let anomaly: 1 | 2 | 3 = 2;
  let escalated = false;

  if (input.domain === 'ground' && input.ground) {
    const g = input.ground;
    consequence = zone ? ZONE_CONSEQUENCE[zone.level] : 2;
    if (g.targetKind === 'object' || g.targetKind === 'unknown') anomaly = 3;
    else if (g.authorization === '无有效授权') anomaly = 3;
    else if (g.authorization === '授权范围不符') anomaly = 2;
    else anomaly = 1;
    factors.push({
      key: 'zone',
      label: '区域后果等级',
      value: zone ? `${zone.name}（${zone.level}）` : '区域未知',
      level: scaleLevel(consequence),
      basis: `按受控区域等级取${consequenceText(consequence)}（${consequence}/3）`,
    });
    factors.push({
      key: 'anomaly',
      label: '目标异常性',
      value:
        g.targetKind === 'object'
          ? `异物 / 遗留物${g.objectDesc ? `：${g.objectDesc}` : ''}`
          : g.targetKind === 'unknown'
            ? '身份不明目标'
            : g.authorization,
      level: scaleLevel(anomaly),
      basis: `${g.targetKind === 'object' || g.targetKind === 'unknown' ? '无授权概念，按无法排除风险处理' : '依据授权方案校验结果'}（${anomalyText(anomaly)} ${anomaly}/3）`,
    });
    const dwellCfg = RISK_CONFIG.groundDwellEscalateSec;
    const dwellHit = dwellCfg != null && g.dwellSeconds != null && g.dwellSeconds >= dwellCfg;
    factors.push({
      key: 'dwell',
      label: '停留时长',
      value: g.dwellSeconds != null ? formatDuration(g.dwellSeconds) : '无数据',
      level: dwellHit ? '高' : null,
      basis: dwellCfg == null ? '停留时限规则未配置，暂不参与研判' : `超过 ${dwellCfg} 秒升级一档`,
    });
    if (dwellHit) escalated = true;
  } else if (input.airspace) {
    const a = input.airspace;
    consequence = a.protectionArea === '净空保护区' ? 3 : a.protectionArea === '低空管控区' ? 2 : 1;
    if (a.targetClass === '无人机') anomaly = a.identityKnown ? 2 : 3;
    else if (a.targetClass === '不明目标') anomaly = 3;
    else if (a.targetClass === '鸟类') anomaly = (a.groupSize ?? 1) > 1 ? 2 : 1;
    else anomaly = 2;
    factors.push({
      key: 'area',
      label: '空域后果等级',
      value: a.protectionArea,
      level: scaleLevel(consequence),
      basis: `按所处空域取${consequenceText(consequence)}（${consequence}/3）`,
    });
    factors.push({
      key: 'target',
      label: '目标异常性',
      value: `${a.targetClass}${a.groupSize && a.groupSize > 1 ? ` · 约 ${a.groupSize} 只` : ''}${a.targetClass === '无人机' ? (a.identityKnown ? ' · 已获取身份' : ' · 未获取身份') : ''}`,
      level: scaleLevel(anomaly),
      basis: `${a.targetClass === '无人机' ? '无人机默认视为非合作目标，已获取身份则降一档' : a.targetClass === '不明目标' ? '无法分类，按无法排除风险处理' : a.targetClass === '鸟类' ? '鸟群较单只风险更高' : '其他目标'}（${anomalyText(anomaly)} ${anomaly}/3）`,
    });
    const dCfg = RISK_CONFIG.airspaceDistanceEscalateM;
    const near = dCfg != null && a.distanceToRunwayM <= dCfg;
    factors.push({
      key: 'distance',
      label: '距跑道距离',
      value: `${a.distanceToRunwayM} m`,
      level: near ? '高' : null,
      basis: dCfg == null ? '距离升级阈值未配置，暂不参与研判' : `≤ ${dCfg} m 升级一档`,
    });
    if (near) escalated = true;
    if (a.targetClass === '鸟类') {
      const bCfg = RISK_CONFIG.birdFlockEscalateCount;
      const big = bCfg != null && (a.groupSize ?? 1) >= bCfg;
      factors.push({
        key: 'flock',
        label: '鸟群规模',
        value: `${a.groupSize ?? 1} 只`,
        level: big ? '高' : null,
        basis: bCfg == null ? '鸟群规模阈值未配置，暂不参与研判' : `≥ ${bCfg} 只升级一档`,
      });
      if (big) escalated = true;
    }
  }

  let auto = matrixLevel(consequence, anomaly);
  if (escalated) auto = bump(auto);
  factors.push({
    key: 'aircraft-ops',
    label: '航空器运行状态',
    value: '未接入',
    level: null,
    basis: '跑道/空域当前是否有航空器运行：暂无数据接口，不参与研判',
  });
  factors.push({
    key: 'matrix',
    label: '矩阵合成结果',
    value: `后果 ${consequence} × 异常性 ${anomaly}${escalated ? ' · 已按升级规则上调' : ''}`,
    level: auto,
    basis: `风险矩阵 ${RISK_CONFIG.version}（演示默认，待运行部门确认）`,
  });
  return { level: auto, autoLevel: auto, factors, ruleVersion: RISK_CONFIG.version };
}

export const RISK_TONE: Record<RiskLevel, 'danger' | 'warning' | 'info'> = { 高: 'danger', 中: 'warning', 低: 'info' };

/* ───────────────────────── 排序、辅助 ───────────────────────── */

/** 默认优先级：未闭环优先 → 风险等级 → 需要人工动作的状态 → 发现时间倒序 */
const ACTION_URGENCY: Record<AlertStatus, number> = { 待核实: 5, 待复核: 4, 已确认: 4, 处置中: 3, 已完成: 0, 误报: 0, 已排除: 0 };
export function compareAlertPriority(a: AlertEvent, b: AlertEvent): number {
  const ca = isAlertClosed(a.status) ? 1 : 0;
  const cb = isAlertClosed(b.status) ? 1 : 0;
  if (ca !== cb) return ca - cb;
  if (!ca) {
    const r = riskRank(b.risk.level) - riskRank(a.risk.level);
    if (r !== 0) return r;
    const u = ACTION_URGENCY[b.status] - ACTION_URGENCY[a.status];
    if (u !== 0) return u;
  }
  return b.triggeredAt.localeCompare(a.triggeredAt);
}

export function formatDuration(sec: number): string {
  if (sec < 60) return `${sec} 秒`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} 分 ${sec % 60} 秒`;
  return `${Math.floor(m / 60)} 小时 ${m % 60} 分`;
}
