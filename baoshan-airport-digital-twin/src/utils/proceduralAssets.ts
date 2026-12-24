import type { RiskLevel, TargetCategory } from '../types/airport';

/** Generates a crisp procedural asphalt texture for Runway 01/19 with markings, numbers, and touchdown bars */
export function createRunwayTextureCanvas(): HTMLCanvasElement {
  const width = 256;
  const height = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Base dark asphalt with subtle longitudinal wear
  ctx.fillStyle = '#1e242c';
  ctx.fillRect(0, 0, width, height);

  const wearGrad = ctx.createLinearGradient(0, 0, width, 0);
  wearGrad.addColorStop(0, 'rgba(10,14,20,0.45)');
  wearGrad.addColorStop(0.22, 'rgba(46,56,68,0.12)');
  wearGrad.addColorStop(0.5, 'rgba(20,25,31,0.38)');
  wearGrad.addColorStop(0.78, 'rgba(46,56,68,0.12)');
  wearGrad.addColorStop(1, 'rgba(10,14,20,0.45)');
  ctx.fillStyle = wearGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle asphalt grain
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % width;
    const y = (i * 197) % height;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Rubber touchdown streaks at both ends
  ctx.fillStyle = 'rgba(8, 10, 14, 0.52)';
  ctx.fillRect(width * 0.28, height * 0.08, width * 0.44, height * 0.14);
  ctx.fillRect(width * 0.28, height * 0.78, width * 0.44, height * 0.14);

  // White edge lines
  ctx.fillStyle = '#dce6f2';
  ctx.fillRect(10, 0, 5, height);
  ctx.fillRect(width - 15, 0, 5, height);

  // Threshold piano keys (North = RWY 19, South = RWY 01)
  const keyWidth = 12;
  const keyGap = 11;
  const keyCount = 8;
  const totalW = keyCount * keyWidth + (keyCount - 1) * keyGap;
  const startX = (width - totalW) / 2;

  ctx.fillStyle = '#e5eef8';
  for (let i = 0; i < keyCount; i++) {
    const x = startX + i * (keyWidth + keyGap);
    ctx.fillRect(x, 22, keyWidth, 82);
    ctx.fillRect(x, height - 104, keyWidth, 82);
  }

  // Aiming point blocks
  ctx.fillRect(46, 260, 34, 96);
  ctx.fillRect(width - 80, 260, 34, 96);
  ctx.fillRect(46, height - 356, 34, 96);
  ctx.fillRect(width - 80, height - 356, 34, 96);

  // Touchdown zone bars
  for (const offset of [410, 520]) {
    ctx.fillRect(58, offset, 14, 52);
    ctx.fillRect(78, offset, 14, 52);
    ctx.fillRect(width - 92, offset, 14, 52);
    ctx.fillRect(width - 72, offset, 14, 52);

    ctx.fillRect(58, height - offset - 52, 14, 52);
    ctx.fillRect(78, height - offset - 52, 14, 52);
    ctx.fillRect(width - 92, height - offset - 52, 14, 52);
    ctx.fillRect(width - 72, height - offset - 52, 14, 52);
  }

  // Dashed centerline
  ctx.fillStyle = '#e6eef8';
  for (let y = 240; y < height - 240; y += 92) {
    ctx.fillRect(width / 2 - 3.5, y, 7, 50);
  }

  // Runway numbers: "19" at north (top), "01" at south (bottom)
  ctx.fillStyle = '#ebf3fc';
  ctx.font = 'bold 64px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.save();
  ctx.translate(width / 2, 178);
  ctx.rotate(Math.PI);
  ctx.fillText('19', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(width / 2, height - 178);
  ctx.fillText('01', 0, 0);
  ctx.restore();

  return canvas;
}

/** Generates a crisp concrete apron expansion-joint grid texture with subtle surface wear */
export function createApronTextureCanvas(): HTMLCanvasElement {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d3744';
  ctx.fillRect(0, 0, w, h);

  // Subtle concrete panel tone variance
  const step = 64;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const shade = ((x * 13 + y * 29) % 16) - 8;
      ctx.fillStyle = `rgb(${45 + shade}, ${55 + shade}, ${68 + shade})`;
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }

  // Expansion joint grid lines
  ctx.strokeStyle = 'rgba(15, 22, 32, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= w; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }

  return canvas;
}

/** Procedural offline dark deep-space Earth fallback texture (equirectangular) */
export function createOfflineEarthDataUrl(): string {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const ocean = ctx.createLinearGradient(0, 0, 0, h);
  ocean.addColorStop(0, '#091526');
  ocean.addColorStop(0.5, '#071221');
  ocean.addColorStop(1, '#050c17');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, w, h);

  // Graticule lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let lon = 0; lon <= w; lon += w / 24) {
    ctx.beginPath();
    ctx.moveTo(lon, 0);
    ctx.lineTo(lon, h);
    ctx.stroke();
  }
  for (let lat = 0; lat <= h; lat += h / 12) {
    ctx.beginPath();
    ctx.moveTo(0, lat);
    ctx.lineTo(w, lat);
    ctx.stroke();
  }

  // Highlight Baoshan region marker
  const bx = ((99.16833 + 180) / 360) * w;
  const by = ((90 - 25.05333) / 180) * h;
  const glow = ctx.createRadialGradient(bx, by, 2, bx, by, 28);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.85)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(bx, by, 28, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toDataURL('image/png');
}

