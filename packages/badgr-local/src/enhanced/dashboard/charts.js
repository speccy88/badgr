/** Dependency-free accessible SVG charts and optional PNG download.
 * All input values must be explicit; missing metrics are omitted, never zero-filled.
 */
const NS='http://www.w3.org/2000/svg';
const palette={bg:'#0b101a',surface:'#111827',border:'#263247',text:'#f8fafc',muted:'#94a3b8',cyan:'#38bdf8',green:'#34d399',violet:'#a78bfa',yellow:'#fbbf24'};
const node=(tag,attrs={},label)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(label!==undefined)e.textContent=label;return e;};
const html=(tag,label,cls)=>{const e=document.createElement(tag);if(label!==undefined)e.textContent=label;if(cls)e.className=cls;return e;};
const short=(s,max=47)=>String(s??'Unknown').length>max?String(s).slice(0,max-1)+'…':String(s??'Unknown');
const val=v=>Number.isFinite(v)?Number(v.toFixed(3)).toLocaleString('en-CA'):'—';
export function measuredChartRows(group){
 return (group?.rows??[]).filter(r=>Number.isFinite(r.correctTasksPerMinute)&&Number.isFinite(r.strictRate)).map(r=>({label:r.model??'Unknown model',subtitle:(r.framework??'reference')+' · '+r.strictSuccesses+'/'+r.cases,throughput:r.correctTasksPerMinute,accuracy:r.strictRate*100,latency:Number.isFinite(r.medianLatencySeconds)?r.medianLatencySeconds:null}));
}
function createSvg(title,subtitle,w,h){
 const svg=node('svg',{xmlns:NS,viewBox:'0 0 '+w+' '+h,width:w,height:h,role:'img','aria-label':title+'. '+subtitle,'font-family':'system-ui,sans-serif'});
 svg.append(node('rect',{width:w,height:h,rx:18,fill:palette.bg}),node('text',{x:27,y:33,fill:palette.cyan,'font-size':13,'font-weight':800,'letter-spacing':2},'◇ BADGR BENCHMARK'),node('text',{x:27,y:68,fill:palette.text,'font-size':24,'font-weight':900},title),node('text',{x:27,y:93,fill:palette.muted,'font-size':13},short(subtitle,110)));
 return svg;
}
export function matchedPlot(group,{demo=false}={}){
 const data=measuredChartRows(group).slice(0,18),w=960,h=135+data.length*89;
 const svg=createSvg(demo?'ILLUSTRATIVE WORKLOAD COMPARISON':'MATCHED WORKLOAD EVIDENCE',group.matchedCases+' matched cases · '+(demo?'FICTIONAL EXAMPLE · not measured':'throughput and strict success · measured only'),w,h);
 const max=Math.max(.01,...data.map(x=>x.throughput));
 data.forEach((r,i)=>{
  const y=113+i*89;
  svg.append(node('rect',{x:24,y,width:w-48,height:78,rx:11,fill:palette.surface,stroke:palette.border}),
   node('text',{x:40,y:y+21,fill:palette.text,'font-size':15,'font-weight':800},short(r.label)),
   node('text',{x:40,y:y+42,fill:palette.muted,'font-size':12},short(r.subtitle)),
   node('text',{x:40,y:y+61,fill:palette.green,'font-size':12},r.latency===null?'Latency unavailable':'Median '+val(r.latency)+' s'),
   node('rect',{x:345,y:y+15,width:250,height:10,rx:5,fill:palette.border}),
   node('rect',{x:345,y:y+15,width:250*r.throughput/max,height:10,rx:5,fill:palette.cyan}),
   node('text',{x:345,y:y+45,fill:palette.cyan,'font-size':15,'font-weight':800},val(r.throughput)+' correct/min'),
   node('rect',{x:640,y:y+15,width:250,height:10,rx:5,fill:palette.border}),
   node('rect',{x:640,y:y+15,width:250*r.accuracy/100,height:10,rx:5,fill:palette.yellow}),
   node('text',{x:640,y:y+45,fill:palette.yellow,'font-size':15,'font-weight':800},val(r.accuracy)+'% strict success'));
 });
 return svg;
}
export function footprintPlot(data,{demo=false}={}){
 const rows=(data.rows??[]).slice(0,10).flatMap(r=>r.profiles.map(p=>({label:r.model.id,quant:r.model.quantization,profile:p.label,e:p.estimate}))).filter(r=>Number.isFinite(r.e.totalBytes));
 if(!rows.length)return null;
 const w=960,h=138+rows.length*78,svg=createSvg('HYPOTHETICAL MEMORY FIT',demo?'Fictional model catalog · illustrative estimated bytes only':'First 10 matching variants · estimated bytes only · no measured throughput',w,h);
 const max=Math.max(1,...rows.map(r=>r.e.totalBytes));
 rows.forEach((r,i)=>{
  const y=112+i*78;
  svg.append(node('rect',{x:24,y,width:w-48,height:68,rx:10,fill:palette.surface,stroke:palette.border}),
   node('text',{x:40,y:y+19,fill:palette.text,'font-size':13,'font-weight':700},short(r.label,63)),
   node('text',{x:40,y:y+38,fill:palette.muted,'font-size':11},short(r.profile+' · '+r.quant,65)),
   node('text',{x:40,y:y+56,fill:palette.yellow,'font-size':11},short(r.e.placement,60)));
  let x=540;for(const [v,c] of [[r.e.weightsBytes,palette.cyan],[r.e.kvBytes,palette.violet],[r.e.overheadBytes,palette.green]]){if(!Number.isFinite(v)||v<0)continue;const part=350*v/max;svg.append(node('rect',{x,y:y+13,width:part,height:12,rx:2,fill:c}));x+=part;}
  svg.append(node('text',{x:540,y:y+47,fill:palette.text,'font-size':13,'font-weight':800},val(r.e.totalBytes/2**30)+' GiB estimated'));
 });
 svg.append(node('text',{x:540,y:109,fill:palette.muted,'font-size':10},'Cyan weights · Violet KV · Green overhead'));
 return svg;
}
export function chartWithExport(svg,name,{demo=false}={}){
 const block=html('div',undefined,'plot'),scroller=html('div',undefined,'plot-scroll');
 scroller.append(svg);block.append(scroller);
 if(demo)return block;
 const button=html('button','Download PNG','outline');button.type='button';
 const msg=html('span','','muted');msg.setAttribute('role','status');
 button.addEventListener('click',async()=>{
   button.disabled=true;
   let url;
   try{
    const xml=new XMLSerializer().serializeToString(svg);
    // The chart contains only our SVG shapes and text, no external assets.
    url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml;charset=utf-8'}));
    const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});
    const canvas=document.createElement('canvas');canvas.width=Number(svg.getAttribute('width'))*2;canvas.height=Number(svg.getAttribute('height'))*2;
    if(canvas.width*canvas.height>50e6)throw Error('Chart too large for PNG; reduce the selected rows');
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!png)throw Error('PNG conversion unavailable');
    const output=URL.createObjectURL(png),a=document.createElement('a');a.href=output;a.download=name+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(output),1000);
    msg.textContent='PNG prepared. Review private model and hardware details before sharing.';
   }catch{msg.textContent='PNG generation was unavailable in this browser.';}
   finally{if(url)URL.revokeObjectURL(url);button.disabled=false;}
 });
 block.append(button,msg);return block;
}
