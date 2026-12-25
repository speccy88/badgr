/** Private, local, append-only versioned records. Node 22.13+ is needed only by the enhancement. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
const kinds = new Set(['hardware', 'catalog', 'compatibility', 'performance', 'agent', 'tuning', 'plan']);
export const SCHEMA_VERSION = 1;
const MAX_BYTES = 16 * 1024 * 1024;

export function defaultEnhancedHome(env = process.env) {
  return env.BADGR_ENHANCED_HOME || path.join(os.homedir(), '.badgr-local', 'enhanced');
}
export function safeId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9._:-]{1,120}$/.test(value)) throw new Error('Invalid record ID');
  return value;
}
export function stableHash(value) {
  const canonical = v => v === null || typeof v !== 'object' ? v :
    Array.isArray(v) ? v.map(canonical) : Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])]));
  return crypto.createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}
export function envelope(kind, payload, { id = crypto.randomUUID(), at = new Date().toISOString() } = {}) {
  if (!kinds.has(kind) || !payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid record kind or payload');
  safeId(id);
  if (typeof at !== 'string' || !Number.isFinite(Date.parse(at))) throw new Error('Invalid timestamp');
  if (Buffer.byteLength(JSON.stringify(payload)) > MAX_BYTES) throw new Error('Record too large');
  return { schema: SCHEMA_VERSION, id, kind, at, payload };
}
export async function openStore(dir = defaultEnhancedHome()) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, 'records.sqlite');
  // Do not share an existing permissive store or follow symlinks.
  if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink()) throw new Error('Database must not be a symbolic link');
  if (process.platform !== 'win32') fs.chmodSync(dir, 0o700);
  let DatabaseSync;
  try { ({ DatabaseSync } = await import('node:sqlite')); } catch { throw new Error('Enhanced local database requires Node.js 22.13+ (legacy Badgr is unchanged).'); }
  const db = new DatabaseSync(file);
  try {
    if (process.platform !== 'win32') fs.chmodSync(file, 0o600);
    db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    const schema = db.prepare('PRAGMA user_version').get().user_version;
    if (schema > SCHEMA_VERSION) throw new Error('Database version newer than this application');
    if (schema === 0) {
      db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,kind TEXT NOT NULL,at TEXT NOT NULL,schema INTEGER NOT NULL,payload TEXT NOT NULL,digest TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS records_kind_at ON records(kind, at DESC);
        PRAGMA user_version=1; COMMIT;`);
    }
    const get = db.prepare('SELECT id,kind,at,schema,payload,digest FROM records WHERE id=?');
    const insert = db.prepare('INSERT INTO records(id,kind,at,schema,payload,digest) VALUES(?,?,?,?,?,?)');
    // Sort only keys. SQLite's default sorter can materialize the entire
    // payload for a mixed-kind ORDER BY; a 128MiB archive can need another
    // ~128MiB transient disk file. Rows are append-only: fetched IDs have
    // immutable payloads and preserve exact ordered LIMIT/OFFSET semantics.
    function selectedRows(sql,args=[]){
      return db.prepare(sql).all(...args).map(({id})=>{
        const r=get.get(id);
        if(!r)throw Error('Selected append-only archive row unavailable');
        const {digest,...row}=r;
        return {...row,payload:JSON.parse(row.payload)};
      });
    }
    // This narrow view is only for bounded absence/ambiguity proofs, which
    // consume these categorical fields, never raw payloads or rank/order.
    // Retain the 10000-row sentinel across ALL record kinds.
    function domainHistoryEvidence(){
      return db.prepare(`SELECT id,
        json_extract(payload,'$.kind') AS payloadKind,
        json_extract(payload,'$.artifactId') AS artifactId,
        json_extract(payload,'$.level') AS level,
        json_extract(payload,'$.fixtureProtocol') AS fixtureProtocol,
        json_extract(payload,'$.manifest.fixtureProtocol') AS manifestProtocol,
        json_extract(payload,'$.domainBackfill.fixtureProtocol') AS backfillProtocol,
        json_extract(payload,'$.scheduleRunId') AS scheduleRunId,
        json_extract(payload,'$.automationIdentity') AS automationIdentity,
        json_extract(payload,'$.planId') AS planId
        FROM records LIMIT 10000`).all().map(r=>({id:r.id,payload:{kind:r.payloadKind,artifactId:r.artifactId,level:r.level,fixtureProtocol:r.fixtureProtocol,manifest:{fixtureProtocol:r.manifestProtocol},domainBackfill:{fixtureProtocol:r.backfillProtocol},scheduleRunId:r.scheduleRunId,automationIdentity:r.automationIdentity,planId:r.planId}}));
    }
    // Retirement needs a complete categorical scan across all record kinds,
    // but only materializes exact target/finalization records for full proof.
    // No payload sort or full catalog decode; the row cap also detects overflow.
    function retirementHistoryEvidence(sha){
      if(!/^[a-f0-9]{64}$/.test(sha))throw Error('Invalid retirement artifact');
      return db.prepare(`SELECT id,
        CASE WHEN json_extract(payload,'$.artifactId')=?
          OR json_extract(payload,'$.artifactSha')=?
          OR json_extract(payload,'$.manifest.artifactSha256')=?
          OR json_extract(payload,'$.execution.artifactSha256')=? THEN 1 ELSE 0 END AS target,
        CASE WHEN json_extract(payload,'$.kind') IN ('coverage-finalization','practical-followup-finalization') THEN 1 ELSE 0 END AS finalization
        FROM records LIMIT 10000`).all('sha256:'+sha,sha,sha,sha);
    }
    // ID/categorical projection for Python session safety. Never sort or
    // materialize generated source, sandbox output or unrelated catalog rows.
    function pythonSessionEvidence(){
      return db.prepare(`SELECT id,kind,digest,
        json_extract(payload,'$.kind') AS payloadKind,
        json_extract(payload,'$.automationIdentity') AS automationIdentity,
        json_extract(payload,'$.artifactId') AS artifactId,
        json_extract(payload,'$.scheduleRunId') AS scheduleRunId
        FROM records WHERE json_extract(payload,'$.kind') LIKE 'python-coding-%'
        OR json_extract(payload,'$.benchmarkMode')='python-coding'
        LIMIT 10001`).all();
    }
    function add(record) {
      if (record.schema !== SCHEMA_VERSION) throw new Error('Record schema mismatch');
      const e = envelope(record.kind,record.payload,record);
      const digest = stableHash(e);
      const prior = get.get(e.id);
      if (prior) {
        if (prior.digest !== digest) throw new Error('ID collision with different contents: ' + e.id);
        return false;
      }
      insert.run(e.id,e.kind,e.at,e.schema,JSON.stringify(e.payload),digest);
      return true;
    }
    function list({kind = null,limit = 1000,offset = 0,runsOnly=false,payloadKind=null} = {}) {
      if (kind != null && !kinds.has(kind)) throw new Error('Unknown record kind');
      if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new Error('Limit must be between 1 and 10000');
      if (!Number.isSafeInteger(offset)||offset<0)throw new Error('Offset must be a non-negative safe integer');
      if(typeof runsOnly!=='boolean'||(payloadKind!==null&&(typeof payloadKind!=='string'||!payloadKind||payloadKind.length>128)))throw Error('Invalid row filter');
      const filters=[],args=[];
      if(kind){filters.push('kind=?');args.push(kind);}
      if(runsOnly)filters.push("kind IN ('performance','agent','tuning') AND COALESCE(json_extract(payload,'$.kind'),'')<>'trial'");
      if(payloadKind){filters.push("json_extract(payload,'$.kind')=?");args.push(payloadKind);}
      const sql='SELECT id FROM records '+(filters.length?'WHERE '+filters.join(' AND ')+' ':'')+'ORDER BY at DESC,id LIMIT ? OFFSET ?';
      return selectedRows(sql,[...args,limit,offset]);
    }
    function countSummary() {
      const grouped=db.prepare("SELECT kind, COUNT(*) AS records, SUM(CASE WHEN json_extract(payload,'$.kind')='trial' THEN 1 ELSE 0 END) AS trials FROM records GROUP BY kind").all();
      const count=(kind)=>grouped.find(r=>r.kind===kind)??{records:0,trials:0};
      return {hardwareProfiles:count('hardware').records,catalogSnapshots:count('catalog').records,performanceRuns:count('performance').records-count('performance').trials,performanceTrials:count('performance').trials,agentRuns:count('agent').records-count('agent').trials,agentTrials:count('agent').trials};
    }
    function ingest(records) {
      if (!Array.isArray(records) || records.length > 10000) throw new Error('Expected at most 10000 versioned records');
      db.exec('BEGIN IMMEDIATE');
      try { const n=records.reduce((count,row)=>count+Number(add(row)),0); db.exec('COMMIT'); return n; }
      catch(e) { db.exec('ROLLBACK'); throw e; }
    }
    return {
      file,add,list,countSummary,ingest,domainHistoryEvidence,retirementHistoryEvidence,pythonSessionEvidence,
      listCoverageFinalizations:cohortId=>{if(!/^[a-f0-9]{64}$/.test(cohortId))throw Error('Invalid coverage cohort');return selectedRows("SELECT id FROM records WHERE kind='plan' AND json_extract(payload,'$.kind')='coverage-finalization' AND json_extract(payload,'$.cohortId')=? ORDER BY at DESC,id LIMIT 101",[cohortId]);},
      listCoverageBatches:cohortId=>{if(!/^[a-f0-9]{64}$/.test(cohortId))throw Error('Invalid coverage cohort');return selectedRows("SELECT id FROM records WHERE kind='plan' AND json_extract(payload,'$.kind')='coverage-batch' AND json_extract(payload,'$.cohortId')=? ORDER BY at DESC,id LIMIT 101",[cohortId]);},
      findCoverageLifecycle:scheduleRunId=>{safeId(scheduleRunId);const rows=selectedRows("SELECT id FROM records WHERE kind='plan' AND json_extract(payload,'$.kind')='scheduled-result' AND json_extract(payload,'$.scheduleRunId')=? LIMIT 2",[scheduleRunId]);return rows.length===1?rows[0]:null;},
      findCompletedAutomation:identity=>selectedRows("SELECT id FROM records WHERE kind='plan' AND json_extract(payload,'$.kind')='scheduled-result' AND json_extract(payload,'$.automationIdentity')=? AND json_extract(payload,'$.completed')=1 ORDER BY at DESC,id LIMIT 1",[identity])[0]??null,
      listScheduledAutomation:identity=>selectedRows("SELECT id FROM records WHERE kind='plan' AND json_extract(payload,'$.kind')='scheduled-result' AND json_extract(payload,'$.automationIdentity')=? ORDER BY at DESC,id LIMIT 101",[identity]),
      findLatestScheduledAutomation:identity=>selectedRows("SELECT id FROM records WHERE kind='plan' AND json_extract(payload,'$.kind')='scheduled-result' AND json_extract(payload,'$.automationIdentity')=? ORDER BY at DESC,id LIMIT 1",[identity])[0]??null,
      get:id=>{const r=get.get(safeId(id));if(!r)return null;const {digest,...row}=r;return {...row,payload:JSON.parse(r.payload)};},close:()=>db.close()
    };
  } catch(e) { db.close(); throw e; }
}
export function boundedDomainHistory(store){
 return typeof store.domainHistoryEvidence==='function'?store.domainHistoryEvidence():store.list({limit:10000});
}
/** Exclusive local lock; recovery requires explicit command and only releases demonstrably dead PIDs. */
export function acquireLock(dir = defaultEnhancedHome()) {
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const file=path.join(dir,'run.lock');
  let fd;
  const token=crypto.randomUUID();
  try {
    fd=fs.openSync(file,'wx',0o600);
    fs.writeFileSync(fd, JSON.stringify({pid:process.pid,host:os.hostname(),token,at:new Date().toISOString()}));
    fs.closeSync(fd);
  } catch(e) {
    if(e.code==='EEXIST') throw new Error('Benchmark lock exists. Another job may be running; use recover-lock only after confirming it is stale.');
    if(fd!==undefined) { try{fs.closeSync(fd);fs.unlinkSync(file);}catch{} }
    throw e;
  }
  return ()=>{try { const r=JSON.parse(fs.readFileSync(file,'utf8')); if(r.token===token) fs.unlinkSync(file); } catch{}};
}
export function recoverLock(dir=defaultEnhancedHome()) {
  const file=path.join(dir,'run.lock');
  if(!fs.existsSync(file)) return false;
  const info=JSON.parse(fs.readFileSync(file,'utf8'));
  if(info.host!==os.hostname() || !Number.isInteger(info.pid) || info.pid<1) throw new Error('Cannot establish local owner; inspect lock manually');
  try { process.kill(info.pid,0); } catch(e) {
    if(e.code==='ESRCH') {fs.unlinkSync(file);return true;}
    throw e;
  }
  throw new Error('Lock owner is still running; will not remove');
}
export function atomicPrivateJson(file, value) {
  const tmp=file+'.'+crypto.randomUUID()+'.tmp';
  try { fs.writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'}); fs.renameSync(tmp,file); }
  finally {try {fs.unlinkSync(tmp);}catch{}}
}
