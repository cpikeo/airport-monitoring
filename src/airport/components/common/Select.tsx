import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { AppIcon, AppIconName } from '../../design-system/icons';

/**
 * 统一选择器（单选 / 多选）
 * - 触发器与下拉面板共用同一套线性视觉：34px 行高、5px 圆角、1px 暖灰描边、蓝色聚焦环
 * - 选项支持：线性图标、标题、辅助说明、分组、禁用；长列表可滚动，≥8 项自动出现搜索
 * - 键盘：触发器 ↓/↑/Enter/Space 打开；面板内 ↑/↓/Home/End 移动、Enter 选择、Esc 关闭、Tab 离开；输入即搜索
 * - 浮层使用 Portal + 碰撞检测（自动翻转/避让视口边缘），层级高于抽屉与弹窗
 */

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  icon?: AppIconName;
  group?: string;
  disabled?: boolean;
  /** 右侧附加信息（如数量） */
  meta?: React.ReactNode;
  /** 额外检索关键字（工号、车牌等） */
  keywords?: string;
}

interface BaseProps {
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  clearable?: boolean;
  /** true=始终显示搜索；false=不显示；undefined=选项 ≥ 8 时自动显示 */
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  size?: 'sm' | 'md';
  className?: string;
  id?: string;
  'aria-label'?: string;
  /** 面板最小宽度（默认与触发器等宽，复杂选项可放宽） */
  panelMinWidth?: number;
  leadingIcon?: AppIconName;
}

interface SingleProps extends BaseProps {
  multiple?: false;
  value: string;
  onChange: (value: string) => void;
}

interface MultiProps extends BaseProps {
  multiple: true;
  value: string[];
  onChange: (value: string[]) => void;
}

export type SelectProps = SingleProps | MultiProps;

const ROW = 'min-h-[34px]';

