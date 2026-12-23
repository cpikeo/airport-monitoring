export const NOW = '2026-12-18 14:30:00';

export function cn(...a: (string | false | null | undefined)[]) {
  return a.filter(Boolean).join(' ');
}

function parse(s: string) {
  const [d, t = '00:00:00'] = s.replace('T', ' ').split(' ');
  const [y, mo, da] = d.split('-').map(Number);
  const [h, mi, se = 0] = t.split(':').map(Number);
  return new Date(Date.UTC(y, mo - 1, da, h, mi, se));
}
const p2 = (n: number) => String(n).padStart(2, '0');
function fmt(d: Date) {
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
}
export function addMin(s: string, m: number) {
  return fmt(new Date(parse(s).getTime() + m * 60000));
}
export function diffMin(a: string, b: string) {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / 60000);
}
export function agoText(s: string, now = NOW) {
  const m = diffMin(s, now);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m} 分钟前`;
  if (m < 1440) return `${Math.floor(m / 60)} 小时前`;
  return `${Math.floor(m / 1440)} 天前`;
}
export function nowStamp(base = NOW, offsetSec = 0) {
  return fmt(new Date(parse(base).getTime() + offsetSec * 1000));
}
export function hhmm(s: string) {
  return s.slice(11, 16);
}
export function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}
