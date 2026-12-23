import {test} from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseFailure,summarizeFailurePatterns,diagnosticExplorationHint} from '../../src/enhanced/failure-patterns.js';
const diagnose=(content,expected,other={})=>diagnoseFailure({mission:{expected:{final:expected}},result:{content,status:'model_failure',strictSuccess:false,checks:{final:false},finishReason:'stop',stats:{},...other}});
test('genuinely wrong content is not a formatting problem; exact delimiters and JSON wrapper can be identified',()=>{
 assert.deepEqual(diagnose('90',{kind:'exact',value:'81'}).tags,['incorrect-final-output']);
 const separator=diagnose('red green blue',{kind:'exact',value:'red|green|blue'});assert.equal(separator.observed.formatting,'missing-exact-delimiter');
 const fenced='\x60\x60\x60json\n{"a":1}\n\x60\x60\x60';
 assert.equal(diagnose(fenced,{kind:'json',value:{a:1}}).observed.formatting,'json-markdown-wrapper');
 assert.ok(diagnose(fenced,{kind:'json',value:{a:2}}).tags.includes('incorrect-final-output'));
 assert.ok(diagnose('ordinary prose',{kind:'exact',value:'other'}).tags.includes('incorrect-final-output'));
});
test('Unicode and short-period degeneration is identified only as observed repetition, actual finish reason and tool evidence preserved',()=>{
 const d=diagnose('行'.repeat(130),{kind:'exact',value:'answer'},{finishReason:'length',checks:{final:false,requiredTools:false}});
 assert.ok(d.tags.includes('repetitive-output'));assert.ok(d.tags.includes('required-tool-not-invoked'));assert.ok(d.tags.includes('length-finish'));assert.equal(d.observed.repetition.periodCodePoints,1);
 assert.ok(diagnose('abc'.repeat(100),{kind:'exact',value:'answer'}).tags.includes('repetitive-output'));
 assert.ok(!diagnose('useful documentation with diverse words and ordinary punctuation',{kind:'exact',value:'answer'}).tags.includes('repetitive-output'));
 const summary=summarizeFailurePatterns([{failureDiagnostic:d},{failureDiagnostic:d}]);
 assert.equal(summary.counts['repetitive-output'],2);
 assert.equal(diagnosticExplorationHint(summary),null);
 assert.equal(diagnosticExplorationHint(summary,{admittedAlternative:true}).cause,'unverified');
 assert.ok(!JSON.stringify(summary).includes('行'));
});
test('passing tests keep quality unchanged; no infrastructure failures misdiagnosed',()=>{
 assert.deepEqual(diagnose('行'.repeat(130),{kind:'exact',value:'answer'},{strictSuccess:true}).tags,[]);
 assert.deepEqual(diagnose('行'.repeat(130),{kind:'exact',value:'answer'},{status:'infrastructure_failure'}).tags,['not-scored']);
});
