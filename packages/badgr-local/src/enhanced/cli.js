import {parseArgs} from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {openStore,defaultEnhancedHome,envelope,acquireLock,recoverLock} from './store.js';
import {createDashboard,csvRecords,htmlReport,markdownReport,svgReport} from './dashboard.js';
import {planCandidates,scheduleGuide} from './workflow.js';

const HELP=`ModelScout · local AI benchmarking
Usage: badgr enhance <command> [options]
  automation-config [flags]     Inspect or save preferences (no JSON required)
  automation-status             Current cadence, best result and archive summaries
  automation-discover           Refresh compatible local/Hub candidates (metadata only)
  automation-config --ai-research true --ai-model gpt-6.2-sol  Optional hosted adviser
  automation-preview            Review the last discovered catalog
  automation-run [--force] [--model ID] [--dry-run]  Run only new eligible models
  automation-summary            Machine-readable cycle archive and best result
  domain-quarantine --config FILE [--dry-run]  Review a sealed no-score retained acquisition; confirmation digest required to apply
  owner-weight-release --config FILE [--dry-run]  Explicit owner-approved old managed copy release; exact manifest + receipt + confirmation
  failed-cohort-retire --config FILE [--dry-run]  Explicit one-copy failed cohort retirement; separate receipt + digest
  domain-retire-quarantine --config FILE [--dry-run]  Explicit per-copy retirement; separate authorization receipt + reviewed digest required
  automation-watch              Foreground cadence loop; Ctrl+C to stop
  tui                           Interactive terminal benchmark menu
  hardware                      Detect/save hardware (or --config manual profile)
  discover --config FILE        Discover local files; Hub discovery must be opted in
  download-model --config FILE [--dry-run]  Explicit immutable HF GGUF download
  estimate --config FILE        Calculate an architecture-aware fit or context ladder
  context-capacity-plan --config FILE --dry-run   Review adaptive context evidence; never dispatch
  simulate --config FILE        Compare hypothetical profiles and entered costs
  engines [--binary PATH] [--inventory-only] [--site-packages DIR]
                               Read engine installation hints and dry-run optimization slate
  engine-platform [--site-packages DIR]
                               Unified read-only engine inventory (no executable probes)
  engine-discover [--refresh] [--interval-minutes N] [--dry-run]
                               Optional due metadata-only one-cycle catalog refresh
  engine-discovery-status        Cached discovery metadata; no network
  engine-archive                 Read private finalized engine observations/status (no raw traces)
  engine-archive --baseline-build SHA --candidate-build SHA
                               Review exact matched engine version evidence (no activation)
  engine-probe --engine ID --binary ABSOLUTE --sha256 HASH [--archive]
                               Explicit selected pinned executable capability probe
  engine-probe --engine ID --endpoint LOOPBACK [--archive]
                               Attached protocol-only probe (never engine residency proof)
  engine-research-plan --config FILE --dry-run
                               Preview bounded engine/configuration research; never dispatch
  engine-research-review          Reconstruct already-owned private candidate, no launch
  engine-research-status          Read-only exact execution journal status
  engine-research-authorize --backend cpu|cuda --sha256 HASH --cutoff-at UTC --authorize
                               One explicit source-bound Linux authorization, no model launch
  engine-research-run --execute  Run one new exact already-owned candidate under guards
  engine-research-revoke --authorize
                               Permanently revoke v1 authorization without deleting history
  engine-managed-plan --config FILE --dry-run
                               Exact selected managed artifact/workload preview through existing scheduler
  probe --config FILE           Check a local runtime without starting/downloading models
  perf --config FILE            Benchmark attached or explicitly configured local runtime
  native-bench --config FILE    Run an installed llama-bench binary (pp512/tg128)
  native-mlx --config FILE      Run legacy native MLX-LM measurements with local model
  mlx-owned-study --config FILE --home EXTERNAL_HOME --dry-run|--execute
                               Manual pinned MLX-LM pp512/tg128 under native owned guard
  tune --config FILE            Bounded measured successive halving
  agent --config FILE           Run synthetic reference-agent suite with isolation
  code-review-workflow --config FILE --dry-run|--execute
                               Paired authored repair study, attached local aliases
  code-auditor --config FILE --dry-run|--execute
                               Independent synthetic code review, attached local endpoint only
  engineering-numerical --config FILE --dry-run|--execute
                               Independent unit-aware engineering, paired EN/FR, attached local only
  plan --config FILE --dry-run  Build a bounded new-model review queue; no downloads
  schedule --dry-run            Print instructions only; never install a recurring task
  scheduled-run --config FILE [--dry-run]  Explicit guarded installed-GGUF workflow
  general-export --config FILE  Complete guarded General cohort, sanitized JSON only
  javascript-coding --config FILE --dry-run|--execute
                               Independent direct JS code tasks, strict pinned local container
  sync-serve --config FILE      Start authenticated result-only coordinator
  sync-push --config FILE       Push summary records to private coordinator
  framework-probe --config FILE Inspect optional agent framework
  recommend [--config FILE]      Rank matched measured workload results
  calibrate --config FILE        Compare matched footprint samples; optional scope calibration
  history [--kind KIND]         Read versioned private records
  export --format json|csv|html|md|svg --file FILE
  import --file FILE            Merge compatible records from a trusted offline export
  dashboard [--port N]          Private loopback dashboard and automation controls (default 8765)
  recover-lock                 Explicit recovery when the local PID is demonstrably dead

Options:
  --home DIR       Private results directory (default ~/.badgr-local/enhanced)
  --config FILE    JSON command configuration; no credentials are stored by the CLI
  --file FILE      Import or export file (exports never overwrite)
  --format TYPE    Export format
  --dry-run        Required for plan and schedule
  --help           Show this message

Automation preferences (automation-config):
  --enabled true|false --interval-hours N --mode automatic|manual
  --fit-policy safe-fit|maximum-capacity --retention keep-all|delete-after-test|keep-best --runtime auto|llama.cpp-cpu|llama.cpp-cuda|llama.cpp-metal
  --binary PATH --model-root PATH (repeatable; absolute)
  --min-model-gib N --max-model-gib N --max-memory-gib N
  --cuda-load-margin-mib N (512–4096; extra near-host-sized CUDA loading margin)
  --ssd-mode off|ngram-cache|ngram-dynamic --max-ssd-gib N --ssd-cache-path ABSOLUTE_FILE --max-download-gib N --max-candidates N --max-run-minutes N
  --owned-cache-policy retain|evict-reacquirable (explicit opt-in for future solely-owned downloads under actual disk pressure)
  --delete-terminal-failures true|false (default false; delete-after-test research only)
  --max-pending-downloads N (1–8; default 2)
  --stabilization-seconds N --stabilization-wait-seconds N (10/60 defaults)
  --benchmark-mode agent|inference
  --ai-research true|false --ai-model MODEL --ai-daily-call-limit N
  --ai-judge true|false --ai-judge-model MODEL --ai-judge-cases 1|2
  --policy-mode off|feedback|openai --policy-model MODEL --policy-daily-call-limit N
  --research-mode off|balanced --research-knobs all|cache|flash|batch --max-research-configs N
  --python-coding-auto true|false --python-coding-cutoff-at UTC_EPOCH_MS   Opt-in exact owned direct Python opportunity
  --domain-study true|false --domain-study-policy promoted|all-completed --domain-resume true|false --domain-backfill true|false --domain-backfill-reacquire true|false --domain-tier screen|professional|agentic --domain-cases 9|18|27
  --professional-cases 8|16|24 --domain-minutes N
  --promotion-mode off|heldout --promotion-protocol badgr.synthetic.v1|practical-heldout-v2 --promotion-cases N --practical-followup true|false --practical-followup-cases 6|12 --promotion-min-strict N --promotion-min-correct-per-minute N --max-job-minutes N
  --query TEXT --context-tokens N --sandbox-image auto|IMAGE
  --discovery-repos N --discovery-pages N (bounded per refresh)
  --allow-downloads true|false --local-only true|false --allow-missing-temperature true|false
  Run automation-run from a cron job or agent; no OS task is installed.
  --model ID --force may resume that exact interrupted immutable artifact during failure backoff.

Use Node.js 22.13+ for enhanced SQLite. Original 'badgr benchmark' stays unchanged.`;
const automationOptions={'enabled':'enabled','interval-hours':'intervalHours','mode':'mode','retention':'retention','owned-cache-policy':'ownedCachePolicy','fit-policy':'fitPolicy','runtime':'runtime','binary':'binary','model-root':'modelRoots','min-model-gib':'minModelGiB','max-model-gib':'maxModelGiB','max-memory-gib':'maxMemoryGiB','cuda-load-margin-mib':'cudaLoadMarginMiB','ssd-mode':'ssdMode','max-ssd-gib':'maxSsdGiB','ssd-cache-path':'ssdCachePath','max-download-gib':'maxDownloadGiB','max-candidates':'maxCandidates','max-run-minutes':'maxRunMinutes','query':'query','context-tokens':'contextTokens','max-context-tokens':'maxContextTokens','sandbox-image':'sandboxImage','allow-downloads':'allowDownloads','local-only':'localOnly','allow-missing-temperature':'allowMissingTemperature','discovery-repos':'discoveryRepos','discovery-pages':'discoveryPages','benchmark-mode':'benchmarkMode','research-mode':'researchMode','research-knobs':'researchKnobs','max-research-configs':'maxResearchConfigs','promotion-mode':'promotionMode','promotion-protocol':'promotionProtocol','practical-followup':'practicalFollowup','practical-followup-cases':'practicalFollowupCases','promotion-cases':'promotionCases','promotion-min-strict':'promotionMinStrict','promotion-min-correct-per-minute':'promotionMinCorrectPerMinute','max-job-minutes':'maxJobMinutes','ai-research':'aiResearch','ai-model':'aiModel','ai-daily-call-limit':'aiDailyCallLimit','ai-judge':'aiJudge','ai-judge-model':'aiJudgeModel','ai-judge-cases':'aiJudgeCases','policy-mode':'policyMode','policy-model':'policyModel','policy-daily-call-limit':'policyDailyCallLimit','max-pending-downloads':'maxPendingDownloads','stabilization-seconds':'stabilizationSeconds','stabilization-wait-seconds':'stabilizationWaitSeconds','delete-terminal-failures':'deleteTerminalFailures','staged-study':'stagedStudy','staged-study-hours':'stagedStudyHours','staged-study-minutes':'stagedStudyMinutes','domain-study':'domainStudy','domain-study-policy':'domainStudyPolicy','domain-cases':'domainCases','domain-minutes':'domainMinutes','domain-tier':'domainTier','domain-resume':'domainResume','domain-backfill':'domainBackfill','domain-backfill-reacquire':'domainBackfillReacquire','professional-cases':'professionalCases','python-coding-auto':'pythonCodingAuto','python-coding-cutoff-at':'pythonCodingCutoffAt'};
const opts={home:{type:'string'},config:{type:'string'},file:{type:'string'},kind:{type:'string'},format:{type:'string'},port:{type:'string'},'dry-run':{type:'boolean'},help:{type:'boolean',short:'h'},force:{type:'boolean'},model:{type:'string'},...Object.fromEntries(Object.keys(automationOptions).filter(k=>k!=='model-root').map(k=>[k,{type:'string'}])),'model-root':{type:'string',multiple:true},'inventory-only':{type:'boolean'},'site-packages':{type:'string',multiple:true},engine:{type:'string'},sha256:{type:'string'},endpoint:{type:'string'},refresh:{type:'boolean'},archive:{type:'boolean'},'interval-minutes':{type:'string'},backend:{type:'string'},'cutoff-at':{type:'string'},authorize:{type:'boolean'},execute:{type:'boolean'},'baseline-build':{type:'string'},'candidate-build':{type:'string'}};
function configFile(f,maxBytes=4*1024*1024){
 if(!f)return {};
 const stat=fs.statSync(f);if(!stat.isFile()||stat.size>maxBytes)throw new Error('JSON file exceeds size limit');
 const value=JSON.parse(fs.readFileSync(f,'utf8'));if(!value||Array.isArray(value)||typeof value!=='object')throw new Error('Configuration must be an object');
 return value;
}
function safePayload(value){
 const secret=/^(api[_ -]?key|authorization|password|secret|access[_ -]?token|authHeaders)$/i;
 const scrub=s=>s.replace(/\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{10,}|gh[pousr]_[A-Za-z0-9_]{10,}|gho_[A-Za-z0-9_]{10,}|Bearer\s+[^\s"']+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/gi,'[REDACTED]');
 if(typeof value==='string')return scrub(value);
 if(Array.isArray(value))return value.map(safePayload);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([k])=>!secret.test(k)).map(([k,v])=>[k,safePayload(v)]));
 return value;
}
const configCommands=new Set(['discover','download-model','estimate','simulate','probe','perf','native-bench','native-mlx','mlx-owned-study','tune','agent','code-auditor','engineering-numerical','code-review-workflow','plan','scheduled-run','general-export','javascript-coding','sync-serve','sync-push','framework-probe','calibrate']);
const lockedCommands=new Set(['discover','perf','native-bench','native-mlx','tune','agent','plan','import']);
export async function enhancedCli(args,{say=console.log,err=console.error}={}){
 const command=args[0];
 if(!command||command==='help'||command==='--help'||command==='-h'){say(HELP);return 0;}
 let store,release,dashboard,coordinator,abort=new AbortController();
 const stop=()=>abort.abort();
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
 try{
  const {values:o}=parseArgs({args:args.slice(1),options:opts,allowPositionals:false,strict:true});
  const dir=o.home??defaultEnhancedHome();
  if(o.help){say(HELP);return 0;}
  if(configCommands.has(command)&&!o.config)throw new Error('--config FILE required');
  const researchCommands={
   'engine-research-review':['home'],'engine-research-status':['home'],
   'engine-research-authorize':['home','backend','sha256','cutoff-at','authorize'],
   'engine-research-run':['home','execute','dry-run'],'engine-research-revoke':['home','authorize']
  };
  if(researchCommands[command]){
   if(!Object.keys(o).every(k=>researchCommands[command].includes(k)))throw Error('Unexpected engine research option: exact local policy only, no config or caller selection');
   const m=await import('./engine-research-admission.js'),print=x=>say(JSON.stringify(x,null,2));
   if(command==='engine-research-status'){print(await m.ownedEngineResearchStatus({home:dir}));return 0;}
   if(command==='engine-research-review'||command==='engine-research-run'&&o['dry-run']===true&&o.execute!==true){
    const r=await m.previewOwnedEngineResearch({home:dir,signal:abort.signal});print({status:r.status,reason:r.reason??null,candidate:r.candidate??null,identity:r.identity??null,fit:r.fit??null,workflowBridgeState:r.workflowBridgeState??null,launchAuthorized:false,previewOnly:true});return r.status==='exact-owned-review'?0:2;
   }
   if(command==='engine-research-authorize'){
    if(o.authorize!==true||typeof o['cutoff-at']!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(o['cutoff-at']))throw Error('Explicit --authorize and UTC --cutoff-at required');
    print(await m.authorizeOwnedEngineResearch({home:dir,backend:o.backend,expectedSha256:o.sha256,cutoffAt:Date.parse(o['cutoff-at']),confirm:true,signal:abort.signal}));return 0;
   }
   if(command==='engine-research-revoke'){print(await m.revokeOwnedEngineResearch({home:dir,confirm:o.authorize===true}));return 0;}
   if(o.execute!==true||o['dry-run']===true)throw Error('Exact --execute required; no default live engine research');
   const r=await m.runOwnedEngineResearch({home:dir,signal:abort.signal});print(r);return r.status==='settled'&&r.settlementState==='guarded-inference-observed'?0:2;
  }
  if(command==='engine-archive'&&(o['baseline-build']!==undefined||o['candidate-build']!==undefined)){
   if(!Object.keys(o).every(k=>['home','baseline-build','candidate-build'].includes(k)))throw Error('Unexpected engine version review option');
   const {reviewEngineVersion,validateEngineVersionPair}=await import('./engine-version-review.js');
   const baselineBuild=o['baseline-build'],candidateBuild=o['candidate-build'];validateEngineVersionPair(baselineBuild,candidateBuild);
   // Existing private archive entry point, not a new independently attested
   // read-only snapshot. No new records or execution authority are created.
   if(!fs.existsSync(dir)||!fs.existsSync(path.join(dir,'records.sqlite')))throw Error('Existing private engine archive required; nothing opened');
   store=await openStore(dir);const result=reviewEngineVersion({store,baselineBuild,candidateBuild});say(JSON.stringify(result,null,2));return ['archive-evidence-unverified','archive-bound-exceeded'].includes(result.status)?2:0;
  }
  const c=configFile(o.config),print=x=>say(JSON.stringify(x,null,2));
  if(command==='code-review-workflow'){
   if(!Object.keys(o).every(k=>['home','config','dry-run','execute'].includes(k))||!!o['dry-run']===!!o.execute)throw Error('Select exactly one --dry-run or --execute');
   const {codeReviewWorkflowPreview,runCodeReviewWorkflow}=await import('./code-review-workflow.js');
   const preview=codeReviewWorkflowPreview(c);
   if(o['dry-run']){print(preview);return 0;}
   release=acquireLock(dir);let releaseSchedule;
   try{
    releaseSchedule=acquireLock(path.join(dir,'schedule'));store=await openStore(dir);
    const {stableHash}=await import('./store.js');
    const result=await runCodeReviewWorkflow({config:c,signal:abort.signal,append:payload=>{
     const record=envelope('plan',payload);if(!store.add(record)||stableHash(store.get(record.id))!==stableHash(record))throw Error('Private ledger write/readback failed');
    }});
    print(result);return abort.signal.aborted?130:result.complete?0:2;
   }finally{releaseSchedule?.();}
  }
  if(command==='engineering-numerical'){
   if(!Object.keys(o).every(k=>['home','config','dry-run','execute'].includes(k))||!!o['dry-run']===!!o.execute)throw Error('Select exactly one --dry-run or --execute');
   if(!c||!Object.keys(c).every(k=>['model','baseUrl','apiKey'].includes(k)))throw Error('Exact local engineering model and endpoint config required');
   const {engineeringPreview,createEngineeringAdapter,runEngineeringNumerical}=await import('./engineering-numerical.js');
   const adapter=createEngineeringAdapter(c),preview=engineeringPreview();if(o['dry-run']){print(preview);return 0;}
   release=acquireLock(dir);store=await openStore(dir);const runId=randomUUID(),{stableHash}=await import('./store.js');
   const append=payload=>{const record=envelope('plan',safePayload(payload));if(!store.add(record)||stableHash(store.get(record.id))!==stableHash(record))throw Error('Private engineering archive write/readback failed');return record;};
   const result=await runEngineeringNumerical({adapter,signal:abort.signal,onResult:trial=>append({kind:'engineering-numerical-trial-v1',runId,protocolSha256:preview.protocolSha256,trial})});
   const {results,...summary}=result;print(append({kind:'engineering-numerical-run-v1',runId,...summary}));return abort.signal.aborted?130:summary.coverage.complete?0:2;
  }
  if(command==='code-auditor'){
   if(!Object.keys(o).every(k=>['home','config','dry-run','execute'].includes(k))||!!o['dry-run']===!!o.execute)throw Error('Select exactly one --dry-run or --execute');
   if(!c||!Object.keys(c).every(k=>['model','baseUrl','apiKey'].includes(k))||typeof c.model!=='string'||!c.model.trim()||c.model.length>180||typeof c.baseUrl!=='string'||c.apiKey!==undefined&&typeof c.apiKey!=='string')throw Error('Code Auditor config requires exact local model and baseUrl; optional apiKey only');
   const {AUDITOR_PROTOCOL,AUDITOR_DIGEST,auditFixtureIntegrity,runCodeAuditor,createCodeAuditorAdapter}=await import('./code-auditor.js');
   const adapter=createCodeAuditorAdapter({model:c.model,baseUrl:c.baseUrl,apiKey:c.apiKey});
   if(o['dry-run']){const fixtures=await auditFixtureIntegrity();print({protocol:AUDITOR_PROTOCOL,protocolSha256:AUDITOR_DIGEST,cases:fixtures.length,verifiedSyntheticFixtures:true,launch:false,rankEligible:false});return 0;}
   release=acquireLock(dir);store=await openStore(dir);
   const runId=randomUUID();
   const result=await runCodeAuditor({adapter,signal:abort.signal,onResult:trial=>store.add(envelope('plan',safePayload({kind:'code-auditor-trial-v1',runId,protocolSha256:AUDITOR_DIGEST,trial})))});
   const {results,...summary}=result;
   const record=envelope('plan',safePayload({kind:'code-auditor-run-v1',runId,...summary}));
   store.add(record);print(record);return abort.signal.aborted?130:summary.coverage.complete?0:2;
  }
  if(lockedCommands.has(command)||(['scheduled-run','download-model'].includes(command)&&!o['dry-run']))release=acquireLock(dir);
  if(command==='javascript-coding'){
   if(!Object.keys(o).every(k=>['home','config','dry-run','execute'].includes(k))||!!o['dry-run']===!!o.execute)throw Error('Select exactly one --dry-run or --execute');
   if(!c||!Object.keys(c).every(k=>['model','baseUrl','apiKey','sandboxImageId','nodePath','nodeSha256','nodeVersion'].includes(k)))throw Error('Exact JS benchmark configuration required');
   const {javascriptCodingPreview,runJavascriptCoding}=await import('./javascript-coding.js');
   const preview=javascriptCodingPreview(c);
   if(o['dry-run']){print(preview);return 0;}
   release=acquireLock(dir);store=await openStore(dir);const runId=randomUUID();
   const result=await runJavascriptCoding({config:c,signal:abort.signal,onResult:trial=>store.add(envelope('plan',safePayload({kind:'javascript-coding-trial-v1',runId,protocolSha256:preview.protocolSha256,trial})))});
   const {trials,...summary}=result;
   const record=envelope('plan',safePayload({kind:'javascript-coding-run-v1',runId,...summary}));store.add(record);print(record);
   return abort.signal.aborted?130:summary.coverage.complete?0:2;
  }
  if(command==='engine-discovery-status'||command==='engine-discover'){
   const {engineDiscoveryStatus,runEngineDiscoveryCycle}=await import('./engine-discovery-cycle.js');
   if(command==='engine-discovery-status'){print(await engineDiscoveryStatus({home:dir}));return 0;}
   const options=o['interval-minutes']!==undefined?{intervalMinutes:Number(o['interval-minutes'])}:{};
   print(await runEngineDiscoveryCycle({home:dir,enabled:o.refresh===true,dryRun:o['dry-run']===true,options,signal:abort.signal}));return 0;
  }
  if(command==='engine-archive'){
   const {listEngineArchive,listEngineStatuses,listEngineCapabilities}=await import('./engine-observation-archive.js');store=await openStore(dir);
   print({schemaVersion:1,local:listEngineArchive({store}),external:listEngineArchive({store,external:true}),statuses:listEngineStatuses({store}),capabilities:listEngineCapabilities({store})});return 0;
  }
  if(command==='engine-platform'){
   const {enginePlatformInventory}=await import('./engine-platform.js');
   const {ENGINE_CATALOG_SEED}=await import('./engine-catalog-seed.js');
   print(await enginePlatformInventory({catalog:ENGINE_CATALOG_SEED,sitePackages:o['site-packages']??[]}));return 0;
  }
  if(command==='engine-probe'){
   const {probeEngineAdapter,createAttachedEngineAdapter}=await import('./engine-platform.js');
   const {ENGINE_CATALOG_SEED}=await import('./engine-catalog-seed.js');
   if(!o.engine||!!o.endpoint===!!o.binary)throw Error('Select one engine and either an explicit pinned binary or loopback endpoint');
   let row;
   if(o.endpoint){if(o.sha256)throw Error('Endpoint probes cannot claim a binary SHA');const adapter=createAttachedEngineAdapter(o.engine,{baseURL:o.endpoint,catalog:ENGINE_CATALOG_SEED});row=await adapter.probe({signal:abort.signal});}
   else row=await probeEngineAdapter(o.engine,{binary:o.binary,expectedSha256:o.sha256,signal:abort.signal,catalog:ENGINE_CATALOG_SEED});
   if(o.archive&&!abort.signal.aborted){
    const {archiveEngineCapability}=await import('./engine-observation-archive.js');
    if(!abort.signal.aborted){
     release=acquireLock(dir);store=await openStore(dir);
     if(!abort.signal.aborted){const archiveId=archiveEngineCapability({store,record:row});print({...row,archiveId});return row.availability==='probe-verified'?0:2;}
    }
   }
   print(row);
   return abort.signal.aborted?130:row.availability==='probe-verified'?0:2;
  }
  if(command==='mlx-owned-study'){
   if(!Object.keys(o).every(k=>['home','config','dry-run','execute'].includes(k))||!o.home||!!o['dry-run']===!!o.execute)throw Error('Exact existing external automation home and one --dry-run or --execute required');
   const {previewOwnedMlxStudy,runOwnedMlxStudy}=await import('./mlx-owned-study.js');
   const result=o['dry-run']?previewOwnedMlxStudy(c,{home:dir}):await runOwnedMlxStudy({config:c,home:dir,signal:abort.signal});
   print(result);return abort.signal.aborted?130:o['dry-run']?0:result.status==='guarded-inference-observed'&&result.archiveStatus==='written'?0:2;
  }
  if(command==='engine-managed-plan'){
   if(!o.config||!o['dry-run'])throw Error('Managed engine planner requires config and --dry-run; no new live CLI dispatch');
   const {benchmarkManagedEngine}=await import('./engine-platform.js');print(await benchmarkManagedEngine(c,{home:dir,dryRun:true,signal:abort.signal}));return 0;
  }
  if(command==='context-capacity-plan'){
   if(!o.config||!o['dry-run']||Object.keys(o).some(k=>!['config','dry-run'].includes(k)))throw Error('Context planner requires --config FILE --dry-run only');
   const {planAdaptiveContext}=await import('./adaptive-context.js');print(planAdaptiveContext(c));return 0;
  }
  if(command==='engine-research-plan'){
   if(!o['dry-run']||!o.config)throw Error('Engine research preview requires --config FILE --dry-run; this command never launches a model');
   const {planEngineResearch}=await import('./multi-engine-research.js');print(planEngineResearch(c));return 0;
  }
  if(command==='engines'){
   const {engineRegistry,installedEngineCapabilities}=await import('./engine-profile.js');
   const {inspectExecutable}=await import('./runtime.js');
   const {inventoryEngineInstallations,engineResearchMatrix}=await import('./engine-inventory.js');
   const inventory=await inventoryEngineInstallations({sitePackages:o['site-packages']??[]});
   const registry=engineRegistry(),binary=o.binary??'llama-server';let installed=null,error=null;
   if(!o['inventory-only'])try{const {detectHardware}=await import('./hardware.js');const hardware=await detectHardware({llamaBinary:binary});installed=installedEngineCapabilities({id:'llama.cpp',...registry.registered['llama.cpp'],version:hardware.runtimes?.['llama.cpp']?.version??null},await inspectExecutable(binary));}catch(e){error=e.message;}
   print({registry,installed,probeError:error,inventory,researchMatrix:engineResearchMatrix(installed),notice:'Only compatible owned llama-server variants are supported by guarded automation; other adapters are not assumed safe.'});return 0;
  }
  if(command==='recover-lock'){print({removed:recoverLock(dir)});return 0;}
  if(command==='schedule'){if(!o['dry-run'])throw new Error('Schedule instructions require --dry-run. The CLI does not install permanent schedules.');print(scheduleGuide(c));return 0;}
  if(command==='dashboard'){
   dashboard=await createDashboard({dir,port:o.port===undefined?8765:Number(o.port)});
   say('ModelScout: '+dashboard.url);
   await new Promise(resolve=>{abort.signal.addEventListener('abort',resolve,{once:true});if(abort.signal.aborted)resolve();});
   return 0;
  }
  store=await openStore(dir);
  const envSecret=name=>{if(typeof name!=='string'||!/^BADGR_[A-Z0-9_]+$/.test(name))throw new Error('Specify a BADGR_... secret environment variable');const v=process.env[name];if(!v)throw new Error('Missing configured worker secret environment variable');return v;};
  const persist=(kind,data,meta={})=>{const record=envelope(kind,safePayload({...data,...meta}));store.add(record);print(record);return record;};
  const profile=async()=>{const {detectHardware}=await import('./hardware.js');return detectHardware({diskPath:dir});};
  switch(command){
  case 'owner-weight-release':{
   if(!o.config||Object.keys(c).some(k=>!['sha','expected','authorizationReceipt','confirmDigest'].includes(k)))throw Error('Exact one-copy owner weight release manifest required');
   const {reviewOwnerWeightRelease}=await import('./owner-weight-release.js');
   print(await reviewOwnerWeightRelease({home:dir,store,sha:c.sha,expected:c.expected,authorizationReceipt:c.authorizationReceipt??null,confirmDigest:o['dry-run']?null:c.confirmDigest??null,signal:abort.signal}));break;
  }
  case 'failed-cohort-retire':{
   if(!o.config||Object.keys(c).some(k=>!['sha','authorizationReceipt','confirmDigest'].includes(k)))throw Error('Exact one-artifact failed-cohort retirement review configuration required');
   const {reviewFailedCohortRetirement}=await import('./failed-cohort-retirement.js');
   print(await reviewFailedCohortRetirement({home:dir,store,sha:c.sha,authorizationReceipt:c.authorizationReceipt??null,confirmDigest:o['dry-run']?null:c.confirmDigest??null,signal:abort.signal}));break;
  }
  case 'domain-retire-quarantine':{
   if(!o.config||Object.keys(c).some(k=>!['planId','quarantineId','authorizationReceipt','confirmDigest'].includes(k)))throw Error('Exact one-artifact retirement review configuration required');
   const {reviewDomainRetirement}=await import('./domain-retire-quarantine.js');
   print(await reviewDomainRetirement({home:dir,store,planId:c.planId,quarantineId:c.quarantineId,authorizationReceipt:c.authorizationReceipt??null,confirmDigest:o['dry-run']?null:c.confirmDigest??null,signal:abort.signal}));break;
  }
  case 'domain-quarantine':{
   if(!o.config||Object.keys(c).some(k=>!['planId','lifecycleId','cycleId','confirmDigest'].includes(k)))throw Error('Exact quarantine review configuration required');
   const {reviewDomainQuarantine}=await import('./domain-quarantine.js');
   print(await reviewDomainQuarantine({home:dir,store,planId:c.planId,lifecycleId:c.lifecycleId,cycleId:c.cycleId,confirmDigest:o['dry-run']?null:c.confirmDigest??null,signal:abort.signal}));break;
  }
  case 'tui':case 'automation-menu':{const {runAutomationTerminalUI}=await import('./terminal-ui.js');return await runAutomationTerminalUI({home:dir,store,signal:abort.signal});}
  case 'automation-config':{
    const {readAutomationSettings,configureAutomation}=await import('./automation.js');
    const updates={};
    for(const [flag,key] of Object.entries(automationOptions)){if(o[flag]===undefined)continue;
      const raw=o[flag];
      if(['enabled','allowDownloads','localOnly','allowMissingTemperature','aiResearch','aiJudge','deleteTerminalFailures','stagedStudy','domainStudy','domainResume','domainBackfill','domainBackfillReacquire','practicalFollowup','pythonCodingAuto'].includes(key)){if(!['true','false'].includes(raw))throw Error('--'+flag+' requires true or false');updates[key]=raw==='true';}
      else if(['intervalHours','minModelGiB','maxModelGiB','maxMemoryGiB','cudaLoadMarginMiB','maxSsdGiB','maxDownloadGiB','maxCandidates','maxRunMinutes','contextTokens','maxContextTokens','discoveryRepos','discoveryPages','maxResearchConfigs','promotionCases','promotionMinStrict','promotionMinCorrectPerMinute','maxJobMinutes','aiDailyCallLimit','aiJudgeCases','policyDailyCallLimit','maxPendingDownloads','stabilizationSeconds','stabilizationWaitSeconds','stagedStudyHours','stagedStudyMinutes','domainCases','domainMinutes','professionalCases','practicalFollowupCases','pythonCodingCutoffAt'].includes(key)){if(!raw.trim())throw Error('Invalid --'+flag);updates[key]=Number(raw);}
      else updates[key]=raw;
    }
    print(Object.keys(updates).length?configureAutomation({home:dir,updates}):readAutomationSettings(dir));break;
  }
  case 'automation-status':case 'automation-summary':{
    const {getAutomationStatus}=await import('./automation.js');print(getAutomationStatus({home:dir,store}));break;
  }
  case 'automation-discover':case 'automation-preview':{
    const {previewAutomation}=await import('./automation.js');print(await previewAutomation({home:dir,store,refresh:command==='automation-discover',signal:abort.signal}));break;
  }
  case 'automation-watch':{
    const {watchAutomation}=await import('./automation.js');await watchAutomation({home:dir,store,signal:abort.signal,onCycle:print});break;
  }
  case 'automation-run':{
    const {runAutomation}=await import('./automation.js');const result=await runAutomation({home:dir,store,force:o.force===true,modelId:o.model,dryRun:o['dry-run']===true,signal:abort.signal});print(result);
    if(result.status==='partial-or-blocked')return abort.signal.aborted?130:1;break;
  }
  case 'hardware':{
    if(o.config){const manual={...c,source:'manual',profileVersion:1};if(!manual.memory||!Number.isFinite(manual.memory.totalBytes)||manual.memory.totalBytes<1)throw new Error('Manual hardware must include memory.totalBytes');persist('hardware',manual);}
    else persist('hardware',await profile());break;
  }
  case 'discover':{
    const {discoverModels}=await import('./discovery.js');
    const result=await discoverModels({...c,huggingFace:c.huggingFace===true});persist('catalog',result);break;
  }
  case 'download-model':{
    const {downloadHfGguf}=await import('./hf-download.js');
    const {withManagedDownloadVeto}=await import('./dual-rating-retention.js');
    const r=await withManagedDownloadVeto({home:dir,store,destinationRoot:c.destinationRoot,artifactSha:typeof c.sha256==='string'?c.sha256.toLowerCase():c.sha256,dryRun:o['dry-run']===true,run:gate=>downloadHfGguf({...c,dryRun:o['dry-run']===true,signal:abort.signal,assertManagedMutation:gate})});
    if(o['dry-run'])print(r);else persist('plan',{kind:'verified-download',...r});break;
  }
  case 'estimate':{
    const {estimateCompatibility,estimateContextLadder}=await import('./compatibility.js');
    if(!c.model)throw new Error('Expected model metadata in config');
    const hardware=c.hardware??await profile();
    const estimate=c.ladder===true?estimateContextLadder(c.model,hardware,c.options??{}):estimateCompatibility(c.model,hardware,c.options??{});
    persist('compatibility',{model:c.model,hardware,estimate,source:'estimated'});break;
  }
  case 'simulate':{
    const {simulateCatalog}=await import('./simulator.js');
    const catalog=c.catalogId?store.list({kind:'catalog',limit:1000}).find(r=>r.id===c.catalogId):null;
    const variants=c.variants??catalog?.payload?.variants;
    persist('compatibility',simulateCatalog({...c,variants}));break;
  }
  case 'probe':{
    const {createBackend}=await import('./runtime.js');const backend=createBackend(c.backend??c);
    print(safePayload(await backend.probe()));break;
  }
  case 'perf':{
    const {createBackend}=await import('./runtime.js');const {benchmarkBackend}=await import('./tune.js');
    if(!c.backend?.model)throw new Error('Config needs backend.model');
    const backend=createBackend(c.backend);const hardware=await profile(),runId=randomUUID();
    const result=await benchmarkBackend(backend,{...c.benchmark,signal:abort.signal,
      onTrial:row=>store.add(envelope('performance',safePayload({kind:'trial',runId,model:c.backend.model,servedModel:backend.model,backend:backend.kind,hardware,artifactId:c.artifactId??null,config:c.benchmark?.config??{},trial:row})))});
    persist('performance',result,{kind:'run',runId,hardware,model:c.backend.model,servedModel:result.model,runtimeKind:result.kind,artifactId:c.artifactId??null});
    if(result.loadFailure||result.cleanupFailure||result.summary?.infrastructureFailures) return 1;break;
  }
  case 'native-bench':{
    const {runLlamaBench}=await import('./llama-bench.js');const r=await runLlamaBench({...c,signal:abort.signal});persist('performance',r,{kind:'native-bench',runtimeKind:r.kind,model:c.model??'local artifact',artifactId:c.artifactId??null,hardware:await profile()});break;
  }
  case 'native-mlx':{
    const {runMlxNative}=await import('./mlx-native.js');const r=await runMlxNative({...c,signal:abort.signal});persist('performance',r,{kind:'native-mlx',runtimeKind:r.kind,model:c.model??'local artifact',artifactId:c.artifactId??null,hardware:await profile()});break;
  }
  case 'tune':{
    const {tuneBackend}=await import('./tune.js');const r=await tuneBackend({...c,signal:abort.signal});
    persist('tuning',r,{hardware:await profile(),model:c.backendOptions?.model??null,runtimeKind:c.backendOptions?.kind??null});break;
  }
  case 'agent':{
    const {createOpenAIAdapter,PodmanSandbox,runSuite}=await import('./agent.js');
    if(!c.model)throw new Error('Config needs model');
    const adapter=createOpenAIAdapter({baseUrl:c.baseUrl,model:c.model,apiKey:c.apiKey,extensions:c.extensions,allowRemote:false});
    const sandbox=c.image?new PodmanSandbox({image:c.image,rootDir:c.rootDir}):null;
    const hardware=await profile(),runId=randomUUID();
    const {createFramework}=await import('./frameworks.js');const framework=c.framework?await createFramework(c.framework,{depsDir:c.depsDir,image:c.frameworkImage}):undefined;
    const r=await runSuite({level:c.level??'quick',adapter,sandbox,framework,signal:abort.signal,budget:c.budget,
      onResult:row=>store.add(envelope('agent',safePayload({kind:'trial',runId,model:c.model,artifactId:c.artifactId??null,hardware,trial:row})))});
    const {results,...summaryRecord}=r;
    persist('agent',summaryRecord,{kind:'run',runId,model:c.model,artifactId:c.artifactId??null,hardware});
    if(r.summary?.disabled||r.summary?.infrastructureFailures)return 1;break;
  }
  case 'plan':{
    if(!o['dry-run'])throw new Error('Only dry-run planning is supported; automatic downloads and recurring jobs are not enabled');
    const {discoverModels}=await import('./discovery.js');const {estimateCompatibility}=await import('./compatibility.js');
    const catalog=await discoverModels({...c.discovery,huggingFace:c.discovery?.huggingFace===true});
    const hardware=c.hardware??await profile();
    // Only immutable artifact IDs are used for deduplication (model names alone are not sufficient).
    const known=store.list({kind:'performance',limit:10000}).flatMap(r=>r.payload.kind==='run'&&r.payload.artifactId&&!r.payload.loadFailure&&!r.payload.cleanupFailure&&r.payload.summary?.completed>0&&!r.payload.summary?.infrastructureFailures?[{id:r.payload.artifactId}]:[]);
    persist('plan',planCandidates({variants:catalog.variants,hardware,estimate:estimateCompatibility,limits:c.limits,known}));break;
  }
  case 'recommend':{
    const {recommendRuns}=await import('./recommendation.js');
    print(recommendRuns([...store.list({kind:'agent',limit:10000}),...store.list({kind:'plan',payloadKind:'scheduled-result',limit:10000})],c));break;
  }
  case 'calibrate':{
    const {compareMeasuredFootprint,buildOverheadCalibration,predictCalibratedFootprint}=await import('./compatibility.js');
    if(Array.isArray(c.samples)&&c.scope){const calibration=buildOverheadCalibration(c.scope,c.samples);const prediction=c.estimate?predictCalibratedFootprint(c.estimate,calibration,c.scope,{diagnosticExtrapolation:c.diagnosticExtrapolation===true}):null;persist('compatibility',{source:'calibration-diagnostic',calibration,prediction});}
    else if(c.estimate&&c.observation)persist('compatibility',{source:'calibration-diagnostic',comparison:compareMeasuredFootprint(c.estimate,c.observation)});
    else throw new Error('Expected estimate and observation, or scoped samples');
    break;
  }
  case 'framework-probe':{
    const {probeFramework}=await import('./frameworks.js');const r=await probeFramework(c.framework??'reference',{depsDir:c.depsDir,image:c.frameworkImage});print(r);if(!r.available)return 1;break;
  }
  case 'scheduled-run':{
    const {runScheduledWorkflow}=await import('./scheduled-workflow.js');
    const r=await runScheduledWorkflow({config:c,home:dir,store,signal:abort.signal,dryRun:o['dry-run']===true});print(r);
    if(r.guardStops?.length||r.results?.some(row=>row.status!=='completed')||r.stopped)return abort.signal.aborted?130:1;break;
  }
  case 'general-export':{
    if(!c||Object.keys(c).length!==1||!(/^[a-f0-9]{64}$/).test(c.cohortId??''))throw Error('General export requires only exact cohortId');
    const {loadGeneralCohort,generalPublicObservation}=await import('./general-archive.js');
    print(generalPublicObservation({store,cohort:loadGeneralCohort({store,cohortId:c.cohortId})}));break;
  }
  case 'sync-serve':{
    const {createResultCoordinator}=await import('./worker-sync.js');
    if(!c.workers||typeof c.workers!=='object')throw new Error('Config requires workers object mapping worker IDs to secretEnv');
    const workers=Object.fromEntries(Object.entries(c.workers).map(([id,v])=>[id,{secret:envSecret(v.secretEnv),allowRaw:v.allowRaw===true}]));
    const tls=c.tls?{key:fs.readFileSync(c.tls.keyFile),cert:fs.readFileSync(c.tls.certFile)}:undefined;
    coordinator=await createResultCoordinator({store,workers,host:c.host??'127.0.0.1',port:c.port??8766,tls,allowPrivateBind:c.allowPrivateBind===true});
    say('Private result coordinator: '+coordinator.url);
    await new Promise(resolve=>{abort.signal.addEventListener('abort',resolve,{once:true});if(abort.signal.aborted)resolve();});break;
  }
  case 'sync-push':{
    const {syncResults}=await import('./worker-sync.js');
    const r=await syncResults({url:c.url,workerId:c.workerId,secret:envSecret(c.secretEnv),records:store.list({kind:o.kind??null,limit:10000}),includeRaw:c.includeRaw===true,allowPrivateRemote:c.allowPrivateRemote===true,batchSize:c.batchSize,timeoutMs:c.timeoutMs,signal:abort.signal});
    print(r);break;
  }
  case 'history':print({schema:1,records:store.list({kind:o.kind??null,limit:10000})});break;
  case 'export':{
    if(!o.file)throw new Error('--file FILE required');
    const records=store.list({kind:o.kind??null,limit:10000}),format=o.format??'json';
    const fn={json:r=>JSON.stringify({schema:1,records:r},null,2),csv:csvRecords,html:htmlReport,md:markdownReport,svg:svgReport}[format];
    if(!fn)throw new Error('Unsupported export format');
    fs.writeFileSync(o.file,fn(records),{flag:'wx',mode:0o600});print({exported:records.length,format});break;
  }
  case 'import':{
    if(!o.file)throw new Error('--file FILE required');
    const data=configFile(o.file,512*1024*1024);
    if(data.schema!==1)throw new Error('Export schema mismatch');
    print({imported:store.ingest(data.records)});break;
  }
  default:throw new Error('Unknown enhanced command: '+command);
  }
  return abort.signal.aborted?130:0;
 }catch(e){err(safePayload(e.message));return abort.signal.aborted?130:1;}
 finally{await dashboard?.close();await coordinator?.close();store?.close();release?.();process.off('SIGINT',stop);process.off('SIGTERM',stop);}
}
