import React from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  BadgeCheck,
  Ban,
  BatteryCharging,
  BatteryLow,
  Bell,
  Bird,
  Building2,
  Bus,
  CarFront,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCheck,
  Clock,
  Columns3,
  ContactRound,
  Cpu,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  Flame,
  Footprints,
  HardHat,
  Info,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LayoutList,
  Lightbulb,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Network,
  Plane,
  PlaneTakeoff,
  Plus,
  Power,
  Radar,
  Radio,
  RadioTower,
  RefreshCw,
  RotateCcw,
  Route,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SignalHigh,
  SignalLow,
  SlidersHorizontal,
  Trash2,
  Truck,
  Unlink,
  UserCheck,
  UserCog,
  UserRound,
  UsersRound,
  Wifi,
  WifiOff,
  Wrench,
  X,
  XCircle,
  Zap,
  Drone,
  Box,
  CircleHelp,
  OctagonAlert,
  ArrowRightLeft,
  Send,
  Flag,
  Camera,
  Video,
  Upload,
  CalendarDays,
  Paperclip,
  ClipboardList,
  Crosshair,
  Undo2,
  Gauge,
  Compass,
  Target,
  CircleSlash,
  CheckCheck,
  ListChecks,
  Siren,
  TrafficCone,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { DESIGN_TOKENS } from './tokens';

/**
 * Global Unified Icon Registry — 云南保山机场 5G-A 防侵入监测管理平台
 *
 * Canonical semantic anchors (1:1 business meaning):
 * - 人员: UserRound
 * - 车辆: CarFront
 * - 工牌: ContactRound
 * - 定位: Radar
 * - 设备: RadioTower
 * - 授权: ShieldCheck
 * - 告警: AlertTriangle (TriangleAlert)
 * - 巡检: ClipboardCheck
 * - 进入: LogIn
 * - 离开: LogOut
 *
 * Standard scale: 14 | 16 | 18 | 20 | 24 px, uniform strokeWidth 1.75.
 */
export const AppIcons = {
  // Navigation & Primary Domain
  dashboard: LayoutDashboard,
  runwayPlane: Plane,
  runwayRadar: Radar,
  inspection: ClipboardCheck,
  alerts: AlertTriangle,
  badgeContact: ContactRound,
  terminalTower: RadioTower,
  device: RadioTower,
  vehicle: CarFront,
  personnel: UserRound,
  authShield: ShieldCheck,
  system: Settings,
  systemGroup: Settings,

  // System Administration
  user: UserRound,
  userRole: UserCog,
  department: Building2,
  orgNetwork: Network,
  role: UserCog,
  roleKey: KeyRound,
  permissionLock: Lock,
  permissionShield: KeyRound,
  authKey: KeyRound,
  logsScroll: ScrollText,
  log: ScrollText,

  // Personnel Categories
  personOfficial: BadgeCheck,
  badgeCheck: BadgeCheck,
  personContractor: HardHat,
  hardHat: HardHat,
  personInspector: ShieldCheck,
  personAirline: PlaneTakeoff,
  planeTakeoff: PlaneTakeoff,

  // Vehicle Categories
  vehiclePatrol: Radar,
  vehicleFire: Flame,
  flame: Flame,
  vehicleBird: Bird,
  zap: Zap,
  vehicleLight: Wrench,
  lightbulb: Lightbulb,
  vehicleShuttle: Bus,
  bus: Bus,
  vehicleGround: Truck,
  wrench: Wrench,

  // Direction & Lifecycle
  logIn: LogIn,
  logOut: LogOut,
  shieldAlert: ShieldAlert,
  clock: Clock,
  route: Route,
  location: Radar,
  mapPin: MapPin,
  footprints: Footprints,
  ban: Ban,
  layers: Layers,

  // Telemetry & Hardware
  wifi: Wifi,
  wifiOff: WifiOff,
  radio: Radio,
  signalHigh: SignalHigh,
  signalOn: Radio,
  signalLow: SignalLow,
  signalOff: WifiOff,
  cpu: Cpu,
  battery: BatteryCharging,
  batteryLow: BatteryLow,
  activity: Activity,

  // Generic UI Actions & Navigation
  search: Search,
  filter: Filter,
  sliders: SlidersHorizontal,
  columns: Columns3,
  sort: ArrowDownUp,
  viewList: LayoutList,
  viewCard: LayoutGrid,
  listView: LayoutList,
  cardView: LayoutGrid,
  plus: Plus,
  edit: Edit3,
  delete: Trash2,
  trash: Trash2,
  power: Power,
  view: Eye,
  link: Link2,
  bind: Link2,
  unlink: Unlink,
  unbind: Unlink,
  bell: Bell,
  check: Check,
  checkCircle: CheckCircle2,
  close: X,
  xCircle: XCircle,
  alertTriangle: AlertTriangle,
  alertCircle: AlertCircle,
  info: Info,
  more: MoreHorizontal,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  chevronsLeft: ChevronsLeft,
  chevronsRight: ChevronsRight,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  arrowRight: ArrowRight,
  menu: Menu,
  refresh: RefreshCw,
  reset: RotateCcw,
  download: Download,
  exportSheet: Download,
  fileText: FileText,
  fileCheck: FileCheck2,
  userCheck: UserCheck,
  usersGroup: UsersRound,

  // 告警事件体系（地面 / 空中）
  drone: Drone,
  bird: Bird,
  fod: Box,
  unknownTarget: CircleHelp,
  runwayAbnormal: OctagonAlert,
  trafficCone: TrafficCone,
  airspace: Wind,
  siren: Siren,
  transfer: ArrowRightLeft,
  dispatch: Send,
  flag: Flag,
  camera: Camera,
  video: Video,
  upload: Upload,
  calendar: CalendarDays,
  paperclip: Paperclip,
  taskList: ClipboardList,
  crosshair: Crosshair,
  undo: Undo2,
  gauge: Gauge,
  compass: Compass,
  target: Target,
  circleSlash: CircleSlash,
  checkAll: CheckCheck,
  checklist: ListChecks,
} as const satisfies Record<string, LucideIcon>;

export type AppIconName = keyof typeof AppIcons;
export type StandardIconSize = 14 | 16 | 18 | 20 | 24;

export const IconRegistry = AppIcons;

interface AppIconProps {
  name: AppIconName;
  size?: StandardIconSize;
  className?: string;
  strokeWidth?: number;
  title?: string;
}

export const AppIcon: React.FC<AppIconProps> = ({
  name,
  size = DESIGN_TOKENS.iconSizes.sm,
  className = '',
  strokeWidth = DESIGN_TOKENS.iconStrokeWidth,
  title,
}) => {
  const IconComp = AppIcons[name] as LucideIcon;
  return (
    <IconComp
      size={size}
      strokeWidth={strokeWidth}
      className={`shrink-0 ${className}`}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    />
  );
};
