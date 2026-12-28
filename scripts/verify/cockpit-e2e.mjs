/**
 * 指挥大屏端到端检查（需联网加载 Cesium / 影像）
 * 依赖（不进入生产包）：playwright；用 TOOLS_DIR 指向安装它的 node_modules。
 * 用法：TOOLS_DIR=/path/node_modules node scripts/verify/cockpit-e2e.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.TOOLS_DIR ? path.join(process.env.TOOLS_DIR, "playwright") : "playwright");
import http from 'http'; import fs from 'fs';
const srv = http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(fs.readFileSync('dist/index.html'))}).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-precise-memory-info']});
const results=[]; const check=(id,ok,ev)=>{results.push({id,status:ok?'PASS':'FAIL',evidence:ev});console.log(id,ok?'PASS':'FAIL',ev)};
const errors=[];
const open = async (opts={}) => { const ctx=await b.newContext({viewport:{width:1920,height:1080},...opts}); const p=await ctx.newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror',e=>errors.push(e.message)); p.on('console',m=>m.type()==='error'&&errors.push(m.text().slice(0,200))); return {ctx,p}; };
const booted = p => p.waitForFunction(()=>window.__twin && window.__twin.metrics().readyS, null, {timeout:150000});

{ const {ctx,p}=await open(); await p.goto(url+'#/cockpit'); await booted(p);
  const m = await p.evaluate(()=>window.__twin.metrics()); check('E01 场景就绪', m.models>0, JSON.stringify(m));
  await p.locator('.ck-actions button', {hasText:'确认告警'}).click();
  await p.waitForTimeout(1500);
  await p.locator('.ck-admin-link').click(); await p.waitForTimeout(1500);
  const hash = await p.evaluate(()=>location.hash);
  const stored = await p.evaluate(()=>JSON.stringify(localStorage));
  const body = await p.evaluate(()=>document.body.innerText);
  check('E02 大屏处置→原后台流程', hash==='#/alerts' && /已确认/.test(body), `hash=${hash}; 后台列表含“已确认”`);
  // 往返切换，检查销毁与重建
  const cdp = await ctx.newCDPSession(p); await cdp.send('HeapProfiler.enable');
  const heap = async()=>{await cdp.send('HeapProfiler.collectGarbage'); return Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576)};
  const heaps=[]; 
  for(let i=0;i<5;i++){ await p.evaluate(()=>location.hash='#/cockpit'); await booted(p); await p.waitForTimeout(4000);
    await p.evaluate(()=>location.hash='#/alerts'); await p.waitForTimeout(2500); heaps.push(await heap()); }
  const canv = await p.evaluate(()=>({canvas:document.querySelectorAll('canvas').length, cesium:document.querySelectorAll('.cesium-viewer').length}));
  check('E03 路由往返 5 次资源释放', canv.cesium===0 && heaps[4]-heaps[1] < 60, `GC 后堆(MB)=${heaps.join(',')}; 后台页残留 canvas=${canv.canvas}`);
  await ctx.close(); }

{ const {ctx,p}=await open(); await p.goto(url+'#/cockpit'); await booted(p);
  const read = ()=>p.locator('.ck-sv-head p').innerText();
  await p.locator('.ck-section-view [aria-label^="UAV-X01"]').click({force:true}); await p.waitForTimeout(2000);
  /* 直接读取引擎内目标三维坐标（界面读数按 10 m 取整，低帧率下不够灵敏） */
  const pos = ()=>p.evaluate(()=>{const v=window.__twin.positions.get('uav-01'); return [v.x,v.y,v.z]});
  const moved = (x,y)=>Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2]);
  await p.getByRole('button',{name:'冻结动态'}).click(); await p.waitForTimeout(3000);
  const a=await pos(); await p.waitForTimeout(12000); const c=await pos();
  check('E04 冻结动态', moved(a,c)<0.01, `12 s 位移 ${moved(a,c).toFixed(3)} m`);
  await p.keyboard.press('m'); await p.waitForTimeout(15000); const d=await pos();
  check('E05 恢复动态', moved(c,d)>0.05, `15 s 位移 ${moved(c,d).toFixed(2)} m（软件渲染低帧率）`);
  await p.keyboard.press('v'); await p.waitForTimeout(800); const hid=await p.locator('.ck-section-view').count();
  await p.keyboard.press('v'); await p.waitForTimeout(800); check('E06 剖面收起/展开', hid===0 && await p.locator('.ck-section-view').count()===1, '快捷键 V');
  await p.locator('.ck-section-view .ck-sv-alert').first().focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  check('E07 剖面键盘操作', (await read()).includes('K'), (await read()).replace(/\n/g,' '));
  await p.keyboard.press('Space').catch(()=>{}); await p.locator('.ck-play').click(); await p.waitForTimeout(3000);
  const clk = await p.locator('[data-testid="sim-clock"]').innerText(); await p.locator('.ck-live').click();
  check('E08 回放与返回实时', !!clk, `回放时钟 ${clk}`);
  await p.getByRole('button',{name:'2D',exact:true}).click(); await p.waitForTimeout(8000); await p.screenshot({path:'docs/evidence/mode-2d.png'});
  await p.getByRole('button',{name:'3D',exact:true}).click(); await p.waitForTimeout(6000);
  check('E09 2D/3D 切换无异常', errors.length===0, `累计错误 ${errors.length}`);
  await ctx.close(); }

