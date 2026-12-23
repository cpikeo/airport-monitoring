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

/** 低饱和状态标签：极浅底色 + 中性偏深文字，无描边，降低整表的色彩噪音 */
const TONE_CLASSES: Record<SemanticTone, string> = {
  success: 'bg-[#EEF6F2] text-[#1D7A5C] border-transparent',
  warning: 'bg-[#FBF4E6] text-[#8E5B0B] border-transparent',
  danger: 'bg-[#FCEFED] text-[#B5413A] border-transparent',
  info: 'bg-[#EEF3F8] text-[#3F6590] border-transparent',
  primary: 'bg-[#EDF3FD] text-[#144EB0] border-transparent',
  neutral: 'bg-[#F1F4F8] text-[#5A6578] border-transparent',
};

const DOT_TONES: Record<SemanticTone, string> = {
  success: 'bg-[#3D9A79]',
  warning: 'bg-[#C9902F]',
  danger: 'bg-[#D0605A]',
  info: 'bg-[#6A8FB5]',
  primary: 'bg-[#1A5FD0]',
  neutral: 'bg-[#A3ACBB]',
};

const CALM_ICON_TONES: Record<SemanticTone, string> = {
  success: 'text-[#1D7A5C]',
  primary: 'text-[#1A5FD0]',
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

export const StatusTag: React.FC<StatusTagProps> = ({
  label,
  tone = 'neutral',
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2 h-[22px] rounded-[6px] border text-[12px] font-medium leading-none whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]} ${className}`}
  >
    <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_TONES[tone]}`} />
    <span>{label}</span>
  </span>
);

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
        className={`inline-flex items-center gap-1.5 text-[12px] font-medium leading-[18px] whitespace-nowrap shrink-0 rounded-[4px] focus-visible:outline-2 focus-visible:outline-[#1A5FD0] ${CALM_TEXT_TONES[meta.tone]}`}
      >
        <AppIcon name={meta.icon} size={14} className={CALM_ICON_TONES[meta.tone]} />
        <span>{displayLabel}</span>
      </span>
    ) : (
      <span
        tabIndex={0}
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[12px] leading-[18px] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1A5FD0] ${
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
