import type {
  AlertEvent, AlertCategory, AlertStatus, AppData, Badge, Department, Inspection, Person, Permission,
  AccessRecord, AuthScheme, RiskLevel, Role, Station, SysUser, Terminal, Vehicle, Zone, LogEntry,
  RiskFactor, TimelineItem, Evidence, AlertDomain,
} from './types';
import { addMin } from '../lib/util';

export const ZONES: Zone[] = [
  { id: 'zone-rwy01', code: 'RWY-01', name: '跑道 01 端区域', level: '一级禁区', description: '01 号跑道端及两侧升降带防侵入核心区', rect: { x: 110, y: 120, w: 360, h: 72 } },
  { id: 'zone-rwy19', code: 'RWY-19', name: '跑道 19 端区域', level: '一级禁区', description: '19 号跑道端及接地带防侵入核心区', rect: { x: 510, y: 120, w: 360, h: 72 } },
  { id: 'zone-twy-a', code: 'TWY-A', name: '滑行道 A 区域', level: '二级管控区', description: '平行滑行道 A 及联络道管控区域', rect: { x: 160, y: 245, w: 660, h: 52 } },
  { id: 'zone-apron-n', code: 'APN-N', name: '北机坪保障区', level: '三级工作区', description: '航站楼前站坪机位保障作业区', rect: { x: 240, y: 345, w: 480, h: 86 } },
  { id: 'zone-south-gate', code: 'GATE-S1', name: '场务南道口', level: '二级管控区', description: '飞行区南侧车辆及场务人员准入道口', rect: { x: 750, y: 345, w: 140, h: 86 } },
];

const STATIONS: Station[] = [
  { id: 'bs-01', code: '5GA-BS-01', name: '01 跑道北侧基站', zoneId: 'zone-rwy01', online: true, coverage: 99.4, latencyMs: 12, connected: 3, pos: { x: 102, y: 84 } },
  { id: 'bs-02', code: '5GA-BS-02', name: '19 跑道南侧基站', zoneId: 'zone-rwy19', online: true, coverage: 98.9, latencyMs: 14, connected: 2, pos: { x: 878, y: 84 } },
  { id: 'bs-03', code: '5GA-BS-03', name: '滑行道 A 中继基站', zoneId: 'zone-twy-a', online: true, coverage: 99.1, latencyMs: 11, connected: 4, pos: { x: 850, y: 271 } },
  { id: 'bs-04', code: '5GA-BS-04', name: '北机坪感知基站', zoneId: 'zone-apron-n', online: true, coverage: 99.7, latencyMs: 9, connected: 5, pos: { x: 255, y: 455 } },
  { id: 'bs-05', code: '5GA-BS-05', name: '南道口边界感知站', zoneId: 'zone-south-gate', online: true, coverage: 98.2, latencyMs: 16, connected: 2, pos: { x: 876, y: 455 } },
];

const DEPARTMENTS: Department[] = [
  { id: 'dept-root', name: '云南保山机场有限责任公司', code: 'BS-AIRPORT', parentId: null, leader: '陈维', phone: '0875-2280100', description: '保山云瑞机场运行安全与综合管理总部', status: '启用' },
  { id: 'dept-airfield', name: '飞行区管理部', code: 'DEPT-AF', parentId: 'dept-root', leader: '张伟', phone: '13887510102', description: '负责跑道、滑行道道面巡检、净空及防侵入管控', status: '启用' },
  { id: 'dept-security', name: '安全护卫部', code: 'DEPT-SEC', parentId: 'dept-root', leader: '李娜', phone: '13887510108', description: '负责飞行区道口核验、防侵入警情响应与安保巡逻', status: '启用' },
  { id: 'dept-eng', name: '机务工程部', code: 'DEPT-ENG', parentId: 'dept-root', leader: '郑浩', phone: '13887510115', description: '负责助航灯光、设备设施维护与 5G-A 感知设备运维', status: '启用' },
  { id: 'dept-ops', name: '运行指挥部', code: 'DEPT-OPS', parentId: 'dept-root', leader: '陈维', phone: '13887510101', description: '负责机场运行协调、应急指挥与塔台联络', status: '启用' },
  { id: 'dept-vendor', name: '外包保障单位', code: 'DEPT-VND', parentId: 'dept-root', leader: '孙悦', phone: '13887510120', description: '外包施工、维保及航司协作人员归口管理', status: '启用' },
];

