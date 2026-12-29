/**
 * 资产检视：直接渲染资产库网格（含节点动画），展示尺寸、面数、可信度与建模依据。
 * 仅在打开时占用一个轻量 WebGL 上下文。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Boxes, X } from "lucide-react";
import { ASSET_VERSION, CATALOG, assetDef, assetNode, type AssetClass } from "../assets3d/catalog";
import { assetStats, quat, type Node, type Q } from "../assets3d/kit";
import { MATERIALS, type MatKey } from "../assets3d/materials";

const TEXTURED: Partial<Record<MatKey, [number, number, number]>> = {
  fuselage: [0.72, 0.75, 0.78], curtain: [0.04, 0.12, 0.18], facade: [0.34, 0.33, 0.31], sign: [0.08, 0.15, 0.22],
};

type M4 = number[];
const mul = (a: M4, b: M4) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o as M4;
};
const trs = (t: number[], q: Q = [0, 0, 0, 1]): M4 => {
  const [x, y, z, w] = q;
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    t[0], t[1], t[2], 1,
  ];
};

const VS = `attribute vec3 p;attribute vec3 n;attribute float ao;uniform mat4 m;uniform mat4 vp;varying vec3 vn;varying float va;
void main(){vn=mat3(m)*n;va=ao;gl_Position=vp*m*vec4(p,1.0);}`;
/* 近似 PBR 的检视光照：半球环境光 + 主光 / 轮廓光 + 按金属度与粗糙度的高光和天空反射 */
const FS = `precision mediump float;varying vec3 vn;varying float va;uniform vec4 c;uniform vec3 e;uniform vec3 eye;uniform vec2 mr;
void main(){vec3 n=normalize(vn);if(!gl_FrontFacing)n=-n;
vec3 v=normalize(eye);vec3 l=normalize(vec3(.55,.75,.4));
float key=max(dot(n,l),0.);float rim=max(dot(n,normalize(vec3(-.7,.25,-.6))),0.);
vec3 f0=mix(vec3(.04),c.rgb,mr.x);
float gloss=1.-mr.y;float power=8.+220.*gloss*gloss;
float spec=pow(max(dot(n,normalize(l+v)),0.),power)*(.15+1.6*gloss*gloss)*step(0.,key);
vec3 r=reflect(-v,n);vec3 sky=mix(vec3(.05,.06,.08),vec3(.55,.68,.82),smoothstep(-.25,.7,r.y));
float fres=pow(1.-max(dot(n,v),0.),5.);
vec3 amb=mix(vec3(.14,.13,.12),vec3(.36,.43,.53),n.y*.5+.5);
vec3 col=c.rgb*(1.-mr.x*.65)*va*(amb+key*vec3(1.08,.98,.86))
 +f0*spec*vec3(1.,.95,.88)*4.+sky*(f0+(1.-f0)*fres*.6)*gloss*va+rim*vec3(.06,.12,.17)+e*.8;
col=col/(1.+col*.18);
gl_FragColor=vec4(pow(col,vec3(1./2.2)),max(c.a,c.a+spec));}`;