export const Select: React.FC<SelectProps> = (props) => {
  const {
    options,
    placeholder = '请选择',
    disabled,
    invalid,
    clearable,
    searchable,
    searchPlaceholder = '搜索…',
    emptyText = '无匹配选项',
    size = 'md',
    className = '',
    id,
    panelMinWidth,
    leadingIcon,
  } = props;
  const multiple = props.multiple === true;
  const selected = useMemo<string[]>(
    () => (props.multiple ? props.value : props.value ? [props.value] : []),
    [props.multiple, props.value],
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const uid = useId();
  const listId = `${uid}-list`;

  const showSearch = searchable ?? options.length >= 8;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.label} ${o.description ?? ''} ${o.keywords ?? ''} ${o.group ?? ''}`.toLowerCase().includes(q));
  }, [options, query]);

  const enabledIdx = useMemo(() => filtered.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0), [filtered]);

  // 打开 / 搜索变化时，把高亮定位到当前选中项或第一个可用项
  useEffect(() => {
    if (!open) return;
    const selIdx = filtered.findIndex((o) => selected.includes(o.value) && !o.disabled);
    setActive(selIdx >= 0 ? selIdx : (enabledIdx[0] ?? 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const commit = useCallback(
    (opt: SelectOption) => {
      if (opt.disabled) return;
      if (props.multiple) {
        const next = props.value.includes(opt.value) ? props.value.filter((v) => v !== opt.value) : [...props.value, opt.value];
        props.onChange(next);
      } else {
        props.onChange(opt.value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    },
    [props],
  );

  const move = (dir: 1 | -1 | 'home' | 'end') => {
    if (enabledIdx.length === 0) return;
    if (dir === 'home') return setActive(enabledIdx[0]);
    if (dir === 'end') return setActive(enabledIdx[enabledIdx.length - 1]);
    const pos = enabledIdx.indexOf(active);
    const next = pos === -1 ? 0 : (pos + dir + enabledIdx.length) % enabledIdx.length;
    setActive(enabledIdx[next]);
  };

  const onPanelKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        move(-1);
        break;
      case 'Home':
        if (!showSearch) (e.preventDefault(), move('home'));
        break;
      case 'End':
        if (!showSearch) (e.preventDefault(), move('end'));
        break;
      case 'Enter':
        e.preventDefault();
        if (filtered[active]) commit(filtered[active]);
        break;
      default:
    }
  };

  const selectedOptions = options.filter((o) => selected.includes(o.value));
  const single = !multiple ? selectedOptions[0] : undefined;
  const hasValue = selected.length > 0 && (multiple || (single && single.value !== ''));

  const triggerLabel = (() => {
    if (multiple) {
      if (selectedOptions.length === 0) return null;
      if (selectedOptions.length <= 2) return selectedOptions.map((o) => o.label).join('、');
      return `已选 ${selectedOptions.length} 项`;
    }
    return single && single.value !== '' ? single.label : null;
  })();

  const clear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (props.multiple) props.onChange([]);
    else props.onChange('');
  };

  const h = size === 'sm' ? 'h-[30px] text-[12.5px]' : 'h-[34px] text-[13px]';
  const showClear = clearable && hasValue && !disabled;

  let lastGroup: string | undefined;

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        if (disabled) return;
        setOpen(o);
        if (!o) setQuery('');
      }}
    >
      <div className={`relative ${className.includes('w-') || className.includes('flex-') ? '' : 'w-full'} ${className}`}>
        <Popover.Trigger asChild>
          <button
            ref={triggerRef}
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-controls={open ? listId : undefined}
            aria-invalid={invalid || undefined}
            aria-label={props['aria-label']}
            disabled={disabled}
            onKeyDown={(e) => {
              if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) {
                e.preventDefault();
                setOpen(true);
              }
            }}
            className={`group flex w-full items-center gap-2 ${h} rounded-[6px] border bg-white pl-3 ${showClear ? 'pr-12' : 'pr-8'} text-left transition-[border-color,box-shadow,background-color] duration-150
              ${invalid ? 'border-[#C13A3A] focus-visible:ring-[#C13A3A]/15' : open ? 'border-[#1A5FD0] ring-2 ring-[#1A5FD0]/12' : 'border-[#D5DCE8] hover:border-[#A9B4C6] focus-visible:border-[#1A5FD0] focus-visible:ring-2 focus-visible:ring-[#1A5FD0]/12'}
              focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-[#F4F6FA] disabled:text-[#828B9B] active:bg-[#F8FAFC]`}
          >
            {leadingIcon ? <AppIcon name={leadingIcon} size={16} className="text-[#828B9B]" /> : null}
            {single?.icon && triggerLabel ? <AppIcon name={single.icon} size={16} className="text-[#5A6578]" /> : null}
            <span className={`min-w-0 flex-1 truncate ${triggerLabel ? 'text-[#141F33]' : 'text-[#828B9B]'}`}>
              {triggerLabel ?? placeholder}
            </span>
          </button>
        </Popover.Trigger>
        {showClear ? (
          <button
            type="button"
            aria-label="清除选择"
            onClick={clear}
            className="absolute right-7 top-1/2 -translate-y-1/2 rounded-[4px] p-0.5 text-[#828B9B] hover:bg-[#EBEFF5] hover:text-[#141F33] focus-visible:outline-2 focus-visible:outline-[#1A5FD0] transition-colors"
          >
            <AppIcon name="close" size={14} />
          </button>
        ) : null}
        <AppIcon
          name="chevronDown"
          size={14}
          className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#828B9B] transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </div>

      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={12}
          avoidCollisions
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            const target = showSearch
              ? (e.currentTarget as HTMLElement).querySelector<HTMLElement>('input')
              : (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[role="listbox"]');
            target?.focus();
          }}
          onKeyDown={onPanelKeyDown}
          style={{ width: 'var(--radix-popover-trigger-width)', minWidth: panelMinWidth }}
          className="z-[80] overflow-hidden rounded-[10px] border border-[#E3E8F0] bg-white shadow-[0_12px_32px_-8px_rgba(16,24,40,0.18),0_2px_6px_rgba(16,24,40,0.06)] anim-pop focus:outline-none"
        >
          {showSearch ? (
            <div className="flex items-center gap-2 border-b border-[#EBEFF5] px-3">
              <AppIcon name="search" size={14} className="text-[#828B9B]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label="搜索选项"
                aria-controls={listId}
                aria-activedescendant={filtered[active] ? `${uid}-opt-${active}` : undefined}
                className="h-[36px] w-full bg-transparent text-[13px] text-[#141F33] placeholder:text-[#828B9B] focus:outline-none"
              />
              {query ? (
                <button type="button" aria-label="清空搜索" onClick={() => setQuery('')} className="rounded p-0.5 text-[#828B9B] hover:text-[#141F33]">
                  <AppIcon name="close" size={14} />
                </button>
              ) : null}
            </div>
          ) : null}
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-multiselectable={multiple || undefined}
            aria-activedescendant={filtered[active] ? `${uid}-opt-${active}` : undefined}
            className="max-h-[280px] overflow-y-auto p-1 focus:outline-none"
          >
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center gap-1 px-3 py-6 text-[12.5px] text-[#828B9B]">
                <AppIcon name="search" size={16} />
                {emptyText}
              </div>
            ) : (
              filtered.map((opt, idx) => {
                const isSel = selected.includes(opt.value);
                const showGroup = opt.group && opt.group !== lastGroup;
                lastGroup = opt.group;
                return (
                  <React.Fragment key={opt.value || `__empty-${idx}`}>
                    {showGroup ? (
                      <div className="px-2.5 pb-1 pt-2 text-[11px] font-semibold tracking-[0.04em] text-[#828B9B]">{opt.group}</div>
                    ) : null}
                    <div
                      id={`${uid}-opt-${idx}`}
                      data-idx={idx}
                      role="option"
                      aria-selected={isSel}
                      aria-disabled={opt.disabled || undefined}
                      onMouseMove={() => !opt.disabled && active !== idx && setActive(idx)}
                      onClick={() => commit(opt)}
                      className={`flex ${ROW} select-none items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[13px] transition-colors
                        ${opt.disabled ? 'cursor-not-allowed text-[#A9B4C6]' : 'cursor-pointer text-[#141F33]'}
                        ${active === idx && !opt.disabled ? 'bg-[#F4F6FA]' : ''}
                        ${isSel && !multiple ? 'bg-[#EAF2FE] text-[#144EB0]' : ''}`}
                    >
                      {multiple ? (
                        <span
                          aria-hidden
                          className={`grid h-[16px] w-[16px] shrink-0 place-items-center rounded-[4px] border transition-colors ${isSel ? 'border-[#1A5FD0] bg-[#1A5FD0] text-white' : 'border-[#BEC7D6] bg-white'}`}
                        >
                          {isSel ? <AppIcon name="check" size={14} strokeWidth={2.5} /> : null}
                        </span>
                      ) : null}
                      {opt.icon ? (
                        <span className={`grid h-5 w-5 shrink-0 place-items-center ${isSel && !multiple ? 'text-[#1A5FD0]' : 'text-[#5A6578]'}`}>
                          <AppIcon name={opt.icon} size={16} />
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate leading-[1.35] ${isSel && !multiple ? 'font-medium' : ''}`}>{opt.label}</span>
                        {opt.description ? (
                          <span className="block truncate text-[11.5px] leading-[1.35] text-[#828B9B]">{opt.description}</span>
                        ) : null}
                      </span>
                      {opt.meta ? <span className="shrink-0 text-[12px] tabular-nums text-[#828B9B]">{opt.meta}</span> : null}
                      {isSel && !multiple ? <AppIcon name="check" size={16} className="shrink-0 text-[#1A5FD0]" /> : null}
                    </div>
                  </React.Fragment>
                );
              })
            )}
          </div>
          {multiple ? (
            <div className="flex items-center justify-between border-t border-[#EBEFF5] bg-[#F8FAFC] px-3 py-1.5 text-[12px]">
              <span className="text-[#828B9B]">已选 {selected.length} 项</span>
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={selected.length === 0}
                  onClick={() => props.multiple && props.onChange([])}
                  className="rounded px-2 py-1 text-[#5A6578] hover:bg-[#EBEFF5] disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  清空
                </button>
                <button type="button" onClick={() => setOpen(false)} className="rounded px-2 py-1 font-medium text-[#1A5FD0] hover:bg-[#EAF2FE]">
                  完成
                </button>
              </span>
            </div>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