const PEOPLE: Person[] = [
  { id: 'p-01', empNo: 'BS-0008', name: '张伟', deptId: 'dept-airfield', post: '场务主管', type: '机场正式员工', phone: '13887510102', badgeId: 'b-08', status: '在岗', trainingUntil: '2027-06-30' },
  { id: 'p-02', empNo: 'BS-0014', name: '赵敏', deptId: 'dept-airfield', post: '驱鸟员', type: '机场正式员工', phone: '13887510114', badgeId: 'b-14', status: '在岗', trainingUntil: '2027-03-31' },
  { id: 'p-03', empNo: 'BS-0022', name: '刘洋', deptId: 'dept-airfield', post: '场务员', type: '机场正式员工', phone: '13887510122', badgeId: 'b-22', status: '在岗', trainingUntil: '2027-01-15' },
  { id: 'p-04', empNo: 'VD-0031', name: '杨帆', deptId: 'dept-vendor', post: '灯光施工员', type: '外包保障人员', phone: '13987510131', badgeId: 'b-31', status: '在岗', trainingUntil: '2026-12-31' },
  { id: 'p-05', empNo: 'BS-0019', name: '王强', deptId: 'dept-eng', post: '灯光维护工', type: '机场正式员工', phone: '13887510119', badgeId: 'b-19', status: '在岗', trainingUntil: '2027-05-20' },
  { id: 'p-06', empNo: 'BS-0005', name: '李娜', deptId: 'dept-security', post: '安护部部长', type: '机场正式员工', phone: '13887510108', badgeId: 'b-05', status: '在岗', trainingUntil: '2027-08-01' },
  { id: 'p-07', empNo: 'BS-0001', name: '陈维', deptId: 'dept-ops', post: '安全总监', type: '机场正式员工', phone: '13887510101', badgeId: 'b-01', status: '在岗', trainingUntil: '2027-09-30' },
  { id: 'p-08', empNo: 'BS-0023', name: '周磊', deptId: 'dept-security', post: '安保员', type: '机场正式员工', phone: '13887510123', badgeId: 'b-23', status: '在岗', trainingUntil: '2027-02-28' },
  { id: 'p-09', empNo: 'AL-0040', name: '孙悦', deptId: 'dept-vendor', post: '航司地服主管', type: '航司协作人员', phone: '13987510140', badgeId: 'b-40', status: '在岗', trainingUntil: '2027-04-10' },
  { id: 'p-10', empNo: 'RG-0044', name: '吴凯', deptId: 'dept-ops', post: '民航监管检查员', type: '监管检查人员', phone: '13987510144', badgeId: 'b-44', status: '在岗', trainingUntil: '2027-12-31' },
  { id: 'p-11', empNo: 'BS-0036', name: '郑浩', deptId: 'dept-eng', post: '机务工程部经理', type: '机场正式员工', phone: '13887510115', badgeId: 'b-36', status: '在岗', trainingUntil: '2027-07-15' },
  { id: 'p-12', empNo: 'BS-0027', name: '马丽', deptId: 'dept-eng', post: '设备工程师', type: '机场正式员工', phone: '13887510127', badgeId: null, status: '休假', trainingUntil: '2026-12-25' },
];

const BADGES: Badge[] = [
  { id: 'b-08', code: 'T-008', model: 'BS-W5 通感工牌', holderId: 'p-01', online: '在线', battery: 82, signal: -61, stationId: 'bs-01', zoneId: 'zone-rwy01', lastReport: '2026-12-18 14:29:48', issue: '已发放', pos: { x: 230, y: 150 } },
  { id: 'b-14', code: 'T-014', model: 'BS-W5 通感工牌', holderId: 'p-02', online: '在线', battery: 67, signal: -66, stationId: 'bs-03', zoneId: 'zone-twy-a', lastReport: '2026-12-18 14:29:51', issue: '已发放', pos: { x: 420, y: 272 } },
  { id: 'b-22', code: 'T-022', model: 'BS-W5 通感工牌', holderId: 'p-03', online: '在线', battery: 74, signal: -64, stationId: 'bs-04', zoneId: 'zone-apron-n', lastReport: '2026-12-18 14:29:55', issue: '已发放', pos: { x: 540, y: 380 } },
  { id: 'b-31', code: 'T-031', model: 'BS-W5 通感工牌', holderId: 'p-04', online: '异常', battery: 41, signal: -78, stationId: 'bs-01', zoneId: 'zone-rwy01', lastReport: '2026-12-18 14:29:40', issue: '已发放', pos: { x: 340, y: 158 } },
  { id: 'b-19', code: 'T-019', model: 'BS-W5 通感工牌', holderId: 'p-05', online: '在线', battery: 90, signal: -58, stationId: 'bs-04', zoneId: 'zone-apron-n', lastReport: '2026-12-18 14:29:58', issue: '已发放', pos: { x: 300, y: 400 } },
  { id: 'b-05', code: 'T-005', model: 'BS-W5 通感工牌', holderId: 'p-06', online: '在线', battery: 55, signal: -63, stationId: 'bs-05', zoneId: 'zone-south-gate', lastReport: '2026-12-18 14:29:42', issue: '已发放', pos: { x: 810, y: 380 } },
  { id: 'b-01', code: 'T-001', model: 'BS-W5 通感工牌', holderId: 'p-07', online: '在线', battery: 93, signal: -52, stationId: 'bs-04', zoneId: null, lastReport: '2026-12-18 14:29:30', issue: '已发放' },
  { id: 'b-23', code: 'T-023', model: 'BS-W3 基础工牌', holderId: 'p-08', online: '离线', battery: 16, signal: -92, stationId: 'bs-05', zoneId: 'zone-south-gate', lastReport: '2026-12-18 14:26:17', issue: '已发放', pos: { x: 780, y: 410 } },
  { id: 'b-40', code: 'T-040', model: 'BS-W3 基础工牌', holderId: 'p-09', online: '在线', battery: 61, signal: -70, stationId: 'bs-04', zoneId: 'zone-apron-n', lastReport: '2026-12-18 14:29:12', issue: '已发放', pos: { x: 640, y: 395 } },
  { id: 'b-44', code: 'T-044', model: 'BS-W3 基础工牌', holderId: 'p-10', online: '在线', battery: 88, signal: -60, stationId: 'bs-04', zoneId: null, lastReport: '2026-12-18 14:28:50', issue: '已发放' },
  { id: 'b-36', code: 'T-036', model: 'BS-W5 通感工牌', holderId: 'p-11', online: '离线', battery: 0, signal: -100, stationId: 'bs-04', zoneId: null, lastReport: '2026-12-18 09:02:10', issue: '维修停用' },
  { id: 'b-50', code: 'T-050', model: 'BS-W5 通感工牌', holderId: null, online: '离线', battery: 100, signal: -100, stationId: 'bs-04', zoneId: null, lastReport: '—', issue: '库存待发' },
];