export function AssetView({ assetId, spin = true }: { assetId: string; spin?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl", { antialias: true, alpha: true });
    if (!gl) return;
    const prog = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const root = assetNode(assetId);
    const stats = assetStats(root);
    type Draw = { chain: Node[]; mat: MatKey; buf: WebGLBuffer; idx: WebGLBuffer; count: number; type: number };
    const draws: Draw[] = [];
    const uint = gl.getExtension("OES_element_index_uint");
    const walk = (n: Node, chain: Node[]) => {
      const next = [...chain, n];
      for (const [mat, g] of n.geos) {
        if (!g.idx.length) continue;
        const data = new Float32Array(g.count * 7);
        for (let i = 0; i < g.count; i++)
          data.set([g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2], g.nrm[i * 3], g.nrm[i * 3 + 1], g.nrm[i * 3 + 2], g.col[i * 4] / 255], i * 7);
        const buf = gl.createBuffer()!, idx = gl.createBuffer()!;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.count > 65535 && uint ? new Uint32Array(g.idx) : new Uint16Array(g.idx), gl.STATIC_DRAW);
        /* 实例化资产只呈现单个原型 */
        draws.push({ chain: next, mat, buf, idx, count: g.idx.length, type: g.count > 65535 && uint ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT });
      }
      n.children.forEach((c) => walk(c, next));
    };
    walk(root, []);
    const loc = (k: string) => gl.getUniformLocation(prog, k);
    const attrs = ["p", "n", "ao"].map((k) => gl.getAttribLocation(prog, k));
    attrs.forEach((a) => gl.enableVertexAttribArray(a));

    const instancedOnly = stats.size.every((v) => v === 0);
    const center = instancedOnly ? [0, 4, 0] : [0, 1, 2].map((k) => (stats.min[k] + stats.max[k]) / 2);
    const radius = instancedOnly ? 6 : Math.hypot(...stats.size) / 2 || 1;
    let yaw = 0.7, pitch = 0.42, drag: [number, number] | null = null, raf = 0;
    const down = (e: PointerEvent) => {
      drag = [e.clientX, e.clientY];
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      yaw -= (e.clientX - drag[0]) * 0.01;
      pitch = Math.max(-0.2, Math.min(1.45, pitch + (e.clientY - drag[1]) * 0.008));
      drag = [e.clientX, e.clientY];
    };
    const up = () => (drag = null);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = performance.now();

    const frame = (ts: number) => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
      if (spin && !drag && !still) yaw += (ts - last) * 0.00022;
      last = ts;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const fov = 0.5, aspect = w / h || 1;
      const dist = (radius / Math.sin(fov / 2)) * (aspect < 1 ? 1 / aspect : 1) * 0.74;
      const f = 1 / Math.tan(fov / 2), near = dist / 50, far = dist * 4;
      const proj: M4 = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
      const view = mul(trs([0, 0, -dist]), mul(trs([0, 0, 0], quat([1, 0, 0], pitch)), mul(trs([0, 0, 0], quat([0, 1, 0], yaw)), trs(center.map((v) => -v)))));
      gl.uniformMatrix4fv(loc("vp"), false, mul(proj, view));
      gl.uniform3f(loc("eye"), -Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      const t = ts / 1000;
      const ordered = [...draws].sort((a, b) => Number(MATERIALS[a.mat].color[3] < 1) - Number(MATERIALS[b.mat].color[3] < 1));
      for (const d of ordered) {
        let model = trs([0, 0, 0]);
        for (const n of d.chain) {
          const a = n.anim;
          const phase = a ? (t / a.period) * Math.PI * 2 : 0;
          const q = a ? quat(a.axis, a.spin ? phase : (a.offset ?? 0) + (a.amp ?? 0) * Math.sin(phase + (a.phase ?? 0))) : undefined;
          model = mul(model, trs(n.t, q));
        }
        const m = MATERIALS[d.mat];
        const rgb = TEXTURED[d.mat] ?? m.color;
        gl.uniform4f(loc("c"), rgb[0], rgb[1], rgb[2], m.color[3]);
        gl.uniform2f(loc("mr"), m.metal, m.rough);
        const em = m.emissive && !m.emissiveMap ? m.emissive : [0, 0, 0];
        gl.uniform3f(loc("e"), em[0], em[1], em[2]);
        gl.bindBuffer(gl.ARRAY_BUFFER, d.buf);
        gl.vertexAttribPointer(attrs[0], 3, gl.FLOAT, false, 28, 0);
        gl.vertexAttribPointer(attrs[1], 3, gl.FLOAT, false, 28, 12);
        gl.vertexAttribPointer(attrs[2], 1, gl.FLOAT, false, 28, 24);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, d.idx);
        gl.uniformMatrix4fv(loc("m"), false, model);
        gl.drawElements(gl.TRIANGLES, d.count, d.type, 0);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      draws.forEach((d) => {
        gl.deleteBuffer(d.buf);
        gl.deleteBuffer(d.idx);
      });
      gl.deleteProgram(prog);
    };
  }, [assetId, spin]);
  return <canvas ref={ref} className="ck-asset-canvas" aria-label={`${assetDef(assetId).name} 三维模型`} />;
}

