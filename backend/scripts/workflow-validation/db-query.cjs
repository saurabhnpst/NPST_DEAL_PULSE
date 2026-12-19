const path=require('path'),fs=require('fs');const B=process.cwd();const mysql=require(path.join(B,'node_modules/mysql2/promise'));
const P=f=>Object.fromEntries(fs.readFileSync(f,'utf8').split(/\r?\n/).filter(l=>/^[A-Z_0-9]+=/.test(l)).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1)]}));
(async()=>{const e=P('apps/assignment-service/.env');const c=await mysql.createConnection({host:e.DB_HOST,port:+(e.DB_PORT||3306),user:e.DB_USER,password:e.DB_PASSWORD,dateStrings:true});
await c.query('SET SESSION TRANSACTION READ ONLY');for(const q of process.argv.slice(2)){try{console.log('>',q);console.table((await c.query(q))[0])}catch(x){console.log('ERR',x.message)}}await c.end()})();
