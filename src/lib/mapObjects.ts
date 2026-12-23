import { useMemo } from 'react';
import type { AppData, RiskLevel } from '../data/types';
import type { MapObject } from '../ds/AirportMap';
import { isClosed } from '../data/alertRules';

const ORDER: RiskLevel[] = ['高', '中', '低'];

/** 将台账中的工牌 / 终端 / 空中目标映射为示意图对象；tick 用于演示态的微动 */
export function useMapObjects(data: AppData, tick = 0) {
  return useMemo(() => {
    const open = data.alerts.filter((a) => !isClosed(a.status));
    const riskOf = (name: string): RiskLevel | null => {
      const m = open.filter((a) => a.target === name);
      return m.length ? ORDER.find((r) => m.some((a) => a.risk === r)) ?? null : null;
    };
    const wob = (i: number, amp: number, k = 1) => Math.sin(tick * 0.55 * k + i * 1.7) * amp;
    const objects: MapObject[] = [];
    data.badges.forEach((b, i) => {
      if (!b.pos || b.online === '离线' && b.battery === 0) return;
      const p = data.people.find((x) => x.id === b.holderId);
      objects.push({ id: `b:${b.id}`, kind: 'person', label: p?.name ?? b.code, x: b.pos.x + wob(i, 7), y: b.pos.y + wob(i, 3, 1.3), risk: p ? riskOf(p.name) : null });
    });
    data.terminals.forEach((t, i) => {
      if (!t.pos) return;
      const v = data.vehicles.find((x) => x.id === t.vehicleId);
      objects.push({ id: `t:${t.id}`, kind: 'vehicle', label: v?.plate ?? t.code, x: t.pos.x + wob(i + 4, 26, 0.8), y: t.pos.y + wob(i, 2), risk: v ? riskOf(v.plate) : null });
    });
    open.forEach((a, i) => {
      if (a.category === '人员入侵' || a.category === '车辆入侵') return;
      const z = data.zones.find((x) => x.id === a.zoneId)!;
      const hx = (a.no.charCodeAt(a.no.length - 1) * 37 + i * 53) % 100;
      const kind: MapObject['kind'] = a.category === '无人机入侵' ? 'drone' : a.category === '鸟类活动' ? 'bird' : a.domain === 'airspace' ? 'unknown' : 'fod';
      const air = a.domain === 'airspace';
      objects.push({
        id: `a:${a.id}`, kind, label: a.target,
        x: z.rect.x + 30 + (hx / 100) * (z.rect.w - 60) + (air ? wob(i, 14) : 0),
        y: z.rect.y + (air ? -26 : z.rect.h / 2) + (air ? wob(i, 8, 1.4) : 0), risk: a.risk,
      });
    });
    const zoneRisk: Record<string, RiskLevel> = {};
    open.forEach((a) => { const cur = zoneRisk[a.zoneId]; if (!cur || ORDER.indexOf(a.risk) < ORDER.indexOf(cur)) zoneRisk[a.zoneId] = a.risk; });
    return { objects, zoneRisk };
  }, [data, tick]);
}