const VEHICLES: Vehicle[] = [
  { id: 'v-01', plate: '云M·场务01', code: 'VH-AF-01', type: '场务巡道车', deptId: 'dept-airfield', driver: '张伟', terminalId: 't-101', run: '运行中', inspectionUntil: '2027-04-30' },
  { id: 'v-02', plate: '云M·驱鸟02', code: 'VH-AF-02', type: '驱鸟作业车', deptId: 'dept-airfield', driver: '赵敏', terminalId: 't-103', run: '运行中', inspectionUntil: '2027-02-28' },
  { id: 'v-03', plate: '云M·3687', code: 'VH-EN-03', type: '灯光维护车', deptId: 'dept-eng', driver: '王强', terminalId: 't-102', run: '运行中', inspectionUntil: '2027-06-30' },
  { id: 'v-04', plate: '云M·消防01', code: 'VH-FR-01', type: '消防救援车', deptId: 'dept-security', driver: '周磊', terminalId: 't-104', run: '待命', inspectionUntil: '2027-08-31' },
  { id: 'v-05', plate: '云M·摆渡05', code: 'VH-SH-05', type: '旅客摆渡车', deptId: 'dept-vendor', driver: '孙悦', terminalId: 't-105', run: '待命', inspectionUntil: '2027-01-20' },
  { id: 'v-06', plate: '云M·机务03', code: 'VH-EN-06', type: '机务保障车', deptId: 'dept-eng', driver: '郑浩', terminalId: 't-106', run: '待命', inspectionUntil: '2026-12-28' },
  { id: 'v-07', plate: '云M·场务03', code: 'VH-AF-03', type: '场务巡道车', deptId: 'dept-airfield', driver: '刘洋', terminalId: null, run: '维保中', inspectionUntil: '2026-11-30' },
];

const TERMINALS: Terminal[] = [
  { id: 't-101', code: 'OBU-5GA-101', model: 'OBU-X2 车载通感终端', vehicleId: 'v-01', online: '在线', quality: '优', rssi: -58, power: '车辆供电 13.8V', stationId: 'bs-02', zoneId: 'zone-rwy19', heartbeat: '2026-12-18 14:29:58', pos: { x: 690, y: 156 } },
  { id: 't-102', code: 'OBU-5GA-102', model: 'OBU-X2 车载通感终端', vehicleId: 'v-03', online: '在线', quality: '良', rssi: -69, power: '车辆供电 13.6V', stationId: 'bs-03', zoneId: 'zone-twy-a', heartbeat: '2026-12-18 14:29:57', pos: { x: 740, y: 272 } },
  { id: 't-103', code: 'OBU-5GA-103', model: 'OBU-X2 车载通感终端', vehicleId: 'v-02', online: '在线', quality: '优', rssi: -60, power: '车辆供电 13.9V', stationId: 'bs-04', zoneId: 'zone-apron-n', heartbeat: '2026-12-18 14:29:59', pos: { x: 470, y: 392 } },
  { id: 't-104', code: 'OBU-5GA-104', model: 'OBU-X1 车载终端', vehicleId: 'v-04', online: '在线', quality: '良', rssi: -72, power: '车辆供电 13.5V', stationId: 'bs-05', zoneId: 'zone-south-gate', heartbeat: '2026-12-18 14:29:20', pos: { x: 820, y: 400 } },
  { id: 't-105', code: 'OBU-5GA-105', model: 'OBU-X1 车载终端', vehicleId: 'v-05', online: '异常', quality: '弱', rssi: -88, power: '车辆供电 11.2V', stationId: 'bs-04', zoneId: 'zone-apron-n', heartbeat: '2026-12-18 14:27:02', pos: { x: 360, y: 410 } },
  { id: 't-106', code: 'OBU-5GA-106', model: 'OBU-X1 车载终端', vehicleId: 'v-06', online: '离线', quality: '离线', rssi: -100, power: '—', stationId: 'bs-04', zoneId: null, heartbeat: '2026-12-18 07:45:00' },
  { id: 't-107', code: 'OBU-5GA-107', model: 'OBU-X2 车载通感终端', vehicleId: null, online: '离线', quality: '离线', rssi: -100, power: '库存', stationId: 'bs-04', zoneId: null, heartbeat: '—' },
];

