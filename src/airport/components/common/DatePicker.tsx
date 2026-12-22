import React from 'react';
import * as Popover from '@radix-ui/react-popover';
import { AppIcon } from '../../design-system/icons';

/**
 * 统一日期 / 日期时间选择器（替换浏览器原生 date / datetime-local 控件）。
 * - 值格式与原生一致：日期 `YYYY-MM-DD`，日期时间 `YYYY-MM-DDTHH:mm`，调用方无需改动数据结构
 * - 周一为一周起点；支持 min / max 限制；今天、清除快捷操作
 * - 面板通过 Portal 渲染，层级高于抽屉与弹窗
 */

type ChangeLike = { target: { value: string } };

interface BasePickerProps {
  id?: string;
  value: string;
  onChange: (e: ChangeLike) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  clearable?: boolean;
  className?: string;
  'aria-label'?: string;
  /** 兼容旧调用的 type 属性，日期选择器忽略 */
  type?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const fmtDate = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parseDate = (v: string): { y: number; m: number; d: number } | null => {
  const r = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
  return r ? { y: +r[1], m: +r[2] - 1, d: +r[3] } : null;
};
const parseTime = (v: string): { h: number; mi: number } => {
  const r = /T(\d{2}):(\d{2})/.exec(v || '');
  return r ? { h: +r[1], mi: +r[2] } : { h: 0, mi: 0 };
};
const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

const NavBtn: React.FC<{ label: string; onClick: () => void; icon: 'chevronLeft' | 'chevronRight' | 'chevronsLeft' | 'chevronsRight' }> = ({ label, onClick, icon }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="grid h-7 w-7 place-items-center rounded-[5px] text-[#5A6578] transition-colors hover:bg-[#F3F2EE] hover:text-[#141F33] focus-visible:outline-2 focus-visible:outline-[#2457B8]"
  >
    <AppIcon name={icon} size={14} />
  </button>
);

const Picker: React.FC<BasePickerProps & { withTime?: boolean }> = ({
  id,
  value,
  onChange,
  min,
  max,
  placeholder,
  disabled,
  invalid,
  clearable = true,
  className = '',
  withTime = false,
  'aria-label': ariaLabel,
}) => {
  const [open, setOpen] = React.useState(false);
  const cur = parseDate(value);
  const today = new Date();
  const [view, setView] = React.useState(() => ({ y: cur?.y ?? today.getFullYear(), m: cur?.m ?? today.getMonth() }));
  const [time, setTime] = React.useState(() => parseTime(value));
  const hourRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const c = parseDate(value);
    const t = new Date();
    setView({ y: c?.y ?? t.getFullYear(), m: c?.m ?? t.getMonth() });
    setTime(parseTime(value));
    // 打开时把已选时间滚动到可视区
    requestAnimationFrame(() => {
      hourRef.current?.querySelector<HTMLElement>('[data-sel="true"]')?.scrollIntoView({ block: 'center' });
    });
  }, [open, value]);

  const minD = min ? min.slice(0, 10) : '';
  const maxD = max ? max.slice(0, 10) : '';
  const emit = (v: string) => onChange({ target: { value: v } });
  const commit = (y: number, m: number, d: number, t = time) => {
    const ds = fmtDate(y, m, d);
    emit(withTime ? `${ds}T${pad(t.h)}:${pad(t.mi)}` : ds);
  };

  const first = new Date(view.y, view.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => new Date(view.y, view.m, 1 - offset + i));
  const shift = (dm: number) => {
    const d = new Date(view.y, view.m + dm, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };
  const todayStr = fmtDate(today.getFullYear(), today.getMonth(), today.getDate());
  const outOfRange = (s: string) => (minD && s < minD) || (maxD && s > maxD);
  const display = cur ? (withTime ? `${value.slice(0, 10)} ${pad(time.h)}:${pad(time.mi)}` : value.slice(0, 10)) : '';
  const showClear = clearable && !!value && !disabled;

  const setT = (patch: Partial<{ h: number; mi: number }>) => {
    const next = { ...time, ...patch };
    setTime(next);
    if (cur) commit(cur.y, cur.m, cur.d, next);
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <div className={`relative ${className.includes('w-') || className.includes('flex-') ? '' : 'w-full'} ${className}`}>
        <Popover.Trigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-label={ariaLabel}
            className={`flex h-[34px] w-full items-center gap-2 rounded-[5px] border bg-white pl-3 ${showClear ? 'pr-8' : 'pr-3'} text-left text-[13px] tabular-nums transition-[border-color,box-shadow] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F3F2EE] disabled:text-[#828B9B] ${
              invalid ? 'border-[#C13A3A]' : open ? 'border-[#2457B8] ring-2 ring-[#2457B8]/12' : 'border-[#D6D2C8] hover:border-[#B8B3A5] focus-visible:border-[#2457B8] focus-visible:ring-2 focus-visible:ring-[#2457B8]/12'
            }`}
          >
            <AppIcon name="calendar" size={16} className="shrink-0 text-[#828B9B]" />
            <span className={`min-w-0 flex-1 truncate ${display ? 'text-[#141F33]' : 'text-[#828B9B]'}`}>
              {display || placeholder || (withTime ? '选择日期与时间' : '选择日期')}
            </span>
          </button>
        </Popover.Trigger>
        {showClear ? (
          <button
            type="button"
            aria-label="清除"
            onClick={() => emit('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[4px] p-0.5 text-[#828B9B] transition-colors hover:bg-[#EBE8E1] hover:text-[#141F33] focus-visible:outline-2 focus-visible:outline-[#2457B8]"
          >
            <AppIcon name="close" size={14} />
          </button>
        ) : null}
      </div>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-[80] rounded-[8px] border border-[#E3E0D8] bg-white p-3 shadow-[0_12px_32px_-8px_rgba(16,24,40,0.18),0_2px_6px_rgba(16,24,40,0.06)] anim-pop focus:outline-none"
        >
          <div className="flex gap-3">
            <div className="w-[252px]">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center">
                  <NavBtn label="上一年" icon="chevronsLeft" onClick={() => shift(-12)} />
                  <NavBtn label="上个月" icon="chevronLeft" onClick={() => shift(-1)} />
                </div>
                <div className="text-[13px] font-semibold tabular-nums text-[#141F33]">
                  {view.y} 年 {view.m + 1} 月
                </div>
                <div className="flex items-center">
                  <NavBtn label="下个月" icon="chevronRight" onClick={() => shift(1)} />
                  <NavBtn label="下一年" icon="chevronsRight" onClick={() => shift(12)} />
                </div>
              </div>
              <div className="grid grid-cols-7 text-center text-[12px] text-[#828B9B]">
                {WEEK.map((w) => (
                  <div key={w} className="grid h-7 place-items-center">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-0.5" role="grid" aria-label={`${view.y} 年 ${view.m + 1} 月`}>
                {cells.map((c) => {
                  const s = fmtDate(c.getFullYear(), c.getMonth(), c.getDate());
                  const inMonth = c.getMonth() === view.m;
                  const sel = value.slice(0, 10) === s;
                  const dis = !!outOfRange(s);
                  const isToday = s === todayStr;
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={dis}
                      aria-pressed={sel}
                      aria-label={s}
                      onClick={() => {
                        commit(c.getFullYear(), c.getMonth(), c.getDate());
                        if (!withTime) setOpen(false);
                      }}
                      className={`mx-auto grid h-8 w-8 place-items-center rounded-[6px] text-[13px] tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-[#2457B8] ${
                        sel
                          ? 'bg-[#2457B8] font-semibold text-white'
                          : dis
                            ? 'cursor-not-allowed text-[#C7C2B6]'
                            : `hover:bg-[#EAF0FA] ${inMonth ? 'text-[#141F33]' : 'text-[#A9AFBB]'} ${isToday ? 'font-semibold text-[#2457B8] ring-1 ring-inset ring-[#2457B8]/40' : ''}`
                      }`}
                    >
                      {c.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>
            {withTime ? (
              <div className="flex gap-1 border-l border-[#EBE8E1] pl-3" aria-label="时间">
                <div ref={hourRef} className="h-[250px] w-[48px] overflow-y-auto pr-0.5" role="listbox" aria-label="小时">
                  {Array.from({ length: 24 }, (_, h) => (
                    <button
                      key={h}
                      type="button"
                      role="option"
                      aria-selected={time.h === h}
                      data-sel={time.h === h}
                      onClick={() => setT({ h })}
                      className={`grid h-7 w-full place-items-center rounded-[5px] text-[13px] tabular-nums transition-colors ${time.h === h ? 'bg-[#EAF0FA] font-semibold text-[#2457B8]' : 'text-[#141F33] hover:bg-[#F3F2EE]'}`}
                    >
                      {pad(h)}
                    </button>
                  ))}
                </div>
                <div className="h-[250px] w-[48px] overflow-y-auto pr-0.5" role="listbox" aria-label="分钟">
                  {Array.from({ length: 12 }, (_, i) => i * 5).map((mi) => (
                    <button
                      key={mi}
                      type="button"
                      role="option"
                      aria-selected={time.mi === mi}
                      onClick={() => setT({ mi })}
                      className={`grid h-7 w-full place-items-center rounded-[5px] text-[13px] tabular-nums transition-colors ${time.mi === mi ? 'bg-[#EAF0FA] font-semibold text-[#2457B8]' : 'text-[#141F33] hover:bg-[#F3F2EE]'}`}
                    >
                      {pad(mi)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-[#EBE8E1] pt-2">
            <button
              type="button"
              disabled={!!outOfRange(todayStr)}
              onClick={() => {
                const t = new Date();
                const tm = withTime ? { h: t.getHours(), mi: Math.floor(t.getMinutes() / 5) * 5 } : time;
                setTime(tm);
                commit(t.getFullYear(), t.getMonth(), t.getDate(), tm);
                if (!withTime) setOpen(false);
              }}
              className="rounded-[5px] px-2 py-1 text-[12.5px] font-medium text-[#2457B8] transition-colors hover:bg-[#EAF0FA] disabled:cursor-not-allowed disabled:text-[#C7C2B6] disabled:hover:bg-transparent"
            >
              {withTime ? '此刻' : '今天'}
            </button>
            {withTime ? (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-[5px] bg-[#2457B8] px-3 py-1 text-[12.5px] font-medium text-white transition-colors hover:bg-[#1B4698]"
              >
                确定
              </button>
            ) : clearable && value ? (
              <button
                type="button"
                onClick={() => {
                  emit('');
                  setOpen(false);
                }}
                className="rounded-[5px] px-2 py-1 text-[12.5px] text-[#5A6578] transition-colors hover:bg-[#F3F2EE]"
              >
                清除
              </button>
            ) : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

export const DateInput: React.FC<BasePickerProps> = (props) => <Picker {...props} />;
export const DateTimeInput: React.FC<BasePickerProps> = (props) => <Picker {...props} withTime />;
