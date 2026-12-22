import React from 'react';
import { AppIcon } from '../../design-system/icons';
import { ViewMode } from '../../hooks/useViewMode';
import { AppTooltip } from './Tooltip';

interface ViewModeSwitchProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

export const ViewModeSwitch: React.FC<ViewModeSwitchProps> = ({ value, onChange }) => {
  return (
    <div
      role="group"
      aria-label="视图显示模式切换"
      className="inline-flex items-center gap-0.5 p-0.5 rounded-[8px] bg-[#F4F6F8] border border-[#E6EAF0] shrink-0"
    >
      <AppTooltip content="切换为列表模式（高密度表格式管理）">
        <button
          type="button"
          onClick={() => onChange('list')}
          aria-pressed={value === 'list'}
          aria-label="列表模式"
          className={`h-[30px] px-2.5 rounded-[6px] text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
            value === 'list'
              ? 'bg-white text-[#3867C9] font-semibold shadow-xs'
              : 'text-[#667085] hover:text-[#202938]'
          }`}
        >
          <AppIcon name="listView" size={14} />
          <span>列表</span>
        </button>
      </AppTooltip>

      <AppTooltip content="切换为卡片模式（模块化快速浏览）" align="right">
        <button
          type="button"
          onClick={() => onChange('card')}
          aria-pressed={value === 'card'}
          aria-label="卡片模式"
          className={`h-[30px] px-2.5 rounded-[6px] text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
            value === 'card'
              ? 'bg-white text-[#3867C9] font-semibold shadow-xs'
              : 'text-[#667085] hover:text-[#202938]'
          }`}
        >
          <AppIcon name="cardView" size={14} />
          <span>卡片</span>
        </button>
      </AppTooltip>
    </div>
  );
};
