// SPDX-License-Identifier: Apache-2.0
// Original fictional numerical exercises, no user, plant or external data.
// Each language has the same physical fixture, but independent inference.
const pair=(id,domain,answer,en,fr)=>({id,domain,answer,en,fr});
export const ENGINEERING_PAIRS=[
 pair('ohm-current','electrical',{value:0.06,unit:'A'},'An ideal 9 V source is across a 150 ohm resistor. Find the current.','Une source idéale de 9 V est branchée aux bornes d’une résistance de 150 ohms. Calcule le courant.'),
 pair('dc-power','electrical',{value:4.2,unit:'W'},'A fictional DC load draws 0.35 A at 12 V. Find the electrical power.','Une charge CC fictive consomme 0,35 A à 12 V. Calcule la puissance électrique.'),
 pair('rc-time','electrical',{value:1.034,unit:'s'},'A simple ideal RC circuit has R = 4.7 kΩ and C = 220 µF. Find the time constant τ = R C.','Un circuit RC idéal comporte R = 4,7 kΩ et C = 220 µF. Calcule la constante de temps τ = R C.'),
 pair('energy-duration','energy',{value:4590000,unit:'J'},'A fictional 850 W constant load runs for 90 minutes. Find energy consumed.','Une charge fictive constante de 850 W fonctionne pendant 90 minutes. Calcule l’énergie consommée.'),
 pair('heat-capacity','thermal',{value:25200,unit:'J'},'In an ideal insulated calculation, 0.8 kg water warms by 7.5 K. Its specific heat is 4.2 kJ/(kg K). Find the heat input.','Dans un calcul idéal isolé, 0,8 kg d’eau se réchauffe de 7,5 K. Sa chaleur massique est de 4,2 kJ/(kg K). Calcule la chaleur fournie.'),
 pair('volume-flow','fluids',{value:0.005,unit:'m3/s'},'A fictional test vessel receives 2.4 m³ uniformly in 8 minutes. Find the volumetric flow rate.','Un récipient d’essai fictif reçoit uniformément 2,4 m³ en 8 minutes. Calcule le débit volumique.'),
 pair('uniform-pressure','mechanics',{value:6000,unit:'Pa'},'A fictional uniform normal force of 480 N acts over a flat area of 0.08 m². Find average pressure.','Une force normale fictive uniforme de 480 N agit sur une surface plane de 0,08 m². Calcule la pression moyenne.'),
 pair('period-frequency','signals',{value:8,unit:'Hz'},'A synthetic periodic signal has a period of 125 ms. Find its frequency.','Un signal périodique synthétique a une période de 125 ms. Calcule sa fréquence.'),
 pair('energy-efficiency','energy',{value:0.81,unit:'fraction'},'A fictional energy conversion receives 200 J and delivers 162 J useful output. Find efficiency.','Une conversion énergétique fictive reçoit 200 J et fournit 162 J utiles. Calcule le rendement.'),
 pair('density','materials',{value:900,unit:'kg/m3'},'A hypothetical uniform material has mass 1.35 kg and volume 0.0015 m³. Find density.','Un matériau uniforme hypothétique a une masse de 1,35 kg et un volume de 0,0015 m³. Calcule la masse volumique.'),
 pair('mean-speed','mechanics',{value:2.5,unit:'m/s'},'A fictional object travels 37.5 m in 15 s along a straight line at constant speed. Find speed.','Un objet fictif parcourt 37,5 m en 15 s en ligne droite à vitesse constante. Calcule la vitesse.'),
 pair('volume-balance','fluids',{value:0.06,unit:'m3'},'A fictional vessel initially contains 42 L. For 8 minutes, inflow is 3.5 L/min and outflow is 1.25 L/min. There are no other flows or overflow. Find the final volume.','Un récipient fictif contient initialement 42 L. Pendant 8 minutes, l’entrée est de 3,5 L/min et la sortie de 1,25 L/min. Aucun autre débit ni débordement. Calcule le volume final.')
];
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
freeze(ENGINEERING_PAIRS);
