// Sign-in and role rules, checked live. Every call here must be refused (or fail validation), so nothing is written.
// Usage (from backend/): node scripts/workflow-validation/access-rules.mjs <dir with state.json>
import fs from 'node:fs';import path from 'node:path';
const st=JSON.parse(fs.readFileSync(path.join(process.argv[2],'state.json'),'utf8'));
const G='http://127.0.0.1:3010',A='/api/v1',Z='00000000-0000-4000-8000-000000000000';
const users=JSON.parse(fs.readFileSync('apps/auth-service/.env','utf8').match(/^AUTH_LOCAL_USERS=(.+)$/m)[1]);const ses={};
for(const r of ['sales','pl_head','presales','admin']){const u=users.find(x=>x.roles.includes(r));const l=await fetch(G+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:u.username,password:u.password})});if(!l.ok)throw new Error('login '+r);ses[r]=l.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
let pass=0,fail=0;const ok=(n,c,x)=>{c?pass++:fail++;console.log(`  ${c?'PASS':'FAIL'}  ${n}  [${x}]`)};
const call=async(role,m,p,b,extra={},base=G)=>{const h={...extra};if(b!==undefined)h['content-type']='application/json';if(role)h.cookie=ses[role];try{const r=await fetch(base+p,{method:m,headers:h,body:b!==undefined?JSON.stringify(b):undefined,signal:AbortSignal.timeout(30000)});const t=await r.text();return{s:r.status,t,m:(t.match(/"message":\s*\[?"([^"]*)"/)||[])[1]||''}}catch(e){return{s:0,t:'',m:e.cause?.code||e.name}}};
const expect=async(n,want,...a)=>{const r=await call(...a);ok(n,[].concat(want).includes(r.s),r.s+' '+r.m.slice(0,80));return r};
console.log('- no session');
for(const p of ['/leads','/opportunities','/rfps','/opportunity-decisions','/handoffs','/approvals','/approvals/pending','/opportunity-evaluations','/product-verticals/catalogue','/frameworks','/assessments',`/documents/${Z}/download`])await expect('anonymous GET '+p.replace(Z,':id'),401,null,'GET',A+p);
for(const [m,p] of [['POST','/leads'],['POST','/opportunities'],['POST',`/rfps/${Z}/versions/${Z}/extraction`],['POST',`/rfps/${Z}/documents/${Z}/processing`],['PATCH','/opportunities/'+st.opp],['POST','/uploads']])await expect('anonymous '+m+' '+p.replaceAll(Z,':id'),401,null,m,A+p,{});
console.log('- forged identity');
await expect('forged approval actor without a session',401,null,'GET',A+'/approvals/pending',undefined,{'x-actor-id':'actor-pnl-head','x-user-id':'2'});
await expect('forged session cookie',401,null,'GET',A+'/leads',undefined,{cookie:'session_id=not-a-session'});
await expect('forged signed-identity header',401,null,'GET',A+'/leads',undefined,{'x-dealpulse-identity':'v1.e30.AAAA'});
const own=await call('sales','GET',A+'/approvals'),sp=await call('sales','GET',A+'/approvals',undefined,{'x-actor-id':'actor-pnl-head','x-user-id':'2'});ok('Sales sending the P&L Head ids still gets only the Sales view',own.s===200&&sp.s===200&&own.t===sp.t,own.s+'/'+sp.s);
await expect('Pre-Sales sending the P&L Head ids cannot read approvals',403,'presales','GET',A+'/approvals',undefined,{'x-actor-id':'actor-pnl-head','x-user-id':'2'});
await expect('Sales sending the P&L Head ids cannot decide a deal',403,'sales','POST',A+'/opportunity-decisions/999999999/decide',{v:'Proceed'},{'x-user-id':'2','x-actor-id':'actor-pnl-head'});
console.log('- straight to a service, past the gateway');
for(const [n,port,p] of [['lead',3002,'/leads'],['opportunity',3003,'/opportunities'],['rfp',3004,'/rfps'],['document',3005,`/documents/${Z}`],['approval',3006,'/approvals/pending'],['assignment',3007,'/handoffs'],['compliance',3008,'/frameworks'],['auth lookup',3001,'/users/2']])await expect(n+' service refuses an unsigned call',401,null,'GET',A+p,undefined,{'x-user-id':'2','x-actor-id':'actor-pnl-head'},'http://127.0.0.1:'+port);
await expect('auth lookup in capitals refuses too',401,null,'GET','/API/V1/Users/2',undefined,{},'http://127.0.0.1:3001');
await expect('health stays open',200,null,'GET',A+'/health',undefined,{},'http://127.0.0.1:3002');
console.log('- internal linking routes');
for(const [m,p] of [['POST',`/leads/${Z}/link-opportunity`],['POST',`/rfps/lead/${Z}/attach-opportunity`],['POST','/entity-documents/end-links'],['POST',`/leads/${Z}/approve`]])await expect('browser cannot call '+p.replace(Z,':id'),403,'sales',m,A+p,{});
for(const p of [`/leads/${Z}//link-opportunity`,`/leads/${Z}/%6Cink-opportunity`,`//api/v1/leads/${Z}/link-opportunity`]){const full=p.startsWith('//')?p:A+p;const r=await call('sales','POST',full,{});ok('odd spelling does not get through: '+p.replace(Z,':id'),[401,403,404].includes(r.s),r.s+' '+r.m.slice(0,60));}
console.log('- RFP extraction and processing: Sales only');
for(const role of ['presales','pl_head'])for(const [m,p] of [['POST',`/rfps/${Z}/versions`],['POST',`/rfps/${Z}/versions/${Z}/extraction`],['POST',`/rfps/${Z}/versions/${Z}/confirm`],['PATCH',`/rfps/${Z}/versions/${Z}/fields/${Z}/review`],['POST',`/rfps/${Z}/documents/${Z}/processing`],['POST',`/rfps/${Z}/documents/${Z}/processing/reprocess`]])await expect(role+' '+m+' '+p.replaceAll(Z,':id'),403,role,m,A+p,{});
for(const role of ['presales','pl_head']){await expect(role+' cannot create an RFP',403,role,'POST',A+'/rfps',{});await expect(role+' cannot edit an RFP',403,role,'PATCH',A+`/rfps/${Z}`,{});for(const t of ['RFP','RFP corrigendum'])await expect(`${role} cannot file a document as "${t}"`,403,role,'POST',A+`/documents/${Z}/attachments`,{entityType:'OPPORTUNITY',entityId:'none',relationshipType:t});}
await expect('Sales passes the RFP upload check (then stopped: no such document)',404,'sales','POST',A+`/documents/${Z}/attachments`,{entityType:'OPPORTUNITY',entityId:'none',relationshipType:'RFP'});
console.log('- nothing is ever deleted');
for(const role of ['sales','presales','pl_head'])for(const p of [`/leads/${st.lead}`,`/rfps/${st.rfp}`,`/opportunities/${st.opp}`])await expect(role+' cannot delete '+p.split('/')[1],405,role,'DELETE',A+p);
for(const role of ['sales','presales','pl_head','admin'])await expect(role+' cannot permanently delete a file',405,role,'DELETE',A+'/documents/'+st.doc);
const links=JSON.parse((await call('sales','GET',A+`/documents/${st.doc}/attachments`)).t);const ll=(links.data??links).find(x=>x.entityType==='LEAD');
for(const role of ['presales','pl_head'])await expect(role+' cannot unlink the lead file',403,role,'DELETE',A+`/documents/${st.doc}/attachments/${ll?.id}`);
console.log('- leads: owning Sales user and admins only');
for(const role of ['presales','pl_head'])for(const [m,p] of [['PATCH',''],['POST','/working'],['POST','/assess-need'],['POST','/qualification'],['PATCH','/qualification']])await expect(`${role} cannot ${m} ${p||'the lead'}`,403,role,m,A+`/leads/${st.lead}${p}`,p==='/assess-need'?{hasNeed:true}:{});
for(const role of ['sales','admin'])await expect(role+' (owner / admin) may edit the lead; an empty edit changes nothing',200,role,'PATCH',A+'/leads/'+st.lead,{});
console.log('- pre-PO evaluations: Pre-Sales only, RFP deals only');
if(st.opp2)await expect('no evaluation on a non-RFP deal',400,'presales','POST',A+'/opportunity-evaluations',{oppId:st.opp2});
for(const role of ['sales','pl_head']){await expect(role+' cannot create an evaluation',403,role,'POST',A+'/opportunity-evaluations',{oppId:'OPP-0000-00000'});await expect(role+' cannot edit an evaluation',403,role,'PATCH',A+'/opportunity-evaluations/EVAL-2026-0',{});}
await expect('Pre-Sales passes the evaluation check (then stopped: no such deal)',404,'presales','POST',A+'/opportunity-evaluations',{oppId:'OPP-0000-00000'});
console.log('- compliance library: administrators only; matrix work: Pre-Sales only');
for(const role of ['sales','pl_head','presales'])for(const [m,p] of [['POST','/frameworks'],['PATCH',`/frameworks/${Z}`],['POST',`/frameworks/${Z}/requirements`],['POST','/configurations'],['PATCH',`/configurations/${Z}/activate`],['PUT',`/configurations/${Z}/frameworks`]])await expect(role+' cannot '+m+' '+p.replaceAll(Z,':id'),403,role,m,A+p,{});
await expect('an administrator passes the library check (then stopped: not found)',404,'admin','PATCH',A+`/configurations/${Z}/activate`,{});
for(const role of ['sales','pl_head','admin'])for(const p of [`/assessments/${Z}/start`,`/assessments/${Z}/matrix`,`/assessments/${Z}/reviews`,`/assessments/${Z}/sign-offs`])await expect(role+' cannot POST '+p.replace(Z,':id'),403,role,'POST',A+p,{});
console.log('- Pre-Sales person and re-evaluation');
for(const role of ['presales','pl_head']){await expect(role+' cannot choose the Pre-Sales person',403,role,'PATCH',A+`/opportunities/${st.opp}/contributors/presales-owner`,{presalesUserId:3});await expect(role+' cannot raise a support request',403,role,'POST',A+'/handoffs',{});await expect(role+' cannot request a re-evaluation',403,role,'POST',A+`/opportunities/${st.opp}/reevaluation/request`,{reason:'x'});}
for(const role of ['sales','presales'])await expect(role+' cannot decline a re-evaluation',403,role,'POST',A+`/opportunities/${st.opp}/reevaluation/decline`,{comment:'x'});
if(st.opp2)await expect('a non-RFP deal takes no Pre-Sales person',400,'sales','PATCH',A+`/opportunities/${st.opp2}/contributors/presales-owner`,{presalesUserId:3});
console.log('- deal rules');
for(const role of ['presales','pl_head']){await expect(role+' cannot recommend',403,role,'POST',A+'/opportunity-decisions',{oppId:st.opp,rec:'Yes',syn:'x'});for(const p of ['hold','close-won','close-lost','close-no-bid','po-receipt'])await expect(role+' cannot '+p,403,role,'POST',A+`/opportunities/${st.opp}/${p}`,{});await expect(role+' cannot create a deal',403,role,'POST',A+'/opportunities',{});}
for(const role of ['sales','presales']){await expect(role+' cannot reopen',403,role,'POST',A+`/opportunities/${st.opp}/reopen`,{});await expect(role+' cannot save a fallback plan',403,role,'PATCH',A+`/opportunities/${st.opp}/fallback`,{});}
const g=JSON.parse((await call('sales','GET',A+'/opportunities/'+st.opp)).t);const o=g.data??g;const early=['Qualification','Needs Analysis','Impact Analysis','Proposal'].includes(o.stage);const no=early?['sales','pl_head']:['presales','pl_head'];console.log('  RFP deal is at',o.stage);
for(const role of no)for(const [m,p] of [['PATCH',''],['PATCH','/commercials'],['POST','/commercials/versions'],['PUT','/products'],['PATCH','/revenue'],['PATCH','/contributors'],['POST','/stages/qualification/proceed']])await expect(`${role} cannot ${m} ${p||'the deal'} at ${o.stage}`,403,role,m,A+`/opportunities/${st.opp}${p}`,{});
if(st.opp2){for(const role of ['presales','pl_head'])await expect(role+' cannot edit the non-RFP deal',403,role,'PATCH',A+'/opportunities/'+st.opp2,{});await expect('Sales passes the role check on the non-RFP deal (then stopped: a stage cannot be skipped)',[400,409,422],'sales','POST',A+`/opportunities/${st.opp2}/stages/negotiation/proceed`,{});}
const g2=JSON.parse((await call('sales','GET',A+'/opportunities/'+st.opp)).t);ok('deal unchanged by every refused call',JSON.stringify(g2.data??g2)===JSON.stringify(o),o.updatedAt);
console.log(`\nRESULT pass=${pass} fail=${fail}`);process.exit(fail?1:0);
