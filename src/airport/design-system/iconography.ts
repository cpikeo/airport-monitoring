import { AppIconName } from './icons';
import {
  AccessStatus,
  AccessValidationResult,
  Personnel,
  SystemLogCategory,
  Vehicle,
} from '../types/domain';

export interface SemanticIconMeta {
  icon: AppIconName;
  label: string;
  description: string;
  toneClass: string;
  surfaceClass: string;
}

export interface StatusPresentationMeta {
  icon: AppIconName;
  label: string;
  tooltip: string;
  tone: 'success' | 'primary' | 'warning' | 'danger' | 'info' | 'neutral';
  emphasis: 'calm' | 'warning' | 'critical';
}

export function getPersonTypeMeta(personType: Personnel['personType']): SemanticIconMeta {
  switch (personType) {
    case '机场正式员工':
      return {
        icon: 'userCheck',
        label: '机场正式员工',
        description: '人员类型：保山机场在编正式作业人员',
        toneClass: 'text-[#1A5FD0]',
        surfaceClass: 'bg-[#EAF2FE] border-[#C6DAF8]',
      };
    case '外包保障人员':
      return {
        icon: 'hardHat',
        label: '外包保障人员',
        description: '人员类型：驻场施工与外包保障人员',
        toneClass: 'text-[#8E5B0B]',
        surfaceClass: 'bg-[#FAF1DF] border-[#EBD3A3]',
      };
    case '监管检查人员':
      return {
        icon: 'badgeCheck',
        label: '监管检查人员',
        description: '人员类型：民航运行监管与安全检查人员',
        toneClass: 'text-[#1D7A5C]',
        surfaceClass: 'bg-[#E7F2ED] border-[#C4E0D3]',
      };
    case '航司协作人员':
      return {
        icon: 'planeTakeoff',
        label: '航司协作人员',
        description: '人员类型：驻场航司与地面协作人员',
        toneClass: 'text-[#3F6590]',
        surfaceClass: 'bg-[#EBF0F6] border-[#CFDCE9]',
      };
  }
}

export function getVehicleTypeMeta(vehicleType: Vehicle['vehicleType']): SemanticIconMeta {
  switch (vehicleType) {
    case '场务巡道车':
      return {
        icon: 'runwayRadar',
        label: '场务巡道车',
        description: '车辆类型：场务巡道监测专用车',
        toneClass: 'text-[#1A5FD0]',
        surfaceClass: 'bg-[#EAF2FE] border-[#C6DAF8]',
      };
    case '消防救援车':
      return {
        icon: 'flame',
        label: '消防救援车',
        description: '车辆类型：飞行区应急消防救援车辆',
        toneClass: 'text-[#C13A3A]',
        surfaceClass: 'bg-[#FBEBE8] border-[#F0C6C0]',
      };
    case '驱鸟作业车':
      return {
        icon: 'zap',
        label: '驱鸟作业车',
        description: '车辆类型：跑道驱鸟生态防护作业车',
        toneClass: 'text-[#8E5B0B]',
        surfaceClass: 'bg-[#FAF1DF] border-[#EBD3A3]',
      };
    case '灯光维护车':
      return {
        icon: 'lightbulb',
        label: '灯光维护车',
        description: '车辆类型：助航灯光检修工程车',
        toneClass: 'text-[#3F6590]',
        surfaceClass: 'bg-[#EBF0F6] border-[#CFDCE9]',
      };
    case '旅客摆渡车':
      return {
        icon: 'bus',
        label: '旅客摆渡车',
        description: '车辆类型：机坪旅客摆渡客运车',
        toneClass: 'text-[#1D7A5C]',
        surfaceClass: 'bg-[#E7F2ED] border-[#C4E0D3]',
      };
    case '机务保障车':
      return {
        icon: 'wrench',
        label: '机务保障车',
        description: '车辆类型：航后机务维修保障工程车',
        toneClass: 'text-[#5A6578]',
        surfaceClass: 'bg-[#F4F6FA] border-[#E3E8F0]',
      };
  }
}

export function getEntityKindMeta(kind: 'personnel' | 'vehicle' | 'device'): SemanticIconMeta {
  switch (kind) {
    case 'personnel':
      return {
        icon: 'user',
        label: '场内人员',
        description: '对象类型：持有 5G-A 工牌的作业人员',
        toneClass: 'text-[#1A5FD0]',
        surfaceClass: 'bg-[#EAF2FE] border-[#C6DAF8]',
      };
    case 'vehicle':
      return {
        icon: 'vehicle',
        label: '保障车辆',
        description: '对象类型：配备车载终端的飞行区保障车辆',
        toneClass: 'text-[#1D7A5C]',
        surfaceClass: 'bg-[#E7F2ED] border-[#C4E0D3]',
      };
    case 'device':
      return {
        icon: 'terminalTower',
        label: '感知设备',
        description: '对象类型：5G-A 智能工牌或车载定位终端',
        toneClass: 'text-[#3F6590]',
        surfaceClass: 'bg-[#EBF0F6] border-[#CFDCE9]',
      };
  }
}

