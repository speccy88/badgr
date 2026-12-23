/** Dry-run first; no hidden downloads, runtime replacements, service changes or recurring jobs. */
export function planCandidates({variants,hardware,estimate,limits={},known=[]}){
  const maxCandidates=limits.maxCandidates??5,maxDownloadBytes=limits.maxDownloadBytes??0,maxModelBytes=limits.maxModelBytes??Number.MAX_SAFE_INTEGER;
  if(!Number.isInteger(maxCandidates)||maxCandidates<1||maxCandidates>100||![maxDownloadBytes,maxModelBytes].every(x=>Number.isFinite(x)&&x>=0))throw new Error('Invalid plan limits');
  const tested=new Set(known.map(x=>x.id??x.modelId));
  const decisions=[];
  let bytes=0,count=0;
  for(const m of variants){
    const size=m.weightBytes;
    const fit=estimate(m,hardware,limits.compatibility??{});
    const status=fit.status;
    const hasRevision=typeof m.revision==='string'&&/^(?:[0-9a-f]{40,64}|sha256:[0-9a-f]{64})$/i.test(m.revision);
    const verifiedImmutable=hasRevision||(m.files?.length>0&&m.files.every(f=>typeof f.sha256==='string'&&/^[0-9a-f]{64}$/i.test(f.sha256)&&f.checksumVerified===true));
    const eligibleFit=['fully-gpu-resident','fully-unified-memory-resident','hybrid-gpu-cpu','cpu-only','fits','compatible'].includes(status);
    let decision,reason;
    if(verifiedImmutable&&tested.has(m.id)){decision='skip';reason='already benchmarked immutable artifact';}
    else if(!m.complete){decision='skip';reason='incomplete artifact';}
    else if(!eligibleFit){decision='review';reason='fit/runtime compatibility not established: '+status;}
    else if(!Number.isFinite(size)||size>maxModelBytes){decision='skip';reason='model size unknown or above limit';}
    else if(count>=maxCandidates){decision='defer';reason='candidate cap';}
    else if(m.installed){decision='benchmark-local';reason='installed eligible candidate';count++;}
    else if(!hasRevision){decision='review';reason='download requires immutable revision';}
    else if(bytes+size>maxDownloadBytes){decision='defer';reason='download byte cap';}
    else{decision='download-review';reason='eligible within budget; explicit download approval and checksum verification required';bytes+=size;count++;}
    decisions.push({id:m.id,decision,reason,estimatedBytes:size??null,fit});
  }
  return {schema:1,source:'planned-not-executed',plannedCandidates:count,plannedDownloadBytes:bytes,limits:{maxCandidates,maxDownloadBytes,maxModelBytes},decisions};
}
export function scheduleGuide({platform=process.platform,command='badgr enhance plan --config workflow.json --dry-run',hour=3}={}){
  if(!Number.isInteger(hour)||hour<0||hour>23||typeof command!=='string'||command.length>2048)throw new Error('Invalid schedule');
  // The application never installs these; operator reviews paths and decides whether to use a service manager.
  return {installed:false,platform,hour,command,
    instructions:platform==='darwin'?'Create a user-owned LaunchAgent with ProgramArguments (split arguments, no shell), StartCalendarInterval Hour='+hour+', Minute=0. Review and load it yourself.':
      platform==='win32'?'Create a Task Scheduler daily task at '+hour+':00 with the absolute Node executable and CLI arguments. Disable battery execution as needed.':
        'Create a user systemd service with absolute ExecStart and a timer OnCalendar=*-*-* '+String(hour).padStart(2,'0')+':00:00; review and enable yourself. Dry-run command performs no downloads.'};
}