function facts(assetId: string) {
  const s = assetStats(assetNode(assetId));
  const d = assetDef(assetId);
  const lod1 = d.lod1 ? assetStats(assetNode(assetId, 1)).tris : null;
  const [x, y, z] = s.size;
  const fmt = (v: number) => (v >= 100 ? Math.round(v) : v.toFixed(v >= 10 ? 0 : 1));
  return { d, tris: s.tris, lod1, size: x ? `${fmt(z)} × ${fmt(x)} × ${fmt(y)} m` : "实例原型" };
}

export function AssetCard({ assetId, title, lines, link, onClose, onLibrary }: { assetId: string; title: string; lines: [string, string][]; link?: { href: string; label: string }; onClose: () => void; onLibrary: () => void }) {
  const f = useMemo(() => facts(assetId), [assetId]);
  return (
    <section className="ck-card" aria-label="目标三维详情">
      <header>
        <div>
          <b>{title}</b>
          <small>{f.d.name} · {f.d.trust}</small>
        </div>
        <button type="button" onClick={onLibrary} title="打开资产库" aria-label="打开资产库">
          <Boxes size={15} strokeWidth={1.5} />
        </button>
        <button type="button" onClick={onClose} title="关闭" aria-label="关闭三维详情">
          <X size={15} strokeWidth={1.5} />
        </button>
      </header>
      <AssetView assetId={assetId} />
      <dl>
        {[...lines, ["长 × 宽 × 高", f.size], ["三角面", `${f.tris.toLocaleString()}${f.lod1 ? ` · LOD1 ${f.lod1.toLocaleString()}` : ""}`]].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {link && (
        <a className="ck-link ck-admin-link ck-card-link" href={link.href}>
          进入后台{link.label}
          <small>原有页面 →</small>
        </a>
      )}
    </section>
  );
}

const GROUPS: [AssetClass, string][] = [["Hero", "核心资产"], ["Secondary", "设备与目标"], ["Environment", "环境资产"]];

export function AssetLibrary({ initial, onClose }: { initial: string; onClose: () => void }) {
  const [id, setId] = useState(initial);
  const f = useMemo(() => facts(id), [id]);
  return (
    <div className="ck-library" role="dialog" aria-label="三维资产库" aria-modal="true">
      <div className="ck-library-box">
        <nav>
          {GROUPS.map(([cls, label]) => (
            <div key={cls}>
              <h4>{label}<em>{cls}</em></h4>
              {CATALOG.filter((a) => a.cls === cls).map((a) => (
                <button type="button" key={a.id} className={a.id === id ? "is-on" : ""} onClick={() => setId(a.id)}>
                  {a.name}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="ck-library-stage">
          <AssetView key={id} assetId={id} />
          <button type="button" className="ck-library-close" onClick={onClose} aria-label="关闭资产库">
            <X size={18} strokeWidth={1.5} />
          </button>
          <footer>
            <div>
              <h3>{f.d.name}</h3>
              <code>{f.d.id} · v{ASSET_VERSION}</code>
              <p>{f.d.basis}</p>
            </div>
            <dl>
              <div><dt>模型可信度</dt><dd><em className="ck-trust PROVISIONAL">{f.d.trust}</em></dd></div>
              <div><dt>长 × 宽 × 高</dt><dd>{f.size}</dd></div>
              <div><dt>LOD0 三角面</dt><dd>{f.tris.toLocaleString()}</dd></div>
              <div><dt>LOD1 三角面</dt><dd>{f.lod1?.toLocaleString() ?? "—"}</dd></div>
            </dl>
          </footer>
        </div>
      </div>
    </div>
  );
}
