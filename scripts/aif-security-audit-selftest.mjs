import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { runInNewContext } from 'node:vm';
import crypto, { randomUUID } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { AUDIT_SCHEMA, AUDIT_PAGES, createAifSecurityAudit, deviceInfo, deviceCookieToken, safeProductSearch, resultCount, routeTemplate, buildEventFilter, effectiveDeviceCategory, AUDIT_EVENT_TYPES, validSessionSql, EXPIRE_IDLE_SQL, CLEAN_EXPIRED_AUTH_SQL } from '../api/lib/aifSecurityAudit.js';

let checks=0;
function eq(a,b){assert.deepEqual(a,b);checks++;}
function ok(v){assert.ok(v);checks++;}
const secret='synthetic-audit-secret-never-a-real-password';
const password='synthetic-admin-password';
const sid='s_'+('a'.repeat(24));
const token='b'.repeat(64),token2='c'.repeat(64);
const baseReq=(over={})=>({method:'GET',originalUrl:'/api/aif/shop-sales/catalog?search=JACKET',baseUrl:'/api/aif',route:{path:'/shop-sales/catalog'},headers:{'user-agent':'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0','cookie':`sid=${sid}; aif_audit_device_v1=${token}`},socket:{remoteAddress:'::ffff:192.0.2.1'},query:{search:'JACKET'},body:{},params:{},...over});
const fakeRes=()=>{const r=new EventEmitter();r.statusCode=200;r.cookies=[];r.headers={};r.setHeader=(k,v)=>{r.headers[k]=v;};r.append=(k,v)=>{r.cookies.push([k,v]);};r.status=(v)=>{r.statusCode=v;return r;};r.end=function(){r.emit('finish');return r;};r.json=function(data){r.data=data;return r.end();};return r;};
eq(deviceCookieToken(baseReq()),token);eq(deviceCookieToken(baseReq({headers:{cookie:'aif_audit_device_v1=123'}})),null);
eq(deviceInfo(baseReq()),{browser:'Chrome',os:'Windows',deviceType:'desktop',ip:'192.0.2.1',ipSource:'socket_peer'});
const spoof=baseReq({headers:{'cf-connecting-ip':'203.0.113.8','user-agent':'Mozilla/5.0 (iPhone) Safari/605.1'}});
eq(deviceInfo(spoof).ip,'192.0.2.1');eq(deviceInfo(spoof,'cf-connecting-ip').ip,'203.0.113.8');eq(deviceInfo(spoof).deviceType,'mobile');
eq(deviceInfo(baseReq({headers:{'cf-connecting-ip':'1.2.3.4, 5.6.7.8'}}),'cf-connecting-ip').ip,'192.0.2.1');
for(const v of ['AB123CD4','12345678',password,'jelszó: test','a@b.com','https://example.org','s_'+('a'.repeat(24)),'a'.repeat(64)])eq(safeProductSearch(baseReq({query:{search:v}}),'/api/aif/shop-sales/catalog',password),'[kitakarva]');
for(const v of ['GRAMMY','5905700728054','198635622329','4FWAW26TFTRM1462'])eq(safeProductSearch(baseReq({query:{search:v}}),'/api/aif/shop-sales/catalog',password),v);
eq(safeProductSearch(baseReq({query:{search:'Personal Name'}}),'/api/aif/shop-customers',password),null);
eq(safeProductSearch(baseReq({query:{search:'Personal Name'}}),'/api/aif/shop-returns/sales',password),'[keresés, részletek nélkül]');
eq(safeProductSearch(baseReq({body:{code:'5905700728054'}}),'/api/aif/opening-inventory/scan',password),'5905700728054');
eq(resultCount({items:[]}),0);eq(resultCount({items:[1,2],count:100}),2);eq(resultCount({ok:false,error:'secret'}),null);eq(routeTemplate(baseReq()),'/api/aif/shop-sales/catalog');eq(routeTemplate(baseReq({route:null,originalUrl:'/api/private/SECRET'})),'/api/[ismeretlen végpont]');
const injection="' OR 1=1 --";const f=buildEventFilter({q:injection,role:'admin',sunday:'1',outside:'1',workStart:'09:00',workEnd:'18:00',from:'2026-12-01',to:'2026-12-08',limit:9999,offset:-99});ok(!f.where.includes(injection));ok(f.params.includes('%'+injection+'%'));ok(f.where.includes('Europe/Bucharest'));ok(f.where.includes('ISODOW'));eq(f.limit,100);eq(f.offset,0);eq(buildEventFilter({from:'2026-02-31'}).params,[]);ok(AUDIT_PAGES.includes('securityaudit'));

