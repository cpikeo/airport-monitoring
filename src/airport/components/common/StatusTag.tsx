import React from 'react';
import { AppIcon, AppIconName } from '../../design-system/icons';
import { StatusPresentationMeta } from '../../design-system/iconography';
import { AppTooltip } from './Tooltip';

export type SemanticTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary';

interface StatusTagProps {
  label: string;
  tone?: SemanticTone;
  icon?: AppIconName;
  className?: string;
}

const TONE_CLASSES: Record<SemanticTone, string> = {
  success: 'bg-[#E7F2ED] text-[#1D7A5C] border-[#C4E0D3]',
  warning: 'bg-[#FAF1DF] text-[#8E5B0B] border-[#EBD3A3]',
  danger: 'bg-[#FBEBE8] text-[#C13A3A] border-[#F0C6C0]',
  info: 'bg-[#EBF0F6] text-[#3F6590] border-[#CFDCE9]',
  primary: 'bg-[#EAF0FA] text-[#1B4698] border-[#C9D9F1]',
  neutral: 'bg-[#F3F2EE] text-[#5A6578] border-[#E3E0D8]',
};

const CALM_ICON_TONES: Record<SemanticTone, string> = {
  success: 'text-[#1D7A5C]',
  primary: 'text-[#2457B8]',
  warning: 'text-[#8E5B0B]',
  danger: 'text-[#C13A3A]',
  info: 'text-[#3F6590]',
  neutral: 'text-[#828B9B]',
};

const CALM_TEXT_TONES: Record<SemanticTone, string> = {
  success: 'text-[#141F33]',
  primary: 'text-[#141F33]',
  warning: 'text-[#8E5B0B]',
  danger: 'text-[#B02E2E]',
  info: 'text-[#414B5E]',
  neutral: 'text-[#5A6578]',
};

const DEFAULT_ICONS: Record<SemanticTone, AppIconName> = {
  success: 'checkCircle',
  warning: 'alertCircle',
  danger: 'alertTriangle',
  info: 'info',
  primary: 'authShield',
  neutral: 'clock',
};

export const StatusTag: React.FC<StatusTagProps> = ({
  label,
  tone = 'neutral',
  icon,
  className = '',
}) => {
  const iconName = icon || DEFAULT_ICONS[tone];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[12px] font-medium leading-[18px] whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]} ${className}`}
    >
      <AppIcon name={iconName} size={14} />
      <span>{label}</span>
    </span>
  );
};

interface StatusIndicatorProps {
  meta: StatusPresentationMeta;
  labelOverride?: string;
}

/**
 * Risk-weighted enterprise status indicator:
 * - Routine / nominal states ('calm'): clean unboxed semantic icon + crisp text + Tooltip.
 * - Warning / critical states ('warning' | 'critical'): explicit high-legibility bordered risk indicator + Tooltip.
 */
export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  meta,
  labelOverride,
}) => {
  const displayLabel = labelOverride ?? meta.label;

  const content =
    meta.emphasis === 'calm' ? (
      <span
        tabIndex={0}
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1.5 text-[12px] font-medium leading-[18px] whitespace-nowrap shrink-0 rounded-[4px] focus-visible:outline-2 focus-visible:outline-[#2457B8] ${CALM_TEXT_TONES[meta.tone]}`}
      >
        <AppIcon name={meta.icon} size={14} className={CALM_ICON_TONES[meta.tone]} />
        <span>{displayLabel}</span>
      </span>
    ) : (
      <span
        tabIndex={0}
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[12px] leading-[18px] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#2457B8] ${
          meta.emphasis === 'critical' ? 'font-semibold' : 'font-medium'
        } ${TONE_CLASSES[meta.tone]}`}
      >
        <AppIcon name={meta.icon} size={14} />
        <span>{displayLabel}</span>
      </span>
    );

  return <AppTooltip content={meta.tooltip}>{content}</AppTooltip>;
};

export function mapStatusToTone(status: string): SemanticTone {
  switch (status) {
    case '正常运行':
    case '正常':
    case '在线':
    case '已授权合规':
    case '已授权':
    case '已完成':
    case '已确认':
    case '已处置':
    case '已离场':
    case '在岗':
    case '启用':
    case '成功':
    case '优':
      return 'success';
    case '在场':
    case '运行中':
    case '处置中':
    case '处理中':
    case '执行中':
    case '已发放':
    case '良':
      return 'primary';
    case '重点关注':
    case '预警':
    case '待审批':
    case '待确认':
    case '待核实':
    case '中风险':
    case '待整改':
    case '待复核':
    case '超时滞留':
    case '待校验':
    case '休假':
    case '待命':
    case '维保中':
    case '弱':
      return 'warning';
    case '一级预警':
    case '严重':
    case '高风险':
    case '异常':
    case '异常告警':
    case '未授权闯入':
    case '越界告警':
    case '已驳回':
    case '故障':
    case '禁用':
    case '停用':
    case '失败':
    case '告警':
      return 'danger';
    case '提示':
    case '低风险':
    case '误报':
    case '已排除':
    case '库存待发':
    case '待执行':
      return 'info';
    default:
      return 'neutral';
  }
}