export function getAccessDirectionMeta(status: AccessStatus): SemanticIconMeta {
  switch (status) {
    case '在场':
      return {
        icon: 'logIn',
        label: '进入在场',
        description: '通行方向：已进入管控区域（当前在场）',
        toneClass: 'text-[#1A5FD0]',
        surfaceClass: 'bg-[#EAF2FE] border-[#C6DAF8]',
      };
    case '已离场':
      return {
        icon: 'logOut',
        label: '已离场',
        description: '通行方向：已离开管控区域并完成出清',
        toneClass: 'text-[#1D7A5C]',
        surfaceClass: 'bg-[#E7F2ED] border-[#C4E0D3]',
      };
    case '待审批':
      return {
        icon: 'clock',
        label: '申请进入',
        description: '通行方向：申请进入跑道区（等待审批）',
        toneClass: 'text-[#8E5B0B]',
        surfaceClass: 'bg-[#FAF1DF] border-[#EBD3A3]',
      };
    case '异常告警':
      return {
        icon: 'shieldAlert',
        label: '异常闯入',
        description: '通行方向：未授权或越界异常进入',
        toneClass: 'text-[#C13A3A]',
        surfaceClass: 'bg-[#FBEBE8] border-[#F0C6C0]',
      };
    case '已驳回':
      return {
        icon: 'ban',
        label: '拒绝进入',
        description: '通行方向：进出申请已驳回',
        toneClass: 'text-[#5A6578]',
        surfaceClass: 'bg-[#F4F6FA] border-[#E3E8F0]',
      };
  }
}

export function getAuthTargetTypeMeta(targetType: '人员' | '车辆' | '混合'): SemanticIconMeta {
  switch (targetType) {
    case '人员':
      return {
        icon: 'user',
        label: '人员授权',
        description: '授权对象：仅限持证人员通行',
        toneClass: 'text-[#1A5FD0]',
        surfaceClass: 'bg-[#EAF2FE] border-[#C6DAF8]',
      };
    case '车辆':
      return {
        icon: 'vehicle',
        label: '车辆授权',
        description: '授权对象：仅限安装终端车辆通行',
        toneClass: 'text-[#1D7A5C]',
        surfaceClass: 'bg-[#E7F2ED] border-[#C4E0D3]',
      };
    case '混合':
      return {
        icon: 'layers',
        label: '人车协同',
        description: '授权对象：人员与保障车辆协同授权',
        toneClass: 'text-[#3F6590]',
        surfaceClass: 'bg-[#EBF0F6] border-[#CFDCE9]',
      };
  }
}

export function getCommSignalMeta(qualityOrStatus: '在线' | '离线' | '异常' | '优' | '良' | '弱'): SemanticIconMeta {
  switch (qualityOrStatus) {
    case '在线':
    case '优':
      return {
        icon: 'signalHigh',
        label: qualityOrStatus === '优' ? '信号极佳' : '5G-A 在线',
        description: '5G-A 链路稳定，定位数据实时回传',
        toneClass: 'text-[#1D7A5C]',
        surfaceClass: 'bg-[#E7F2ED] border-[#C4E0D3]',
      };
    case '良':
      return {
        icon: 'signalOn',
        label: '信号良好',
        description: '5G-A 通信正常，满足定位精度要求',
        toneClass: 'text-[#1A5FD0]',
        surfaceClass: 'bg-[#EAF2FE] border-[#C6DAF8]',
      };
    case '弱':
    case '异常':
      return {
        icon: 'signalLow',
        label: qualityOrStatus === '弱' ? '信号偏弱' : '通信异常',
        description: '信号衰减或心跳延时，建议核查基站遮挡',
        toneClass: 'text-[#8E5B0B]',
        surfaceClass: 'bg-[#FAF1DF] border-[#EBD3A3]',
      };
    case '离线':
      return {
        icon: 'signalOff',
        label: '设备离线',
        description: '当前未接入 5G-A 基站网络',
        toneClass: 'text-[#828B9B]',
        surfaceClass: 'bg-[#F4F6FA] border-[#E3E8F0]',
      };
  }
}

