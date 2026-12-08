import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { AUDIT_SCHEMA, AUDIT_PAGES, createAifSecurityAudit, deviceInfo, deviceCookieToken, safeProductSearch, resultCount, routeTemplate, buildEventFilter } from '../api/lib/aifSecurityAudit.js';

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
 if(sql.includes('WITH touched AS (UPDATE aif_security_sessions')){rows.pulse=args;return result();}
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
const privateReq=baseReq({originalUrl:'/api/aif/shop-customers?search=PERSONAL_NAME',route:{path:'/shop-customers'},query:{search:'PERSONAL_NAME'},session:admin,auditSessionKey:'hash:one'});const privateRes=fakeRes();audit.middleware(privateReq,privateRes,()=>privateRes.json({items:[]}));await audit.flush();eq(rows.events.at(-1).event_type,'business_search_empty');eq(rows.events.at(-1).search_term,null);ok(!JSON.stringify(rows.events.at(-1)).includes('PERSONAL_NAME'));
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
eq((await call('POST','/api/auth/audit-view',{...adminReq,body:{kind:'pulse',page:'warehouse',seconds:99,visibleSeconds:15}})).data.ok,true);eq(rows.pulse[2],15);eq(rows.pulse[7],15);ok(typeof rows.pulse[6]==='string'&&rows.pulse[6].length===64);
const allEvents=JSON.stringify(rows.events);ok(!allEvents.includes(password));ok(!allEvents.includes(token));ok(!allEvents.includes(token2));ok(!allEvents.includes('PERSONAL_NAME'));ok(!allEvents.includes('AB123CD4'));
const index=readFileSync(new URL('../index.js',import.meta.url),'utf8'),appSource=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8'),users=readFileSync(new URL('../src/pages/AllInUsers.tsx',import.meta.url),'utf8');
eq((index.match(/securityAudit\.open\(req, res, sid, session, "login"\)/g)||[]).length,2);ok(index.includes('securityAudit.end(key, "idle_logout")'));ok(index.includes('"manual_logout"'));ok(index.includes('AIF_SECURITY_AUDIT_ENABLED === "1"'));ok(appSource.includes('useAifSecurityAudit'));ok(appSource.includes('screen.name === "securityaudit" && session.role === "admin"'));ok(users.includes('#allinsecurityaudit'));
audit.stop();
const disabled=createAifSecurityAudit({pool:null,secret:'',enabled:false,sessionKey:()=>{throw Error('must not run');}});eq(await disabled.open(req1,fakeRes(),'test',admin),false);eq(await disabled.ensure(),false);let nextCalled=false;disabled.middleware(req1,fakeRes(),()=>{nextCalled=true;});ok(nextCalled);disabled.stop();
console.log(`AIF SECURITY AUDIT V1: ${checks} assertions passed. Actual audit module + mocked DB and HTTP; NO real DB writes.`);
