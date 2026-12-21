// READ-ONLY inspection of the service databases.
const path=require('path'),fs=require('fs');const B=process.argv[2];
const mysql=require(path.join(B,'node_modules/mysql2/promise'));
const parse=f=>Object.fromEntries(fs.readFileSync(f,'utf8').split(/\r?\n/).filter(l=>/^[A-Z_0-9]+=/.test(l)).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^["']|["']$/g,'')]}));
(async()=>{let first=true;
for(const s of ['lead','rfp','opportunity','approval','assignment','document','compliance']){
 const e=parse(path.join(B,`apps/${s}-service/.env`));let c;
 try{c=await mysql.createConnection({host:e.DB_HOST,port:+(e.DB_PORT||3306),user:e.DB_USER,password:e.DB_PASSWORD,database:`${s}_db`,connectTimeout:15000});
 await c.query('SET SESSION TRANSACTION READ ONLY');
 const q=async x=>(await c.query(x))[0];
 const [id]=await q('select current_user() u, database() d, version() v');const ssl=await q("show status like 'Ssl_cipher'");
 console.log(`\n## ${s}: ${id.u.replace(/@.*/,'')} ${id.d} v${id.v} tls=${ssl[0].Value}`);
 if(first){first=false;for(const g of await q('show grants'))console.log('  GRANT:',Object.values(g)[0].replace(/@.*$/,m=>m.replace(/IDENTIFIED.*/,'')));console.log('  schemas:',(await q('show databases')).map(r=>Object.values(r)[0]).join(', '));}
 const t=(await q('show tables')).map(r=>Object.values(r)[0]);const out=[];
 for(const n of t)out.push(`${n}=${(await q('select count(*) n from `'+n+'`'))[0].n}`);console.log('  '+out.join('  '));
 if(s==='assignment'){console.log('  rfp_requirements cols:',(await q('show columns from rfp_requirements')).map(r=>r.Field).join(','));console.log('  idx:',[...new Set((await q('show index from rfp_requirements')).map(r=>`${r.Key_name}${r.Non_unique?'':'(U)'}`))].join(','));}
 for(const n of t.filter(x=>/migration/i.test(x)&&!/metadata/i.test(x)))try{console.log('  '+n+' latest:',(await q('select name from `'+n+'` order by id desc limit 4')).map(r=>r.name).join(', '))}catch(x){}
 }catch(x){console.log(`\n## ${s}: ERROR ${x.code||''} ${String(x.message).replace(/mysql-[\w.-]+/g,'<host>')}`)}finally{if(c)await c.end().catch(()=>{})}
}})();
