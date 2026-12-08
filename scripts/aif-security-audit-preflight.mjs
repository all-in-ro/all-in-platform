// READ ONLY. Never prints a password, cookie, secret, personal data or session key.
import pg from 'pg';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const expected={app_sessions:['session_key','session_data','created_at','last_seen_at','expires_at','last_user_activity_at'],aif_security_devices:['id','device_key','label','category','location_label','last_seen_at'],aif_security_sessions:['id','auth_key','device_id','credential_id','role','started_at','origin','ended_at','end_reason','last_activity_at'],aif_security_events:['id','happened_at','event_type','session_id','device_id','role','search_term','result_count','active_seconds','visible_seconds','dedup_key']};
const flag=process.env.AIF_SECURITY_AUDIT_ENABLED==='1';
const secret=String(process.env.AIF_SECURITY_AUDIT_SECRET||'');
const configured=Boolean(process.env.ADMIN_PASSWORD && process.env.SESSION_SECRET && process.env.ADMIN_PASSWORD!=='allinboss-123' && process.env.SESSION_SECRET!=='dev-secret-change-me');
const separate=secret.length>=32&&secret!==process.env.ADMIN_PASSWORD&&secret!==process.env.SESSION_SECRET;
console.log('===== AIF SECURITY AUDIT V1 — READ ONLY =====');
console.log('Audit requested:',flag,'| Existing auth configured (not defaults):',configured,'| Separate audit secret configured:',separate);
console.log('Trusted IP header configured:',Boolean(process.env.AIF_SECURITY_AUDIT_TRUST_PROXY_HEADER),'(verify ingress independently; not automatically trusted)');
for(const name of ['../index.js','../api/lib/aifSecurityAudit.js'])console.log(name,'SHA256',createHash('sha256').update(readFileSync(new URL(name,import.meta.url))).digest('hex'));
const client=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:15000});
try{
 await client.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await client.query("SET LOCAL statement_timeout='10s'");
 const tableNames=Object.keys(expected);
 const meta=await client.query(`SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=ANY($1::text[])`,[tableNames]);
 const found=new Map(tableNames.map(name=>[name,new Set()]));for(const row of meta.rows)found.get(row.table_name)?.add(row.column_name);
 let failures=0;
 for(const table of tableNames){const actual=found.get(table),missing=expected[table].filter(col=>!actual.has(col));if(!actual.size&&table!=='app_sessions'&&!flag){console.log(table+': not installed yet (expected before activation)');continue;}if(missing.length){console.log(table+': MISSING '+missing.join(', '));failures++;}else console.log(table+': OK');}
 if(found.get('app_sessions').size&&expected.app_sessions.every(c=>found.get('app_sessions').has(c))){const current=await client.query(`SELECT session_data->>'role' AS role,count(*)::int AS valid_sessions FROM app_sessions WHERE expires_at>now() GROUP BY 1 ORDER BY 1`);console.log('Current session counts (no identities):');console.table(current.rows);}
 if(found.get('aif_security_events').size&&expected.aif_security_events.every(c=>found.get('aif_security_events').has(c))){const r=await client.query(`SELECT event_type,count(*)::int AS events FROM aif_security_events WHERE happened_at>=now()-interval '30 days' GROUP BY event_type ORDER BY event_type`);console.log('Recent audit counts (no identities):');console.table(r.rows);const age=await client.query(`SELECT count(*)::int AS older_than_30_days FROM aif_security_events WHERE happened_at<now()-interval '30 days'`);console.table(age.rows);}
 if(flag&&(!separate||!configured)){console.log('BLOCKER: audit activation config is incomplete or uses default credentials.');failures++;}
 if(!configured)console.log('WARNING: verify the existing admin and session credentials before enabling the audit. Do not rotate SESSION_SECRET casually (existing encrypted access codes).');
 await client.query('ROLLBACK');
 if(failures){console.error('PREFLIGHT FAILED — '+failures+' issue(s). NO DATA MODIFICATION.');process.exitCode=1;}else console.log('PREFLIGHT OK — NO DATA MODIFICATION. '+(flag?'Schema/config verified; real browser workflows still require testing.':'Audit remains disabled until explicit activation.'));
}catch(e){console.error('PREFLIGHT FAILED:',e.code||e.name||'unknown');process.exitCode=1;}finally{await client.end().catch(()=>{});}
