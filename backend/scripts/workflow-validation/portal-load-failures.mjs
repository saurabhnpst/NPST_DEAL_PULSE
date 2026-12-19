// Drives the portal in headless Edge (own temp profile) as three isolated users. Acts only on the synthetic opportunity.
import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const DIR=process.argv[2];const st=JSON.parse(fs.readFileSync(path.join(DIR,'state.json'),'utf8'));const URL0='http://localhost:5173/',SYNTH=process.env.SYNTH_NAME||'ZZ-DP-SYNTH-20261217',T=SYNTH+' UI';
const users=JSON.parse(fs.readFileSync('apps/auth-service/.env','utf8').match(/^AUTH_LOCAL_USERS=(.+)$/m)[1]);
const br=spawn(process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=9334','--no-first-run','--disable-gpu','--window-size=1400,1000','--user-data-dir='+path.join(DIR,'edge2'),'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let v;for(let i=0;i<100&&!v;i++){try{v=await(await fetch('http://127.0.0.1:9334/json/version')).json()}catch{await sleep(150)}}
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
const tab=async P=>{await P.go('/opportunities/'+st.opp);await P.wait(`__t.btn('RFP & compliance')`,'opportunity page');await P.ev(`__t.btn('RFP & compliance').click()`);await P.wait(`document.querySelector('[aria-label="Pre-Sales handoffs"]')`,'assignment panel');};
const todo=async(P,t)=>{await P.go('/');await P.reload();return P.wait(`__t.txt().includes(${JSON.stringify(t)})`,'to-do: '+t,20000).then(()=>true,()=>false)};
try{for(const [role,page,block,want] of [['pl_head','/decisions','*/opportunity-decisions*','P&L decisions'],['presales','/','*/handoffs*','Pre-Sales handoffs'],['pl_head','/','*/api/v1/approvals*','lead approvals']]){const P=await open(role);
 ok(role+' '+page+': no warning when loads succeed',await P.ev("!__t.txt().includes('may be incomplete')"));await send('Network.setBlockedURLs',{urls:[block]},P.s);await P.go('/');await P.reload();await P.go(page);
 ok(role+' '+page+': warning names what failed',!!await P.wait("__t.txt().includes('Could not load')&&__t.txt().includes("+JSON.stringify(want)+")&&__t.btn('Retry')",'warning',20000));
 await send('Network.setBlockedURLs',{urls:[]},P.s);await P.ev("__t.btn('Retry').click()");ok(role+' '+page+': Retry clears it',!!await P.wait("!__t.txt().includes('may be incomplete')&&!__t.txt().includes('Loading')",'clear',20000));
 if(page==='/decisions')ok('queue populated after Retry',!!await P.wait(`__t.txt().includes('${SYNTH}')`,'queue',20000));}
}catch(x){fail++;console.log('STOPPED:',x.message);for(const [k,l] of Object.entries(logs))console.log('  log',[...new Set(l)].slice(-6).join(' | '))}
console.log(`\nUI RESULT pass=${pass} fail=${fail}`);await send('Browser.close').catch(()=>{});br.kill();process.exit(fail?1:0);
