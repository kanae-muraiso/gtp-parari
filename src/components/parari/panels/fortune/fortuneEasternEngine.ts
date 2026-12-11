import {dayKey,hash,periodStart,type Day} from "./fortuneEngine";
import type {FortunePeriod} from "./fortuneSsot";
export const mod=(n:number,m:number)=>(n%m+m)%m;
const deg=Math.PI/180;
// Low-precision apparent solar longitude, adequate for an explicitly approximate calendar.
// Birth civil offset is expressed in minutes east of UTC; no true-solar-time correction.
export function solarLongitude(ms:number){
 const t=(ms/86400000+2440587.5-2451545)/36525;
 const l=280.46646+36000.76983*t+0.0003032*t*t;
 const m=(357.52911+35999.05029*t-0.0001537*t*t)*deg;
 const c=(1.914602-0.004817*t-0.000014*t*t)*Math.sin(m)+(0.019993-0.000101*t)*Math.sin(2*m)+0.000289*Math.sin(3*m);
 return mod(l+c-0.00569-0.00478*Math.sin((125.04-1934.136*t)*deg),360);
}
export function calendarAt(day:Day,minutes:number|null,offset=540){
 const stamp=Date.UTC(day.year,day.month-1,day.day)-(offset-(minutes??720))*60000;
 const phase=(ms:number)=>Math.floor(mod(solarLongitude(ms)-315,360)/30);
 const month=phase(stamp);
 const year=day.year-(day.month<=2&&month>=10?1:0);
 const near=minutes===null?phase(stamp-720*60000)!==phase(stamp+719*60000):phase(stamp-30*60000)!==phase(stamp+30*60000);
 return {year,month,near};
}
export function nineStar(day:Day){const c=calendarAt(day,null);return {star:mod(2026-c.year,9)+1,near:day.month===2&&c.near};}
export function nineStarReading(birth:Day,today:Day,period:FortunePeriod,panel:string){
 const b=nineStar(birth),start=periodStart(today,period),ordinal=Math.floor(Date.UTC(start.year,start.month-1,start.day)/86400000);
 const cycle=period==="day"?ordinal:period==="week"?Math.floor((ordinal+3)/7):start.year*12+start.month-1;
 return {...b,theme:mod(b.star-1+cycle,6),variant:hash(panel+"|"+b.star+"|"+dayKey(start)+"|"+period)%4,start:dayKey(start)};
}
export const stems="甲乙丙丁戊己庚辛壬癸".split("");
export const branches="子丑寅卯辰巳午未申酉戌亥".split("");
type Pillar={stem:number;branch:number;text:string};
function pillar(stem:number,branch:number):Pillar{const s=mod(stem,10),b=mod(branch,12);return {stem:s,branch:b,text:stems[s]+branches[b]};}
export function fourPillars(day:Day,minutes:number|null,offset:number){
 if(day.year<1900||day.year>2099||!Number.isInteger(offset)||offset< -720||offset>840||minutes!==null&&(!Number.isInteger(minutes)||minutes<0||minutes>1439))return null;
 const c=calendarAt(day,minutes,offset);
 const y=pillar(c.year-1984,c.year-1984);
 const m=pillar((y.stem%5)*2+2+c.month,c.month+2);
 const n=Math.round((Date.UTC(day.year,day.month-1,day.day)-Date.UTC(2000,0,7))/86400000);
 const d=pillar(n,n);
 const hour=minutes===null?null:mod(Math.floor((minutes+60)/120),12);
 const h=hour===null?null:pillar((d.stem%5)*2+hour,hour);
 return {pillars:[y,m,d,h],element:Math.floor(d.stem/2),near:c.near,theme:[4,0,1,5,3][Math.floor(d.stem/2)],variant:mod(n,4)};
}
export function fiveGrids(surname:number[],given:number[]){
 if(!surname.length||!given.length||[...surname,...given].some(n=>!Number.isInteger(n)||n<1||n>64))return null;
 const sum=(a:number[])=>a.reduce((s,n)=>s+n,0);
 const heaven=sum(surname)+(surname.length===1?1:0),earth=sum(given)+(given.length===1?1:0),person=surname[surname.length-1]+given[0],total=sum(surname)+sum(given);
 return [heaven,person,earth,heaven+earth-person,total];
}
export function strokeElement(n:number){return Math.floor(mod(n-1,10)/2);}
