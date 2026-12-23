import React from 'react';
import { AppIcon, AppIconName } from '../../design-system/icons';
import { ViewMode } from '../../hooks/useViewMode';
import { AppTooltip } from './Tooltip';

interface ViewModeSwitchProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

const MODES: Array<{ mode: ViewMode; icon: AppIconName; label: string; tip: string }> = [
  { mode: 'list', icon: 'listView', label: '列表视图', tip: '列表视图（高密度表格）' },
  { mode: 'card', icon: 'cardView', label: '卡片视图', tip: '卡片视图（快速浏览）' },
];

/** 图标式视图切换：与工具栏其它 34px 控件同高同描边 */
export const ViewModeSwitch: React.FC<ViewModeSwitchProps> = ({ value, onChange }) => {
  return (
    <div
      role="group"
      aria-label="视图切换"
      className="inline-flex h-[34px] shrink-0 items-center gap-0.5 rounded-[5px] border border-[#D6D2C8] bg-white p-[2px]"
    >
      {MODES.map((m) => {
        const active = value === m.mode;
        return (
          <AppTooltip key={m.mode} content={m.tip}>
            <button
              type="button"
              onClick={() => onChange(m.mode)}
              aria-pressed={active}
              aria-label={m.label}
              className={`inline-flex h-[28px] w-[30px] items-center justify-center rounded-[3px] transition-colors ${
                active ? 'bg-[#EAF0FA] text-[#2457B8]' : 'text-[#828B9B] hover:bg-[#F3F2EE] hover:text-[#141F33]'
              }`}
            >
              <AppIcon name={m.icon} size={16} />
            </button>
          </AppTooltip>
        );
      })}
    </div>
  );
};
