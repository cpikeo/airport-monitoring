import React from 'react';
import { AppIcon } from '../../design-system/icons';
import { ViewMode } from '../../hooks/useViewMode';
import { AppTooltip } from './Tooltip';

interface ViewModeSwitchProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

const Item: React.FC<{ active: boolean; label: string; tip: string; icon: 'listView' | 'cardView'; onClick: () => void; align?: 'right' }> = ({
  active,
  label,
  tip,
  icon,
  onClick,
  align,
}) => (
  <AppTooltip content={tip} align={align}>
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      className={`inline-flex h-7 w-8 shrink-0 items-center justify-center rounded-[5px] transition-colors focus-visible:outline-2 focus-visible:outline-[#2457B8] ${
        active ? 'bg-[#F3F2EE] text-[#0F2A47]' : 'text-[#828B9B] hover:text-[#141F33]'
      }`}
    >
      <AppIcon name={icon} size={16} />
    </button>
  </AppTooltip>
);

/** 视图切换：线性图标分段控件，固定位于工具栏第一行最右侧 */
export const ViewModeSwitch: React.FC<ViewModeSwitchProps> = ({ value, onChange }) => (
  <div role="group" aria-label="视图显示模式切换" className="inline-flex shrink-0 items-center gap-0.5 rounded-[7px] border border-[#E3E0D8] bg-white p-0.5">
    <Item active={value === 'list'} label="列表模式" tip="列表模式（高密度表格）" icon="listView" onClick={() => onChange('list')} />
    <Item active={value === 'card'} label="卡片模式" tip="卡片模式（快速浏览）" icon="cardView" onClick={() => onChange('card')} align="right" />
  </div>
);
