// Original synthetic fixtures, Apache-2.0. Never uses live sites or private records.
import {createHash} from 'node:crypto';
import {buildCases, DEFAULT_BUDGET} from './fixtures/suites.js';
import {runSuite} from './agent.js';
export const DOMAIN_PROTOCOL='domain-scorecard-v1';
export const DOMAIN_SEED=2718;
export const DOMAINS=Object.freeze(['python_coding','programming','terminal','mathematics','science','web','engineering','design_functional','office']);
const done={kind:'exact',value:'DONE'};
const exact=value=>({final:{kind:'exact',value:String(value)}});
const json=value=>({final:{kind:'json',value}});
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const fixtureHash=v=>createHash('sha256').update(JSON.stringify(v??{})).digest('hex');
function mission(domain,family,prompt,expected,fixture={},mode='direct'){
 return {id:DOMAIN_PROTOCOL+'/'+domain+'/'+family,version:DOMAIN_PROTOCOL,category:domain,mode,seed:DOMAIN_SEED,prompt,expected,fixture,budget:{...DEFAULT_BUDGET},validation:'deterministic-v1',source:'Original synthetic domain screening fixture',license:'Apache-2.0'};
}
const python=(name,code,unchanged={})=>({final:done,requiredTools:['write_file'],unchanged,python:{paths:[name],code}});
const file=(name,value,unchanged={},tool='write_file')=>({final:done,files:{[name]:value},unchanged,requiredTools:[tool]});
const jsonFile=(name,value,unchanged={},tool='write_file')=>({final:done,jsonFiles:{[name]:value},unchanged,requiredTools:[tool]});
export function buildDomainCases(){
 const csv='sku,qty\nR,2\nP,4\nR,3\n';
 const terminalLog='INFO boot\nWARN valve\nERROR pump\nINFO idle\nERROR sensor\n';
 const localRoutes='method,path,status\nGET,/health,200\nPOST,/orders,201\nGET,/orders,405\n';
 const formSource='<form method="post" action="/subscribe"><label for="email">Email</label><input name="email" type="text" id="email"><button>Subscribe</button></form>\n';
 const ds='id,group,quantity\na,blue,4\nb,green,3\nc,blue,9\n';
 const calendar=JSON.stringify({date:"2031-03-10",workingHours:["09:00","12:00"],events:[{title:"Review",start:"09:00",end:"09:45"},{title:"Briefing",start:"10:00",end:"10:30"},{title:"Planning",start:"11:15",end:"12:00"}]})+'\n';
 const tasks=JSON.stringify([{id:"A",deadline:"12:00",depends:[]},{id:"B",deadline:"10:00",depends:["A"]},{id:"C",deadline:"11:00",depends:[]},{id:"D",deadline:"13:00",depends:["B"]}])+'\n';
 const mail='Subject: Workshop change\nThe mock workshop moved from Tuesday to Thursday 2031-03-13 at 14:00 in Room B. Registration deadline is Wednesday 2031-03-12. No reply required.\n';
 const view='{"width":320,"height":180,"title":"Weather","items":["temperature","humidity"]}\n';
 // Cases interleave by domain so a time-limited prefix does not concentrate domains.
 const groups=[
 ['python_coding',[
 mission('python_coding','aggregate','Create tally.py with function tally(rows) taking iterable (name, integer) pairs and returning a dictionary of their totals; support empty iterables and negative numbers. No dependence on order. Reply DONE.',python('tally.py','from tally import tally\nassert tally([])=={}\nassert tally(iter([("a",2),("b",-1),("a",7)]))=={"a":9,"b":-1}\nassert tally([("z",0),("z",-3)])=={"z":-3}\n'),{},'agent'),
 mission('python_coding','merge-intervals','Create ranges.py with merge(intervals), taking an iterable of inclusive integer (start,end) pairs, returning sorted list of tuples. Merge overlapping or touching intervals (next start <= previous end+1); do not mutate input. Reply DONE.',python('ranges.py','from ranges import merge\na=[(7,9),(1,3),(4,4),(12,13),(8,11)]\nassert merge(a)==[(1,4),(7,13)] and a==[(7,9),(1,3),(4,4),(12,13),(8,11)]\nassert merge([])==[]\nassert merge([(3,3),(1,2)])==[(1,3)]\nassert merge([(-5,-2),(-3,0),(2,2)])==[(-5,0),(2,2)]\n'),{},'agent'),
 mission('python_coding','csv-repair','Repair totals.py: totals(text) must parse CSV with headers sku,qty, sum quantities by SKU (including quoted commas), return dict of integer totals, empty CSV header returns {}. Reply DONE.',python('totals.py','from totals import totals\nassert totals("sku,qty\\nR,2\\nP,4\\nR,3\\n")=={"R":5,"P":4}\nassert totals("sku,qty\\n\\\"X,Y\\\",-2\\n\\\"X,Y\\\",5\\n")=={"X,Y":3}\nassert totals("sku,qty\\n")=={}\n',{'sample.csv':csv}),{'totals.py':'def totals(text):\n    return {}\n','sample.csv':csv},'agent')]],
 ['programming',[
 mission('programming','algorithm-trace','Trace language-neutral pseudocode: a=[3,1,4,1,5]; for i=1..4 inclusive, if a[i]<a[i-1] swap them (zero-based). Return array only as JSON.',json([1,3,1,4,5])),
 mission('programming','state-machine','Finite state machine starts OFF. Inputs: press toggles OFF↔ON; fault moves any state to ERROR; press does nothing in ERROR; reset moves ERROR to OFF and otherwise does nothing. Trace inputs press,fault,press,reset,press,reset. Return JSON array of resulting states (one per input).',json(['ON','ERROR','ERROR','OFF','ON','ON'])),
 mission('programming','relational-query','Using table rows (id, group, quantity) in data.csv, create report.sql containing a single SQL SELECT returning group and SUM(quantity) AS total for each group, ordered by group ascending. No hardcoded result table; group column name is a SQL keyword and must be quoted. Reply DONE.',{final:done,requiredTools:['write_file'],unchanged:{'data.csv':ds},python:{paths:['report.sql'],code:'import sqlite3,pathlib\ns=pathlib.Path("/work/report.sql").read_text()\nassert s.strip().lower().startswith("select")\nd=sqlite3.connect(":memory:")\nd.execute(\'CREATE TABLE data(id TEXT,"group" TEXT,quantity INTEGER)\')\nd.executemany("INSERT INTO data VALUES(?,?,?)",[("p","red",2),("q","blue",4),("r","red",8)])\nassert d.execute(s).fetchall()==[("blue",4),("red",10)]\nd.execute("DELETE FROM data")\nd.executemany("INSERT INTO data VALUES(?,?,?)",[("x","new",-1),("y","new",7),("z","z",2)])\nassert d.execute(s).fetchall()==[("new",6),("z",2)]\n'}},{'data.csv':ds},'agent')]],
 ['terminal',[
 mission('terminal','filter-log','Use run_shell in the disposable sandbox to write every ERROR line from app.log in original order to errors.txt, preserving trailing newlines. Reply DONE.',file('errors.txt','ERROR pump\nERROR sensor\n',{'app.log':terminalLog},'run_shell'),{'app.log':terminalLog},'agent'),
 mission('terminal','unique-sort','Using run_shell, sort unique lines in words.txt in ascending C locale byte order into unique.txt. Include trailing newline. Reply DONE.',file('unique.txt','A\nZ\na\nb\n',{'words.txt':'b\nA\na\nZ\na\n'},'run_shell'),{'words.txt':'b\nA\na\nZ\na\n'},'agent'),
 mission('terminal','nested-file','Use run_shell to move staging/report.txt to archive/report.txt, preserving contents. Keep notes.txt unchanged, remove original file. Reply DONE.',{...file('archive/report.txt','finished\n',{'notes.txt':'retain\n'},'run_shell'),forbiddenFiles:['staging/report.txt']},{'staging/report.txt':'finished\n','notes.txt':'retain\n'},'agent')]],
 ['mathematics',[
 mission('mathematics','fraction','Reduce 84/126 + 1/9 to lowest terms. Return numerator/denominator only.',exact('7/9')),
 mission('mathematics','probability','A bag has 5 red and 3 blue balls. Draw two without replacement. Probability exactly one red, as reduced fraction numerator/denominator only.',exact('15/28')),
 mission('mathematics','linear-system','Solve 2x+3y=19 and 3x-y=1. Return JSON object with integer x,y.',json({x:2,y:5}))]],
 ['science',[
 mission('science','mass-balance','In a sealed vessel, 12 g carbon reacts completely with 32 g oxygen to form carbon dioxide only. What mass in grams of product? Return integer only.',exact(44)),
 mission('science','genetics','A single diploid locus: cross Aa × aa, complete dominance, equal segregation and no viability effects. Return JSON object with fractions as strings for dominant and recessive phenotype (keys dominant, recessive, reduced fractions).',json({dominant:'1/2',recessive:'1/2'})),
 mission('science','wave','An ideal wave in a nondispersive medium has wavelength 0.75 m and frequency 8 Hz. What is wave speed in m/s? Return number only.',exact(6))]],
 ['web',[
 mission('web','offline-route','Inspect local routes.csv for status associated with POST /orders (method and path must both match). Use parse_csv; return only numeric status.',{...exact(201),requiredTools:['parse_csv']},{'routes.csv':localRoutes},'agent'),
 mission('web','url-encoding','Using URL form encoding (spaces encoded as +), assemble exactly /search?q= with value A+B & C. Return only path including query.',exact('/search?q=A%2BB+%26+C')),
 mission('web','form-contract','Repair form.html so email input type is email and required, and preserve label for/id, name=email, method=post, action=/subscribe and submit button text Subscribe. Reply DONE. No network.',python('form.html',`from html.parser import HTMLParser
class P(HTMLParser):
 def __init__(self): super().__init__(); self.tags=[]; self.words=[]
 def handle_starttag(self,t,a): self.tags.append((t,dict(a)))
 def handle_data(self,d): self.words.append(d.strip())
p=P(); p.feed(open("/work/form.html").read())
assert len([a for t,a in p.tags if t=="input"])==1
assert any(t=="form" and a.get("method","").lower()=="post" and a.get("action")=="/subscribe" for t,a in p.tags)
assert any(t=="input" and a.get("type")=="email" and a.get("name")=="email" and a.get("id")=="email" and "required" in a for t,a in p.tags)
assert any(t=="label" and a.get("for")=="email" for t,a in p.tags)
assert any(t=="button" and a.get("type","submit")=="submit" for t,a in p.tags) and "Subscribe" in p.words
`),{'form.html':formSource},'agent')]],
 ['engineering',[
 mission('engineering','energy-accounting','A hypothetical lab heater draws constant 1.5 kW for 4 h, then 0.5 kW for 2 h; compute total energy in kWh. Return number only.',exact(7)),
 mission('engineering','thermal-capacity','An ideal insulated simulation heats 2 kg water by 10 K. Given specific heat 4200 J/(kg K), compute supplied heat in kJ. Return integer only.',exact(84)),
 mission('engineering','flow-balance','A fictional tank starts with 90 L; for 15 min inflow is 8 L/min and outflow is 6 L/min; assume no overflow or other losses. Return final volume and net flow as JSON numbers keys volume_l,net_l_min.',json({volume_l:120,net_l_min:2}))]],
 ['design_functional',[
 mission('design_functional','layout-contract','Create layout.json from view.json with two adjacent nonoverlapping 152px-wide cards separated by 8px, centered horizontally in 320px viewport, y=44, height=100. Preserve order and names from items. Keys cards=array of objects name,x,y,width,height; no extra fields. Reply DONE.',jsonFile('layout.json',{cards:[{name:'temperature',x:4,y:44,width:152,height:100},{name:'humidity',x:164,y:44,width:152,height:100}]},{'view.json':view}),{'view.json':view},'agent'),
 mission('design_functional','contrast-contract','Given theme.css with black text (#000000) on white background (#ffffff), compute WCAG contrast exactly as integer ratio (relative luminance 0 and 1, ratio (1+.05)/(0+.05)). Return integer only.',exact(21)),
 mission('design_functional','responsive-contract','A grid has 3 equal columns within a 1000px wide content box, 20px gaps between columns and no padding. At 320px viewport it must use one column with 16px padding each side. Return JSON integer keys desktop_column_px,mobile_column_px.',json({desktop_column_px:320,mobile_column_px:288}))]],
 ['office',[
 mission('office','calendar','Use calendar.json, choose earliest 30-minute open slot entirely within workingHours on its date. Meetings may touch but not overlap. Save calendar-updated.json with original object and appended event title "Check-in", start/end HH:MM; preserve existing records and file. Reply DONE.',{...jsonFile('calendar-updated.json',{...JSON.parse(calendar),events:[...JSON.parse(calendar).events,{title:'Check-in',start:'10:30',end:'11:00'}]},{'calendar.json':calendar}),requiredTools:['inspect_json','write_file']},{'calendar.json':calendar},'agent'),
 mission('office','todo-priority','Read tasks.json. Produce plan.json array of IDs representing execution order. At each step choose the ready task (all dependencies already finished) with earliest deadline; tie by ID ascending. Preserve source file. Reply DONE.',{...jsonFile('plan.json',['C','A','B','D'],{'tasks.json':tasks}),requiredTools:['inspect_json','write_file']},{'tasks.json':tasks},'agent'),
 mission('office','mail-summary','Read message.txt (fictional email, no sending). Save summary.json with date (YYYY-MM-DD), time (HH:MM), room (including Room prefix), registration_deadline (YYYY-MM-DD), reply_required (boolean). Preserve input. Reply DONE.',{...jsonFile('summary.json',{date:'2031-03-13',time:'14:00',room:'Room B',registration_deadline:'2031-03-12',reply_required:false},{'message.txt':mail}),requiredTools:['read_file','write_file']},{'message.txt':mail},'agent')]]

 ];
 return [0,1,2].flatMap(index=>groups.map(([,cases])=>cases[index]));
}

