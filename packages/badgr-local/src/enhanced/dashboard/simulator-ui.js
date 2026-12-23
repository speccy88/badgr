import {chartWithExport,footprintPlot} from './charts.js';
const el=(tag,label,cls)=>{const n=document.createElement(tag);if(label!==undefined)n.textContent=label;if(cls)n.className=cls;return n;};
const id=s=>document.getElementById(s);
const fmt=x=>Number.isFinite(x)?Number(x.toFixed(3)).toLocaleString('en-CA'):'—';
const money=x=>Number.isFinite(x)?new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD',maximumFractionDigits:3}).format(x):'—';
const presets=[
 {label:'Modest discrete GPU',runtime:'llama.cpp-cuda',ramGiB:16,availableRamGiB:12,gpuCount:1,vramGiB:8,availableVramGiB:7},
 {label:'Larger discrete GPU',runtime:'llama.cpp-cuda',ramGiB:64,availableRamGiB:48,gpuCount:1,vramGiB:24,availableVramGiB:23},
 {label:'Two discrete GPUs',runtime:'llama.cpp-cuda',ramGiB:128,availableRamGiB:96,gpuCount:2,vramGiB:24,availableVramGiB:23},
 {label:'Unified memory workstation',runtime:'mlx-lm',ramGiB:128,availableRamGiB:112,gpuCount:0,vramGiB:0,availableVramGiB:0},
 {label:'CPU-only system',runtime:'llama.cpp-cpu',ramGiB:64,availableRamGiB:48,gpuCount:0,vramGiB:0,availableVramGiB:0},
];
const choices=['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal','llama.cpp-vulkan','llama.cpp-rocm','mlx-lm'];
const makeLabel=(text,input)=>{const lab=el('label',text);lab.append(input);return lab;};
const input=(key,type,value,min,max,step)=>{const e=document.createElement('input');e.name=key;e.type=type;if(value!==undefined)e.value=value;if(min!==undefined)e.min=min;if(max!==undefined)e.max=max;if(step!==undefined)e.step=step;return e;};
const select=(name,values,initial)=>{const e=document.createElement('select');e.name=name;for(const v of values){const opt=el('option',v);opt.value=v;e.append(opt);}e.value=initial;return e;};
function profilePanel(index,initial){
 const p=el('article',undefined,'profile-card'),title=el('h2','Profile '+(index+1)),picker=select('preset',presets.map(x=>x.label),initial.label),grid=el('div',undefined,'sim-fields');p.append(title,makeLabel('Capacity preset (hypothetical)',picker),grid);
 const inputs={};
 const add=(label,key,field)=>{inputs[key]=field;grid.append(makeLabel(label,field));};
 add('Profile name','label',input('label','text',initial.label));
 add('Runtime family','runtime',select('runtime',choices,initial.runtime));
 for(const [label,key] of [['Total RAM (GiB)','ramGiB'],['Assumed available RAM (GiB)','availableRamGiB'],['Discrete GPU count','gpuCount'],['Total VRAM/GPU (GiB)','vramGiB'],['Assumed free VRAM/GPU (GiB)','availableVramGiB']])add(label,key,input(key,'number',initial[key],0,4096,key==='gpuCount'?1:'any'));
 for(const [label,key] of [['Assumed system bandwidth (GB/s)','memoryBandwidthGBps'],['Assumed GPU bandwidth (GB/s)','gpuBandwidthGBps'],['Purchase price (CAD)','purchaseCAD'],['Electricity (CAD/kWh)','electricityCADPerKWh'],['Assumed system draw (W)','assumedWatts'],['Assumed generation tok/s','assumedTokensPerSecond'],['Annual active hours','annualHours']])add(label,key,input(key,'number','',0,1e8,'any'));
 add('Assume hybrid offload','assumeHybrid',input('assumeHybrid','checkbox'));
 add('Assume tensor split','assumeTensorSplit',input('assumeTensorSplit','checkbox'));
 const setProfile=x=>{for(const k of Object.keys(x))if(inputs[k])inputs[k].value=x[k];inputs.assumeHybrid.checked=false;inputs.assumeTensorSplit.checked=false;syncRuntime();};
 function syncRuntime(){const unified=['llama.cpp-metal','mlx-lm'].includes(inputs.runtime.value),cpu=inputs.runtime.value==='llama.cpp-cpu';for(const k of ['gpuCount','vramGiB','availableVramGiB']){inputs[k].disabled=unified||cpu;if(unified||cpu)inputs[k].value=0;}for(const k of ['assumeHybrid','assumeTensorSplit']){inputs[k].disabled=unified||cpu;if(unified||cpu)inputs[k].checked=false;}}
 picker.addEventListener('change',()=>setProfile(presets.find(x=>x.label===picker.value)));
 inputs.runtime.addEventListener('change',syncRuntime);syncRuntime();
 return {node:p,value:()=>{
  const v={};for(const [k,n] of Object.entries(inputs)){v[k]=n.type==='checkbox'?n.checked:n.type==='number'?(n.value===''?null:Number(n.value)):n.value;}
  v.unified=['llama.cpp-metal','mlx-lm'].includes(v.runtime);return v;
 }};
}
let initialized=false,panels=[],catalogRecords=[],demoMode=false;
function updateQuant(){
 const r=catalogRecords.find(r=>r.id===id('sim-catalog').value);const variants=r?.payload?.variants??r?.payload?.models??[];
 const q=[...new Set(variants.map(m=>String(m.quantization??m.quant??'unknown')))].sort();id('sim-quantization').replaceChildren();const all=el('option','All recorded quantizations');all.value='';id('sim-quantization').append(all);for(const value of q){const item=el('option',value);item.value=value;id('sim-quantization').append(item);}
}
function table(headings,rows){
 const outer=el('div',undefined,'table'),t=el('table'),h=el('tr');for(const x of headings)h.append(el('th',x));t.append(h);
 for(const row of rows){const tr=el('tr');for(const v of row)tr.append(v instanceof HTMLElement?v:el('td',v));t.append(tr);}outer.append(t);return outer;
}
function render(data){
 const target=id('sim-results');target.replaceChildren(el('p',data.caveat,'notice'));
 const economics=el('article');economics.append(el('h2','Scenario economics · CAD'));
 economics.append(table(['Profile','Purchase','Annual energy (kWh)','Annual energy cost','First-year total','Electricity per 1M generated tokens','Purchase / assumed tok/s'],data.configurations.map(c=>[c.hardware.label,money(c.economics.purchaseCAD),fmt(c.economics.annualEnergyKWh),money(c.economics.annualElectricityCAD),money(c.economics.firstYearPurchasePlusElectricityCAD),money(c.economics.electricityCADPerMillionGeneratedTokens),money(c.economics.purchaseCADPerAssumedTokenPerSecond)])));
 economics.append(el('p','Costs are computed only from entered assumptions. Missing price, power or speed is left unavailable; purchase and energy do not include taxes or idle consumption.'));target.append(economics);
 const fit=el('article');fit.append(el('h2','Estimated placement · '+data.contextTokens.toLocaleString()+' context'),el('p',data.displayedVariants+' of '+data.matchingVariants+' matching catalog variants'+(data.truncated?' (preview limited).':'.')));
 const plot=footprintPlot(data,{demo:demoMode});if(plot)fit.append(chartWithExport(plot,'badgr-hypothetical-memory',{demo:demoMode}));
 const rows=data.rows.flatMap(r=>r.profiles.map(p=>{
  const e=p.estimate,more=el('td'),details=el('details'),summary=el('summary','Sizing evidence'),pre=el('pre',JSON.stringify(e,null,2));details.append(summary,pre);more.append(details);
  return [r.model.id,r.model.quantization,p.label,(e.placement??'Unknown')+' / '+(e.status??'unknown'),e.totalBytes==null?'—':fmt(e.totalBytes/2**30)+' GiB',e.runtime?.state==='unsupported'?'Unsupported format/context':e.runtime?.state??'Unverified',e.speed?.generationRooflineTokensPerSecond==null?'—':fmt(e.speed.generationRooflineTokensPerSecond),more];
 }));
 fit.append(rows.length?table(['Model','Quantization','Profile','Estimated placement','Estimated memory','Runtime proof','Theoretical upper bound tok/s','Details'],rows):el('p','No matching catalog variants.'));
 target.append(fit);
}
export function initSimulator(records,{demo=false}={}){
 demoMode=demo;
 catalogRecords=records.filter(r=>r.kind==='catalog');
 const c=id('sim-catalog');c.replaceChildren();for(const r of catalogRecords){const o=el('option',new Date(r.at).toLocaleString()+' · '+r.id.slice(0,8));o.value=r.id;c.append(o);}updateQuant();
 if(initialized)return;initialized=true;
 panels=[profilePanel(0,presets[0]),profilePanel(1,presets[1])];for(const p of panels)id('sim-profiles').append(p.node);
 c.addEventListener('change',updateQuant);
 id('sim-form').addEventListener('submit',async ev=>{ev.preventDefault();if(!c.value){id('sim-results').replaceChildren(el('p','Run model discovery to create a catalog first.'));return;}
  id('sim-calculate').disabled=true;id('sim-results').replaceChildren(el('p','Calculating estimates…'));
  try{const qs=new URLSearchParams({catalog:c.value,profiles:JSON.stringify(panels.map(p=>p.value())),context:id('sim-context').value,cacheK:id('sim-cache-k').value,cacheV:id('sim-cache-v').value,query:id('sim-query').value,quantization:id('sim-quantization').value});const res=await fetch('/api/simulate?'+qs);const data=await res.json();if(!res.ok)throw Error(data.error??res.statusText);render(data);}
  catch(e){id('sim-results').replaceChildren(el('p',e.message,'notice'));}finally{id('sim-calculate').disabled=false;}
 });
}