/** Procedural brushed titanium roof texture for T1 Terminal */
export function createTitaniumRoofDataUrl(): string {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#c7d5e4');
  grad.addColorStop(0.5, '#9cb1c8');
  grad.addColorStop(1, '#d8e3ef');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(30, 50, 72, 0.28)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  return canvas.toDataURL('image/png');
}

const iconCache = new Map<string, string>();

/** Generates crisp inline SVG data URLs for Cesium billboards */
export function getTargetIconDataUrl(
  category: TargetCategory,
  risk: RiskLevel,
  selected = false
): string {
  const key = `${category}-${risk}-${selected ? 'sel' : 'norm'}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const ringColor =
    risk === 'high' ? '#ef4444' : risk === 'medium' ? '#f59e0b' : category === 'aircraft' ? '#38bdf8' : category === 'vehicle' ? '#34d399' : category === 'personnel' ? '#818cf8' : '#94a3b8';

  const bgFill =
    risk === 'high'
      ? 'rgba(69,10,10,0.88)'
      : risk === 'medium'
      ? 'rgba(69,26,3,0.88)'
      : 'rgba(8,20,38,0.86)';

  let glyph = '';
  switch (category) {
    case 'aircraft':
      // Nose points UP (0 deg) so Cesium rotation matches heading!
      glyph = `<path d="M24 8 L27 19 L39 27 L39 30 L27 26 L26 35 L31 39 L31 41 L24 39 L17 41 L17 39 L22 35 L21 26 L9 30 L9 27 L21 19 Z" fill="#e0f2fe" stroke="${ringColor}" stroke-width="1.2"/>`;
      break;
    case 'bird':
      glyph = `<path d="M12 22 Q18 14 24 22 Q30 14 36 22 Q30 20 24 26 Q18 20 12 22 Z" fill="${risk === 'high' ? '#fca5a5' : risk === 'medium' ? '#fcd34d' : '#fecaca'}" stroke="${ringColor}" stroke-width="1.2"/>
               <path d="M17 30 Q21 25 24 30 Q27 25 31 30 Q27 29 24 33 Q21 29 17 30 Z" fill="${ringColor}"/>`;
      break;
    case 'uav':
      glyph = `<g stroke="${ringColor}" stroke-width="2" fill="none">
                 <line x1="16" y1="16" x2="32" y2="32"/>
                 <line x1="32" y1="16" x2="16" y2="32"/>
                 <circle cx="15" cy="15" r="4.5" fill="rgba(245,158,11,0.2)"/>
                 <circle cx="33" cy="15" r="4.5" fill="rgba(245,158,11,0.2)"/>
                 <circle cx="15" cy="33" r="4.5" fill="rgba(245,158,11,0.2)"/>
                 <circle cx="33" cy="33" r="4.5" fill="rgba(245,158,11,0.2)"/>
               </g>
               <rect x="20" y="20" width="8" height="8" rx="2" fill="#fde68a"/>`;
      break;
    case 'vehicle':
      glyph = `<rect x="14" y="18" width="20" height="12" rx="3" fill="${ringColor}"/>
               <rect x="18" y="20" width="8" height="5" rx="1" fill="#052e16"/>
               <circle cx="18" cy="31" r="2.6" fill="#e2e8f0"/>
               <circle cx="30" cy="31" r="2.6" fill="#e2e8f0"/>`;
      break;
    case 'personnel':
      glyph = `<circle cx="24" cy="17" r="4.8" fill="#e0e7ff"/>
               <path d="M16 33 C16 26 32 26 32 33 Z" fill="${ringColor}"/>`;
      break;
    default:
      glyph = `<polygon points="24,13 34,24 24,35 14,24" fill="${ringColor}" fill-opacity="0.85" stroke="#e2e8f0" stroke-width="1.4"/>`;
      break;
  }

  const size = 48;
  const svg =
    category === 'aircraft'
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">
           ${selected ? `<circle cx="24" cy="24" r="22" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-dasharray="4 3"/>` : ''}
           ${glyph}
         </svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">
           ${selected ? `<circle cx="24" cy="24" r="22" fill="none" stroke="#e0f2fe" stroke-width="2.2" stroke-dasharray="4 3"/>` : ''}
           <circle cx="24" cy="24" r="17" fill="${bgFill}" stroke="${ringColor}" stroke-width="${selected ? '2.4' : '1.6'}"/>
           ${glyph}
         </svg>`;

  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  iconCache.set(key, url);
  return url;
}

export function getSensorIconDataUrl(type: 'radar' | 'eo_ir' | 'adsb' | 'acoustic' | 'perimeter' | 'weather', status: string): string {
  const key = `sensor-${type}-${status}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const color = status === 'online' ? '#38bdf8' : status === 'degraded' ? '#f59e0b' : '#94a3b8';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
    <circle cx="24" cy="24" r="18" fill="rgba(7,16,30,0.88)" stroke="${color}" stroke-width="1.8"/>
    <path d="M16 32 L24 14 L32 32 M19 26 H29" fill="none" stroke="#e0f2fe" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M16 14 A11 11 0 0 1 32 14" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="24" cy="14" r="2.6" fill="${color}"/>
  </svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  iconCache.set(key, url);
  return url;
}
