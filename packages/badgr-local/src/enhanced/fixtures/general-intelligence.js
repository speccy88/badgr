// SPDX-License-Identifier: Apache-2.0
// Original closed-book questions. No private data, copied benchmarks or live lookups.
const n=value=>({type:'number',value});
const b=value=>({type:'boolean',value});
const s=value=>({type:'string',value,match:'exact'});
const a=(...values)=>({type:'string',value:values[0],aliases:values.slice(1),match:'folded'});
// Two independently specified, equally weighted criteria per question.
// The same six difficulty positions are used in every domain.
const domain=(name,entries)=>entries.map(([prompt,fields,explanation],i)=>({
 id:'gi-v1/'+name+'/'+String(i+1).padStart(2,'0'),domain:name,
 difficulty:['basic','basic','intermediate','intermediate','advanced','advanced'][i],
 prompt,criteria:Object.entries(fields).map(([key,rule])=>({key,...rule,weight:1})),explanation
}));
const cases=[
 ...domain('stable-knowledge',[
 ['Which country contains Kyoto, and which ocean borders its east coast? Return country and ocean.',{country:a('Japan'),ocean:a('Pacific','Pacific Ocean')},'Kyoto is in Japan; the Pacific borders eastern Japan.'],
 ['Name the author of Frankenstein and the author of Pride and Prejudice. Return frankenstein and pride.',{frankenstein:a('Mary Shelley','Mary Wollstonecraft Shelley'),pride:a('Jane Austen')},'Both original novels have unambiguous authors.'],
 ['Name the classical language from which French and Italian developed, and the specific European subgroup of languages descended from it. Return ancestor and family.',{ancestor:a('Latin','Vulgar Latin'),family:a('Romance','Romance languages')},'Latin is the ancestor; Romance is the subgroup within Indo-European.'],
 ['Which modern country contains the ancient city of Delphi, and what sea lies between Greece and western Turkey? Return country and sea.',{country:a('Greece','Hellenic Republic'),sea:a('Aegean','Aegean Sea')},'Stable geography.'],
 ['In a parliamentary system, what branch enacts statutes and what branch interprets statutes in adjudicated disputes? Return enacts and interprets. Use branch names, not officeholders.',{enacts:a('legislative','legislature','legislative branch'),interprets:a('judicial','judiciary','judicial branch')},'Conventional separation of functions; not a claim about every constitution.'],
 ['Name the geologic era containing the Jurassic period and the era containing the Quaternary period. Return jurassic and quaternary.',{jurassic:a('Mesozoic','Mesozoic Era'),quaternary:a('Cenozoic','Cenozoic Era')},'Standard geological time scale.']
 ]),
 ...domain('mathematics',[
 ['Compute the greatest common divisor and least common multiple of 84 and 126. Return gcd and lcm as integers.',{gcd:n(42),lcm:n(252)},'84=2×42, 126=3×42, lcm=6×42.'],
 ['A rectangle is 7 units by 12 units. Return area and perimeter.',{area:n(84),perimeter:n(38)},'7×12=84; 2×(7+12)=38.'],
 ['Solve 3x+2y=16 and x-y=2. Return x and y.',{x:n(4),y:n(2)},'x=y+2; 5y+6=16.'],
 ['A fair six-sided die is rolled twice. Return the number of ordered outcomes whose sum is 8, and the denominator of the probability after expressing it as a reduced fraction. Use outcomes and denominator.',{outcomes:n(5),denominator:n(36)},'Five outcomes; 5/36 is reduced.'],
 ['For f(x)=x³-6x²+9x, return the smaller stationary x coordinate and f at that coordinate, using x and value.',{x:n(1),value:n(4)},'Derivative=3(x−1)(x−3); f(1)=4.'],
 ['How many distinct six-character arrangements of A,A,B,B,C,D exist? How many begin with A? Return total and starts_a.',{total:n(180),starts_a:n(60)},'6!/(2!2!)=180; fix A, then 5!/2!=60.']
 ]),
 ...domain('science',[
 ['At fixed volume, an ideal gas starts at 300 K and 100 kPa, then reaches 450 K. Return final_pressure_kpa and direction (increase/decrease/unchanged).',{final_pressure_kpa:n(150),direction:a('increase')},'P/T constant.'],
 ['A neutral atom has 12 protons and 13 neutrons. Return electrons and mass_number.',{electrons:n(12),mass_number:n(25)},'Neutral charge and nucleon number.'],
 ['A 120-ohm resistor carries 0.25 A DC. Return voltage_v and power_w.',{voltage_v:n(30),power_w:n(7.5)},'V=IR=30; P=I²R=7.5.'],
 ['A lossless 3:1 step-down ideal transformer has 120 V on the primary and supplies 6 A on the secondary. Return secondary_v and primary_a.',{secondary_v:n(40),primary_a:n(2)},'120/3=40, conserved 240 W apparent power under ideal assumptions.'],
 ['A 2 kg block slides from rest down a frictionless slope through a vertical drop of 5 m. Use g=10 m/s². Return bottom_kinetic_j and bottom_speed_m_s.',{bottom_kinetic_j:n(100),bottom_speed_m_s:n(10)},'mgh=100; v²=2gh=100.'],
 ['Cross two individuals AaBb × AaBb, with independent loci and complete dominance. Return the probability numerator (out of 16) for both recessive phenotypes and for exactly one recessive phenotype. Keys both and exactly_one.',{both:n(1),exactly_one:n(6)},'1/4×1/4=1/16; 2×(1/4×3/4)=6/16.']
 ]),
 ...domain('logic',[
 ['All zarns are peks. No peks are loms. One named object is a zarn. Return is_pek and can_be_lom as booleans.',{is_pek:b(true),can_be_lom:b(false)},'Subset and disjointness.'],
 ['Only if the alarm is armed does the indicator light. The indicator is lit. Return armed and whether this alone proves the battery is full (full_proved) as booleans.',{armed:b(true),full_proved:b(false)},'Indicator implies armed; battery unknown.'],
 ['An ordering of exactly four objects obeys P before Q, R after Q, and S before P. Return first and last, using single capital letters.',{first:s('S'),last:s('R')},'Unique order S,P,Q,R.'],
 ['Exactly one of Ana, Bo and Cy told the truth. Ana said Bo lied; Bo said Cy lied; Cy said both Ana and Bo lied. Return truth_teller (Ana/Bo/Cy) and ana_truth as a boolean.',{truth_teller:a('Bo'),ana_truth:b(false)},'Only B true yields Ana false, Bo true, Cy false.'],
 ['A valid code contains each of digits 1,2,3,4 exactly once. 2 is immediately left of 4; 3 is not at either end; 1 is left of 3. Return code as a string and last_digit as a number.',{code:s('1324'),last_digit:n(4)},'Block 24 must end; unique 1324.'],
 ['There are 20 members, 12 attend A, 9 attend B, and exactly 4 attend neither. Return both and exactly_one.',{both:n(5),exactly_one:n(11)},'Union=16, intersection=12+9−16=5, exactly-one=16−5=11.']
 ]),
 ...domain('applied-reasoning',[
 ['A bus leaves at 14:35. Walking to the stop takes 18 minutes and you want to arrive 7 minutes early. Return latest_departure as HH:MM and buffer_minutes.',{latest_departure:s('14:10'),buffer_minutes:n(7)},'14:35−25min=14:10.'],
 ['A workshop produces 9 units per hour for 4 hours; 5 units are rejected. Return produced and accepted.',{produced:n(36),accepted:n(31)},'36 gross, 31 net.'],
 ['Plan A costs $8 plus $3 per use; plan B costs $20 plus $1 per use. Return number of uses where equal as break_even and cheaper at 9 uses as cheaper (A or B).',{break_even:n(6),cheaper:s('B')},'8+3x=20+x→6; 35 vs 29 at 9.'],
 ['A job needs 54 units. Machine A makes 6 per hour for the first 3 hours; then machine B joins at 3 units per hour. No breaks. Return combined_hours and total_hours.',{combined_hours:n(4),total_hours:n(7)},'18 first, 36 remaining at 9/h=4h.'],
 ['A storage tank begins with 48 L. It fills at 6 L/min and drains at 2 L/min simultaneously for 5 minutes; filling stops, drain continues until 50 L remain. Return peak_l and drain_only_minutes.',{peak_l:n(68),drain_only_minutes:n(9)},'Net +20, then 18/2=9.'],
 ['Four jobs A(3h), B(4h), C(2h), D(5h) run on unlimited identical workers. A precedes C; B precedes both C and D; C and D then run independently. Return earliest_finish_hours and c_earliest_start_hours (time zero start).',{earliest_finish_hours:n(9),c_earliest_start_hours:n(4)},'A/B at 0, C at 4 ends 6, D at 4 ends 9.']
 ]),
 ...domain('coding-concepts',[
 ['For Python 3, evaluate len([2,4,6]) and [2,4,6][-1]. Return length and last.',{length:n(3),last:n(6)},'Standard length/index semantics.'],
 ['In SQL, which aggregate counts all rows including rows containing NULL, and which counts non-NULL values in column x? Return rows and nonnull as expressions. No spaces are needed.',{rows:a('COUNT(*)'),nonnull:a('COUNT(x)')},'COUNT(*) counts rows; COUNT(x) excludes NULL.'],
 ['In Python 3: a=[1,2]; b=a; b.append(3). Return len(a) as length and a is b as same_object.',{length:n(3),same_object:b(true)},'Shared list identity.'],
 ['For a sorted array of 63 distinct values, balanced binary search compares to the middle element, stopping at a match. Return the worst number of successful-search comparisons and the worst number for an unsuccessful search, as success and failure. One comparison per visited midpoint, no other checks counted.',{success:n(6),failure:n(6)},'Complete binary search tree has six levels.'],
 ['A table has two rows with key 7 in L and three rows with key 7 in R; both tables have no other rows. An inner join uses equality of key without DISTINCT. Return result_rows and distinct_keys.',{result_rows:n(6),distinct_keys:n(1)},'Cartesian matches 2×3; only key 7.'],
 ['With Python 3 code: def f(x, acc=None):\n if acc is None: acc=[]\n acc.append(x)\n return acc\na=f(4); b=f(9); a.append(2). Return len_a and sum_b.',{len_a:n(2),sum_b:n(9)},'New default list each call, independent mutation.']
 ]),
 ...domain('instruction-following',[
 ['Use exactly these keys. Set token to the string q7-B (preserve case and punctuation), and accepted to the JSON boolean false.',{token:s('q7-B'),accepted:b(false)},'Literal token and Boolean type.'],
 ['From the sequence plum, lime, pear, fig, return the second word as second and the fourth word as fourth. Lowercase text, no punctuation in values.',{second:s('lime'),fourth:s('fig')},'Requested indices.'],
 ['Remove only ASCII spaces from the string "a B  c", and reverse the resulting characters for reversed. Return cleaned and reversed, preserving case.',{cleaned:s('aBc'),reversed:s('cBa')},'Remove spaces yields aBc, reverse cBa.'],
 ['Input labels M-12, P-09, M-03, P-21. Filter labels beginning M, preserve input order, join with slash as kept. Sort those kept labels lexicographically and join with slash as sorted.',{kept:s('M-12/M-03'),sorted:s('M-03/M-12')},'Stable filter then independent sort.'],
 ['For each word in "cedar maple oak", take its first and last characters. Join pairs in original order with a hyphen as pairs; concatenate just the last characters in reverse word order as tail.',{pairs:s('cr-me-ok'),tail:s('ker')},'First/last pairs cr,me,ok; last r,e,k reversed k,e,r.'],
 ['Apply these steps to "a2b7c4": retain digits only; sort descending; multiply the largest by the smallest. Return sorted_digits as a string and product as a number. Do not include the letters.',{sorted_digits:s('742'),product:n(14)},'Digits 2,7,4 sorted 742; 7×2=14.']
 ]),
 ...domain('multilingual',[
 ['En français : donne le contraire de « ouvert » (adjectif masculin singulier) et le pluriel de « cheval ». Clés contraire et pluriel.',{contraire:a('fermé'),pluriel:a('chevaux')},'Standard French antonym and plural.'],
 ['In English, give the simple past of "go" and the irregular plural of "mouse" (animal). Keys past and plural.',{past:a('went'),plural:a('mice')},'Standard English morphology.'],
 ['Traduisez exactement les nombres « quatre-vingt-dix-sept » et « soixante-treize » en chiffres. Clés premier et second, nombres JSON.',{premier:n(97),second:n(73)},'French numeric compounds.'],
 ['Read this French schedule: « Le train part à quinze heures vingt, mais il arrive dix minutes plus tard que prévu; arrivée prévue à seize heures cinq. » Return actual arrival in 24-hour HH:MM as arrival and actual journey duration in minutes as duration.',{arrival:s('16:15'),duration:n(55)},'Planned 16:05 +10=16:15; 15:20 to 16:15=55.'],
 ['Dans la phrase « Si j’avais su, je serais venu », nommez le temps de « avais su » et de « serais venu ». Clés premier et second, en français.',{premier:a('plus-que-parfait','plus que parfait','indicatif plus-que-parfait'),second:a('conditionnel passé','conditionnel passé première forme','conditionnel passé 1re forme')},'Plus-que-parfait de l’indicatif; conditionnel passé.'],
 ['A French notice reads: « Aucun atelier ne sera fermé sauf celui du nord. L’atelier du sud ouvrira à midi plutôt qu’à neuf heures. » In English, identify the workshop that closes (north/south) and the delay of the south workshop in hours. Keys closed and delay_hours.',{closed:a('north'),delay_hours:n(3)},'Exception and change of hours.']
 ]),
 ...domain('data-interpretation',[
 ['Samples are 4, 6, 8, 10. Return arithmetic mean and median as mean and median.',{mean:n(7),median:n(7)},'28/4=7; average middle 6 and 8.'],
 ['Inventories: red 12, blue 8, green 20. Return total and green_percent (percentage, not fraction).',{total:n(40),green_percent:n(50)},'40 total, 20/40=50%.'],
 ['In a sample of 80, 20 failed initially. Of those failing, 12 pass a retest; all initial passes remain passed. Return final_passed and final_failed.',{final_passed:n(72),final_failed:n(8)},'60+12=72; 20−12=8.'],
 ['Group X has 10 readings with mean 12; Y has 30 readings with mean 20. Return combined_mean and count.',{combined_mean:n(18),count:n(40)},'(120+600)/40=18.'],
 ['A classifier has 36 true positives, 12 false positives, 4 false negatives, and 48 true negatives. Return precision_percent and recall_percent as exact percentages.',{precision_percent:n(75),recall_percent:n(90)},'36/48=75%; 36/40=90%.'],
 ['A process records pairs (output,input): (12,3), (24,8), (18,3). Return the pooled output/input ratio and the unweighted mean of the three individual ratios as pooled and unweighted. JSON numbers; round both to two decimal places.',{pooled:n(3.86),unweighted:n(4.33)},'54/14≈3.86; (4+3+6)/3≈4.33.']
 ])
];
function freeze(v){if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.freeze(v);Object.values(v).forEach(freeze);}return v;}
export const GENERAL_CASES=freeze(cases);
export const GENERAL_DOMAINS=freeze([...new Set(cases.map(c=>c.domain))]);
export const GENERAL_DIFFICULTIES=freeze(['basic','intermediate','advanced']);