export function getLogCategoryMeta(category: SystemLogCategory): SemanticIconMeta {
  switch (category) {
    case '用户操作':
      return {
        icon: 'user',
        label: '用户操作',
        description: '业务台账及日常操作行为审计',
        toneClass: 'text-[#1A5FD0]',
        surfaceClass: 'bg-[#EAF2FE] border-[#C6DAF8]',
      };
    case '登录日志':
      return {
        icon: 'logIn',
        label: '登录日志',
        description: '系统账号登录鉴权与会话记录',
        toneClass: 'text-[#1D7A5C]',
        surfaceClass: 'bg-[#E7F2ED] border-[#C4E0D3]',
      };
    case '权限变更':
      return {
        icon: 'authKey',
        label: '权限变更',
        description: '角色权限矩阵、用户授权与审批配置变更',
        toneClass: 'text-[#8E5B0B]',
        surfaceClass: 'bg-[#FAF1DF] border-[#EBD3A3]',
      };
    case '设备操作':
      return {
        icon: 'cpu',
        label: '设备操作',
        description: '5G-A 工牌及车载终端绑定、拆机与状态切换',
        toneClass: 'text-[#3F6590]',
        surfaceClass: 'bg-[#EBF0F6] border-[#CFDCE9]',
      };
    case '异常日志':
      return {
        icon: 'shieldAlert',
        label: '异常日志',
        description: '防侵入告警触发、越界处置与安全异常记录',
        toneClass: 'text-[#C13A3A]',
        surfaceClass: 'bg-[#FBEBE8] border-[#F0C6C0]',
      };
  }
}

export function getBusinessModuleIcon(moduleNameOrKey: string): AppIconName {
  if (moduleNameOrKey.includes('跑道') || moduleNameOrKey === 'runway-access') return 'runwayPlane';
  if (moduleNameOrKey.includes('巡检') || moduleNameOrKey === 'inspections') return 'inspection';
  if (moduleNameOrKey.includes('告警') || moduleNameOrKey === 'alerts') return 'alerts';
  if (moduleNameOrKey.includes('工牌') || moduleNameOrKey === 'badges') return 'badgeContact';
  if (moduleNameOrKey.includes('终端') || moduleNameOrKey === 'terminals') return 'terminalTower';
  if (moduleNameOrKey.includes('车辆') || moduleNameOrKey === 'vehicles') return 'vehicle';
  if (moduleNameOrKey.includes('人员') || moduleNameOrKey === 'personnel') return 'personnel';
  if (moduleNameOrKey.includes('授权') || moduleNameOrKey === 'authorizations') return 'authShield';
  if (moduleNameOrKey.includes('用户') || moduleNameOrKey === 'sys-users') return 'user';
  if (moduleNameOrKey.includes('部门') || moduleNameOrKey === 'sys-departments') return 'department';
  if (moduleNameOrKey.includes('角色') || moduleNameOrKey === 'sys-roles') return 'role';
  if (moduleNameOrKey.includes('权限') || moduleNameOrKey === 'sys-permissions') return 'permissionShield';
  if (moduleNameOrKey.includes('日志') || moduleNameOrKey === 'sys-logs') return 'logsScroll';
  if (moduleNameOrKey.includes('总览') || moduleNameOrKey === 'dashboard') return 'dashboard';
  return 'systemGroup';
}

export function getAccessValidationMeta(result: AccessValidationResult): StatusPresentationMeta {
  switch (result) {
    case '已授权合规':
      return {
        icon: 'authShield',
        label: '合规',
        tooltip: '授权校验合规：有效授权方案匹配通过',
        tone: 'success',
        emphasis: 'calm',
      };
    case '未授权闯入':
      return {
        icon: 'shieldAlert',
        label: '未授权',
        tooltip: '未授权闯入：无生效授权方案，高风险告警状态',
        tone: 'danger',
        emphasis: 'critical',
      };
    case '越界告警':
      return {
        icon: 'alertTriangle',
        label: '越界告警',
        tooltip: '越界校验失败：已超出当前授权管控区域边界',
        tone: 'danger',
        emphasis: 'critical',
      };
    case '超时滞留':
      return {
        icon: 'clock',
        label: '超时滞留',
        tooltip: '授权时段超时或作业滞留，需核查出清',
        tone: 'warning',
        emphasis: 'warning',
      };
    case '待校验':
      return {
        icon: 'clock',
        label: '待校验',
        tooltip: '等待值班审批并完成实时授权校验',
        tone: 'info',
        emphasis: 'calm',
      };
  }
}

export function getAccessStatusMeta(status: AccessStatus): StatusPresentationMeta {
  switch (status) {
    case '在场':
      return {
        icon: 'logIn',
        label: '在场',
        tooltip: '已进入管控区域（当前在场）',
        tone: 'primary',
        emphasis: 'calm',
      };
    case '已离场':
      return {
        icon: 'logOut',
        label: '已离场',
        tooltip: '已完成作业并离场出清',
        tone: 'success',
        emphasis: 'calm',
      };
    case '待审批':
      return {
        icon: 'clock',
        label: '待审批',
        tooltip: '进出申请待运行值班审批放行',
        tone: 'warning',
        emphasis: 'warning',
      };
    case '已驳回':
      return {
        icon: 'ban',
        label: '已驳回',
        tooltip: '进出申请已驳回，禁止进入管控区域',
        tone: 'danger',
        emphasis: 'warning',
      };
    case '异常告警':
      return {
        icon: 'alertCircle',
        label: '异常告警',
        tooltip: '触发防侵入异常或越界处置流程，需立即核查',
        tone: 'danger',
        emphasis: 'critical',
      };
  }
}

