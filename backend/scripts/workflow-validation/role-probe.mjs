// Role probe against NON-EXISTENT ids only: nothing can be written.
import fs from 'node:fs';
const G='http://127.0.0.1:3010';
const users=JSON.parse(fs.readFileSync('apps/auth-service/.env','utf8').match(/^AUTH_LOCAL_USERS=(.+)$/m)[1]);
const sess={};
for(const role of ['sales','pl_head','presales']){const u=users.find(x=>x.roles.includes(role));
 const r=await fetch(G+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:u.username,password:u.password})});
 sess[role]={u,cookie:(r.headers.getSetCookie()||[]).map(s=>s.split(';')[0]).join('; ')};console.log('login',role,r.status);}
const F='00000000-0000-4000-8000-000000000000';
const call=async(role,m,p,b)=>{const s=sess[role];const h={'content-type':'application/json'};if(s){h.cookie=s.cookie;h['x-user-id']=s.u.userId;h['x-changed-by']=s.u.userId;if(s.u.approvalActorId)h['x-actor-id']=s.u.approvalActorId;}
 const r=await fetch(G+p,{method:m,headers:h,body:b?JSON.stringify(b):undefined});const t=await r.text();console.log(String(role).padEnd(9),m,p.replace(F,'<none>'),'->',r.status,t.slice(0,130));};
for(const role of ['anon','sales','presales','pl_head'])await call(role,'POST','/api/v1/opportunity-decisions/999999999/decide',{v:'Proceed'});
for(const role of ['anon','sales','pl_head','presales']){await call(role,'POST',`/api/v1/rfps/${F}/accept`,{});await call(role,'POST',`/api/v1/rfps/${F}/return`,{note:'x'});}
for(const role of ['anon','sales','presales'])await call(role,'POST',`/api/v1/leads/${F}/approve`,{});
await call('presales','PUT',`/api/v1/rfps/${F}/requirements/${F}/decision`,{action:'CLEAR'});
await call('presales','POST','/api/v1/handoffs/999999999/accept',{assigneeUserId:3});
await call('presales','POST','/api/v1/assignments/999999999/approve',{});
