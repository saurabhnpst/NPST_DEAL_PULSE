import fs from 'node:fs';import {execFileSync} from 'node:child_process';
const st=JSON.parse(fs.readFileSync(process.argv[2]+'/state.json','utf8'));const G='http://127.0.0.1:3010';
const users=JSON.parse(fs.readFileSync('apps/auth-service/.env','utf8').match(/^AUTH_LOCAL_USERS=(.+)$/m)[1]);const ses={};
for(const r of ['sales','presales']){const u=users.find(x=>x.roles.includes(r));const a=await fetch(G+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:u.username,password:u.password})});ses[r]={u,c:a.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')};}
const api=async(r,m,p,b)=>{const t0=Date.now();const x=await fetch(G+'/api/v1'+p,{method:m,headers:{cookie:ses[r].c,'x-user-id':ses[r].u.userId,'x-changed-by':ses[r].u.userId,'content-type':'application/json'},body:b&&JSON.stringify(b),signal:AbortSignal.timeout(60000)});return `${x.status} ${Date.now()-t0}ms ${(await x.text()).slice(0,230)}`};
const pid=()=>execFileSync('netstat',['-ano']).toString().split('\n').map(l=>l.trim().split(/\s+/)).find(a=>/:3004$/.test(a[1]||'')&&a[3]==='LISTENING')?.[4];
const probes=async t=>{console.log('== '+t);for(const a of [['sales','GET','/rfps?limit=1'],['presales','POST',`/assignments/opportunity/${st.opp}/sync-rfp-requirements`,{}],['presales','GET',`/assignments/opportunity/${st.opp}`],['sales','GET',`/leads/${st.lead}`],['sales','GET',`/opportunities/${st.opp}`]])console.log(' ',a[1],a[2].replace(st.opp,':opp').replace(st.lead,':lead'),'->',await api(...a));};
const old=pid();if(old!==process.argv[3])throw new Error('RFP pid is '+old+', not the verified one');
await probes('before');
try{execFileSync('taskkill',['/PID',old,'/F']);while(pid())await new Promise(r=>setTimeout(r,100));await probes('RFP Service stopped');}
finally{console.log('RFP Service is stopped. Restart the backend (npm run start:all), then run gateway-smoke.mjs to confirm it recovers.');}
