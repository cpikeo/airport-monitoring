import React from 'react';
import { AppIcon, AppIconName } from '../../design-system/icons';
import { ViewMode } from '../../hooks/useViewMode';
import { AppTooltip } from './Tooltip';

interface ViewModeSwitchProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

// 顺序与参考设计一致：卡片（网格）在左，列表在右
const MODES: Array<{ mode: ViewMode; icon: AppIconName; label: string; tip: string }> = [
  { mode: 'card', icon: 'cardView', label: '卡片视图', tip: '卡片视图（快速浏览）' },
  { mode: 'list', icon: 'listView', label: '列表视图', tip: '列表视图（高密度表格）' },
];

/** 分段式视图切换：与工具栏其它控件同为 34px 高、6px 圆角、同一描边 */
export const ViewModeSwitch: React.FC<ViewModeSwitchProps> = ({ value, onChange }) => {
  return (
    <div
      role="group"
      aria-label="视图切换"
      className="inline-flex h-[34px] shrink-0 items-stretch overflow-hidden rounded-[6px] border border-[#D5DCE8] bg-white"
    >
      {MODES.map((m, idx) => {
        const active = value === m.mode;
        return (
          <AppTooltip key={m.mode} content={m.tip}>
            <button
              type="button"
              onClick={() => onChange(m.mode)}
              aria-pressed={active}
              aria-label={m.label}
              className={`inline-flex w-[36px] items-center justify-center transition-colors focus-visible:outline-offset-[-2px] ${
                idx > 0 ? 'border-l border-[#D5DCE8]' : ''
              } ${active ? 'bg-[#EAF2FE] text-[#1A5FD0]' : 'text-[#5A6578] hover:bg-[#F4F6FA] hover:text-[#141F33]'}`}
            >
              <AppIcon name={m.icon} size={16} />
            </button>
          </AppTooltip>
        );
      })}
    </div>
  );
};
