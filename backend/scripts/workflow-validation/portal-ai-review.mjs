// Portal check in headless Edge: RFP upload → pdf.js and tesseract.js → AI fields and product mapping → new lead → synopsis → deal.
// The RFP has a scanned page with the contact details. Creates one synthetic lead and one deal.
// AI=on: AI-filled fields must be accepted or cleared before saving, AI requirements wait for a decision (makes real calls to the provider).
// AI=blocked: AI is on, but the RFP is not one of the known synthetic ones, so nothing may be sent. AI=off: AI is switched off.
// Usage (from backend/): AI=on|blocked|off SYNTH_NAME=... node scripts/workflow-validation/portal-ai-review.mjs <run folder>
import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const DIR=path.resolve(process.argv[2]);const URL0='http://localhost:5173/',SYNTH=process.env.SYNTH_NAME||'ZZ-DP-SYNTH-20261217',MODE=process.env.AI||'off';
const users=JSON.parse(fs.readFileSync('apps/auth-service/.env','utf8').match(/^AUTH_LOCAL_USERS=(.+)$/m)[1]);
const br=spawn(process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=9338','--no-first-run','--disable-gpu','--window-size=1400,1000','--user-data-dir='+path.join(DIR,'edge5'),'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let v;for(let i=0;i<100&&!v;i++){try{v=await(await fetch('http://127.0.0.1:9338/json/version')).json()}catch{await sleep(150)}}
const ws=new WebSocket(v.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let n=0;const pend=new Map(),logs={};
ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){const p=pend.get(d.id);pend.delete(d.id);d.error?p[1](new Error(d.error.message)):p[0](d.result);return}const L=logs[d.sessionId];if(!L)return;
 if(d.method==='Runtime.exceptionThrown')L.push('EXCEPTION '+(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text).slice(0,200));
 if(d.method==='Network.responseReceived'&&d.params.response.status>=400)L.push(d.params.response.status+' '+d.params.response.url.replace(/^https?:\/\/[^/]+/,'').slice(0,110));};
const send=(method,params={},sessionId)=>new Promise((a,b)=>{const id=++n;pend.set(id,[a,b]);ws.send(JSON.stringify({id,method,params,sessionId}))});
let pass=0,fail=0;const ok=(t,c,x='')=>{c?pass++:fail++;console.log(`  ${c?'PASS':'FAIL'}  ${t}${x?'  ['+x+']':''}`)};
const HELP=`window.__t={txt:()=>document.body.innerText,btn:(t,root)=>[...(root||document).querySelectorAll('button,a')].find(b=>b.innerText.trim().includes(t)&&!b.disabled),
 set:(el,v)=>{const p=el.tagName==='SELECT'?HTMLSelectElement:el.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(p.prototype,'value').set.call(el,v);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))},
 lab:(t,root)=>[...(root||document).querySelectorAll('label')].find(l=>l.innerText.trim().startsWith(t))?.querySelector('input,textarea,select'),
 card:t=>[...document.querySelectorAll('article[data-handoff-id]')].find(a=>a.innerText.includes(t))};`;