const AUTHS: AuthScheme[] = [
  { id: 'au-01', code: 'AUTH-2026-018', name: '场务日常巡检通行方案', zoneIds: ['zone-rwy01', 'zone-rwy19', 'zone-twy-a'], targetType: '混合', personIds: ['p-01', 'p-02', 'p-03'], vehicleIds: ['v-01', 'v-02'], window: '06:00 - 22:00', from: '2026-01-01', to: '2026-12-31', status: '已授权', applicant: '张伟', approver: '陈维', reason: '飞行区道面、围界及助航设施日常巡检', trail: [{ time: '2025-12-28 10:12:00', operator: '张伟', action: '提交申请', remark: '年度例行授权' }, { time: '2025-12-29 09:30:00', operator: '陈维', action: '审批通过', remark: '同意' }] },
  { id: 'au-02', code: 'AUTH-2026-031', name: '助航灯光专项检修授权', zoneIds: ['zone-rwy01', 'zone-twy-a'], targetType: '混合', personIds: ['p-05'], vehicleIds: ['v-03'], window: '15:30 - 18:30', from: '2026-12-18', to: '2026-12-18', status: '待审批', applicant: '王强', approver: null, reason: '跑道 01 端助航灯光防水密封专项复检及整改', trail: [{ time: '2026-12-18 13:45:00', operator: '王强', action: '提交申请', remark: '需占用跑道端 3 小时' }] },
  { id: 'au-03', code: 'AUTH-2026-027', name: '外包灯光施工通行方案', zoneIds: ['zone-rwy01'], targetType: '人员', personIds: ['p-04'], vehicleIds: [], window: '08:00 - 12:00', from: '2026-12-10', to: '2026-12-17', status: '已过期', applicant: '郑浩', approver: '陈维', reason: '跑道端灯具更换配合施工', trail: [{ time: '2026-12-09 15:00:00', operator: '郑浩', action: '提交申请', remark: '' }, { time: '2026-12-09 16:20:00', operator: '陈维', action: '审批通过', remark: '限定 08:00-12:00' }, { time: '2026-12-18 00:00:00', operator: '系统', action: '到期失效', remark: '授权期限届满' }] },
  { id: 'au-04', code: 'AUTH-2026-022', name: '驱鸟作业通行方案', zoneIds: ['zone-rwy01', 'zone-rwy19', 'zone-apron-n'], targetType: '混合', personIds: ['p-02'], vehicleIds: ['v-02'], window: '05:30 - 20:00', from: '2026-03-01', to: '2027-02-28', status: '已授权', applicant: '赵敏', approver: '陈维', reason: '鸟情高发期全天候驱鸟作业', trail: [{ time: '2026-02-25 09:00:00', operator: '赵敏', action: '提交申请', remark: '' }, { time: '2026-02-26 11:10:00', operator: '陈维', action: '审批通过', remark: '' }] },
  { id: 'au-05', code: 'AUTH-2026-033', name: '监管检查通行授权', zoneIds: ['zone-rwy19', 'zone-twy-a', 'zone-apron-n'], targetType: '人员', personIds: ['p-10'], vehicleIds: [], window: '09:00 - 17:00', from: '2026-12-20', to: '2026-12-22', status: '草稿', applicant: '李娜', approver: null, reason: '民航监管局年度安全检查陪同', trail: [{ time: '2026-12-18 11:00:00', operator: '李娜', action: '创建草稿', remark: '' }] },
  { id: 'au-06', code: 'AUTH-2026-029', name: '摆渡车应急通行方案', zoneIds: ['zone-apron-n'], targetType: '车辆', personIds: [], vehicleIds: ['v-05'], window: '全天', from: '2026-12-05', to: '2026-12-12', status: '已驳回', applicant: '孙悦', approver: '李娜', reason: '航班大面积延误期间旅客摆渡', trail: [{ time: '2026-12-05 08:00:00', operator: '孙悦', action: '提交申请', remark: '' }, { time: '2026-12-05 09:10:00', operator: '李娜', action: '审批驳回', remark: '终端信号异常，请先整改' }] },
];

const ACCESS: AccessRecord[] = [
  { id: 'ac-41', no: 'ACC-20261218-041', targetType: 'person', targetId: 'p-04', deviceCode: 'T-031', zoneId: 'zone-rwy01', authId: null, purpose: '灯具更换（授权已过期）', enter: '2026-12-18 14:28:15', exit: null, expectedMin: 60, validation: '未授权闯入', status: '异常告警', applicant: '杨帆', approver: null },
  { id: 'ac-40', no: 'ACC-20261218-040', targetType: 'vehicle', targetId: 'v-03', deviceCode: 'OBU-5GA-102', zoneId: 'zone-twy-a', authId: 'au-02', purpose: '灯光巡检', enter: '2026-12-18 14:24:10', exit: null, expectedMin: 30, validation: '越界告警', status: '异常告警', applicant: '王强', approver: null },
  { id: 'ac-39', no: 'ACC-20261218-039', targetType: 'person', targetId: 'p-01', deviceCode: 'T-008', zoneId: 'zone-rwy01', authId: 'au-01', purpose: '道面巡查', enter: '2026-12-18 14:05:00', exit: null, expectedMin: 60, validation: '已授权合规', status: '在场', applicant: '张伟', approver: '陈维' },
  { id: 'ac-38', no: 'ACC-20261218-038', targetType: 'vehicle', targetId: 'v-01', deviceCode: 'OBU-5GA-101', zoneId: 'zone-rwy19', authId: 'au-01', purpose: 'FOD 扫道', enter: '2026-12-18 13:58:20', exit: null, expectedMin: 40, validation: '已授权合规', status: '在场', applicant: '张伟', approver: '陈维' },
  { id: 'ac-37', no: 'ACC-20261218-037', targetType: 'person', targetId: 'p-02', deviceCode: 'T-014', zoneId: 'zone-twy-a', authId: 'au-04', purpose: '标志线与驱鸟巡视', enter: '2026-12-18 13:40:12', exit: null, expectedMin: 90, validation: '已授权合规', status: '在场', applicant: '赵敏', approver: '陈维' },
  { id: 'ac-36', no: 'ACC-20261218-036', targetType: 'vehicle', targetId: 'v-02', deviceCode: 'OBU-5GA-103', zoneId: 'zone-apron-n', authId: 'au-04', purpose: '驱鸟作业', enter: '2026-12-18 12:15:00', exit: '2026-12-18 13:30:45', expectedMin: 90, validation: '已授权合规', status: '已离场', applicant: '赵敏', approver: '陈维' },
  { id: 'ac-42', no: 'ACC-20261218-042', targetType: 'person', targetId: 'p-05', deviceCode: 'T-019', zoneId: 'zone-rwy01', authId: 'au-02', purpose: '助航灯光专项检修', enter: '2026-12-18 15:30:00', exit: null, expectedMin: 180, validation: '待校验', status: '待审批', applicant: '王强', approver: null },
];

