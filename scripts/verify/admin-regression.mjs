/**
 * 后台回归：修改前后逐页面像素与 DOM 比对（固定时钟）。BASELINE_HTML = 修改前构建的 dist/index.html
 * 依赖（不进入生产包）：playwright；用 TOOLS_DIR 指向安装它的 node_modules。
 * 用法：TOOLS_DIR=/path/node_modules BASELINE_HTML=/path/base.html node scripts/verify/admin-regression.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.TOOLS_DIR ? path.join(process.env.TOOLS_DIR, "playwright") : "playwright");
import http from 'http'; import fs from 'fs'; import crypto from 'crypto';
const serve = f => http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(fs.readFileSync(f))}).listen(0);
const A = serve(process.env.BASELINE_HTML), B = serve('dist/index.html');
const routes = ['/','/runway','/patrol','/alerts','/personnel','/badges','/vehicles','/terminals','/auth-plans','/users','/departments','/roles','/permissions','/logs'];
const b = await chromium.launch();
const out = [];
for (const [w,h] of [[1920,1080],[1366,768]]) for (const route of routes) {
  const res = [];
  for (const s of [A,B]) {
    const ctx = await b.newContext({viewport:{width:w,height:h}, reducedMotion:'reduce'});
    const p = await ctx.newPage(); const errs=[];
    p.on('console',m=>m.type()==='error'&&errs.push(m.text())); p.on('pageerror',e=>errs.push(e.message));
    await p.clock.setFixedTime(new Date('2026-12-23T16:26:00'));
    // 外部字体在两侧一致屏蔽，避免加载时序造成的假差异
    await p.route(/fonts\.(googleapis|gstatic)/, r=>r.abort());
    await p.goto(`http://localhost:${s.address().port}/#${route}`);
    await p.waitForTimeout(900);
    const png = await p.screenshot({fullPage:true, animations:'disabled'});
    const meta = await p.evaluate(()=>({title:document.title, text:document.body.innerText, links:[...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).join(), buttons:document.querySelectorAll('button').length}));
    res.push({png, meta, errs: errs.filter(e=>!/Failed to load resource|ERR_FAILED/.test(e))});
    await ctx.close();
  }
  const same = res[0].png.equals(res[1].png);
  const sameMeta = JSON.stringify(res[0].meta)===JSON.stringify(res[1].meta);
  if (!same) { fs.writeFileSync(`docs/evidence/diff_${route.replace(/\W/g,'')}_${w}_a.png`,res[0].png); fs.writeFileSync(`docs/evidence/diff_${route.replace(/\W/g,'')}_${w}_b.png`,res[1].png); }
  out.push({w,h,route,pixel:same?'PASS':'FAIL',dom:sameMeta?'PASS':'FAIL',errors:res[1].errs.length,sha:crypto.createHash('sha1').update(res[1].png).digest('hex').slice(0,10)});
}
console.table(out);
fs.writeFileSync('docs/evidence/admin-regression.json', JSON.stringify(out, null, 1));
await b.close(); A.close(); B.close();
