// Local inventory display only; no launch/install buttons or raw identifiers.
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const availability=x=>({'not-observed':'Not observed in bounded scan','installation-hint':'Installation hint only','probe-verified':'Capability probe verified','probe-failed':'Capability probe failed'})[x]??'Unknown';
const cap=c=>c?.state==='verified'&&c.values?.length?c.values.join(', '):c?.state==='unsupported'?'Unsupported':'Unknown';
export function renderEngineInventory(container,data){
 container.replaceChildren();
 if(!Array.isArray(data?.records)||!data.records.length){container.append(el('p','No actual engine inventory available in this view.','empty'));return;}
 const ordered=[...data.records].sort((a,b)=>Number(b.availability==='installation-hint')-Number(a.availability==='installation-hint')||a.engineId.localeCompare(b.engineId));
 for(const r of ordered){
  const card=el('article'),header=el('div',null,'engine-header');header.append(el('h2',r.declaration?.displayName??r.engineId),el('span',availability(r.availability),'badge'));card.append(header);
  const ownership=r.execution?.ownership==='explicit-owned-only'?'Existing managed adapter · explicit guarded launch only':r.execution?.ownership==='borrowed-protocol-only'?'Attached protocol only · no process ownership':'No native adapter · launch disabled';
  card.append(el('p',ownership,'muted'));
  if(r.installation?.executableHints?.length||r.installation?.packageMetadata?.length)card.append(el('p',[...r.installation.executableHints.map(x=>x.name),...r.installation.packageMetadata.map(x=>x.package+' '+x.version)].join(' · ')));
  const details=el('details'),title=el('summary','Capability and provenance details');details.append(title);
  for(const [label,text] of [['Implementation family',r.implementationFamily??'Unknown'],['Version',r.identity?.version??'Unknown'],['Version evidence',r.installation?.versionEvidence??'Unknown'],['Actual backend advertisement',cap(r.capabilities?.backends)],['Actual format advertisement',cap(r.capabilities?.formats)],['Actual launch options',cap(r.capabilities?.optimizations)],['Admission',r.admission?.state??'Unknown'],['Admission reason',r.admission?.reason??'Unknown'],['Measurement','None; metadata only']])details.append(el('p',label+': '+text));
  const declared=r.declaration?.declared;
  if(declared){details.append(el('p','Publisher-declared backends: '+(declared.backends?.join(', ')||'Unknown')));details.append(el('p','Publisher-declared formats: '+(declared.formats?.join(', ')||'Unknown')));}
  if(typeof r.declaration?.notes==='string')details.append(el('p',r.declaration.notes,'muted'));
  card.append(details);container.append(card);
 }
}
let pending=null;
export async function loadEngineInventory({documentRef=document,fetchImpl=fetch}={}){
 const container=documentRef.getElementById('engine-results'),notice=documentRef.getElementById('engine-notice'),discovery=documentRef.getElementById('engine-discovery-status');
 if(!container||!notice)return;if(pending)return pending;
 notice.textContent='Scanning bounded local installation hints; no engines will run.';
 pending=Promise.resolve().then(async()=>{const res=await fetchImpl('/api/engines');if(!res.ok)throw Error('Engine inventory unavailable');const data=await res.json();renderEngineInventory(container,data);notice.textContent=data.notice??'No native measurement.';if(discovery){try{const cached=await fetchImpl('/api/engine-discovery');if(!cached.ok)throw Error('unavailable');const d=await cached.json();discovery.textContent='Cached project discovery: '+d.status+' · '+d.candidateCount+' unverified candidates · '+d.versionCount+' observed revisions'+(d.nextDueAt?' · next due '+new Date(d.nextDueAt).toLocaleString():'')+'. Opt in to one-cycle refresh via engine-discover --refresh; no engine will launch.';}catch{discovery.textContent='Cached project discovery unavailable; no network request made.';}}})
 .catch(()=>{notice.textContent='Engine inventory unavailable; no launch attempted.';}).finally(()=>{pending=null;});
 return pending;
}