// Model the persistent storage boundary; no connection to a database is used.
const rows={sessions:new Map(),devices:new Map(),events:[],auth:new Map(),ends:[],queries:[]};
function result(list=[]){return {rows:list,rowCount:list.length};}
async function query(sql,args=[]){rows.queries.push({sql,args});
 if(sql===AUDIT_SCHEMA||/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql)||sql.includes('pg_advisory_xact_lock'))return result();
 if(sql.startsWith('SELECT id FROM aif_security_sessions WHERE auth_key='))return result(rows.sessions.has(args[0])?[rows.sessions.get(args[0])]:[]);
 if(sql.startsWith('SELECT created_at,last_user_activity_at FROM app_sessions'))return result(rows.auth.has(args[0])?[rows.auth.get(args[0])]:[]);
 if(sql.includes('INSERT INTO aif_security_devices(id,device_key')){if(!rows.devices.has(args[1]))rows.devices.set(args[1],{id:args[0],category:'unknown'});return result([rows.devices.get(args[1])]);}
 if(sql.includes('INSERT INTO aif_security_sessions(id,auth_key')){rows.sessions.set(args[1],{id:args[0],auth_key:args[1],device_id:args[2],credential_id:args[3],role:args[4],actor:args[5]});return result();}
 if(sql.includes('jsonb_to_recordset')){rows.events.push(...JSON.parse(args[0]));return result();}
 if(sql.includes('s.device_id IS DISTINCT FROM'))return result([...rows.sessions.values()].filter(s=>s.credential_id===args[0]&&s.auth_key!==args[1]&&s.device_id!==args[2]&&rows.auth.has(s.auth_key)).map(s=>({...s,label:'Known test device',recently_active:true})));
 if(sql.includes('WHERE s.device_id=$1 AND s.auth_key<>$2'))return result([...rows.sessions.values()].filter(s=>s.device_id===args[0]&&s.auth_key!==args[1]&&rows.auth.has(s.auth_key)));
 if(sql.includes('WITH target AS (SELECT id,end_reason')){rows.ends.push(args);return result();}
 if(sql.startsWith('SELECT session_data FROM app_sessions'))return result(rows.auth.has(args[0])?[{session_data:rows.auth.get(args[0]).session_data}]:[]);
 if(sql.includes('WITH touched AS (UPDATE aif_security_sessions')||sql.includes('WITH locked AS (SELECT id,CASE WHEN last_pulse_bucket=')){rows.pulse=args;return result();}
 if(sql.includes('AS valid_sessions,'))return result([{valid_sessions:3,recently_active:2}]);
 if(sql.includes('WITH changed AS (UPDATE aif_security_devices'))return result([{id:args[0],label:args[1],category:args[2]}]);
 return result();
}
const pool={query,connect:async()=>({query,release(){}})};
const audit=createAifSecurityAudit({pool,secret,adminPassword:password,enabled:true,secureCookie:()=>true,sessionKey:s=>'hash:'+s,scopeMatches:(req,s)=>req.headers?.scope==='scope:'+s,getSid:req=>req.sid,allowedOrigin:req=>req.originAllowed!==false});
const admin={role:'admin',actor:'ADMIN'},seller={role:'shop',actor:'TEST SELLER',shopId:'csikszereda',codeId:randomUUID()};
const auth=(s,session)=>rows.auth.set('hash:'+s,{created_at:new Date().toISOString(),last_user_activity_at:new Date().toISOString(),session_data:session});
const req1=baseReq(),res1=fakeRes();auth('one',admin);await audit.open(req1,res1,'one',admin,'login',true);eq(rows.events.at(-1).event_type,'login_success');eq(rows.events.at(-1).credential_id,'admin:shared');eq(rows.devices.size,1);
const req2=baseReq({headers:{cookie:`aif_audit_device_v1=${token2}`}});auth('two',admin);await audit.open(req2,fakeRes(),'two',admin,'login',true);ok(rows.events.some(e=>e.event_type==='parallel_login'&&e.auth_key==='hash:two'));eq(rows.devices.size,2);
const beforeParallel=rows.events.filter(e=>e.event_type==='parallel_login').length;auth('three',seller);await audit.open(req1,fakeRes(),'three',seller,'login',true);eq(rows.events.filter(e=>e.event_type==='parallel_login').length,beforeParallel);ok(rows.events.some(e=>e.event_type==='same_browser_login'&&e.auth_key==='hash:three'));eq(rows.devices.size,2);
const before=rows.events.length;await audit.open(req1,fakeRes(),'three',seller,'existing',true);eq(rows.events.length,before);
const newDeviceReq=baseReq({headers:{cookie:'sid=test'}}),newDeviceRes=fakeRes();auth('four',seller);await audit.open(newDeviceReq,newDeviceRes,'four',seller,'login',true);ok(newDeviceRes.cookies[0][1].includes('HttpOnly'));ok(newDeviceRes.cookies[0][1].includes('Secure'));ok(newDeviceRes.cookies[0][1].includes('SameSite=Lax'));const newToken=newDeviceRes.cookies[0][1].match(/=([a-f0-9]{64})/)[1];ok(!JSON.stringify(rows.events).includes(newToken));ok(!JSON.stringify([...rows.devices.keys()]).includes(newToken));
await audit.end('hash:three','idle_logout');await audit.end('hash:two','manual_logout');eq(rows.ends.map(e=>e[1]),['idle_logout','manual_logout']);
const failure=baseReq({method:'POST',originalUrl:'/api/auth/login',route:{path:'/api/auth/login'},baseUrl:'',body:{kind:'admin',password,code:'AB123CD4'}});const failureRes=fakeRes();audit.middleware(failure,failureRes,()=>failureRes.status(401).json({error:password}));await audit.flush();const fail=rows.events.at(-1);eq(fail.event_type,'login_failed');eq(fail.role,'admin');eq(fail.actor,undefined);ok(!JSON.stringify(fail).includes(password));ok(!JSON.stringify(fail).includes('AB123CD4'));ok(!JSON.stringify(fail).includes(token));
const searchReq=baseReq({session:seller,auditSessionKey:'hash:three'});const searchRes=fakeRes();audit.middleware(searchReq,searchRes,()=>searchRes.json({ok:true,items:[]}));await audit.flush();eq(rows.events.at(-1).event_type,'product_search_empty');eq(rows.events.at(-1).result_count,0);eq(rows.events.at(-1).search_term,'JACKET');
const errorRes=fakeRes();audit.middleware(searchReq,errorRes,()=>errorRes.status(503).json({error:password}));await audit.flush();eq(rows.events.at(-1).event_type,'product_search_error');ok(!JSON.stringify(rows.events.at(-1)).includes(password));
const privateReq=baseReq({originalUrl:'/api/aif/shop-customers?search=PERSONAL_NAME',route:{path:'/shop-customers'},query:{search:'PERSONAL_NAME'},session:admin,auditSessionKey:'hash:one'});const privateRes=fakeRes();const privateBefore=rows.events.length;audit.middleware(privateReq,privateRes,()=>privateRes.json({items:[]}));await audit.flush();eq(rows.events.length,privateBefore);ok(!JSON.stringify(rows.events).includes('PERSONAL_NAME'));
const routes=new Map(),app={get:(path,...handlers)=>routes.set('GET '+path,handlers),post:(path,...handlers)=>routes.set('POST '+path,handlers),patch:(path,...handlers)=>routes.set('PATCH '+path,handlers)};
audit.register(app,fn=>fn);
const call=async(method,path,req)=>{const res=fakeRes(),h=routes.get(method+' '+path);let i=0;async function next(){if(h[i])return h[i++](req,res,next);}await next();return res;};
const adminReq=baseReq({sid:'one',headers:{scope:'scope:one'},query:{},method:'GET'});const shopReq=baseReq({sid:'three',headers:{scope:'scope:three'},query:{},method:'GET'});
eq((await call('GET','/api/admin/security-audit/overview',adminReq)).data.ok,true);
eq((await call('GET','/api/admin/security-audit/overview',shopReq)).statusCode,403);
eq((await call('GET','/api/admin/security-audit/overview',baseReq({headers:{'x-admin-secret':password},sid:null,query:{}}))).statusCode,401);
eq((await call('GET','/api/admin/security-audit/overview',{...adminReq,headers:{scope:'wrong'}})).statusCode,409);
eq((await call('PATCH','/api/admin/security-audit/devices/:id',{...adminReq,originAllowed:false,params:{id:randomUUID()},body:{label:'PC',category:'shop'}})).statusCode,403);
eq((await call('PATCH','/api/admin/security-audit/devices/:id',{...shopReq,params:{id:randomUUID()},body:{label:'PC',category:'shop'}})).statusCode,403);
eq((await call('PATCH','/api/admin/security-audit/devices/:id',{...adminReq,params:{id:randomUUID()},body:{label:password,category:'shop'}})).statusCode,400);
eq((await call('PATCH','/api/admin/security-audit/devices/:id',{...adminReq,params:{id:randomUUID()},body:{label:'Csik PC',category:'shop'}})).data.ok,true);
eq((await call('POST','/api/auth/audit-view',{...shopReq,body:{kind:'pulse',page:'securityaudit',seconds:99,visibleSeconds:99}})).statusCode,403);
eq((await call('POST','/api/auth/audit-view',{...shopReq,body:{kind:'pulse',page:'magazintargusale',seconds:99,visibleSeconds:99}})).statusCode,403);
eq((await call('POST','/api/auth/audit-view',{...adminReq,headers:{scope:'invalid'},body:{kind:'pulse',page:'warehouse',seconds:99,visibleSeconds:99}})).statusCode,401);
eq((await call('POST','/api/auth/audit-view',{...adminReq,body:{kind:'pulse',page:'warehouse',seconds:99,visibleSeconds:15}})).data.ok,true);eq(rows.pulse[2],15);eq(rows.pulse[6],15);ok(Number.isInteger(rows.pulse[5]));
const allEvents=JSON.stringify(rows.events);ok(!allEvents.includes(password));ok(!allEvents.includes(token));ok(!allEvents.includes(token2));ok(!allEvents.includes('PERSONAL_NAME'));ok(!allEvents.includes('AB123CD4'));
const index=readFileSync(new URL('../index.js',import.meta.url),'utf8'),appSource=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
eq((index.match(/securityAudit\.open\(req, res, sid, session, "login"\)/g)||[]).length,2);ok(index.includes('securityAudit.end(key, "idle_logout", deleted.rows[0].idle_at)'));ok(index.includes('"manual_logout"'));ok(index.includes('AIF_SECURITY_AUDIT_ENABLED === "1"'));ok(appSource.includes('useAifSecurityAudit'));ok(appSource.includes('screen.name === "securityaudit" && session.role === "admin"'));if(existsSync(new URL('../src/pages/AllInUsers.tsx',import.meta.url)))ok(readFileSync(new URL('../src/pages/AllInUsers.tsx',import.meta.url),'utf8').includes('#allinsecurityaudit'));
// V3 regression: real application middleware only records meaningful events.
for (const path of ['/api/cars','/api/vacations','/api/aif/meta','/api/admin/security-audit/overview','/api/admin/security-audit/events','/api/auth/me','/api/aif/shop-sales','/api/aif/stock?location=main_warehouse']) {
 const req=baseReq({originalUrl:path,query:{},session:admin,auditSessionKey:'hash:one'});const res=fakeRes();const n=rows.events.length;
 audit.middleware(req,res,()=>res.json({ok:true,items:[1]}));await audit.flush();eq(rows.events.length,n);
}
const repeatBefore=rows.events.length;audit.middleware(searchReq,fakeRes(),()=>{});
const repeat=fakeRes();audit.middleware(searchReq,repeat,()=>repeat.json({ok:true,items:[]}));await audit.flush();eq(rows.events.length,repeatBefore);
for (const [label,c,expected] of [['GURU','unknown','other'],['GURU',null,'other'],['','unknown','unknown'],['  ','unknown','unknown'],['Csik','shop','shop'],['Phone','owner','owner']])eq(effectiveDeviceCategory(label,c),expected);
const named=await call('PATCH','/api/admin/security-audit/devices/:id',{...adminReq,params:{id:randomUUID()},body:{label:'GURU',category:'unknown'}});eq(named.data.item.category,'other');eq(named.data.item.label,'GURU');
for(const type of ['api_read','api_write','api_error','page_activity','session_observed','business_search_empty'])ok(!AUDIT_EVENT_TYPES.includes(type));
ok(buildEventFilter({unknown:'1'}).where.includes('btrim(d.label)'));ok(buildEventFilter({}).where.includes('e.event_type IN'));
const viewBefore=rows.events.length;
eq((await call('POST','/api/auth/audit-view',{...adminReq,body:{kind:'open',page:'users',visitId:randomUUID()}})).statusCode,200);ok(rows.queries.at(-1).sql.includes("SELECT 'page_open'"));
eq((await call('POST','/api/auth/audit-view',{...adminReq,body:{kind:'pulse',page:'users',seconds:10,visibleSeconds:15}})).statusCode,200);ok(rows.queries.at(-1).sql.includes('INSERT INTO aif_security_page_totals'));ok(!rows.queries.at(-1).sql.includes('INSERT INTO aif_security_events'));eq(rows.events.length,viewBefore);
ok(validSessionSql().includes("interval '10 minutes'"));ok(validSessionSql('a').includes('a.last_user_activity_at'));ok(EXPIRE_IDLE_SQL.includes("'idle_logout'"));ok(EXPIRE_IDLE_SQL.includes('DELETE FROM app_sessions'));ok(EXPIRE_IDLE_SQL.includes('INSERT INTO aif_security_events'));ok(CLEAN_EXPIRED_AUTH_SQL.includes("session_data->>'role'='shop'"));
ok(index.includes('Math.min(expiresMs, idleUntil, Date.now() + SESSION_CACHE_MS)'));ok(index.includes("WHERE session_key=$1 AND ${validSessionSql()} AND session_data->>'role'='shop'"));ok(index.includes('else await sessionPool.query(CLEAN_EXPIRED_AUTH_SQL)'));
const ui=readFileSync(new URL('../src/pages/AllInSecurityAudit.tsx',import.meta.url),'utf8');ok(ui.includes('e.event_type==="page_open"&&e.page?pageName(e.page):eventName(e.event_type)'));ok(!ui.includes('HTTP ${e.status}'));ok(!ui.includes('JSON.stringify(e.details'));ok(ui.includes('category(s.device_category,s.device_label)'));ok(ui.includes('effectiveCategory(d.category,d.label)'));ok(ui.includes('AuditDatePicker'));ok(ui.includes('AuditTimePicker'));
// Execute the actual session functions in an isolated VM with a synthetic clock.
// This verifies the cached and DB-backed paths; PostgreSQL itself is not mocked as verified SQL execution.
const authFns=index.slice(index.indexOf('function cacheSession('),index.indexOf('const captureShopifyWebhookRawBody'));
let clock=Date.parse('2026-12-08T12:00:00Z'),dbReads=0;
const fakeClock=class extends Date {static now(){return clock;}};
const authState=new Map(),sessionCache=new Map();
const fakeSessionPool={query:async(sql,args)=>{
 dbReads++;const row=authState.get(args[0]);
 if(sql.startsWith('SELECT 1 FROM app_sessions'))return result(row&&row.expires_at.getTime()>clock&&(row.session_data.role!=='shop'||row.last_user_activity_at.getTime()>clock-600000)?[{}]:[]);
 if(sql.startsWith('UPDATE app_sessions')){
  ok(sql.includes(validSessionSql()));
  if(!row||row.expires_at.getTime()<=clock||(row.session_data.role==='shop'&&row.last_user_activity_at.getTime()<=clock-600000))return result();
  row.expires_at=new Date(clock+86400000);return result([row]);
 }
 throw Error('Unexpected mocked auth SQL');
}};
const vm=runInNewContext(authFns+'\n;({cacheSession,loadSession})',{Date:fakeClock,sessionCache,SHOP_IDLE_MS:600000,SESSION_CACHE_MS:60000,SESSION_TTL_MS:86400000,sessionStorageKey:x=>x,ensureSessionStore:async()=>{},sessionPool:fakeSessionPool,validSessionSql});
const initialClock=clock;
const shopRow={session_data:seller,expires_at:new Date(initialClock+86400000),last_user_activity_at:new Date(initialClock)};
authState.set('seller-boundary',shopRow);
clock=initialClock+580000;
vm.cacheSession('seller-boundary',seller,shopRow.expires_at,shopRow.last_user_activity_at);
eq(sessionCache.get('seller-boundary').cacheUntil,initialClock+600000);
clock=initialClock+599999;eq(await vm.loadSession('seller-boundary'),seller);eq(dbReads,0);
clock=initialClock+600000;eq(await vm.loadSession('seller-boundary'),null);eq(dbReads,1);
clock=initialClock+601000;eq(await vm.loadSession('seller-boundary',{fresh:true}),null);
// A different tab sent legitimate activity before the previous cached cutoff.
shopRow.last_user_activity_at=new Date(initialClock+590000);
eq(await vm.loadSession('seller-boundary'),seller);ok(sessionCache.get('seller-boundary').cacheUntil>clock);
const adminRow={session_data:admin,expires_at:new Date(initialClock+86400000),last_user_activity_at:new Date(initialClock)};
authState.set('admin-boundary',adminRow);eq(await vm.loadSession('admin-boundary'),admin);
// A revoked session must not be accepted by another process with a warm cache.
authState.delete('admin-boundary');eq(await vm.loadSession('admin-boundary',{verify:true}),null);ok(!sessionCache.has('admin-boundary'));
// Exercise the actual V4 transaction and cookie handling against a fake DB.
const saveSource=index.slice(index.indexOf('async function saveSession('),index.indexOf('async function loadSession('));
const calls=[],revokedEnds=[],fakeCache=new Map([['hash:old',{}]]);
const fakeClient={query:async(sql,args)=>{calls.push({sql,args});if(sql.startsWith('DELETE FROM app_sessions'))return result([{session_key:'hash:old',role:'admin',expires_at:new Date(Date.now()+60000),idle_at:new Date()}]);if(sql.startsWith('INSERT INTO app_sessions'))return result([{created_at:new Date(),expires_at:new Date(Date.now()+60000),last_user_activity_at:new Date()}]);return result();},release(){calls.push({sql:'RELEASE'});}};
const save=runInNewContext(saveSource+'\n;saveSession',{crypto,Date,SESSION_SECRET:'synthetic-auth-secret',auditSecret:secret,auditEnabled:true,securityAudit:{stats:{ready:true},end:async(...a)=>revokedEnds.push(a)},ensureSessionStore:async()=>{},sessionPool:{connect:async()=>fakeClient},sessionStorageKey:x=>'hash:'+x,getSid:()=> 'old',deviceCookieToken:()=>token,secureCookieEnabled:()=>true,SESSION_TTL_MS:86400000,sessionCache:fakeCache,cacheSession:(k,v)=>fakeCache.set(k,v)});
await save('new',admin,req1,fakeRes());
eq(calls[0].sql,'BEGIN');ok(calls[1].sql.includes('pg_advisory_xact_lock'));ok(!calls[2].sql.includes("a.session_data->>'role'=$3"));eq(calls[2].args[0],'hash:old');ok(typeof calls[2].args[2]==='string'&&calls[2].args[2].length===64);ok(calls[2].sql.includes('d.device_key=$3'));ok(calls[3].sql.includes('browser_key'));eq(calls[4].sql,'COMMIT');eq(calls[5].sql,'RELEASE');eq(revokedEnds[0][1],'replaced_login');ok(!fakeCache.has('hash:old'));eq(fakeCache.get('hash:new'),admin);
const unlockBefore=rows.events.length;await audit.reauthenticated(req1,'three',seller);await audit.flush();eq(rows.events.length,unlockBefore+1);eq(rows.events.at(-1).event_type,'admin_unlock');ok(!JSON.stringify(rows.events.at(-1)).includes(token));
const observer=readFileSync(new URL('../src/lib/aif/securityAudit.ts',import.meta.url),'utf8');ok(observer.includes('visitId,seconds:active'));ok(observer.includes('requestAnimationFrame(reportOpen)'));ok(appSource.includes('<AifSecurityPageObserver'));ok(appSource.indexOf('<AifSecurityPageObserver')<appSource.indexOf('</Suspense>'));ok(appSource.includes('setAutomaticLanding(nextSession.role === "admin" && nextScreen.name === "home")'));
eq(resultCount({items:[],total:42}),42);eq(resultCount({items:[],ok:false}),null);
await audit.sweep();ok(rows.queries.some(q=>q.sql===EXPIRE_IDLE_SQL));ok(rows.queries.some(q=>q.sql.includes('DELETE FROM aif_security_page_totals')));
eq(safeProductSearch(baseReq({query:{search:'96385074'}}),'/api/aif/shop-sales/catalog',password),'96385074');
const positive=fakeRes();audit.middleware(searchReq,positive,()=>positive.json({ok:true,items:[{id:1}]}));await audit.flush();eq(rows.events.at(-1).event_type,'product_search');eq(rows.events.at(-1).result_count,1);eq(positive.headers['Cache-Control'],'no-store');
ok(index.includes('pg_advisory_xact_lock(hashtext($1))'));ok(index.includes('"replaced_login"'));ok(index.includes('body.reauthenticate === true'));ok(index.includes('reauthenticated:true'));ok(index.includes('a.browser_key=$2'));ok(index.includes('loadSession(sid, { fresh: true })'));ok(observer.includes('if(opened){tick();flushPartial(true);}'));
// V4.1: grouped API access and parameterized history; no merging of auth rows.
const grouped=await call('GET','/api/admin/security-audit/session-groups',{...adminReq,query:{q:"test' OR 1=1",role:'shop',active:'1',offset:'50'}});
eq(grouped.statusCode,200);eq(grouped.data.ok,true);
const groupSql=rows.queries.at(-1);ok(groupSql.sql.includes('GROUP BY credential_id'));ok(groupSql.sql.includes('HAVING count(*) FILTER(WHERE valid)>0'));ok(groupSql.sql.includes('LIMIT $'));ok(groupSql.args.includes("%test' OR 1=1%"));ok(!groupSql.sql.includes("test' OR 1=1"));
eq((await call('GET','/api/admin/security-audit/session-groups',shopReq)).statusCode,403);
const history=await call('GET','/api/admin/security-audit/sessions',{...adminReq,query:{credentialId:'admin:shared'}});eq(history.data.ok,true);ok(rows.queries.at(-1).sql.includes('s.credential_id=$1'));eq(rows.queries.at(-1).args[0],'admin:shared');
for(const module of ['search','stock','reserved','transfers','returns','receipts','summary','vacations','clients','clientnew','shopify']) {
 eq((await call('POST','/api/auth/audit-view',{...shopReq,body:{kind:'open',page:'magazinciuc_'+module,visitId:randomUUID()}})).statusCode,200);
 eq((await call('POST','/api/auth/audit-view',{...shopReq,body:{kind:'open',page:'magazintargu_'+module,visitId:randomUUID()}})).statusCode,403);
}
eq((await call('POST','/api/auth/audit-view',{...shopReq,body:{kind:'open',page:'magazinciuc_unknown',visitId:randomUUID()}})).statusCode,400);
const clientSearch={...adminReq,body:{kind:'search',page:'warehouse',search:'SYNTHETIC-JACKET',resultCount:2}};
eq((await call('POST','/api/auth/audit-view',clientSearch)).statusCode,200);await audit.flush();eq(rows.events.at(-1).event_type,'product_search');eq(rows.events.at(-1).result_count,2);eq(rows.events.at(-1).details.source,'warehouse_browser_result');
const searchBefore=rows.events.length;await call('POST','/api/auth/audit-view',clientSearch);await audit.flush();eq(rows.events.length,searchBefore);
eq((await call('POST','/api/auth/audit-view',{...clientSearch,body:{...clientSearch.body,resultCount:0}})).statusCode,400);
eq((await call('POST','/api/auth/audit-view',{...clientSearch,body:{...clientSearch.body,search:password}})).statusCode,200);await audit.flush();eq(rows.events.at(-1).search_term,'[kitakarva]');ok(!JSON.stringify(rows.events).includes(password));
eq((await call('POST','/api/auth/audit-view',{...shopReq,body:{...clientSearch.body,page:'magazinciuc_search'}})).statusCode,403);
eq((await call('POST','/api/auth/audit-view',{...clientSearch,headers:{scope:'invalid'}})).statusCode,401);
await call('POST','/api/auth/audit-view',{...adminReq,body:{kind:'pulse',page:'users',seconds:10,visibleSeconds:15}});ok(rows.queries.at(-1).sql.includes('FOR UPDATE'));ok(rows.queries.at(-1).sql.includes('30-used'));ok(rows.queries.at(-1).sql.includes('last_pulse_visible_seconds'));
ok(ui.includes('session-groups'));ok(ui.includes('toggleGroup(g.credential_id)'));ok(ui.includes('unobserved_auth_sessions'));ok(observer.includes('d?.scope!==scope'));
for(const name of ['AllInMagazinCiuc','AllInMagazinTargu','AllInWarehouse']){const source=readFileSync(new URL('../src/pages/'+name+'.tsx',import.meta.url),'utf8');ok(name==='AllInWarehouse'?source.includes('reportAifWarehouseResult(auditScope,'):source.includes('useAifAuditSubpage('));}
audit.stop();
const disabled=createAifSecurityAudit({pool:null,secret:'',enabled:false,sessionKey:()=>{throw Error('must not run');}});eq(await disabled.open(req1,fakeRes(),'test',admin),false);eq(await disabled.ensure(),false);let nextCalled=false;disabled.middleware(req1,fakeRes(),()=>{nextCalled=true;});ok(nextCalled);disabled.stop();
console.log(`AIF SECURITY AUDIT V4.1: ${checks} assertions passed. Actual audit module + mocked DB and HTTP; NO real DB writes.`);
