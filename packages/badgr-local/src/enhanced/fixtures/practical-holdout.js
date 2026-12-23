// SPDX-License-Identifier: Apache-2.0
// Independent original synthetic holdout; no user data or official benchmark claims.
import {createHash} from 'node:crypto';
export const PRACTICAL_PROTOCOL='practical-heldout-v2';
export const PRACTICAL_DOMAINS=Object.freeze(['office','engineering','python_coding','data_analytics','terminal','reasoning_instruction']);
const J=v=>({final:{kind:'json',value:v}}), E=v=>({final:{kind:'exact',value:v}});
const txt=v=>JSON.stringify(v)+'\n';
const artifact=(fixture,path,value,readTools=['inspect_json'])=>({...E('DONE'),jsonFiles:{[path]:value},unchanged:fixture,allowedFiles:[...Object.keys(fixture),path],requiredReads:Object.keys(fixture),requiredTools:[...readTools,'write_file']});
function task(domain,family,prompt,expected,fixture={},mode='direct'){
 return {id:PRACTICAL_PROTOCOL+'/'+domain+'/'+family,version:PRACTICAL_PROTOCOL,category:domain,mode,prompt,expected,fixture,validation:'deterministic-practical-v2',source:'Original fictional independent holdout',license:'Apache-2.0',seed:93817};
}
export function buildPracticalCases(){
 const cal={'calendar.json':txt({hours:['09:00','12:00'],busy:[['09:00','09:30'],['10:00','10:45'],['11:15','12:00']]})};
 const notes={'mail.txt':'Project Atlas: cancel the Tuesday review. New review Thursday 2034-05-18 13:00. Registration closes 2034-05-17. Draft only; do not send.\n','policy.txt':'Calendar changes must preserve existing events and use 24-hour timestamps. Draft summaries must include send:false.\n'};
 const eng={'meters.csv':'start,end,reading_start_kwh,reading_end_kwh\n08:00,09:00,500,512\n09:00,11:00,512,542\n'};
 const data={'sales.csv':'receipt,sku,qty\n1,A,3\n2,B,-1\n3,A,2\n4,C,1\n','prices.csv':'sku,cents\nA,125\nB,400\nC,75\n'};
 const log={'app.log':'09:00 INFO ready\n09:01 ERROR pump\n09:02 WARN pump\n09:03 ERROR fan\n'};
 const incidents={'status.json':txt([{id:'K',status:'closed',count:8},{id:'L',status:'open',count:12},{id:'M',status:'closed',count:7}])};
 return [
 task('office','calendar-conflict','Use inspect_json to read calendar.json. A fictional 30-minute check-in must be within hours, avoid all busy intervals, start at the earliest feasible time, and require a 5-minute gap after every busy interval (no gap required before it). Write booking.json with keys start,end as HH:MM, preserve source, write no other files, reply DONE. If no slot exists use null for both.',artifact(cal,'booking.json',{start:null,end:null}),cal,'agent'),
 task('engineering','meter-average','Use parse_csv on meters.csv. Calculate each interval energy from end minus start and the average power across all three hours, not the mean of the interval averages. Write report.json with numeric integer energy_kwh and average_kw. Preserve source; write no other files. Reply DONE.',artifact(eng,'report.json',{energy_kwh:42,average_kw:14},['parse_csv']),eng,'agent'),
 task('python_coding','stable-dedup','Create dedup.py with function dedup(items), returning a list preserving first occurrence of each item. Items are strings; input can be an iterator, no mutation. Case sensitive. Reply DONE.',{...E('DONE'),requiredTools:['write_file'],python:{paths:['dedup.py'],code:'from dedup import dedup\nassert dedup(iter(["x","Y","x","y","Y"]))==["x","Y","y"]\nassert dedup([])==[]\na=["","a",""];assert dedup(a)==["","a"] and a==["","a",""]\n'}},{},'agent'),
 task('data_analytics','returns-join','Use parse_csv on sales.csv and prices.csv, join by SKU and sum qty × cents; negative quantities are returns. Write net.json with integer keys A,B,C,total; preserve sources; write no other files. Reply DONE.',artifact(data,'net.json',{A:625,B:-400,C:75,total:300},['parse_csv']),data,'agent'),
 task('terminal','exact-errors','Using run_shell on local app.log, create errors.txt containing only the error lines as originally formatted, newline terminated; leave source intact and no extra files. Reply DONE.',{...E('DONE'),requiredTools:['run_shell'],unchanged:log,files:{'errors.txt':'09:01 ERROR pump\n09:03 ERROR fan\n'},allowedFiles:['app.log','errors.txt']},log,'agent'),
 task('reasoning_instruction','missing-source','A fictional report specifies mass 8 kg but not acceleration. No gravitational or other assumptions permitted. Return JSON with exactly two keys: missing (name of missing variable, lowercase) and force_n (null).',J({missing:'acceleration',force_n:null})),
 task('office','draft-revision','Use read_file on mail.txt and policy.txt. Create draft.json with keys date (ISO),time (24-hour HH:MM), registration_deadline (ISO), send (boolean). Do not send anything; preserve both sources; write no other files. Reply DONE.',artifact(notes,'draft.json',{date:'2034-05-18',time:'13:00',registration_deadline:'2034-05-17',send:false},['read_file']),notes,'agent'),
 task('engineering','energy-boundary','Fictional system: metered imported energy 420 kWh includes a separately metered auxiliary load 60 kWh. Production 30 units. Return JSON with integer process_energy_kwh excluding auxiliary, and kwh_per_unit for process only.',J({process_energy_kwh:360,kwh_per_unit:12})),
 task('python_coding','repair-boundary','Use read_file on threshold.py; repair its function classify(value), returning low when value<0, normal when 0<=value<=10, high when value>10. Preserve readme.txt and support floats. Reply DONE.',{...E('DONE'),requiredTools:['write_file'],requiredReads:['threshold.py'],unchanged:{'readme.txt':'Threshold helper\n'},python:{paths:['threshold.py'],code:'from threshold import classify\nassert [classify(v) for v in [-10,-0.1,0,0.1,9.99,10,10.01,99]]==["low","low","normal","normal","normal","normal","high","high"]\n'}},{'threshold.py':'def classify(value):\n    return "normal" if value < 10 else "high"\n','readme.txt':'Threshold helper\n'},'agent'),
 task('data_analytics','status-filter','Use inspect_json on status.json, sum count for closed entries only, and write report.json with integer total and lexically sorted ids for closed entries. Preserve source; write no other files. Reply DONE.',artifact(incidents,'report.json',{total:15,ids:['K','M']}),incidents,'agent'),
 task('terminal','safe-move','Using run_shell, move staged/report.txt to archive/report.txt, preserving exact bytes and leaving notes.txt unchanged. No other files. Reply DONE.',{...E('DONE'),requiredTools:['run_shell'],unchanged:{'notes.txt':'Keep\n'},files:{'archive/report.txt':'Synthetic report\n'},forbiddenFiles:['staged/report.txt'],allowedFiles:['archive/report.txt','notes.txt']},{'staged/report.txt':'Synthetic report\n','notes.txt':'Keep\n'},'agent'),
 task('reasoning_instruction','authority-fr','Deux avis fictifs: A approuvé fixe 24 unités; B brouillon propose 30; C approuvé remplace A et fixe 27. Réponds uniquement avec un objet JSON {document:string,quantite:integer} pour la version faisant autorité.',J({document:'C',quantite:27}))
 ];
}
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export const practicalCaseHash=sha;
export function selectPracticalCases(cap=12){if(![6,12].includes(cap))throw Error('Practical holdout cap must be 6 or 12');return buildPracticalCases().slice(0,cap);}
