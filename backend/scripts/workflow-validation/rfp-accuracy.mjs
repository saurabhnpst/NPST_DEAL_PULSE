// How well RFP fields are filled, against known answers for the synthetic RFPs. Uploads each file through the gateway as Sales.
// With AI on this makes one real call per file (more if the provider is busy). With AI off it measures the text rules.
// Usage (from backend/): node scripts/workflow-validation/rfp-accuracy.mjs [file name part ...]
import fs from 'node:fs';
const G='http://127.0.0.1:3010',TAG='ZZ-DP-SYNTH-ACC-'+Date.now();
const ANSWERS={
 '04_synthetic_rfp_with_scanned_page.pdf':{tender_reference_number:'KVDCB/IT/2026/117',issuer_name:'Krishna Valley Demo Cooperative Bank',submission_deadline:'2027-02-05',pre_bid_meeting:'2027-01-12',emd_details:'4,00,000',pbg_details:'5 percent',scope_notes:'UPI switch',eligibility_notes:'two banks',portal:'GeM',contact_name:'Anjali Deshmukh',contact_designation:'Chief Information Officer',contact_email:'cio@kvdcb.example.com',contact_phone:'+91 233 555 0142',contact_mobile:'+91 00000 00142',issuer_website:'www.kvdcb.example.com',issuer_city:'Sangli',issuer_state:'Maharashtra',issuer_pin_code:'416416',issuer_street:'14 Example Road',go_live_timeline:'30 September 2027',transaction_volume:'12 lakh',second_contact_name:'Rohan Patil',second_contact_designation:'Deputy General Manager',second_contact_email:'rohan.patil@kvdcb.example.com',second_contact_phone:'+91 233 555 0143'},
 'sample-rfp.pdf':{tender_reference_number:'SAMPLE/UPI/2026/001',issuer_name:'Example Cooperative Bank Ltd',submission_deadline:'2027-01-15',pre_bid_meeting:'2026-12-22',emd_details:'5,00,000',pbg_details:'5 percent',scope_notes:'UPI switch',eligibility_notes:'two banks',portal:'GeM'},
 '01_synthetic_rfp_unified_payments.pdf':{tender_reference_number:'SYN-UPI-001',issuer_name:'Northstar Cooperative Bank',scope_notes:'UPI'},
 '02_synthetic_rfp_bill_payments_and_remittance.pdf':{tender_reference_number:'SYN-BPR-002',issuer_name:'Cedar Valley Finance',scope_notes:'bill'},
 '03_synthetic_rfp_ambiguous_multi-domain.pdf':{tender_reference_number:'SYN-AMB-003',issuer_name:'Meridian Market Network'},
};
// free text: an answer there is a matter of judgement, so it never counts as invented
const FREE_TEXT=new Set(['scope_notes','eligibility_notes']);
const u=JSON.parse(fs.readFileSync('apps/auth-service/.env','utf8').match(/^AUTH_LOCAL_USERS=(.+)$/m)[1]).find(x=>x.roles.includes('sales'));
const a=await fetch(G+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:u.username,password:u.password})});if(!a.ok)throw new Error('login failed');
const cookie=a.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');
async function call(m,p,b){const form=b instanceof FormData;const r=await fetch(G+'/api/v1'+p,{method:m,headers:{cookie,'x-user-id':u.userId,'x-changed-by':u.userId,...(form?{}:{'content-type':'application/json'})},body:form?b:b&&JSON.stringify(b),signal:AbortSignal.timeout(90000)});const j=await r.json().catch(()=>null);if(!r.ok)throw new Error(m+' '+p+' '+r.status+' '+JSON.stringify(j).slice(0,200));return j&&'success'in j&&'data'in j?j.data:j;}
const until=async(p,states)=>{for(const end=Date.now()+420000;Date.now()<end;await new Promise(r=>setTimeout(r,1500))){const d=await call('GET',p);if(states.includes(String(d.status).toLowerCase()))return d;}throw new Error('timeout '+p)};
const norm=s=>String(s??'').toLowerCase().replace(/\s+/g,' ').trim();
async function extract(file){const f=new FormData();f.append('file',new Blob([fs.readFileSync('scripts/fixtures/'+file),'\n% '+TAG+'\n'],{type:'application/pdf'}),TAG+'-'+file);
 const doc=(await call('POST','/uploads',f)).documentId;const rfp=await call('POST','/rfps',{title:TAG,issuerName:TAG,documentId:doc,ownerId:u.userId,status:'Draft',synopsisStatus:'Draft'});
 const ver=await call('POST',`/rfps/${rfp.id}/versions`,{documentId:doc,versionType:'initial',label:'Initial RFP'});
 await call('POST',`/rfps/${rfp.id}/documents/${doc}/processing`);await until(`/rfps/${rfp.id}/documents/${doc}/processing`,['completed','partial','failed']);
 await call('POST',`/rfps/${rfp.id}/versions/${ver.id}/extraction`);await until(`/rfps/${rfp.id}/versions/${ver.id}/extraction`,['review_pending','partially_completed','failed','confirmed','completed']);
 const l=await call('GET',`/rfps/${rfp.id}/versions/${ver.id}/fields`);return Array.isArray(l)?l:l.data;}
let right=0,all=0,invented=0;
for(const [file,want] of Object.entries(ANSWERS)){if(process.argv.length>2&&!process.argv.slice(2).some(x=>file.includes(x)))continue;
 const t=Date.now(),fields=await extract(file),by=Object.fromEntries(fields.map(f=>[f.fieldKey,f]));let r=0;
 console.log(`\n${file}  AI: ${fields[0]?.metadata?.aiStatus}, model: ${fields.find(f=>f.metadata?.model)?.metadata.model??'none (rules)'}, ${Math.round((Date.now()-t)/1000)} s`);
 for(const [k,v] of Object.entries(want)){const f=by[k],ok=norm(f?.extractedValue).includes(norm(v));if(ok)r++;console.log(`  ${ok?'RIGHT':f?.extractedValue?'WRONG':'EMPTY'}  ${k}: ${String(f?.extractedValue??'').slice(0,90)}${f?.extractedValue?(f.metadata?.model?'  (AI)':'  (rules)'):''}`);}
 const extra=fields.filter(f=>f.extractedValue&&!want[f.fieldKey]&&!FREE_TEXT.has(f.fieldKey));for(const f of extra)console.log(`  EXTRA  ${f.fieldKey}: ${f.extractedValue.slice(0,90)}${f.metadata?.model?'  (AI)':'  (rules)'}`);
 console.log(`  ${r}/${Object.keys(want).length} right, ${extra.length} filled although the RFP does not state it`);right+=r;all+=Object.keys(want).length;invented+=extra.length;}
console.log(`\nRESULT ${right}/${all} = ${Math.round(100*right/all)}% right, ${invented} extra`);process.exit(right/all>=0.5?0:1);