const INSPECTIONS: Inspection[] = [
  { id: 'in-01', no: 'INS-20261218-01', title: '早班全跑道道面与 FOD 巡检', route: '01-19 主跑道全线环线', mode: '雷达扫描', zoneIds: ['zone-rwy01', 'zone-rwy19'], date: '2026-12-18', slot: '06:30 - 07:30', assigneeId: 'p-01', vehicleId: 'v-01', status: '已完成', progress: 100, checklist: [{ id: 'c1', label: '道面裂缝与积水', result: '正常' }, { id: 'c2', label: 'FOD 扫描', result: '正常' }, { id: 'c3', label: '标志线清晰度', result: '正常' }], issue: null, rectification: null, reviewer: '陈维', updatedAt: '2026-12-18 07:32:00' },
  { id: 'in-02', no: 'INS-20261218-02', title: '滑行道 A 标志线及围界防侵入传感核查', route: '滑行道 A — 南道口巡线', mode: '驱鸟巡视', zoneIds: ['zone-twy-a', 'zone-south-gate'], date: '2026-12-18', slot: '13:30 - 15:00', assigneeId: 'p-02', vehicleId: 'v-02', status: '执行中', progress: 50, checklist: [{ id: 'c1', label: '滑行道标志线', result: '正常' }, { id: 'c2', label: '围界传感器自检', result: '待检查' }, { id: 'c3', label: '南道口闸机状态', result: '待检查' }, { id: 'c4', label: '鸟情观察记录', result: '正常' }], issue: null, rectification: null, reviewer: null, updatedAt: '2026-12-18 14:10:00' },
  { id: 'in-03', no: 'INS-20261218-03', title: '跑道 01 端助航灯光防水密封专项复检', route: '01 跑道端灯光带', mode: '专项检修', zoneIds: ['zone-rwy01'], date: '2026-12-18', slot: '10:00 - 11:30', assigneeId: 'p-05', vehicleId: 'v-03', status: '待整改', progress: 70, checklist: [{ id: 'c1', label: '灯具外观', result: '正常' }, { id: 'c2', label: '防水密封', result: '异常', note: '3 盏灯具密封胶老化渗水' }, { id: 'c3', label: '接线端子绝缘', result: '待检查' }], issue: '3 盏端灯密封胶老化，存在渗水风险', rectification: null, reviewer: null, updatedAt: '2026-12-18 11:40:00' },
  { id: 'in-04', no: 'INS-20261217-06', title: '北机坪 3 号机位防吹篱及净空检查', route: '北机坪机位环线', mode: '徒步巡检', zoneIds: ['zone-apron-n'], date: '2026-12-17', slot: '16:00 - 17:00', assigneeId: 'p-03', vehicleId: null, status: '待复核', progress: 90, checklist: [{ id: 'c1', label: '防吹篱完整性', result: '正常' }, { id: 'c2', label: '净空障碍物', result: '异常', note: '已整改：遗留脚手架已清除' }, { id: 'c3', label: '机位标线', result: '正常' }], issue: '机位旁遗留施工脚手架', rectification: '已于 12-18 09:00 清除并拍照留档', reviewer: null, updatedAt: '2026-12-18 09:10:00' },
];

