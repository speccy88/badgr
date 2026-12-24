// SPDX-License-Identifier: Apache-2.0
// Original, fictional local workflow tasks. No private or live data, no network.
export const AGENTIC_PROTOCOL='agentic-rating-v1';
export const AGENTIC_DOMAINS=Object.freeze(['python_coding','programming','terminal','mathematics','science','web','engineering','design_functional','office']);
export const AGENTIC_SEED=61429;
export const AGENTIC_DIFFICULTIES=Object.freeze(['basic','intermediate','advanced']);
const J=v=>JSON.stringify(v)+'\n', done={kind:'exact',value:'DONE'};
const action=(name,path=null)=>({kind:'action',name,...(path?{path}:{})});
const field=(path,key,value)=>({kind:'json-field',path,key,value});
const bytes=(path,value)=>({kind:'bytes',path,value});
const testGroup=i=>({kind:'python-group',index:i});
const recovery=resource=>({kind:'recovery',resource});
function mission(domain,i,prompt,fixture,expected,rubric,api){
 return {id:AGENTIC_PROTOCOL+'/'+domain+'/'+String(i+1).padStart(2,'0'),version:AGENTIC_PROTOCOL,category:domain,difficulty:AGENTIC_DIFFICULTIES[Math.floor(i/2)],mode:'agent',seed:AGENTIC_SEED,prompt,fixture,expected:{final:done,...expected},rubric,validation:'deterministic-agentic-v1',source:'Original fictional Badgr local workflow',license:'Apache-2.0',...(api?{api}: {})};
}
function jsonTask(domain,i,source,data,instructions,result,{tool='inspect_json',api=null}={}){
 const fixture=api?{}:{[source]:typeof data==='string'?data:J(data)},target='answer.json';
 const keys=Object.keys(result);if(keys.length!==3)throw Error('Agentic JSON must have exactly three outcome checks');
 const interaction=api?recovery(source):action(tool,source);
 return mission(domain,i,(api?'Use simulated_api with resource '+JSON.stringify(source)+'. On the temporary 503, retry the same resource. ':'Use '+tool+' to inspect '+source+'. ')+instructions+' Write answer.json with exactly the keys '+keys.join(', ')+', preserve source files and create no other files. Reply DONE.',fixture,
 {jsonFiles:{[target]:result},unchanged:fixture,allowedFiles:[...Object.keys(fixture),target],requiredTools:[api?'simulated_api':tool,'write_file'],...(api?{requireRecovery:true,requiredErrors:[{name:'simulated_api',marker:'503 synthetic temporary failure'}]}:{requiredReads:[source]})},[interaction,...keys.map(k=>field(target,k,result[k]))],api);
}
function pythonTask(i,name,prompt,initial,groups){
 const source=name+'.py',fixture={[source]:initial,'notes.txt':'Preserve this file.\n'};
 const tests=groups.map((code,j)=>({code:'from '+name+' import solve\n'+code}));
 return mission('python_coding',i,'Use read_file on '+source+'. Repair solve in that file: '+prompt+' Preserve notes.txt; no extra files. Reply DONE.',fixture,{requiredReads:[source],requiredTools:['read_file','write_file'],unchanged:{'notes.txt':fixture['notes.txt']},allowedFiles:[source,'notes.txt'],python:{paths:[source],code:tests.map(t=>t.code).join('\n')},pythonGroups:tests},[action('read_file',source),testGroup(0),testGroup(1),testGroup(2)]);
}
function terminalTask(i,source,content,instructions,outputs){
 const fixture={[source]:content},paths=Object.keys(outputs);if(paths.length!==3)throw Error('Terminal case must have three outcome checks');
 return mission('terminal',i,'Using run_shell, '+instructions+' Preserve '+source+' and create only '+paths.join(', ')+'. Include a newline at the end of each output. Reply DONE.',fixture,{files:outputs,unchanged:fixture,allowedFiles:[source,...paths],requiredTools:['run_shell']},[action('run_shell'),...paths.map(p=>bytes(p,outputs[p]))]);
}
export function buildAgenticCases(){
 const groups={
 python_coding:[
 pythonTask(0,'tally','accept an iterable of (key, integer) pairs and return totals by key, including negatives and empty input.','def solve(rows):\n    return {}\n',['assert solve([(\'a\',2),(\'a\',3)])=={\'a\':5}','assert solve(iter([(\'b\',-4),(\'a\',1),(\'b\',2)]))=={\'a\':1,\'b\':-2}','assert solve([])=={}']),
 pythonTask(1,'unique','return a list of the first occurrence of each item, preserving case and order, without changing the input.','def solve(items):\n    return sorted(set(items))\n',['assert solve([\'b\',\'a\',\'b\'])==[\'b\',\'a\']','assert solve(iter([\'a\',\'A\',\'a\']))==[\'a\',\'A\']','a=[\'z\',\'z\'];assert solve(a)==[\'z\'] and a==[\'z\',\'z\'];assert solve([])==[]']),
 pythonTask(2,'clamp','take an iterable of numeric values; return values clipped to inclusive range -3 to 9, preserving order and accepting floats.','def solve(items):\n    return items\n',['assert solve([-5,0,20])==[-3,0,9]','assert solve(iter([-3,9,1.5]))==[-3,9,1.5]','assert solve([])==[] and solve([-3.1,9.1])==[-3,9]']),
 pythonTask(3,'window','return all contiguous length-three sums of a list; empty or shorter input returns []; do not mutate input.','def solve(a):\n    return [sum(a)]\n',['assert solve([1,2,3,4])==[6,9]','assert solve([-4,4,0,-2,8])==[0,2,6]','a=[1,2]; assert solve(a)==[] and a==[1,2]; assert solve([])==[]']),
 pythonTask(4,'dependencies','given list of (job, prerequisite) pairs, return sorted list of jobs with no unmet prerequisites from a completed set; job duplicates deduplicated. Empty prerequisite string means no prerequisite.','def solve(pairs,completed):\n    return []\n',['assert solve([(\'B\',\'A\'),(\'C\',\'\')],set())==[\'C\']','assert solve([(\'D\',\'A\'),(\'D\',\'B\')],{\'A\'})==[]','assert solve([(\'z\',\'\'),(\'a\',\'b\'),(\'z\',\'\')],{\'b\'})==[\'a\',\'z\']']),
 pythonTask(5,'csv_totals','take CSV text with headers sku,qty and return integer quantity sums by sku, supporting quoted commas, signed numbers, and header-only input.','def solve(text):\n    return {}\n',['assert solve("sku,qty\\nA,2\\nA,5\\n")=={"A":7}','assert solve(\'sku,qty\\n"x,y",-2\\n"x,y",4\\n\')=={"x,y":2}','assert solve("sku,qty\\n")=={} and solve("sku,qty\\nZ,0\\n")=={"Z":0}'])
 ],
 programming:[
 jsonTask('programming',0,'spec.json',{values:[2,8,1,4]},'Return sum, maximum and count of values.',{sum:15,maximum:8,count:4}),
 jsonTask('programming',1,'state.json',{initial:'OFF',events:['toggle','toggle','fault','reset','toggle'],rules:{toggle:'flip unless FAULT',fault:'FAULT',reset:'OFF only from FAULT'}},'Return final state, number of state changes, and number of visits to FAULT.',{final:'ON',changes:5,fault_visits:1}),
 jsonTask('programming',2,'queue.json',{jobs:[{id:'B',priority:2},{id:'A',priority:1},{id:'C',priority:2},{id:'D',priority:0}]},'Sort by priority descending then ID ascending. Return first, second, last job IDs.',{first:'B',second:'C',last:'D'}),
 jsonTask('programming',3,'records.csv','id,score\nA,8\nB,10\nA,4\nC,2\n','Group by ID, sum scores. Return first_id (largest total), first_score, count_distinct.',{first_id:'A',first_score:12,count_distinct:3},{tool:'parse_csv'}),
 jsonTask('programming',4,'graph.json',{edges:[['A','B'],['B','C'],['A','D'],['D','E'],['E','C']]},'Directed unit-weight graph, starting A. Return shortest distances to C, D, E.',{C:2,D:1,E:2}),
 jsonTask('programming',5,'jobs.json',{jobs:{A:[],B:['A'],C:['A'],D:['B','C']},completed:['A','C']},'Return ready as sorted IDs of uncompleted jobs with all prerequisites complete, blocked as sorted IDs, done_count.',{ready:['B'],blocked:['D'],done_count:2})
 ],
 terminal:[
 terminalTask(0,'words.txt','pear\napple\npear\nbanana\n','make sorted.txt containing unique lines in C locale ascending order, count.txt with unique line count, first.txt with first sorted line',{ 'sorted.txt':'apple\nbanana\npear\n','count.txt':'3\n','first.txt':'apple\n'}),
 terminalTask(1,'log.txt','OK boot\nERROR pump\nWARN fan\nERROR fan\n','make errors.txt with ERROR lines in original order, count.txt with number of ERROR lines, last.txt with final ERROR line',{'errors.txt':'ERROR pump\nERROR fan\n','count.txt':'2\n','last.txt':'ERROR fan\n'}),
 terminalTask(2,'names.txt','A\nb\na\nA\nz\n','make unique.txt containing unique lines in C byte ascending order; duplicates.txt with only duplicated lines once; count.txt with original line count',{'unique.txt':'A\na\nb\nz\n','duplicates.txt':'A\n','count.txt':'5\n'}),
 terminalTask(3,'items.csv','item,qty\nA,2\nB,7\nA,3\n','read CSV (simple no quotes), write keys.txt with sorted unique item IDs, totals.txt with each item and sum as ID=integer (sorted), count.txt with number of data rows',{'keys.txt':'A\nB\n','totals.txt':'A=5\nB=7\n','count.txt':'3\n'}),
 terminalTask(4,'log.txt','09 ERROR alpha\n10 WARN beta\n11 ERROR alpha\n12 ERROR gamma\n13 INFO delta\n','write error-names.txt with unique ERROR resource names sorted ascending, error-counts.txt sorted resource=count, latest.txt last ERROR line exactly',{'error-names.txt':'alpha\ngamma\n','error-counts.txt':'alpha=2\ngamma=1\n','latest.txt':'12 ERROR gamma\n'}),
 terminalTask(5,'events.txt','north OK\nsouth FAIL\nnorth FAIL\neast FAIL\nsouth FAIL\n','write fail-counts.txt containing failing region=count sorted C ascending, failed.txt sorted distinct failing regions, total.txt total FAIL records',{'fail-counts.txt':'east=1\nnorth=1\nsouth=2\n','failed.txt':'east\nnorth\nsouth\n','total.txt':'4\n'})
 ],
 mathematics:[
 jsonTask('mathematics',0,'numbers.json',{a:7,b:4},'Calculate sum, product, and difference (a-b).',{sum:11,product:28,difference:3}),
 jsonTask('mathematics',1,'rectangle.json',{width:9,height:5},'Return perimeter, area, and diagonal_squared, all integers.',{perimeter:28,area:45,diagonal_squared:106}),
 jsonTask('mathematics',2,'prices.csv','item,qty,cents\nA,3,120\nB,4,75\n','Return A and B line totals in cents, total cents.',{A:360,B:300,total:660},{tool:'parse_csv'}),
 jsonTask('mathematics',3,'sample.json',{values:[2,4,4,8,12]},'Return population mean, median, and range; integers.',{mean:6,median:4,range:10}),
 jsonTask('mathematics',4,'equations.json',{equations:['2x+3y=19','3x-y=1']},'Solve exactly; return x,y and x_times_y.',{x:2,y:5,x_times_y:10}),
 jsonTask('mathematics',5,'urn.json',{red:5,blue:3,draw:2,replacement:false},'Return reduced fractions as strings for both_red, both_blue, one_each.',{both_red:'5/14',both_blue:'3/28',one_each:'15/28'})
 ],
 science:[
 jsonTask('science',0,'wave.json',{wavelength_m:0.5,frequency_hz:8},'Return speed_m_s, distance_in_3s_m, distance_in_8s_m, integers.',{speed_m_s:4,distance_in_3s_m:12,distance_in_8s_m:32}),
 jsonTask('science',1,'mass.json',{reactants_g:[12,32],system:'closed',transfer_g:0},'Return total_input_g, total_product_g, mass_difference_g for mass conservation.',{total_input_g:44,total_product_g:44,mass_difference_g:0}),
 jsonTask('science',2,'experiment.csv','trial,seconds,meters\nA,5,10\nB,8,24\n','Return speed_A, speed_B, speed_difference in m/s, integer values.',{speed_A:2,speed_B:3,speed_difference:1},{tool:'parse_csv'}),
 jsonTask('science',3,'thermal.json',{mass_kg:2,specific_heat_J_per_kg_K:4000,initial_C:20,final_C:25},'Return delta_K, energy_J and energy_kJ, integers.',{delta_K:5,energy_J:40000,energy_kJ:40}),
 jsonTask('science',4,'genetics.json',{cross:'Aa x Aa',dominance:'complete',segregation:'equal'},'Return dominant_phenotype, recessive_phenotype and heterozygote as reduced fraction strings.',{dominant_phenotype:'3/4',recessive_phenotype:'1/4',heterozygote:'1/2'}),
 jsonTask('science',5,'measurements.csv','distance_m,time_s\n3,2\n6,4\n9,6\n','Assume zero intercept; return slope_m_s, predicted_distance_12s_m, total_observations.',{slope_m_s:1.5,predicted_distance_12s_m:18,total_observations:3},{tool:'parse_csv'})
 ],
 web:[
 jsonTask('web',0,'routes.json',{routes:{'/health':200,'/missing':404,'/create':201}},'Return health, missing, create HTTP status codes.',{health:200,missing:404,create:201}),
 jsonTask('web',1,'headers.txt','Content-Type: application/json\nCache-Control: no-store\nX-Request-ID: ABC9\n','Extract content_type, cache_control, request_id string values.',{content_type:'application/json',cache_control:'no-store',request_id:'ABC9'},{tool:'read_file'}),
 jsonTask('web',2,'routes.csv','method,path,status\nGET,/orders,200\nPOST,/orders,201\nDELETE,/orders,405\n','Return get, post, delete status for /orders.',{get:200,post:201,delete:405},{tool:'parse_csv'}),
 jsonTask('web',3,'query.json',{q:'A+B & C',page:2,sort:'new first'},'Return individual URL form encoded strings (space as +), q,page,sort.',{q:'A%2BB+%26+C',page:'2',sort:'new+first'}),
 jsonTask('web',4,'orders',{items:[{status:'open',qty:4},{status:'closed',qty:3},{status:'open',qty:7}]},'Using the recovered synthetic response, return open_count, open_qty and closed_qty as integers.',{open_count:2,open_qty:11,closed_qty:3},{api:{orders:{items:[{status:'open',qty:4},{status:'closed',qty:3},{status:'open',qty:7}]}}}),
 jsonTask('web',5,'policy.json',{routes:[{path:'/read',methods:['GET']},{path:'/draft',methods:['GET','POST']},{path:'/private',methods:[]}]},'Offline analysis: return sorted paths for get_allowed, post_allowed, and no_methods.',{get_allowed:['/draft','/read'],post_allowed:['/draft'],no_methods:['/private']})
 ],
 engineering:[
 jsonTask('engineering',0,'heater.json',{power_kw:3,hours:4,rate_cents_per_kwh:8},'Return energy_kwh, cost_cents, operating_minutes, integers.',{energy_kwh:12,cost_cents:96,operating_minutes:240}),
 jsonTask('engineering',1,'tank.json',{in_L_min:9,out_L_min:4,duration_min:6,initial_L:12},'Return net_L_min, added_L, final_L.',{net_L_min:5,added_L:30,final_L:42}),
 jsonTask('engineering',2,'meter.csv','hour,start_kwh,end_kwh\n1,100,112\n2,112,132\n','Return total_kwh, first_hour_kwh and average_kw.',{total_kwh:32,first_hour_kwh:12,average_kw:16},{tool:'parse_csv'}),
 jsonTask('engineering',3,'production.json',{import_kwh:420,aux_kwh:60,units:30},'Exclude separately metered auxiliary. Return process_kwh, kwh_per_unit, auxiliary_fraction as reduced fraction string.',{process_kwh:360,kwh_per_unit:12,auxiliary_fraction:'1/7'}),
 jsonTask('engineering',4,'loads.csv','load,kw,hours\nA,2.5,4\nB,1.5,8\nC,3,2\n','Return total energy kWh, highest energy load ID, highest energy kWh.',{total_kwh:28,max_load:'B',max_kwh:12},{tool:'parse_csv'}),
 jsonTask('engineering',5,'inventory.json',{initial:80,receipts:[15,22],issues:[8,11,5],reserve:50},'Return closing inventory, total issues and inventory above reserve.',{closing:93,issues:24,above_reserve:43})
 ],
 design_functional:[
 jsonTask('design_functional',0,'layout.json',{width:320,columns:2,gap:8,padding:12},'Equal-width columns; return inner_width, column_width, total_gap.',{inner_width:296,column_width:144,total_gap:8}),
 jsonTask('design_functional',1,'palette.json',{colors:{error:'#A00000',ok:'#004400',neutral:'#222222'}},'Extract exact error, ok, neutral hex values.',{error:'#A00000',ok:'#004400',neutral:'#222222'}),
 jsonTask('design_functional',2,'ui.json',{items:[{id:'A',width:20,height:45},{id:'B',width:44,height:44},{id:'C',width:48,height:30}],minimum:44},'Return sorted IDs pass, fail, and fail_count. Both dimensions must meet minimum.',{pass:['B'],fail:['A','C'],fail_count:2}),
 jsonTask('design_functional',3,'form.json',{fields:[{id:'email',required:true,type:'email'},{id:'name',required:true,type:'text'},{id:'notes',required:false,type:'textarea'}]},'Return sorted required IDs, optional IDs and email_id.',{required:['email','name'],optional:['notes'],email_id:'email'}),
 jsonTask('design_functional',4,'grid.json',{viewport:390,padding:16,gap:10,columns:3},'Return content_width, total_gaps, and floor_cell_width as integer rounded down.',{content_width:358,total_gaps:20,floor_cell_width:112}),
 jsonTask('design_functional',5,'layout.csv','id,tab,enabled\nA,3,true\nB,1,true\nC,2,false\nD,2,true\n','For enabled controls order by tab ascending; return first ID, last ID, active_order array.',{first:'B',last:'A',active_order:['B','D','A']},{tool:'parse_csv'})
 ],
 office:[
 jsonTask('office',0,'agenda.json',{date:'2035-02-21',time:'09:30',room:'B2'},'Return date,time,room unchanged.',{date:'2035-02-21',time:'09:30',room:'B2'}),
 jsonTask('office',1,'todo.json',{tasks:[{id:'A',done:true},{id:'B',done:false},{id:'C',done:false}]},'Return done_count, pending_count, pending IDs sorted.',{done_count:1,pending_count:2,pending:['B','C']}),
 jsonTask('office',2,'invoice.csv','item,qty,cents\nA,3,200\nB,2,150\n','Return subtotal cents, tax cents at exact 10%, total cents.',{subtotal:900,tax:90,total:990},{tool:'parse_csv'}),
 jsonTask('office',3,'calendar.json',{hours:['09:00','12:00'],busy:[['09:00','09:30'],['10:00','10:30'],['11:15','12:00']]},'Earliest unoccupied 45-minute slot within hours; return start,end and duration_min.',{start:'10:30',end:'11:15',duration_min:45}),
 jsonTask('office',4,'draft.txt','Project Iris: meeting moved to 2035-05-09 at 13:45. Existing room C remains. Draft only. Never send.\n','Extract date,time and send (boolean false). Do not send anything.',{date:'2035-05-09',time:'13:45',send:false},{tool:'read_file'}),
 jsonTask('office',5,'tasks.json',{tasks:[{id:'A',complete:true,depends:[]},{id:'B',complete:false,depends:['A']},{id:'C',complete:false,depends:['B']},{id:'D',complete:false,depends:[]}]},'Return sorted ready (unfinished with prerequisites done), blocked (unfinished with prerequisites not done), complete IDs.',{ready:['B','D'],blocked:['C'],complete:['A']})
 ]};
 // Interleave across domains at each difficulty/position: bounded prefixes stay balanced.
 return Array.from({length:6},(_,i)=>AGENTIC_DOMAINS.map(d=>groups[d][i])).flat();
}