export function getOperationalStatusMeta(
  status: string,
  tooltipOverride?: string
): StatusPresentationMeta {
  switch (status) {
    case '在线':
    case '优':
      return {
        icon: 'checkCircle',
        label: status,
        tooltip: tooltipOverride || (status === '优' ? '5G-A 通信信号极佳' : '5G-A 设备在线运行正常'),
        tone: 'success',
        emphasis: 'calm',
      };
    case '良':
      return {
        icon: 'signalOn',
        label: '良',
        tooltip: tooltipOverride || '5G-A 通信信号良好',
        tone: 'primary',
        emphasis: 'calm',
      };
    case '已授权':
    case '已授权合规':
      return {
        icon: 'authShield',
        label: status,
        tooltip: tooltipOverride || '当前具备有效通行授权',
        tone: 'success',
        emphasis: 'calm',
      };
    case '已完成':
    case '成功':
    case '在岗':
    case '启用':
    case '正常':
    case '已关闭':
    case '已处置':
      return {
        icon: 'checkCircle',
        label: status,
        tooltip: tooltipOverride || `当前状态：${status}`,
        tone: 'success',
        emphasis: 'calm',
      };
    case '运行中':
    case '执行中':
    case '处置中':
    case '已发放':
      return {
        icon: 'activity',
        label: status,
        tooltip: tooltipOverride || `当前状态：${status}`,
        tone: 'primary',
        emphasis: 'calm',
      };
    case '待命':
    case '待执行':
    case '草稿':
    case '库存待发':
    case '未授权':
    case '暂无有效授权':
    case '休假':
      return {
        icon: 'clock',
        label: status,
        tooltip: tooltipOverride || `当前状态：${status}`,
        tone: 'neutral',
        emphasis: 'calm',
      };
    case '待审批':
    case '待确认':
    case '待核实':
    case '待整改':
    case '待复核':
    case '处理中':
    case '维保中':
    case '弱':
    case '已过期':
    case '重点关注':
      return {
        icon: 'clock',
        label: status,
        tooltip: tooltipOverride || `需关注状态：${status}`,
        tone: 'warning',
        emphasis: 'warning',
      };
    case '已确认':
      return {
        icon: 'checkCircle',
        label: status,
        tooltip: tooltipOverride || '事件已核实属实，待派发处置',
        tone: 'primary',
        emphasis: 'calm',
      };
    case '误报':
    case '已排除':
      return {
        icon: 'circleSlash',
        label: status,
        tooltip: tooltipOverride || (status === '误报' ? '判定为误报，事件已结束' : '事件已排除，无需处置'),
        tone: 'neutral',
        emphasis: 'calm',
      };
    case '高风险':
    case '中风险':
    case '低风险':
      return {
        icon: status === '高风险' ? 'alertTriangle' : status === '中风险' ? 'alertCircle' : 'info',
        label: status,
        tooltip: tooltipOverride || `${status}：依据风险研判规则得出（规则待运行部门确认）`,
        tone: status === '高风险' ? 'danger' : status === '中风险' ? 'warning' : 'info',
        emphasis: status === '高风险' ? 'critical' : 'warning',
      };
    case '预警':
      return {
        icon: 'alertCircle',
        label: '预警',
        tooltip: tooltipOverride || '预警事件：接近边界或潜在风险，需及时核查',
        tone: 'warning',
        emphasis: 'critical',
      };
    case '提示':
      return {
        icon: 'info',
        label: '提示',
        tooltip: tooltipOverride || '提示事件：设备状态或例行提示信息',
        tone: 'info',
        emphasis: 'warning',
      };
    case '严重':
    case '异常':
    case '离线':
    case '故障':
    case '失败':
    case '告警':
    case '停用':
    case '禁用':
    case '已驳回':
    case '已撤销':
    case '异常日志':
      return {
        icon: status === '离线' ? 'signalOff' : status === '严重' || status === '告警' ? 'alertTriangle' : 'alertCircle',
        label: status,
        tooltip: tooltipOverride || `高风险或异常状态：${status}`,
        tone: 'danger',
        emphasis: 'critical',
      };
    default:
      return {
        icon: 'info',
        label: status,
        tooltip: tooltipOverride || status,
        tone: 'neutral',
        emphasis: 'calm',
      };
  }
}