/* ───────────── 告警：事件库 ───────────── */
type Row = {
  n: number; cat: AlertCategory; title: string; desc: string; risk: RiskLevel; st: AlertStatus;
  target: string; sub: string; zone: string; surface: string; src: string; code: string; at: string;
  alt?: number; dwell?: number; assignee?: string; req?: string;
};
const AIR_CATS: AlertCategory[] = ['无人机入侵', '鸟类活动', '不明空中目标', '其他低空异常'];
const ROWS: Row[] = [
  { n: 9, cat: '无人机入侵', title: '无人机入侵', desc: '净空保护区内发现低空小型飞行目标（疑似无人机）', risk: '高', st: '待核实', target: '无人机', sub: '净空保护区 · 高 96 m', zone: 'zone-rwy01', surface: '净空保护区', src: '5G-A 通感基站', code: '5GA-BS-01', at: '2026-12-18 14:29:05', alt: 96 },
  { n: 1, cat: '人员入侵', title: '人员入侵', desc: '人员越过安全缓冲线进入跑道 01 端', risk: '高', st: '待核实', target: '杨帆', sub: '跑道 01 端区域 · 跑道', zone: 'zone-rwy01', surface: '跑道', src: '5G-A 通感基站', code: '5GA-BS-01', at: '2026-12-18 14:28:32', dwell: 130 },
  { n: 2, cat: '车辆入侵', title: '车辆入侵', desc: '车辆驶入滑行道 A 东侧非授权区段', risk: '中', st: '处置中', target: '云M·3687', sub: '滑行道 A 区域 · 滑行道', zone: 'zone-twy-a', surface: '滑行道', src: '车载终端定位', code: 'OBU-5GA-102', at: '2026-12-18 14:24:10', dwell: 380, assignee: 'p-06', req: '拦停车辆并核对授权，引导至授权路线' },
  { n: 13, cat: '不明空中目标', title: '不明空中目标', desc: '低空管控区出现无法分类的移动目标', risk: '高', st: '待核实', target: '不明目标', sub: '低空管控区 · 高 120 m', zone: 'zone-twy-a', surface: '低空管控区', src: '5G-A 通感基站', code: '5GA-BS-03', at: '2026-12-18 14:24:50', alt: 120 },
  { n: 3, cat: '异物侵入', title: '异物侵入', desc: '跑道 19 端发现疑似金属异物（FOD）', risk: '高', st: '已确认', target: '疑似金属件', sub: '跑道 19 端区域 · 跑道', zone: 'zone-rwy19', surface: '跑道', src: '5G-A 通感基站', code: '5GA-BS-02', at: '2026-12-18 14:12:08', dwell: 1100 },
  { n: 6, cat: '跑道滑行道异常', title: '跑道滑行道异常', desc: '滑行道 A 中段出现不明静止目标', risk: '高', st: '待复核', target: '类别未识别', sub: '滑行道 A 区域 · 滑行道', zone: 'zone-twy-a', surface: '滑行道', src: '5G-A 通感基站', code: '5GA-BS-03', at: '2026-12-18 12:40:21', dwell: 2400, assignee: 'p-01', req: '现场核查并清除占用目标' },
  { n: 11, cat: '鸟类活动', title: '鸟类活动', desc: '01 端净空保护区出现鸟群', risk: '高', st: '处置中', target: '鸟类 ×25', sub: '净空保护区 · 高 38 m', zone: 'zone-rwy01', surface: '净空保护区', src: '5G-A 通感基站', code: '5GA-BS-01', at: '2026-12-18 14:05:12', alt: 38, assignee: 'p-02', req: '驱鸟车出动，持续驱离至目标消散' },
  { n: 10, cat: '无人机入侵', title: '无人机入侵', desc: '低空管控区无人机持续盘旋', risk: '高', st: '处置中', target: '无人机', sub: '低空管控区 · 高 150 m', zone: 'zone-rwy19', surface: '低空管控区', src: '5G-A 通感基站', code: '5GA-BS-02', at: '2026-12-18 13:42:30', alt: 150, assignee: 'p-06', req: '联动公安寻找操控者并持续跟踪' },
  { n: 5, cat: '异物侵入', title: '异物侵入', desc: '北机坪保障区发现疑似塑料遗留物', risk: '中', st: '处置中', target: '疑似塑料袋', sub: '北机坪保障区 · 机坪', zone: 'zone-apron-n', surface: '机坪', src: '巡检上报', code: '场务巡检', at: '2026-12-18 13:50:12', dwell: 2400, assignee: 'p-03', req: '现场拾取清除并扫道复查' },
  { n: 8, cat: '其他地面事件', title: '设备状态异常', desc: '工牌 T-023 心跳超时且电量低', risk: '低', st: '待核实', target: '工牌 T-023', sub: '场务南道口 · 道口', zone: 'zone-south-gate', surface: '道口', src: '工牌定位', code: 'T-023', at: '2026-12-18 14:26:17' },
  { n: 4, cat: '车辆入侵', title: '车辆作业超时', desc: '场务巡道车在跑道 19 端作业超出预计时长', risk: '低', st: '已完成', target: '云M·场务01', sub: '跑道 19 端区域 · 跑道', zone: 'zone-rwy19', surface: '跑道', src: '车载终端定位', code: 'OBU-5GA-101', at: '2026-12-18 13:15:00', dwell: 2700, assignee: 'p-01', req: '核对作业进度，督促驶离' },
  { n: 12, cat: '鸟类活动', title: '鸟类活动', desc: '周边空域单只鸟类掠过', risk: '低', st: '已完成', target: '鸟类 ×1', sub: '周边空域 · 高 22 m', zone: 'zone-south-gate', surface: '周边空域', src: '5G-A 通感基站', code: '5GA-BS-05', at: '2026-12-18 10:12:44', alt: 22, assignee: 'p-02', req: '持续监视鸟情' },
  { n: 7, cat: '人员入侵', title: '人员越界（定位漂移）', desc: '场务南道口人员越界告警，核查为定位漂移', risk: '低', st: '误报', target: '周磊', sub: '场务南道口 · 道口', zone: 'zone-south-gate', surface: '道口', src: '工牌定位', code: 'T-023', at: '2026-12-18 11:05:40' },
  { n: 14, cat: '其他低空异常', title: '低空漂浮物', desc: '周边空域低空漂浮物（疑似气球）', risk: '低', st: '已排除', target: '漂浮物', sub: '周边空域 · 高 60 m', zone: 'zone-south-gate', surface: '周边空域', src: '5G-A 通感基站', code: '5GA-BS-05', at: '2026-12-18 09:30:10', alt: 60 },
];