async function open(role){const {browserContextId}=await send('Target.createBrowserContext');const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});const {sessionId:s}=await send('Target.attachToTarget',{targetId,flatten:true});logs[s]=[];
 for(const d of ['Runtime','Network','Page'])await send(d+'.enable',{},s);await send('Page.addScriptToEvaluateOnNewDocument',{source:HELP},s);
 const P={s,role,ev:async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw new Error(role+': '+(r.exceptionDetails.exception?.description||'eval').slice(0,200));return r.result.value},
  wait:async(e,what,ms=45000)=>{const end=Date.now()+ms;for(;;){let r=null;try{r=await P.ev(`!!(${e})`)}catch{}if(r)return r;if(Date.now()>end){await P.shot('fail');throw new Error(`${role}: timed out waiting for ${what}`)}await sleep(150)}},
  shot:async k=>{const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true},s);fs.writeFileSync(path.join(DIR,`ui-${role}-${k}.png`),Buffer.from(r.data,'base64'))},
  go:async h=>{await P.ev(`location.hash=${JSON.stringify(h)}`)},reload:async()=>{await P.ev(`window.__old=1`);await send('Page.reload',{},s);await P.wait(`!window.__old&&document.querySelector('nav')&&!__t.txt().includes('Loading')`,'reload')}};
 const u=users.find(x=>x.roles.includes(role));await send('Page.navigate',{url:URL0},s);await P.wait(`window.__t&&__t.lab('Password')`,'login form');const label={sales:'Sales',pl_head:'P&L Head',presales:'Solution / Pre-Sales'}[role];
 await P.ev(`[...document.querySelectorAll('button[role=radio]')].find(b=>b.innerText.startsWith(${JSON.stringify(label)})).click()`);await sleep(50);await P.ev(`__t.set(__t.lab('Work email'),${JSON.stringify(u.email)});__t.set(__t.lab('Password'),${JSON.stringify(u.password)})`);await sleep(50);await P.ev(`document.querySelector('button[type=submit]').click()`);
 await P.wait(`/dashboard · FY/.test(__t.txt())&&!__t.txt().includes('Loading')`,'dashboard');ok(role+' signs in, dashboard loads',true);return P;}
