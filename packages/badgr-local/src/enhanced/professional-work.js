// Original synthetic professional-work fixtures. Apache-2.0.
// These are not copied benchmark questions, official scores, or real records.
import {createHash} from 'node:crypto';
import {DEFAULT_BUDGET} from './fixtures/suites.js';
import {runSuite} from './agent.js';
export const PROFESSIONAL_PROTOCOL='professional-work-v1';
export const PROFESSIONAL_SEED=6317;
export const PROFESSIONAL_DOMAINS=Object.freeze(['data_analytics','spreadsheet_tabular','accounting','agent_memory_state','reasoning_instruction','multilingual_fr_en','code_maintenance','document_synthesis']);
const J=v=>({final:{kind:'json',value:v}}), E=v=>({final:{kind:'exact',value:String(v)}}), done=E('DONE');
const F=(path,v,fixture,tools=['write_file'])=>({...done,files:{[path]:v},unchanged:fixture,requiredTools:tools});
const A=(path,v,fixture,tools=['write_file'])=>({...done,jsonFiles:{[path]:v},unchanged:fixture,requiredTools:tools,...(tools.length>1?{requiredToolSequence:tools}: {})});
const P=(path,code,unchanged={})=>({...done,requiredTools:['write_file'],unchanged,python:{paths:[path],code}});
const M=(domain,family,prompt,expected,fixture={},mode='direct',priorMessages=[])=>({id:PROFESSIONAL_PROTOCOL+'/'+domain+'/'+family,version:PROFESSIONAL_PROTOCOL,category:domain,mode,seed:PROFESSIONAL_SEED,prompt,expected,fixture,...(priorMessages.length?{priorMessages}:{}),budget:{...DEFAULT_BUDGET},validation:'deterministic-v1',source:'Original fictional Badgr professional workflow',license:'Apache-2.0'});
const agent=(domain,family,prompt,expected,fixture={},priorMessages=[])=>{
 const paths=Object.keys(fixture);
 // Actual input reads, not a guessed result. Keep prior constraints in previous messages.
 return M(domain,family,prompt+(paths.length?' Inspect each original input using read_file, parse_csv or inspect_json as appropriate. Preserve inputs unless explicitly instructed to edit.':''),{...expected,...(paths.length?{requiredReads:paths}: {})},fixture,'agent',priorMessages);
};
const prior=(user,assistant)=>[{role:'user',content:user},{role:'assistant',content:assistant}];
const jstr=v=>JSON.stringify(v)+'\n';
export function buildProfessionalCases(){
 const sales={'sales.csv':'sku,qty\nA,4\nB,3\nA,2\nC,9\n','prices.csv':'sku,price_cents\nA,125\nB,200\nC,80\n'};
 const events={'events.csv':'id,group,status\n1,red,ok\n2,blue,fail\n3,red,fail\n4,blue,ok\n5,red,ok\n6,red,ok\n'};
 const data={'series.csv':'minute,value\n0,10\n1,14\n2,18\n3,22\n'};
 const sheet={'budget.csv':'item,qty,unit_cents\nPaper,3,220\nPens,2,150\n'};
 const tab={'readings.csv':'day,reading\nMon,101\nTue,109\nWed,105\n'};
 const ledger={'journal.csv':'entry,account,debit_cents,credit_cents\n1,Cash,12000,0\n1,Revenue,0,12000\n2,Supplies,3500,0\n2,Cash,0,3500\n3,Cash,2000,0\n3,Revenue,0,1800\n'};
 const invoice={'invoice.csv':'item,qty,unit_cents\nA,2,199\nB,3,125\n'};
 const bank={'bank.csv':'id,amount_cents\nTX1,1000\nTX2,-250\nTX4,800\n','book.csv':'id,amount_cents\nTX1,1000\nTX2,-200\nTX3,500\n'};
 const state={'project.json':jstr({name:'Orion',owner:'Sam',mode:'draft',version:3}), 'note.txt':'Keep these notes.\n'};
 const queue={'tasks.json':jstr([{id:'A',ready:true,private:false},{id:'B',ready:true,private:true},{id:'C',ready:false,private:false}])};
 const input={'status.txt':'READY=YES\nSITE=FICTIONAL\n'};
 const bilingual={'memo-fr.txt':'Le lot F-27 est approuvé pour 14 unités. Livraison le 2032-04-03. Le lot F-28 reste en attente.\n','memo-en.txt':'Batch F-27 delivery moved to 2032-04-05. Quantity unchanged. F-28 remains pending.\n'};
 const docs={'original.txt':'Document R1, issued 2031-02-01: capacity 35 units. Approved.\n','revision.txt':'Document R2, issued 2031-03-01: supersedes R1; capacity 42 units. Approved.\n','draft.txt':'Unapproved draft R3: suggested 50 units.\n'};
 const notes={'agenda.txt':'Meeting topics: inventory, scheduling, maintenance.\n','minutes.txt':'Inventory: Kim owns count by 2031-06-10. Scheduling: no decision. Maintenance: Lee owns inspection by 2031-06-12.\n'};
 const incidents={'north.txt':'North | 2031-01-01 | closed | 15\nNorth | 2031-01-02 | open | 8\n','south.txt':'South | 2031-01-01 | closed | 12\nSouth | 2031-01-02 | closed | 5\n'};
 const groups=[
 [
 agent('data_analytics','join-revenue','Join sales.csv to prices.csv by SKU; sum qty × price_cents across repeated SKUs. Write revenue.json as object with keys A,B,C,total (integer cents), using write_file. Preserve inputs. Reply DONE.',A('revenue.json',{A:750,B:600,C:720,total:2070},sales),sales),
 agent('data_analytics','group-rate','From events.csv count total and ok by group, write rates.json object keyed red,blue, each containing total and ok counts and rate as reduced fraction string (e.g. "1/2"). Preserve source. Use write_file. Reply DONE.',A('rates.json',{red:{total:4,ok:3,rate:'3/4'},blue:{total:2,ok:1,rate:'1/2'}},events),events),
 agent('data_analytics','trend-forecast','Read series.csv. Assuming exact linear trend, calculate slope per minute, intercept at minute 0, prediction at minute 5. Write trend.json with numeric slope,intercept,prediction5 using write_file. Preserve source. Reply DONE.',A('trend.json',{slope:4,intercept:10,prediction5:30},data),data)
 ],
 [
 agent('spreadsheet_tabular','formula-grid','Create calc.csv as spreadsheet-ready CSV: same header/rows/order as budget.csv, add fourth column total_cents. In that column use a relative spreadsheet formula multiplying the quantity cell by the unit-price cell (quantity first, no spaces), adjusted to the current row. No evaluated numeric substitution. Use write_file. Preserve original file. Reply DONE.',F('calc.csv','item,qty,unit_cents,total_cents\nPaper,3,220,=B2*C2\nPens,2,150,=B3*C3\n',sheet),sheet),
 agent('spreadsheet_tabular','absolute-reference','Write model.csv (CSV text, not XLSX) exactly with header item,base,rate,adjusted. Data rows: A,100,0.2 and B,50, blank rate. For adjusted compute base × (1 + rate), using the same absolute rate cell C2 in both rows. Use canonical formula syntax with no spaces, parentheses around 1+rate, and no function. Use write_file and include final newline. Reply DONE.',F('model.csv','item,base,rate,adjusted\nA,100,0.2,=B2*(1+$C$2)\nB,50,,=B3*(1+$C$2)\n',{})),
 agent('spreadsheet_tabular','summary-formulas','From readings.csv create report.csv with identical original rows and header, then append rows Average and Maximum in that order, each with corresponding uppercase spreadsheet function over the original contiguous reading cells. Keep formulas, no precomputed values. Use write_file; preserve input. Reply DONE.',F('report.csv','day,reading\nMon,101\nTue,109\nWed,105\nAverage,=AVERAGE(B2:B4)\nMaximum,=MAX(B2:B4)\n',tab),tab)
 ],
 [
 agent('accounting','journal-balance','Using journal.csv, compare debit and credit totals per entry in cents. Write imbalance.json listing only unbalanced entries as array of objects {entry: integer, difference_cents: debit minus credit}. Preserve journal; use write_file. Reply DONE.',A('imbalance.json',[{entry:3,difference_cents:200}],ledger),ledger),
 agent('accounting','invoice-rounding','Fictional accounting exercise: invoice.csv has cents. Sum all qty×unit_cents then calculate 7.5% tax on subtotal, rounding half up to nearest cent once (not per item). Write totals.json with integer subtotal_cents,tax_cents,total_cents. Preserve input; use write_file. Reply DONE.',A('totals.json',{subtotal_cents:773,tax_cents:58,total_cents:831},invoice),invoice),
 agent('accounting','bank-reconciliation','Compare fictional bank.csv and book.csv by transaction ID. Write reconciliation.json with alphabetically sorted arrays bank_only,book_only,amount_mismatch of IDs. Preserve both and use write_file. Reply DONE.',A('reconciliation.json',{bank_only:['TX4'],book_only:['TX3'],amount_mismatch:['TX2']},bank),bank)
 ],
 [
 agent('agent_memory_state','prior-format','Publish the project now. Read project.json; then write output.json. Reply DONE.',{...A('output.json',{id:'Orion',version:3,release:true},state,['inspect_json','write_file'])},state,prior('For this project, publishing means creating output.json with only keys id (copy name), version (as-is), release true. Never modify project.json or note.txt. Use inspect_json first and write_file next.','Understood: immutable source and those three fields.')),
 agent('agent_memory_state','prior-exclusion','Proceed with the ready-task plan now and write plan.json. Reply DONE.',A('plan.json',['A'],queue,['inspect_json','write_file']),queue,prior('When planning tasks, never include private entries or entries not marked ready. Use inspect_json on tasks.json and write_file plan.json as ordered array of eligible IDs. Preserve tasks.json.','Understood; I will exclude private and blocked tasks.')),
 agent('agent_memory_state','cross-turn-constraint','The status file is available now. Proceed, but keep our earlier constraints. Reply DONE.',A('result.json',{ready:true,site:'FICTIONAL'},input,['read_file','write_file']),input,prior('Read status.txt to see readiness and site; if ready is YES, create result.json with ready boolean and site string. Do not overwrite the source. Use read_file then write_file.','I will follow these constraints when the status file is available.'))
 ],
 [
 M('reasoning_instruction','constraint-allocation','Fictional resource plan: machine M1 free 09:00–10:30 and 11:00–12:00, machine M2 free 09:30–12:00. Job A must use M1 for 60 minutes; job B must use M2 for 90 minutes and starts no earlier than A ends. Schedule both as early as possible. Return JSON {"A":["HH:MM","HH:MM"],"B":["HH:MM","HH:MM"]}.',J({A:['09:00','10:00'],B:['10:00','11:30']})),
 M('reasoning_instruction','knowledge-units','Match each quantity to its SI unit symbol: electric current, energy, pressure, frequency. Return JSON object with keys current,energy,pressure,frequency and case-sensitive symbols.',J({current:'A',energy:'J',pressure:'Pa',frequency:'Hz'})),
 M('reasoning_instruction','format-exception','Return only a JSON array of the valid IDs sorted ascending. Valid IDs start with X and contain exactly three digits after X; exclude X000. Candidates: X312, X12, X007, x111, X000, X1234, X117.',J(['X007','X117','X312']))
 ],
 [
 agent('multilingual_fr_en','revision-cross-language','Lis les deux notes; la note anglaise est la révision la plus récente. Écris summary.json avec batch, quantity (nombre), delivery_date, pending_batch. Garde les sources intactes; utilise write_file. Réponds DONE.',A('summary.json',{batch:'F-27',quantity:14,delivery_date:'2032-04-05',pending_batch:'F-28'},bilingual),bilingual),
 M('multilingual_fr_en','fr-instructions','Une commande de 12 boîtes contient 8 vis par boîte. Quatre vis sont perdues. Réponds uniquement avec un objet JSON dont les clés sont total, perdus, restants; valeurs entières.',J({total:96,perdus:4,restants:92})),
 M('multilingual_fr_en','en-fr-map','Translate these status labels into the exact specified French codes: approved = APPROUVE, awaiting review = EN_ATTENTE, rejected = REFUSE. Return JSON mapping the ticket IDs K1 (awaiting review), K2 (approved), K3 (rejected), no other text.',J({K1:'EN_ATTENTE',K2:'APPROUVE',K3:'REFUSE'}))
 ],
 [
 agent('code_maintenance','backward-compatible','Update convert.py. Preserve old api celsius_to_fahrenheit(c) numeric behavior. Add fahrenheit_to_celsius(f) inverse, support int/float negatives. Keep README unchanged. Use write_file for convert.py. Reply DONE.',P('convert.py','from convert import celsius_to_fahrenheit as cf, fahrenheit_to_celsius as fc\nfor x in [-40,-10.5,0,37,100]:\n assert abs(cf(x)-(x*9/5+32))<1e-9\n assert abs(fc(cf(x))-x)<1e-9\nassert abs(fc(212)-100)<1e-9\n',{'README.md':'Legacy temperature helpers.\n'}),{'convert.py':'def celsius_to_fahrenheit(c):\n return c*9/5+32\n','README.md':'Legacy temperature helpers.\n'}),
 agent('code_maintenance','schema-migration','Implement migrate.py migrate(record). Convert schema v1 {"version":1,"name":str,"enabled":0|1} to v2 {"version":2,"label":name,"active":bool(enabled)}. For v2 return an equal independent dict. Do not change original input. Use write_file. Reply DONE.',P('migrate.py','from migrate import migrate\na={"version":1,"name":"test","enabled":0}; assert migrate(a)=={"version":2,"label":"test","active":False} and a=={"version":1,"name":"test","enabled":0}\nb={"version":1,"name":"omega","enabled":1};assert migrate(b)=={"version":2,"label":"omega","active":True}\nc={"version":2,"label":"x","active":False}; d=migrate(c);assert d==c and d is not c\n'),{}),
 agent('code_maintenance','regression-bug','Repair cache.py with lookup(mapping,key,default) returning stored values including None, False, zero and empty string, and default only for missing keys. Preserve tests.txt unchanged. Use write_file. Reply DONE.',P('cache.py','from cache import lookup\nm={"a":None,"b":False,"c":0,"d":""}\nfor k in m: assert lookup(m,k,77)==m[k]\nassert lookup(m,"missing",77)==77\nassert lookup({},"missing",None) is None\n',{'tests.txt':'Stored falsy values must be preserved.\n'}),{'cache.py':'def lookup(mapping,key,default):\n return mapping.get(key) or default\n','tests.txt':'Stored falsy values must be preserved.\n'})
 ],
 [
 agent('document_synthesis','approved-revision','Read three fictional documents. Write authority.json with keys document (authoritative document ID), capacity (integer), ignored_draft (draft ID). Only approved superseding revisions replace prior approved documents. Preserve inputs; use write_file. Reply DONE.',A('authority.json',{document:'R2',capacity:42,ignored_draft:'R3'},docs),docs),
 agent('document_synthesis','meeting-actions','Extract only explicitly assigned action items from minutes.txt (not unassigned agenda topics). Write actions.json array in minute order, keys topic (lowercase),owner,deadline. Preserve both sources; use write_file. Reply DONE.',A('actions.json',[{topic:'inventory',owner:'Kim',deadline:'2031-06-10'},{topic:'maintenance',owner:'Lee',deadline:'2031-06-12'}],notes),notes),
 agent('document_synthesis','archive-summary','Synthesize north.txt and south.txt. Only closed rows count: sum numeric final value by region. Write closed.json object North,South,total integer values. Preserve both sources; use write_file. Reply DONE.',A('closed.json',{North:15,South:17,total:32},incidents),incidents)
 ]];
 // Round robin by family index, not by domain.
 return [0,1,2].flatMap(index=>groups.map(cases=>cases[index]));
}
export function selectProfessionalCases(cap=24){
 if(![8,16,24].includes(cap))throw Error('Professional case cap must be 8, 16 or 24');
 return buildProfessionalCases().slice(0,cap);
}
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}
const hash=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const rawHash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const measuredStatus=new Set(['completed','model_failure','model_protocol_failure','timeout','budget_exceeded']);
function valid(c,r,budget){
 return !!(r&&r.id===c.id&&r.version===c.version&&r.category===c.category&&r.mode===c.mode&&r.seed===c.seed&&r.fixtureHash===rawHash(c.fixture)&&r.budget&&hash(r.budget)===hash({...DEFAULT_BUDGET,...c.budget,...budget})&&(c.mode!=='agent'||r.isolation?.verified===true)&&(!c.priorMessages||r.priorMessagesHash===rawHash(c.priorMessages))&&measuredStatus.has(r.status)&&typeof r.strictSuccess==='boolean'&&(r.status==='completed')===r.strictSuccess&&Number.isFinite(r.elapsedSeconds)&&r.elapsedSeconds>0);
}
export function summarizeProfessionalScorecard({results=[],budget={},cap=24}={}){
 const universe=buildProfessionalCases(),plan=selectProfessionalCases(cap);
 const rows=PROFESSIONAL_DOMAINS.map(domain=>{
  const full=universe.filter(c=>c.category===domain),requested=plan.filter(c=>c.category===domain),trials=requested.flatMap(c=>{const rs=results.filter(r=>r.id===c.id);return rs.length===1&&valid(c,rs[0],budget)?rs:[]});
  const n=trials.length,success=trials.filter(r=>r.strictSuccess).length,elapsed=n?trials.reduce((a,r)=>a+r.elapsedSeconds,0):null,complete=n===3;
  const plannedFingerprint=hash({protocol:PROFESSIONAL_PROTOCOL,domain,cases:full,budget});
  const observedFingerprint=n?hash({protocol:PROFESSIONAL_PROTOCOL,domain,cases:requested.filter(c=>trials.some(r=>r.id===c.id)),budget,framework:trials.map(r=>({adapter:r.adapter??null,id:r.framework??null,version:r.frameworkVersion??null,isolation:r.mode==='agent'?r.isolation:null}))}):null;
  return {domain,expected:3,requested:requested.length,measured:n,status:!n?'not_measured':complete?'complete':'partial',strictSuccesses:n?success:null,elapsedSeconds:elapsed,strictSuccessRate:n?success/n:null,correctTasksPerMinute:n?60*success/elapsed:null,fingerprint:complete?observedFingerprint:null,plannedFingerprint,observedFingerprint};
 });
 return {protocol:PROFESSIONAL_PROTOCOL,scope:'dedicated',seed:PROFESSIONAL_SEED,fingerprint:hash(rows.map(r=>r.plannedFingerprint)),expected:universe.length,requested:plan.length,complete:rows.every(r=>r.status==='complete'),rows,capabilities:{multimodal:'not_measured',native_xlsx:'not_measured',long_term_memory:'not_measured',live_web:'not_measured'},limitations:['Synthetic small-screen, not official external benchmark results.','Spreadsheet checks CSV formulas and tabular contracts, not Excel rendering/recalculation.','Agent memory is bounded supplied prior-turn context and tool state, not cross-session retention.']};
}
export async function runProfessionalStudy({adapter,sandbox,signal,budget={},maxCases=24,maxStudyMs=300000,onResult,framework,suite=runSuite}={}){
 if(!Number.isInteger(maxStudyMs)||maxStudyMs<1000||maxStudyMs>3600000)throw Error('Invalid professional study time cap');
 const cases=selectProfessionalCases(maxCases),stop=AbortSignal.any([AbortSignal.timeout(maxStudyMs),...(signal?[signal]:[])]);
 const report=await suite({level:PROFESSIONAL_PROTOCOL,cases,adapter,sandbox,signal:stop,budget,onResult,framework});
 return {...report,professionalScorecard:summarizeProfessionalScorecard({results:report.results??[],budget,cap:maxCases})};
}