const OPERATOR = '陈维';
function buildAlert(r: Row): AlertEvent {
  const zone = ZONES.find((z) => z.id === r.zone)!;
  const domain: AlertDomain = AIR_CATS.includes(r.cat) ? 'airspace' : 'ground';
  const no = `ALT-20261218-${String(r.n).padStart(3, '0')}`;
  const tl: TimelineItem[] = [{ id: `${no}-0`, time: r.at, operator: '系统', action: '感知发现', from: null, to: '待核实', note: `${r.src}（${r.code}）上报，规则引擎研判为${r.risk}风险` }];
  const step = (i: number, m: number, op: string, action: string, from: AlertStatus, to: AlertStatus, note: string) =>
    tl.push({ id: `${no}-${i}`, time: addMin(r.at, m), operator: op, action, from, to, note });
  const assigneeName = PEOPLE.find((p) => p.id === r.assignee)?.name ?? OPERATOR;
  if (['已确认', '处置中', '待复核', '已完成'].includes(r.st)) step(1, 2, OPERATOR, '核实确认', '待核实', '已确认', '通感点迹与现场画面一致，确认为真实事件');
  if (['处置中', '待复核', '已完成'].includes(r.st)) step(2, 5, OPERATOR, '派发处置', '已确认', '处置中', `派发至 ${assigneeName}：${r.req ?? '按预案处置'}`);
  if (['待复核', '已完成'].includes(r.st)) step(3, 25, assigneeName, '提交处置结果', '处置中', '待复核', '已完成现场处置，提交复核');
  if (r.st === '已完成') step(4, 35, OPERATOR, '复核通过', '待复核', '已完成', '处置结果符合要求，闭环');
  if (r.st === '误报') step(1, 6, OPERATOR, '判定误报', '待核实', '误报', '单点跳变后 3 秒内恢复，判定为定位漂移');
  if (r.st === '已排除') step(1, 9, OPERATOR, '判定排除', '待核实', '已排除', '目标已飘离监测区域，无持续风险');

  const zoneLevel: RiskLevel = zone.level === '一级禁区' ? '高' : zone.level === '二级管控区' ? '中' : '低';
  const factors: RiskFactor[] = [
    { label: '区域敏感度', value: `${zone.name}（${zone.level}）`, level: zoneLevel, basis: '依据管控区域等级（演示默认规则）' },
    domain === 'airspace'
      ? { label: '空域高度', value: r.alt ? `${r.alt} m` : '—', level: r.alt && r.alt < 120 ? '高' : '中', basis: '低于 120 m 视为近距飞行阶段影响范围' }
      : { label: '持续时长', value: r.dwell ? `${Math.round(r.dwell / 60)} 分钟` : '—', level: r.dwell && r.dwell > 600 ? '高' : '中', basis: '停留超过 10 分钟提升等级' },
    { label: '目标类别', value: r.cat, level: ['无人机入侵', '人员入侵', '跑道滑行道异常', '不明空中目标'].includes(r.cat) ? '高' : '中', basis: '按事件类别基础风险' },
    { label: '授权状态', value: r.cat === '人员入侵' || r.cat === '车辆入侵' ? '无有效授权 / 授权范围不符' : '不适用', level: r.cat === '人员入侵' ? '高' : null, basis: '未参与研判表示数据未接入或不适用' },
  ];
  const evidence: Evidence[] = [
    { id: `${no}-e1`, kind: domain === 'airspace' ? '通感点迹轨迹' : '定位轨迹', title: domain === 'airspace' ? '目标点迹与轨迹' : '目标定位轨迹', at: r.at, source: r.code, available: true, note: '近 90 秒连续点迹（演示）' },
    { id: `${no}-e2`, kind: '视频抓拍', title: '视频联动抓拍', at: r.at, source: '视频平台', available: false, note: '视频接口尚未接入，仅保留拍摄时间' },
  ];
  return {
    id: `alt-${r.n}`, no, category: r.cat, domain, title: r.title, desc: r.desc, risk: r.risk, status: r.st,
    target: r.target, targetSub: r.sub, zoneId: r.zone, surface: r.surface, source: r.src, sourceCode: r.code, at: r.at,
    altitude: r.alt, dwell: r.dwell, assigneeId: r.assignee, requirement: r.req,
    dueAt: r.assignee ? addMin(r.at, 90) : undefined, timeline: tl, evidence, factors,
  };
}
const ALERTS: AlertEvent[] = ROWS.map(buildAlert);