const click=async(P,t,root='document')=>{await P.wait('__t.btn('+JSON.stringify(t)+','+root+')','button '+t,15000);await P.ev('__t.btn('+JSON.stringify(t)+','+root+').click()');await sleep(120)};
const set=async(P,l,x,root='document')=>{await P.wait('__t.lab('+JSON.stringify(l)+','+root+')','field '+l,15000);await P.ev('__t.set(__t.lab('+JSON.stringify(l)+','+root+'),'+JSON.stringify(x)+')');await sleep(80)};
const says=(P,t)=>P.wait('__t.txt().includes('+JSON.stringify(t)+')',t,15000).then(()=>true,()=>false);const M="document.querySelector('[role=dialog]')";
/** A one-page PDF with made-up text that is not on the allowlist. */
function otherPdf(lines){const t='BT /F1 11 Tf 50 780 Td 16 TL '+lines.map(l=>'('+l+') Tj T*').join(' ')+' ET';const o=['<</Type/Catalog/Pages 2 0 R>>','<</Type/Pages/Kids[3 0 R]/Count 1>>','<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>','<</Length '+t.length+'>>stream\n'+t+'\nendstream','<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
 let s='%PDF-1.4\n';const at=o.map((b,i)=>{const p=s.length;s+=(i+1)+' 0 obj'+b+'endobj\n';return p});const x=s.length;return Buffer.from(s+'xref\n0 6\n0000000000 65535 f \n'+at.map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')+'trailer<</Size 6/Root 1 0 R>>\nstartxref\n'+x+'\n%%EOF\n% '+SYNTH);}
const FILE=path.join(DIR,'ai-'+MODE+'.pdf');fs.writeFileSync(FILE,MODE==='blocked'?otherPdf(['Tender No: ZZ/2027/001','Issued by: Invented Example Bank','Last date: 15 January 2027','1. The bidder shall provide a UPI payment switch for the bank.','2. The solution shall support bill payments for all customers.']):Buffer.concat([fs.readFileSync('scripts/fixtures/04_synthetic_rfp_with_scanned_page.pdf'),Buffer.from('\n% '+SYNTH+' '+MODE+'\n')]));
const PANEL="[aria-label='Review AI-filled fields']";
try{const P=await open('sales');await P.go('/leads?new=1');await P.wait(M,'new lead form');
 const {root}=await send('DOM.getDocument',{},P.s);const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:'input[type=file]'},P.s);await send('DOM.setFileInputFiles',{files:[FILE],nodeId},P.s);
 await click(P,'Extract from RFP');const t0=Date.now();await P.wait("/fields filled from RFP/.test(__t.txt())||document.querySelector('.rfpx .err')",'extraction',420000);console.log('    extraction took',Math.round((Date.now()-t0)/1000),'s');
 const err=await P.ev("document.querySelector('.rfpx .err')?.innerText||''");ok('extraction finished',!err,err);
 const note=await P.ev("[...document.querySelectorAll('.rfpx .banner')].map(b=>b.innerText).join(' | ')");
 if(MODE==='off')ok('the portal says AI is switched off',note.includes('AI is switched off on the server')&&note.includes('text rules'),note.slice(0,120));
 if(MODE==='blocked')ok('the portal says the RFP was not sent to the AI service',note.includes('was not sent to the AI service'),note.slice(0,140));
 await P.wait("/\\d+ requirement\\(s\\) found/.test(__t.txt())",'the requirement list, which starts by itself',420000);await sleep(1500);
 const field=l=>P.ev("__t.lab("+JSON.stringify(l)+","+M+")?.value||''");
 const got=[await field('Product'),await field('Product TSP 2')].join();ok('the product mapping filled the product fields',got===(MODE==='blocked'?'UPI,—':'UPI,BBPS'),got);
 const LEAD=['First Name','Last Name','Company','Designation','Email','Phone','Mobile','Website','Street','City','State/Province','Zip/Postal Code','Current Yearly Volume/Transactions','Timeline','SPOC First Name','SPOC Email Id'];
 const f={};for(const l of LEAD)f[l]=await field(l);const filled=Object.values(f).filter(Boolean).length;console.log('    lead fields from the RFP:',filled+'/'+LEAD.length,JSON.stringify(f));await P.shot('ai-filled-'+MODE);
 if(MODE==='on')ok('at least half of the lead fields were filled',filled*2>=LEAD.length,filled+'/'+LEAD.length);
 for(const [l,x] of [['First Name','Synthetic'],['Company',SYNTH+' '+MODE],['Email','synthetic@example.com'],['Phone','+91 20 4100 2233'],['Website','https://example.com']])if(!f[l])await set(P,l,x,M);
 const accept=async(box,max)=>{for(let i=0;i<max&&await P.ev("!!__t.btn('Accept',document.querySelector("+JSON.stringify(box)+"))");i++){await P.ev("__t.btn('Accept',document.querySelector("+JSON.stringify(box)+")).click()");await sleep(1300)}};
 if(MODE==='on'){ok('the panel lists AI-filled fields with their source text',await P.ev("/accept or clear \\d+ field/.test(document.querySelector("+JSON.stringify(PANEL)+").innerText)&&/Page [12]: “/.test(document.querySelector("+JSON.stringify(PANEL)+").innerText)"),await P.ev("[...document.querySelectorAll('[data-ai-field]')].map(e=>e.dataset.aiField).join()"));
  await click(P,'Save',M);ok('the lead cannot be saved before the review',await says(P,'Accept or clear the AI-filled fields before saving'));
  await accept(PANEL,40);ok('every AI field can be accepted',await says(P,'all reviewed'));}
 else ok('nothing is marked as filled by AI',await P.ev("!document.querySelector("+JSON.stringify(PANEL)+")"));
 const n=await P.ev("document.querySelectorAll('.req-table tbody tr').length");const found=await P.ev("__t.txt().split('Found by AI').length-1");ok('requirements listed, '+(MODE==='on'?'found by AI':'found by the text rules'),n>0&&found===(MODE==='on'?n:0),n+' rows, '+found+' by AI');
 if(MODE==='blocked')ok('the requirement list says why AI did not help',await says(P,'Text rules were used for the pages AI did not read'));
 await click(P,'Save',M);ok('the lead cannot be saved before the products are reviewed',await says(P,'Accept or reject the products found in the RFP before saving'));
 await accept("[aria-label='Products found in the RFP']",10);await sleep(1500);ok('the products are accepted with one click each',await P.ev("[...document.querySelectorAll('[data-mapped-product]')].every(e=>/Accepted/.test(e.innerText))"),await P.ev("[...document.querySelectorAll('[data-mapped-product]')].map(e=>e.innerText.replace(/\\s+/g,' ')).join(' | ')"));
 if(MODE==='on'&&await P.ev("!!__t.btn('Keep, no product')")){const open=()=>P.ev("__t.txt().split('Not sent to Pre-Sales until you decide').length-1");const a=await open();await click(P,'Keep, no product');await sleep(800);ok('a requirement can be kept without a product',await open()<=a&&await says(P,'Kept, no product'));}
 await P.shot('ai-'+MODE);await click(P,'Save',M);const saved=await says(P,'Lead saved');ok('the lead is saved and the RFP is linked',saved&&!await P.ev("__t.txt().includes('linking the RFP failed')"),saved?'':await P.ev("document.querySelector('.err')?.innerText||''"));
 // the synopsis continues the same RFP record, and the deal gets every accepted product
 const api=async(Q,p)=>{const x=await Q.ev("fetch('/api/v1"+p+"',{credentials:'include'}).then(r=>r.json())");return x.data??x};const list=x=>Array.isArray(x)?x:x.items??x.data??[];
 const lead=list(await api(P,'/leads')).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];const rfp=list(await api(P,'/rfps/lead/'+lead.id))[0];const products=got.split(',').filter(x=>x!=='—');
 await P.go('/leads');await P.go('/rfp?lead='+lead.id);await P.wait("__t.lab('Scope summary')",'synopsis form');await sleep(800);
 ok('the synopsis opens the RFP uploaded with the lead',await P.ev("__t.txt().includes("+JSON.stringify(rfp.id)+")"));const sy=async l=>P.ev("__t.lab("+JSON.stringify(l)+")?.value||''");
 const syn={products:await sy('Products involved'),ref:await sy('RFP reference'),submission:await sy('Submission')};ok('the synopsis has all lead products and the RFP details',syn.products===products.join(', ')&&!!syn.ref&&(MODE==='blocked'||syn.submission==='2027-02-05'),JSON.stringify(syn));
 if(MODE==='on'){await P.wait("document.querySelector("+JSON.stringify(PANEL)+")",'synopsis AI review');await accept(PANEL,40);ok('the AI fields of the synopsis can be accepted',await says(P,'all reviewed'));}
 for(const [l,x] of [['Scope summary','Synthetic scope'],['Submission','2027-02-05']])if(!await sy(l))await set(P,l,x);
 await set(P,'Estimated deal size','5000000');await set(P,'Client context','Synthetic context');await set(P,'Pre-Sales person',String(users.find(u=>u.roles.includes('presales')).userId));await P.shot('ai-synopsis-'+MODE);
 await click(P,'Submit to Pre-Sales');ok('Sales submits the synopsis',await says(P,'Waiting for Pre-Sales'));ok('the lead still has one RFP record',list(await api(P,'/rfps/lead/'+lead.id)).length===1);
 const pre=await open('presales');await pre.go('/rfp');await pre.wait("document.querySelector('.qitem')",'queue');const st=await pre.ev("fetch('/api/v1/rfps/"+rfp.id+"/accept',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:'{}'}).then(async r=>[r.status,await r.json()])");
 const oppId=(st[1].data??st[1]).opportunityId;ok('Pre-Sales accepts and the deal is created',st[0]<300&&/^OPP-/.test(oppId||''),st[0]+' '+oppId);
 const opp=await api(P,'/opportunities/'+oppId);const on=(opp.products||[]).map(p=>p.productTsp);ok('the deal has every product of the lead',on.join()===products.join(),on.join());
 const l=[...new Set([...logs[P.s],...logs[pre.s]])].filter(x=>!/^401 \/api\/me|favicon|^404 .*\/leads\/[^\/]+\/qualification$|^403 \/api\/v1\/approvals$|^409 .*\/attachments$/.test(x));ok('no page errors or failed calls',l.length===0,l.slice(0,6).join(' | '));
}catch(x){fail++;console.log('STOPPED:',x.message);for(const [,l] of Object.entries(logs))console.log('  log',[...new Set(l)].slice(-6).join(' | '))}
console.log('\nUI RESULT pass='+pass+' fail='+fail);await send('Browser.close').catch(()=>{});br.kill();process.exit(fail?1:0);
