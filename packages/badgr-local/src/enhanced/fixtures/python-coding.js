// SPDX-License-Identifier: Apache-2.0
// Original, deterministic fixtures. Expected outcomes stay in the judge; only
// each individual test's inputs enter its disposable verified sandbox.
const task=(slug,difficulty,prompt,groups)=>({id:'badgr.python-coding.closed-book.v1/'+slug,difficulty,prompt,groups:groups.map(([args,expected])=>({args,expected}))});
export const PYTHON_CASES=[
 task('tally','basic','solve(rows): Return an object mapping string keys to the sum of their signed integer values.',[[[[['a',2],['a',3],['b',1]]],{a:5,b:1}],[[[['x',-4],['x',4],['z',-2]]],{x:0,z:-2}],[[[]],{}]]),
 task('unique','basic','solve(items): Return a list retaining the first occurrence of each string, case-sensitive, in original order.',[[[['b','a','b']],['b','a']],[[['a','A','a','']],['a','A','']],[[[]],[]]]),
 task('clip','basic','solve(values, low, high): Clip each number inclusively to low and high, preserving order; return a list.',[[[[-3,0,9],0,5],[0,0,5]],[[[1.5,-1.25,4.5],-2,2],[1.5,-1.25,2]],[[[],0,0],[]]]),
 task('normalize','basic','solve(text): Split on whitespace, lowercase words, then join nonempty words using one hyphen.',[[['  Alpha\tBETA  '],'alpha-beta'],[['a\n\nb C'],'a-b-c'],[['   '],'']]),
 task('windows','intermediate','solve(values,k): Return sums of every contiguous window of positive integer length k, including overlapping windows. If k exceeds list length return [].',[[[[1,2,3,4],3],[6,9]],[[[-4,4,0,-2],2],[0,4,-2]],[[[1,2],3],[]]]),
 task('csv','intermediate','solve(text): Parse CSV text with headers sku,qty and sum signed integer quantities per SKU, including quoted commas; return an object.',[[['sku,qty\nA,2\nA,5\n'],{A:7}],[['sku,qty\n"x,y",-2\n"x,y",4\n'],{'x,y':2}],[['sku,qty\n'],{}]]),
 task('balance','intermediate','solve(text): Return true only when brackets (), [] and {} are correctly balanced and nested. Ignore non-bracket characters.',[[['x([]){}'],true],[['([)]'],false],[['abc'],true]]),
 task('ready','intermediate','solve(pairs,completed): Return sorted unique jobs whose prerequisites are all completed; an empty prerequisite means none. Exclude already completed jobs.',[[[[['B','A'],['C','']],[]],['C']],[[[['D','A'],['D','B']],['A']],[]],[[[['z',''],['a','b'],['z',''],['b','']],['b']],['a','z']]]),
 task('shortest','advanced','solve(edges,start,end): Edges are directed [from,to] and cost one. Return shortest number of edges, or -1 if unreachable. From a node to itself is zero.',[[[[['A','B'],['B','C'],['A','C']],'A','C'],1],[[[['A','B'],['B','A'],['B','D']],'A','D'],2],[[[['A','B']],'B','A'],-1]]),
 task('intervals','advanced','solve(intervals): Merge closed integer intervals that overlap or touch. Return sorted [start,end] pairs; do not merge separated intervals.',[[[[[5,8],[1,3],[3,6]]],[[1,8]]],[[[[1,2],[4,5],[4,5]]],[[1,2],[4,5]]],[[[]],[]]]),
 task('bugfix-index','advanced','Repair this function: def solve(xs,target): return xs.index(target). Return the LAST matching zero-based index, or -1 if absent, including empty lists.',[[[[4,2,4],4],2],[[['x','y'],'z'],-1],[[[],'x'],-1]]),
 task('aggregate','advanced','solve(rows): Each row is [region, product, cents]. Return an object mapping each region to the product with largest summed cents; ties select lexicographically smaller product.',[[[[['N','b',4],['N','a',2],['N','a',3],['S','c',1]]],{N:'a',S:'c'}],[[[['R','b',-1],['R','a',-1],['R','c',-2]]],{R:'a'}],[[[]],{}]])
];
function freeze(v){if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
freeze(PYTHON_CASES);