/* ───────────── 系统管理 ───────────── */
const MENU_KEYS: [string, string][] = [
  ['dashboard', '首页'], ['runway-access', '跑道进出管理'], ['inspections', '场务巡检管理'], ['alerts', '告警管理'],
  ['personnel', '人员管理'], ['badges', '工牌管理'], ['vehicles', '车辆管理'], ['terminals', '车载终端管理'],
  ['authorizations', '授权方案管理'], ['sys-users', '用户管理'], ['sys-departments', '部门管理'],
  ['sys-roles', '角色管理'], ['sys-permissions', '权限管理'], ['sys-logs', '系统日志'],
];
const OPS: [string, string, string, string][] = [
  ['alert:verify', '告警核实', 'alerts', '核实、确认、判定误报或排除告警'],
  ['alert:dispatch', '告警派发', 'alerts', '派发处置任务与转交'],
  ['alert:dispose', '告警处置', 'alerts', '提交处置结果'],
  ['alert:review', '告警复核', 'alerts', '复核处置结果并闭环'],
  ['access:approve', '进出审批', 'runway-access', '审批跑道进出申请'],
  ['inspection:issue', '下发巡检', 'inspections', '下发与复核巡检任务'],
  ['auth:approve', '授权审批', 'authorizations', '审批授权方案'],
  ['system:manage', '系统配置', 'sys-users', '管理用户、角色与部门'],
];
const PERMISSIONS: Permission[] = [
  ...MENU_KEYS.map(([k, n], i): Permission => ({ id: `perm-m${i}`, code: `menu:${k}`, name: `${n}菜单`, module: n, type: '菜单权限', description: `允许访问「${n}」页面` })),
  ...OPS.map(([c, n, m, d], i): Permission => ({ id: `perm-o${i}`, code: c, name: n, module: MENU_KEYS.find((x) => x[0] === m)![1], type: '操作权限', description: d })),
  { id: 'perm-d1', code: 'data:all', name: '全机场数据范围', module: '数据范围', type: '数据权限', description: '可查看全机场数据' },
];
const ALL_CODES = PERMISSIONS.map((p) => p.code);
const menus = (...k: string[]) => k.map((x) => `menu:${x}`);
const ROLES: Role[] = [
  { id: 'role-director', name: '安全总监', code: 'SAFETY_DIRECTOR', description: '机场运行安全最高责任岗位，拥有全部业务权限', scope: '全机场', perms: ALL_CODES, builtin: true, updatedAt: '2026-11-01 09:00:00' },
  { id: 'role-airfield', name: '飞行区管理员', code: 'AIRFIELD_ADMIN', description: '负责巡检、授权申请与告警处置', scope: '本部门及下级', perms: [...menus('dashboard', 'runway-access', 'inspections', 'alerts', 'personnel', 'badges', 'vehicles', 'terminals', 'authorizations'), 'alert:verify', 'alert:dispatch', 'alert:dispose', 'inspection:issue'], builtin: true, updatedAt: '2026-11-01 09:00:00' },
  { id: 'role-guard', name: '安保值班员', code: 'GUARD_DUTY', description: '道口核验与告警首响，处置现场事件', scope: '本部门及下级', perms: [...menus('dashboard', 'runway-access', 'alerts'), 'alert:verify', 'alert:dispose', 'access:approve'], builtin: true, updatedAt: '2026-11-03 14:20:00' },
  { id: 'role-admin', name: '系统管理员', code: 'SYS_ADMIN', description: '系统用户、角色及基础数据管理', scope: '全机场', perms: [...menus('dashboard', 'personnel', 'badges', 'vehicles', 'terminals', 'sys-users', 'sys-departments', 'sys-roles', 'sys-permissions', 'sys-logs'), 'system:manage'], builtin: true, updatedAt: '2026-11-05 10:00:00' },
  { id: 'role-audit', name: '审计只读', code: 'AUDITOR', description: '只读查看告警与审计日志，不可操作', scope: '全机场', perms: [...menus('dashboard', 'alerts', 'sys-logs'), 'data:all'], builtin: false, updatedAt: '2026-12-02 16:45:00' },
];
const USERS: SysUser[] = [
  { id: 'usr-01', username: 'chenwei', name: '陈维', deptId: 'dept-ops', roleIds: ['role-director'], phone: '13887510101', email: 'chenwei@baoshan-airport.cn', status: '启用', lastLogin: '2026-12-18 08:02:11', lastIp: '10.20.1.15' },
  { id: 'usr-02', username: 'zhangwei', name: '张伟', deptId: 'dept-airfield', roleIds: ['role-airfield'], phone: '13887510102', email: 'zhangwei@baoshan-airport.cn', status: '启用', lastLogin: '2026-12-18 07:40:33', lastIp: '10.20.2.31' },
  { id: 'usr-03', username: 'lina', name: '李娜', deptId: 'dept-security', roleIds: ['role-guard'], phone: '13887510108', email: 'lina@baoshan-airport.cn', status: '启用', lastLogin: '2026-12-18 08:15:20', lastIp: '10.20.3.8' },
  { id: 'usr-04', username: 'admin', name: '系统管理员', deptId: 'dept-eng', roleIds: ['role-admin'], phone: '13887510199', email: 'admin@baoshan-airport.cn', status: '启用', lastLogin: '2026-12-17 17:30:02', lastIp: '10.20.9.2' },
  { id: 'usr-05', username: 'wukai', name: '吴凯', deptId: 'dept-ops', roleIds: ['role-audit'], phone: '13987510144', email: 'wukai@caac.example', status: '启用', lastLogin: '2026-12-16 10:11:40', lastIp: '10.20.5.77' },
  { id: 'usr-06', username: 'mali', name: '马丽', deptId: 'dept-eng', roleIds: ['role-airfield'], phone: '13887510127', email: 'mali@baoshan-airport.cn', status: '禁用', lastLogin: '2026-12-01 09:20:00', lastIp: '10.20.4.12' },
];
const LOGS: LogEntry[] = [
  ['2026-12-18 14:29:05', '系统', '告警管理', '生成告警', 'ALT-20261218-009', '成功', '内部', '警示'],
  ['2026-12-18 14:28:32', '系统', '告警管理', '生成告警', 'ALT-20261218-001', '成功', '内部', '警示'],
  ['2026-12-18 14:20:11', '陈维', '授权方案管理', '查看授权详情', 'AUTH-2026-031', '成功', '10.20.1.15', '信息'],
  ['2026-12-18 13:45:00', '王强', '授权方案管理', '提交授权申请', 'AUTH-2026-031', '成功', '10.20.4.30', '审计'],
  ['2026-12-18 13:30:45', '赵敏', '跑道进出管理', '登记离场', 'ACC-20261218-036', '成功', '10.20.2.45', '审计'],
  ['2026-12-18 12:50:00', '陈维', '告警管理', '派发处置', 'ALT-20261218-002', '成功', '10.20.1.15', '审计'],
  ['2026-12-18 11:40:00', '王强', '场务巡检管理', '上报异常', 'INS-20261218-03', '成功', '10.20.4.30', '审计'],
  ['2026-12-18 09:10:00', '刘洋', '场务巡检管理', '提交整改', 'INS-20261217-06', '成功', '10.20.2.52', '审计'],
  ['2026-12-18 08:15:20', '李娜', '系统', '用户登录', 'lina', '成功', '10.20.3.8', '信息'],
  ['2026-12-18 08:02:11', '陈维', '系统', '用户登录', 'chenwei', '成功', '10.20.1.15', '信息'],
  ['2026-12-18 07:32:00', '陈维', '场务巡检管理', '复核通过', 'INS-20261218-01', '成功', '10.20.1.15', '审计'],
  ['2026-12-17 17:30:02', '系统管理员', '系统', '用户登录', 'admin', '成功', '10.20.9.2', '信息'],
  ['2026-12-17 16:20:00', '系统管理员', '角色管理', '修改角色权限', '审计只读', '成功', '10.20.9.2', '审计'],
  ['2026-12-17 09:05:30', '未知', '系统', '用户登录', 'root', '失败', '203.0.113.45', '警示'],
  ['2026-12-16 10:11:40', '吴凯', '系统', '用户登录', 'wukai', '成功', '10.20.5.77', '信息'],
].map((r, i): LogEntry => ({ id: `log-${i}`, time: r[0], operator: r[1], module: r[2], action: r[3], target: r[4], result: r[5] as '成功' | '失败', ip: r[6], level: r[7] as LogEntry['level'] }));

export const INITIAL_DATA: AppData = {
  zones: ZONES, stations: STATIONS, departments: DEPARTMENTS, people: PEOPLE, badges: BADGES,
  vehicles: VEHICLES, terminals: TERMINALS, auths: AUTHS, access: ACCESS, inspections: INSPECTIONS,
  alerts: ALERTS, users: USERS, roles: ROLES, permissions: PERMISSIONS, logs: LOGS,
};