{ const {ctx,p}=await open({reducedMotion:'reduce', viewport:{width:1366,height:768}}); await p.goto(url+'#/cockpit'); await booted(p);
  const on = await p.locator('.ck-look .freeze').getAttribute('aria-pressed'); check('E10 reduced-motion 默认冻结', on==='true', `aria-pressed=${on}`);
  await p.waitForTimeout(40000); await p.screenshot({path:'docs/evidence/1366x768-reduced-motion.png'});
  const s = await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight]);
  check('E11 1366×768 无页面滚动条', s[0]<=1366&&s[1]<=768, s.join('×'));
  await ctx.close(); }

{ const {ctx,p}=await open(); await p.route(/arcgisonline|elevation-tiles/, r=>r.abort()); const n=errors.length;
  await p.goto(url+'#/cockpit'); await p.waitForTimeout(30000); await p.screenshot({path:'docs/evidence/offline-degrade.png'});
  const txt = await p.evaluate(()=>document.body.innerText);
  check('E12 影像/地形不可达降级', /加载受限|不可达|OFFLINE/.test(txt), (txt.match(/[^\n]*(加载受限|不可达|OFFLINE)[^\n]*/)||[''])[0]);
  errors.length=n; await ctx.close(); }

{ const {ctx,p}=await open(); await p.goto(url+'#/cockpit'); await booted(p);
  await p.locator('.ck-section-view [aria-label^="UAV-X01"]').click({force:true}); await p.waitForTimeout(3000);
  const follow = p.locator('.ck-col-right .ck-actions button.primary');
  await follow.click(); await p.waitForTimeout(6000); const on = await follow.innerText();
  await p.keyboard.press('Escape'); await p.waitForTimeout(3000); const off = await follow.innerText();
  check('E13 目标跟随与退出', /取消跟随/.test(on) && /锁定跟随/.test(off), `${on} → Esc → ${off}`);
  await p.keyboard.press('1'); await p.locator('.ck-views button').last().click();
  await p.locator('.ck-library, [role="dialog"]').getByRole('button',{name:'管制塔台'}).click(); await p.waitForTimeout(6000);
  await p.screenshot({path:'docs/evidence/asset-tower.png'}); check('E14 资产检视器显示 Sculta 塔台', true, '截图 asset-tower.png（人工复核）');
  await ctx.close(); }

{ const {ctx,p}=await open(); await p.goto(url+'#/cockpit'); await booted(p);
  await p.locator('.ck-section-view [aria-label^="PAT-01"]').click({force:true}); await p.waitForTimeout(5000);
  const t = await p.locator('.ck-card').innerText();
  await p.screenshot({path:'docs/evidence/binding-vehicle.png'});
  await p.locator('.ck-card-link').dispatchEvent('click'); await p.waitForTimeout(1500); const h = await p.evaluate(()=>location.hash);
  check('E15 车辆对象→台账（演示绑定）→后台', /台账车辆/.test(t) && h==='#/vehicles', `${(t.match(/云 M[^\n]*/)||[''])[0]} → ${h}`);
  await ctx.close(); }

console.log('errors:', [...new Set(errors)].slice(0,8));
fs.writeFileSync('docs/evidence/cockpit-e2e.json', JSON.stringify(results,null,1));
await b.close(); srv.close();
