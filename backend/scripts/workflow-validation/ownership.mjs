// Ownership rules with two real Sales sign-ins. Creates one synthetic lead and one synthetic RFP for the second Sales user.
// Usage (from backend/): SYNTH_NAME=... node scripts/workflow-validation/ownership.mjs <dir with state.json>
import fs from 'node:fs';import path from 'node:path';
const st=JSON.parse(fs.readFileSync(path.join(process.argv[2],'state.json'),'utf8')),NAME=process.env.SYNTH_NAME;if(!NAME)throw new Error('SYNTH_NAME is required');
const B='http://127.0.0.1:3010/api',users=JSON.parse(fs.readFileSync('apps/auth-service/.env','utf8').match(/^AUTH_LOCAL_USERS=(.+)$/m)[1]);
const [A1,A2]=users.filter(u=>u.roles.includes('sales'));if(!A2)throw new Error('needs two Sales accounts');const ses=new Map();
for(const u of [A1,A2]){const l=await fetch(B+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:u.username,password:u.password})});if(!l.ok)throw new Error('login '+u.userId);ses.set(u,l.headers.getSetCookie().map(s=>s.split(';')[0]).join('; '))}
const call=async(u,m,p,b)=>{const r=await fetch(B+'/v1'+p,{method:m,headers:{cookie:ses.get(u),...(b?{'content-type':'application/json'}:{})},body:b?JSON.stringify(b):undefined});const t=await r.text();let d;try{d=JSON.parse(t)}catch{d=t}return{s:r.status,d:d&&d.data!==undefined&&d.success!==undefined?d.data:d,m:(t.match(/"message":\s*\[?"([^"]*)"/)||[])[1]||''}};
let pass=0,fail=0;const ok=(n,c,x='')=>{c?pass++:fail++;console.log(`  ${c?'PASS':'FAIL'}  ${n}  [${x}]`)};const want=async(n,code,...a)=>{const r=await call(...a);ok(n,[].concat(code).includes(r.s),r.s+' '+r.m.slice(0,80));return r};
const links=async id=>{const r=await call(A1,'GET',`/documents/${id}/attachments`);return Array.isArray(r.d)?r.d:r.d.items??r.d.data??[]};
console.log("- second Sales user on the first one's records");const before=(await call(A1,'GET','/leads/'+st.lead)).d;
for(const [m,p,b] of [['PATCH','',{city:'x'}],['POST','/working',{}],['POST','/assess-need',{hasNeed:true}],['POST','/qualification',{}],['PATCH','/qualification',{}]])await want(`cannot ${m} ${p||'the lead'}`,403,A2,m,'/leads/'+st.lead+p,b);
await want('cannot apply RFP products to the lead',403,A2,'POST',`/rfps/${st.rfp}/requirements/apply-to-business`,{});
for(const l of await links(st.doc))await want('cannot unlink the '+l.entityType+' file',403,A2,'DELETE',`/documents/${st.doc}/attachments/${l.id}`);
ok('lead unchanged',JSON.stringify((await call(A1,'GET','/leads/'+st.lead)).d)===JSON.stringify(before));
console.log('- whoever creates it owns it');
const L=(await want('second Sales user creates a lead, naming someone else as owner',201,A2,'POST','/leads',{firstName:'Synthetic',lastName:'Test',company:NAME,leadRecordType:'TSP',leadSource:'Website',status:'New',rfpInvolved:true,ownerId:A1.userId})).d;ok('the creator is the owner',L.ownerId===A2.userId,L.ownerId);
await want('its owner can edit it',200,A2,'PATCH','/leads/'+L.id,{lastName:'Edited'});await want('the first Sales user cannot',403,A1,'PATCH','/leads/'+L.id,{lastName:'x'});
const R=(await want('second Sales user creates an RFP, naming someone else as owner',201,A2,'POST','/rfps',{title:NAME,issuerName:NAME,leadId:L.id,ownerId:A1.userId,status:'Draft',synopsisStatus:'Draft'})).d;ok('the uploader is the owner',R.ownerId===A2.userId,R.ownerId);
await call(A1,'PATCH','/rfps/'+R.id,{ownerId:A1.userId});ok('an edit by someone else does not take it over',(await call(A2,'GET','/rfps/'+R.id)).d.ownerId===A2.userId);
console.log('- unlinking a file');
await want('second Sales user links a file to their own lead',201,A2,'POST',`/documents/${st.doc}/attachments`,{entityType:'LEAD',entityId:L.id,relationshipType:'RFP'});const n=(await links(st.doc)).length,mine=(await links(st.doc)).find(l=>l.entityId===L.id);
await want('the first Sales user cannot unlink it',403,A1,'DELETE',`/documents/${st.doc}/attachments/${mine?.id}`);await want('its owner can',[200,204],A2,'DELETE',`/documents/${st.doc}/attachments/${mine?.id}`);
const after=await links(st.doc);ok('only that link is gone',after.length===n-1&&!after.some(l=>l.id===mine.id),n+' -> '+after.length);await want('the file itself is still there',200,A1,'GET','/documents/'+st.doc);
console.log(`\nRESULT pass=${pass} fail=${fail}`);process.exit(fail?1:0);
