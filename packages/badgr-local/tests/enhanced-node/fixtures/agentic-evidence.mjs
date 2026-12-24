// Synthetic test fixture only. Never an actual model score.
import {gradeAgenticRubric} from '../../../src/enhanced/agentic-rubric.js';
export function syntheticAgenticEvidence(c,earned){
 const snap={...(c.fixture??{})},trace=[],pythonGroups=[false,false,false],objectFields={};
 // For shell, one correct artifact precedes credit for shell invocation.
 const order=c.rubric[0].name==='run_shell'?[1,0,2,3]:[0,1,2,3];
 for(const i of order.slice(0,earned)){
  const d=c.rubric[i];
  if(d.kind==='action')trace.push({type:'tool',name:d.name,args:d.path?{path:d.path}:{command:'synthetic test only'},ok:true});
  if(d.kind==='recovery')trace.push({type:'tool',name:'simulated_api',args:{resource:d.resource},ok:false,result:{error:'503 synthetic temporary failure'}},{type:'tool',name:'simulated_api',args:{resource:d.resource},ok:true});
  if(d.kind==='bytes')snap[d.path]=d.value;
  if(d.kind==='json-field'){objectFields[d.path]??={};objectFields[d.path][d.key]=d.value;}
  if(d.kind==='python-group')pythonGroups[d.index]=true;
 }
 for(const [p,v] of Object.entries(objectFields))snap[p]=JSON.stringify(v);
 const agenticRubric=gradeAgenticRubric({mission:c,snap,statePaths:Object.keys(snap),trace,pythonGroups});
 if(agenticRubric.earned!==earned)throw Error('Synthetic rubric fixture count mismatch');
 return {trace,agenticRubric,checks:{requiredTools:earned>0,final:earned===4,...(c.expected.pythonGroups?{hiddenTests:pythonGroups.every(Boolean)}:{})}};
}