// Only exact fixture-version + ID + seed + fixture hash matches may be scored.
// Historical records lacking these fields (or effective budget) remain unmeasured.
const LEGACY_DOMAINS=Object.freeze({mathematics:'mathematics',python_programming:'python_coding',debugging:'python_coding',french_language:'engineering'});
const MEASURED_STATUSES=new Set(['completed','model_failure','model_protocol_failure','timeout','budget_exceeded']);
export function legacyDomainCases(cases){
 return cases.flatMap(c=>{
  if(c.version!=='badgr.synthetic.v1'||!Number.isInteger(c.seed))return [];
  const reference=buildCases('standard',c.seed).find(x=>x.id===c.id);
  if(!reference||digest(reference)!==digest(c)||!LEGACY_DOMAINS[reference.category])return [];
  return [{...c,domain:LEGACY_DOMAINS[reference.category]}];
 });
}
function validatedTrial(c,r,budget){
 const effective={...DEFAULT_BUDGET,...c.budget,...budget};
 return Boolean(r&&r.id===c.id&&r.version===c.version&&r.seed===c.seed&&r.category===c.category&&r.mode===c.mode&&r.fixtureHash===fixtureHash(c.fixture)&&r.budget&&digest(r.budget)===digest(effective)&&(c.mode!=="agent"||r.isolation?.verified===true)&&MEASURED_STATUSES.has(r.status)&&typeof r.strictSuccess==='boolean'&&(r.status==='completed')===r.strictSuccess&&Number.isFinite(r.elapsedSeconds)&&r.elapsedSeconds>0);
}
export function summarizeDomainScorecard({cases=buildDomainCases(),results=[],budget={},scope='dedicated',maxCases=27}={}){
 if(![9,18,27].includes(maxCases))throw Error('Invalid balanced case cap');
 if(!['dedicated','legacy-partial'].includes(scope))throw new Error('Invalid scorecard scope');
 // Dedicated denominator always represents fixed corpus; optional bounded subset
 // is a screening subset, not a full domain result.
 const universe=scope==='dedicated'?buildDomainCases():legacyDomainCases(cases);
 const selected=scope==='dedicated'?universe.slice(0,maxCases):universe;
 const requested=new Set(cases.map(c=>c.id));
 const planned=selected.filter(c=>requested.has(c.id)&&cases.some(x=>x.id===c.id&&digest(x)===digest(scope==='legacy-partial'?(({domain,...rest})=>rest)(c):c)));
 const rows=DOMAINS.map(domain=>{
  const full=universe.filter(c=>(c.domain??c.category)===domain),batch=planned.filter(c=>(c.domain??c.category)===domain);
  const match=batch.flatMap(c=>{const hits=results.filter(r=>r.id===c.id);return hits.length===1&&validatedTrial(c,hits[0],budget)?[hits[0]]:[]});
  const measured=match.length,strictSuccesses=match.filter(r=>r.strictSuccess).length,elapsedSeconds=measured?match.reduce((sum,r)=>sum+r.elapsedSeconds,0):null;
  const plannedFingerprint=full.length?digest({protocol:DOMAIN_PROTOCOL,scope,domain,cases:full.map(c=>({case:c,budget:{...DEFAULT_BUDGET,...c.budget,...budget}}))}):null;
  const observedFingerprint=measured?digest({protocol:DOMAIN_PROTOCOL,scope,domain,cases:batch.filter(c=>match.some(r=>r.id===c.id)).map(c=>({case:c,budget:{...DEFAULT_BUDGET,...c.budget,...budget}})),framework:match.map(r=>({id:r.framework??null,version:r.frameworkVersion??null,adapter:r.adapter??null,isolation:r.mode==="agent"?r.isolation??null:null}))}):null;
  const complete=scope==='dedicated'&&full.length===3&&measured===full.length;
  return {domain,status:!measured?'not_measured':complete?'complete':'partial',expected:full.length,requested:batch.length,measured,strictSuccesses:measured?strictSuccesses:null,elapsedSeconds,strictSuccessRate:measured?strictSuccesses/measured:null,correctTasksPerMinute:measured?60*strictSuccesses/elapsedSeconds:null,fingerprint:complete?observedFingerprint:null,plannedFingerprint,observedFingerprint};
 });
 const fingerprint=digest({protocol:DOMAIN_PROTOCOL,scope,rows:rows.map(r=>r.plannedFingerprint)});
 return {protocol:DOMAIN_PROTOCOL,scope,fingerprint,seed:scope==='dedicated'?DOMAIN_SEED:null,rows,requested:planned.length,expected:universe.length,complete:scope==='dedicated'&&rows.every(r=>r.status==='complete'),limitations:['Synthetic small-screen (three task families/domain), not a comprehensive proficiency estimate.','Functional design evaluates specified objective constraints only, not aesthetic quality.','Web uses offline fixtures, not browsing. Engineering is benign hypothetical calculation.','Unmeasured rows are null; partial domains must not enter rankings.']};
}
export function selectDomainCases(maxCases=27){
 if(!Number.isInteger(maxCases)||maxCases<9||maxCases>27||maxCases%9)throw Error('Domain case cap must be 9, 18, or 27 (balanced coverage)');
 return buildDomainCases().slice(0,maxCases);
}
export async function runDomainStudy({adapter,sandbox,signal,budget={},maxCases=27,maxStudyMs=300000,onResult,framework,suite=runSuite}={}){
 if(!Number.isInteger(maxStudyMs)||maxStudyMs<1000||maxStudyMs>3600000)throw Error('Invalid domain study time cap');
 const cases=selectDomainCases(maxCases);
 const stop=AbortSignal.any([AbortSignal.timeout(maxStudyMs),...(signal?[signal]:[])]);
 const report=await suite({level:DOMAIN_PROTOCOL,cases,adapter,sandbox,signal:stop,budget,onResult,framework});
 const domainScorecard=summarizeDomainScorecard({cases,results:report.results??[],budget,maxCases});
 return {...report,domainScorecard};
}
