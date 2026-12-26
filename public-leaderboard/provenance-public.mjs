// Public archive projection only. No file loaders, external claims, private stores or score values.
import {contributionObservation,closedBookObservation,engineObservation} from './provenance-report.mjs';
import {observationDateKey} from './dates.mjs';
export function publicProvenance({contributions,dates,generalObservations=[],pythonObservations=[],engineObservations=[]}){
 const dateMap=new Map(dates.tests.map(x=>[observationDateKey(x.contributionId,x.protocolSha256),x.recordedAt]));
 const records=[...contributions.flatMap(c=>c.results.map(r=>contributionObservation(c,r,{recordedAt:dateMap.get(observationDateKey(c.contributionId,r.protocolSha256))??null}))),...generalObservations.map(o=>closedBookObservation(o,false)),...pythonObservations.map(o=>closedBookObservation(o,true)),...engineObservations.map(engineObservation)];
 const observations=records.map(o=>({
  id:o.id,registry:o.registry,sourceCategory:o.sourceCategory,sourceUrl:o.sourceUrl,sourceUrlVerification:o.sourceUrlVerification,
  recordedAt:o.recordedAt,measurementDateEvidence:o.measurementDateEvidence,verification:o.verification,independentlyAttested:false,
  coverage:{requested:o.coverage.requested,measured:o.coverage.measured,complete:o.coverage.complete},
  metricSamples:Object.entries(o.metrics).map(([metric,m])=>({metric,samples:m.samples??null,available:typeof m.value==='number'&&Number.isFinite(m.value),statistic:m.statistic??null})),
  comparison:{scope:o.comparison.scope,rankEligible:o.comparison.rankEligible,reasons:o.comparison.reasons,protocolMarkedComparable:o.comparison.protocolMarkedComparable??null,missingRecordedRuntimeFields:o.comparison.missingRecordedRuntimeFields??[]},
  statisticalValidity:{scope:o.statisticalValidity.scope,caseLevelEvidence:o.statisticalValidity.caseLevelEvidence,poolingAllowed:false,reasons:o.statisticalValidity.reasons}
 }));
 return {schemaVersion:1,observations};
}
