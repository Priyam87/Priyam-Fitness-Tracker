(function(){
"use strict";
/* ================= Config ================= */
const SHEET_URL="data/sheet.json", LABS_URL="data/labs.json";
const SHEET_NAME="Priyam's & Moumita Tracking Sheet › Priyam";
const VIEWS=["today","body","trends","labs","log"];
// dir: -1 lower is better, 1 higher is better, 0 neutral
const MET={
  weight:{label:"Weight",unit:"kg",dir:-1,dec:1},
  fat:{label:"Body fat",unit:"%",dir:-1,dec:1},
  visceral:{label:"Visceral fat",unit:"level",dir:-1,dec:1},
  waist:{label:"Waist (navel)",unit:"in",dir:-1,dec:1},
  smWhole:{label:"Skeletal muscle",unit:"%",dir:1,dec:1},
  bodyAge:{label:"Body age",unit:"yrs",dir:-1,dec:0},
  bmi:{label:"BMI",unit:"",dir:-1,dec:1},
  rmr:{label:"Resting metabolism",unit:"kcal",dir:0,dec:0},
  sfWhole:{label:"Subcut. fat · whole",unit:"%",dir:-1,dec:1},
  sfTrunk:{label:"Subcut. fat · trunk",unit:"%",dir:-1,dec:1},
  sfArms:{label:"Subcut. fat · arms",unit:"%",dir:-1,dec:1},
  sfLegs:{label:"Subcut. fat · legs",unit:"%",dir:-1,dec:1},
  smTrunk:{label:"Muscle · trunk",unit:"%",dir:1,dec:1},
  smArms:{label:"Muscle · arms",unit:"%",dir:1,dec:1},
  smLegs:{label:"Muscle · legs",unit:"%",dir:1,dec:1},
  gripR:{label:"Grip · right",unit:"kg",dir:1,dec:1},
  gripL:{label:"Grip · left",unit:"kg",dir:1,dec:1},
  chest:{label:"Chest",unit:"in",dir:0,dec:1},
  bicepsR:{label:"Biceps · right",unit:"in",dir:1,dec:1},
  bicepsL:{label:"Biceps · left",unit:"in",dir:1,dec:1},
  thighR:{label:"Thigh · right",unit:"in",dir:0,dec:1},
  thighL:{label:"Thigh · left",unit:"in",dir:0,dec:1},
  calfR:{label:"Calf · right",unit:"in",dir:0,dec:1},
  calfL:{label:"Calf · left",unit:"in",dir:0,dec:1},
  forearmR:{label:"Forearm · right",unit:"in",dir:0,dec:1},
  forearmL:{label:"Forearm · left",unit:"in",dir:0,dec:1}
};
const TREND_CHIPS=["weight","fat","waist","visceral","smWhole","bodyAge","bmi","rmr","sfTrunk","sfArms","sfLegs","smTrunk","smLegs","gripR","gripL","bicepsR","chest","thighR","calfR","forearmR"];
const KPI_KEYS=["weight","fat","visceral","waist","smWhole","bmi","rmr"];
const HEAT_KEYS=["weight","fat","visceral","waist","smWhole","bodyAge","sfTrunk","gripR","gripL"];
// Fields a weekly check-in can carry (the in-app log)
const LOG_FIELDS=[["weight","Weight","kg",30,250],["fat","Body fat","%",3,60],["visceral","Visceral fat","level",1,30],["smWhole","Skeletal muscle","%",10,60],["bodyAge","Body age","yrs",15,90],["waist","Waist (navel)","in",20,60],["gripR","Grip · right","kg",5,90],["gripL","Grip · left","kg",5,90],["rmr","Resting metabolism","kcal",800,3500]];
const DEFAULT_GOALS={weight:70,fat:18,waist:33,date:"2027-03-31"};

const S={tab:"today",metric:"weight",ma:true,bodyMode:"fat",bodySrc:"weekly",wk:null,dexaIdx:null,region:null,from:2022,to:2026,cat:"All",unv:false,open:null,orbitSel:"hba1c",playing:null,fcMetric:"weight"};
let D=null,L=null,SNAP=null,SHEET=null;
let CHECKINS=[],GOALS={...DEFAULT_GOALS},DB=null,DB_STATE="connecting",CAN_WRITE=null;

/* ================= Helpers ================= */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d=1)=>v==null||isNaN(v)?"—":Number(v).toLocaleString("en-IN",{minimumFractionDigits:d,maximumFractionDigits:d});
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const dShort=d=>d?`${d.getDate()} ${MON[d.getMonth()]}`:"—";
const dLong=d=>d?`${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`:"—";
const dMY=d=>d?`${MON[d.getMonth()]} ${d.getFullYear()}`:"—";
const iso=s=>{const [y,m,dd]=String(s).split("-").map(Number);return new Date(y,m-1,dd);};
const toISO=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const DAY=864e5;
function ageAt(d,dob){let a=d.getFullYear()-dob.getFullYear();const m=d.getMonth()-dob.getMonth();if(m<0||(m===0&&d.getDate()<dob.getDate()))a--;return a;}
function lastIdx(a){for(let i=a.length-1;i>=0;i--)if(a[i]!=null)return i;return -1;}
function firstIdx(a){for(let i=0;i<a.length;i++)if(a[i]!=null)return i;return -1;}
function judge(delta,dir){if(delta==null||Math.abs(delta)<1e-9||dir===0)return "neutral";return (delta*dir>0)?"good":"bad";}
function arrow(delta){if(delta==null)return "";if(Math.abs(delta)<1e-9)return "＝";return delta<0?"▼":"▲";}
function deltaHTML(delta,dir,dec,unit,suffix){if(delta==null)return `<span class="delta neutral">—</span>`;return `<span class="delta ${judge(delta,dir)}">${arrow(delta)} ${fmt(Math.abs(delta),dec)}${unit?" "+esc(unit):""}${suffix?` <span class="sfx">${esc(suffix)}</span>`:""}</span>`;}
function niceStep(range,count){const raw=range/Math.max(1,count);const p=Math.pow(10,Math.floor(Math.log10(raw)));const f=raw/p;return (f<1.5?1:f<3?2:f<7?5:10)*p;}
function ticks(lo,hi,count){if(hi-lo<1e-9){lo-=1;hi+=1;}const st=niceStep(hi-lo,count);const a=Math.floor(lo/st)*st,b=Math.ceil(hi/st)*st;const out=[];for(let v=a;v<=b+st*1e-6;v+=st)out.push(+v.toFixed(6));return out;}
function tickDec(tk){return Math.min(2,Math.max(0,(String(+(tk[1]-tk[0]).toFixed(6)).split(".")[1]||"").length));}
function hex(c){c=c.trim();if(c.startsWith("#")){if(c.length===4)c="#"+[...c.slice(1)].map(x=>x+x).join("");return c;}const m=c.match(/[\d.]+/g);if(!m)return "#888888";return "#"+m.slice(0,3).map(x=>Math.round(+x).toString(16).padStart(2,"0")).join("");}
function mix(a,b,t){a=hex(a);b=hex(b);const pa=parseInt(a.slice(1),16),pb=parseInt(b.slice(1),16);const r=Math.round(((pa>>16)&255)*(1-t)+((pb>>16)&255)*t),g=Math.round(((pa>>8)&255)*(1-t)+((pb>>8)&255)*t),bl=Math.round((pa&255)*(1-t)+(pb&255)*t);return "#"+((1<<24)|(r<<16)|(g<<8)|bl).toString(16).slice(1);}
function movingAvg(vals,k){return vals.map((v,i)=>{const w=vals.slice(Math.max(0,i-k+1),i+1).filter(x=>x!=null);return (v==null||w.length<k)?null:w.reduce((a,b)=>a+b,0)/w.length;});}
function linreg(xs,ys){const n=xs.length;if(n<2)return null;const mx=xs.reduce((a,b)=>a+b,0)/n,my=ys.reduce((a,b)=>a+b,0)/n;let sxy=0,sxx=0;for(let i=0;i<n;i++){sxy+=(xs[i]-mx)*(ys[i]-my);sxx+=(xs[i]-mx)**2;}const b=sxx?sxy/sxx:0,a=my-b*mx;let ss=0;for(let i=0;i<n;i++)ss+=(ys[i]-(a+b*xs[i]))**2;return {a,b,sd:Math.sqrt(ss/Math.max(1,n-2)),n,mx,sxx};}
let UID=0;const uid=p=>`${p}${++UID}`;
// Theme colours, read from the CSS tokens so charts follow light/dark
let C={};
function readTheme(){const cs=getComputedStyle(document.documentElement);["bg","bg2","surface","surface2","line","line2","fg","mute","dim","teal","coral","amber","violet","good","warn","bad","contour"].forEach(k=>C[k]=cs.getPropertyValue("--"+k).trim()||"#888");}
function ramp(kind,t){t=Math.max(0,Math.min(1,t));const base=mix(C.surface2,C.bg,.2);const c=kind==="fat"?C.coral:C.teal;const hi=mix(c,C.fg,.45);return t<.55?mix(base,c,t/.55):mix(c,hi,(t-.55)/.45);}
function divRamp(t){/* t in [-1,1]; negative = improvement (teal) */t=Math.max(-1,Math.min(1,t));const mid=mix(C.surface2,C.line2,.5);return t<0?mix(mid,C.teal,-t):mix(mid,C.coral,t);}
// Monotone cubic path (Fritsch–Carlson) for smooth, overshoot-free lines
function smoothPath(p){if(p.length<3)return p.map((q,i)=>(i?"L":"M")+q[0].toFixed(1)+" "+q[1].toFixed(1)).join(" ");const n=p.length,dx=[],dy=[],m=[],t=[];for(let i=0;i<n-1;i++){dx[i]=p[i+1][0]-p[i][0];dy[i]=p[i+1][1]-p[i][1];m[i]=dx[i]?dy[i]/dx[i]:0;}t[0]=m[0];t[n-1]=m[n-2];for(let i=1;i<n-1;i++){if(m[i-1]*m[i]<=0)t[i]=0;else{const w1=2*dx[i]+dx[i-1],w2=dx[i]+2*dx[i-1];t[i]=(w1+w2)/(w1/m[i-1]+w2/m[i]);}}let d=`M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;for(let i=0;i<n-1;i++){const h=dx[i]/3;d+=` C${(p[i][0]+h).toFixed(1)} ${(p[i][1]+h*t[i]).toFixed(1)} ${(p[i+1][0]-h).toFixed(1)} ${(p[i+1][1]-h*t[i+1]).toFixed(1)} ${p[i+1][0].toFixed(1)} ${p[i+1][1].toFixed(1)}`;}return d;}
function store(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||"null");localStorage.setItem(k,JSON.stringify(v));}catch(e){return null;}}

/* ================= Tooltip ================= */
const tip=$("#tip");
function showTip(html,x,y){tip.innerHTML=html;tip.style.opacity=1;const r=tip.getBoundingClientRect();let l=x+14,t=y-r.height-12;if(l+r.width>innerWidth-8)l=x-r.width-14;if(l<8)l=8;if(t<8)t=y+18;tip.style.left=l+"px";tip.style.top=t+"px";}
function hideTip(){tip.style.opacity=0;}
document.addEventListener("scroll",hideTip,{passive:true,capture:true});

/* ================= Sheet parsing ================= */
function keyFor(group,a,b){
  const A=a.toLowerCase(),B=b.toLowerCase(),G=group.toLowerCase();
  if(A==="weight")return "weight"; if(/^fat\s*%/.test(A))return "fat"; if(A.startsWith("visceral"))return "visceral";
  if(A.startsWith("resting"))return "rmr"; if(A==="bmi")return "bmi"; if(A.startsWith("body age"))return "bodyAge";
  if(G.startsWith("grip")){if(B.startsWith("right"))return "gripR";if(B.startsWith("left"))return "gripL";}
  if(G.startsWith("body measurement")){
    const side=B.startsWith("right")?"R":B.startsWith("left")?"L":"";
    if(B.includes("bicep"))return "biceps"+side; if(B.includes("thigh"))return "thigh"+side; if(B.includes("calf"))return "calf"+side;
    if(B.includes("forearm"))return "forearm"+side; if(B.includes("chest"))return "chest"; if(B.includes("waist"))return "waist";
  }
  const part=B.startsWith("whole")?"Whole":B.startsWith("trunk")?"Trunk":B.startsWith("arm")?"Arms":B.startsWith("leg")?"Legs":"";
  if(part&&G.startsWith("subcutaneous"))return "sf"+part;
  if(part&&G.startsWith("skeletal"))return "sm"+part;
  return null;
}
function parseDMY(s){const m=String(s||"").trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);if(!m)return null;const d=new Date(+m[3],+m[2]-1,+m[1]);return isNaN(d)?null:d;}
function parseSheet(snap){
  const rows=(snap.values||[]).map(r=>(r||[]).map(c=>c==null?"":String(c)));
  const issues=[];
  let h=rows.findIndex(r=>/^metrics$/i.test((r[0]||"").trim())||/progress/i.test(r[1]||""));
  if(h<0)h=rows.findIndex(r=>r.some(c=>/^week\s*\d+/i.test(c.trim())));
  if(h<0)throw new Error("Could not find the week header row in the sheet");
  const hdr=rows[h];
  const dateRow=rows.find(r=>/^date$/i.test((r[1]||"").trim()))||[];
  let weeks=[];
  for(let c=0;c<hdr.length;c++){const t=hdr[c].trim();const m=t.match(/^week\s*(\d+)/i);if(!m)continue;const note=(t.match(/\((.*)\)/)||[])[1]||"";weeks.push({col:c,n:+m[1],note:note.trim(),raw:(dateRow[c]||"").trim()});}
  const series={};let group="";
  rows.forEach((r,i)=>{
    if(i===h)return;const a=(r[0]||"").trim(),b=(r[1]||"").trim();
    if(a)group=a;if(!a&&!b)return;if(/^weekly/i.test(b)||/^date$/i.test(b))return;
    const k=keyFor(group,a,b);if(!k||series[k])return;
    series[k]=weeks.map(w=>{const raw=(r[w.col]||"").trim();if(raw==="")return null;const clean=raw.replace(/,/g,"");if(/^-?\d+(\.\d+)?$/.test(clean))return parseFloat(clean);if(/not\s*measured|^n\/?a$|^-+$/i.test(clean))return null;issues.push({k,week:w.n,raw});return null;});
  });
  if(!series.weight)throw new Error("Could not find the Weight row in the sheet");
  const lastW=lastIdx(series.weight);
  const empties=weeks.slice(lastW+1).map(w=>w.n);
  weeks=weeks.slice(0,lastW+1);
  Object.keys(series).forEach(k=>series[k]=series[k].slice(0,lastW+1));
  weeks.forEach((w,i)=>{
    let d=parseDMY(w.raw);const prev=i>0?weeks[i-1].date:null;
    if(prev){const exp=new Date(prev.getFullYear(),prev.getMonth(),prev.getDate()+7);if(!d||Math.abs(d-exp)>3*DAY){if(w.raw)issues.push({k:"date",week:w.n,raw:w.raw,fixed:dLong(exp)});d=exp;}}
    w.date=d;w.src="sheet";
  });
  return {weeks,series,issues,emptyAfter:empties};
}
// Append in-app check-ins dated after the sheet's last week (the sheet stays the source of truth)
function mergeCheckins(base){
  const weeks=base.weeks.map(w=>({...w}));const series={};Object.keys(base.series).forEach(k=>series[k]=base.series[k].slice());
  const last=weeks[weeks.length-1];
  const extra=CHECKINS.filter(c=>c.date&&iso(c.date)>new Date(last.date.getTime()+3*DAY)).sort((a,b)=>a.date<b.date?-1:1);
  extra.forEach(c=>{const d=iso(c.date);const n=last.n+Math.max(1,Math.round((d-last.date)/(7*DAY)));
    weeks.push({n,date:d,note:c.note||"",src:"app",id:c.id});
    Object.keys(series).forEach(k=>series[k].push(null));
    LOG_FIELDS.forEach(([k])=>{if(!series[k])series[k]=new Array(weeks.length-1).fill(null).concat([null]);series[k][weeks.length-1]=typeof c[k]==="number"?c[k]:null;});
  });
  const shadowed=CHECKINS.filter(c=>!extra.includes(c));
  return {...base,weeks,series,appCount:extra.length,shadowed};
}

/* ================= Derived ================= */
function seriesOf(k){return D.series[k]||[];}
function latest(k){const a=seriesOf(k);const i=lastIdx(a);return i<0?null:{i,v:a[i]};}
function first(k){const a=seriesOf(k);const i=firstIdx(a);return i<0?null:{i,v:a[i]};}
function prevOf(k,i){const a=seriesOf(k);for(let j=i-1;j>=0;j--)if(a[j]!=null)return {i:j,v:a[j]};return null;}
function wkTitle(i){const w=D.weeks[i];return `W${w.n} · ${dLong(w.date)}${w.src==="app"?" · logged in app":""}`;}
function metCol(M){return M.dir<0?C.coral:M.dir>0?C.teal:C.violet;}
function compAt(i){const w=seriesOf("weight")[i],f=seriesOf("fat")[i],m=seriesOf("smWhole")[i];if(w==null||f==null||m==null)return null;const fk=w*f/100,mk=w*m/100;return {w,fat:fk,muscle:mk,other:w-fk-mk};}

/* ================= Line chart ================= */
function lineChart(el,o){
  const W=Math.max(260,el.clientWidth||320),H=o.height||210;
  const m={t:18,r:o.r??54,b:28,l:o.l??40};
  const n=o.n??o.labels.length;
  const vals=o.series.flatMap(s=>s.values).filter(v=>v!=null);(o.extraVals||[]).forEach(v=>vals.push(v));if(o.zero)vals.push(0);
  let lo=Math.min(...vals),hi=Math.max(...vals);const pad=(hi-lo)*.12||1;
  const tk=ticks(lo-pad,hi+pad,o.tickCount||4);lo=tk[0];hi=tk[tk.length-1];const td=tickDec(tk);
  const x=i=>m.l+(n<=1?0:i*(W-m.l-m.r)/(n-1));
  const y=v=>m.t+(hi-v)*(H-m.t-m.b)/(hi-lo);
  const id=uid("lc");
  let s=`<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(o.aria||"Chart")}"><defs>`;
  o.series.forEach((se,si)=>{s+=`<linearGradient id="${id}g${si}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${se.color}" stop-opacity=".26"/><stop offset="1" stop-color="${se.color}" stop-opacity="0"/></linearGradient>`;});
  s+=`</defs><g class="grid">`;tk.forEach(t=>{s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(t)}" y2="${y(t)}"/>`;});s+=`</g><g class="axis">`;
  tk.forEach(t=>{s+=`<text x="${m.l-6}" y="${y(t)+3.5}" text-anchor="end">${fmt(t,td)}</text>`;});
  const every=Math.max(1,Math.ceil(n/((W-m.l-m.r)/48)));
  for(let i=0;i<n;i++){const lb=o.labels[i];if(lb==null)continue;if(i%every===0||i===n-1){if(i!==n-1&&n-1-i<every*.6)continue;s+=`<text x="${x(i)}" y="${H-8}" text-anchor="middle">${esc(lb)}</text>`;}}
  s+=`</g>`;
  if(o.band)s+=o.band(x,y,W,H,m);
  if(o.zero)s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(0)}" y2="${y(0)}" stroke="${C.dim}" stroke-width="1"/>`;
  (o.hlines||[]).forEach(hl=>{if(hl.v<lo||hl.v>hi)return;s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(hl.v)}" y2="${y(hl.v)}" stroke="${hl.color}" stroke-dasharray="5 4" stroke-width="1.2"/><text x="${W-m.r+6}" y="${y(hl.v)+3.5}" fill="${hl.color}" style="font-family:var(--f-mono)" font-size="10">${esc(hl.label)}</text>`;});
  (o.events||[]).forEach(ev=>{s+=`<line x1="${x(ev.i)}" x2="${x(ev.i)}" y1="${m.t}" y2="${H-m.b}" stroke="${C.amber}" stroke-opacity=".45" stroke-width="1" stroke-dasharray="2 3"/><path d="M${x(ev.i)-4} ${m.t-4} h8 l-4 6z" fill="${C.amber}"/>`;});
  o.series.forEach((se,si)=>{
    const segs=[];let cur=[];se.values.forEach((v,i)=>{if(v==null){if(cur.length)segs.push(cur);cur=[];}else cur.push([x(i),y(v)]);});if(cur.length)segs.push(cur);
    segs.forEach(sg=>{const d=se.smooth===false?sg.map((p,j)=>(j?"L":"M")+p[0].toFixed(1)+" "+p[1].toFixed(1)).join(" "):smoothPath(sg);
      if(se.area&&sg.length>1)s+=`<path d="${d} L${sg[sg.length-1][0].toFixed(1)} ${H-m.b} L${sg[0][0].toFixed(1)} ${H-m.b}Z" fill="url(#${id}g${si})"/>`;
      s+=`<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.thin?1.5:2}" stroke-linejoin="round" stroke-linecap="round" ${se.dash?'stroke-dasharray="5 5"':""} ${se.ghost?'stroke-opacity=".6"':""}/>`;});
    if(se.dots)se.values.forEach((v,i)=>{if(v!=null)s+=`<circle cx="${x(i)}" cy="${y(v)}" r="2.2" fill="${se.color}" fill-opacity=".7"/>`;});
    const li=lastIdx(se.values);
    if(li>=0&&!se.ghost){s+=`<circle cx="${x(li)}" cy="${y(se.values[li])}" r="5" fill="${se.color}" stroke="${C.surface}" stroke-width="2"/>`;
      if(se.endLabel!==false)s+=`<text x="${x(li)+9}" y="${y(se.values[li])+4}" fill="${C.fg}" style="font-family:var(--f-mono)" font-size="11">${esc(se.endLabel||fmt(se.values[li],o.dec??1))}</text>`;}
  });
  if(o.overlay)s+=o.overlay(x,y,W,H,m);
  s+=`<line class="xh" x1="0" x2="0" y1="${m.t}" y2="${H-m.b}" stroke="${C.mute}" stroke-width="1" opacity="0"/><g class="hd"></g><rect x="${m.l-6}" y="0" width="${W-m.l-m.r+12}" height="${H}" fill="transparent"/></svg>`;
  el.innerHTML=s;
  const svg=el.querySelector("svg"),xh=svg.querySelector(".xh"),hd=svg.querySelector(".hd");
  const hoverN=o.hoverN??n;
  function move(ev){
    const r=svg.getBoundingClientRect();const px=(ev.clientX-r.left)*(W/r.width);
    let i=Math.round((px-m.l)/((W-m.l-m.r)/Math.max(1,n-1)));i=Math.max(0,Math.min(n-1,i));
    xh.setAttribute("x1",x(i));xh.setAttribute("x2",x(i));xh.setAttribute("opacity",".45");
    let dots="",rowsH="";o.series.forEach(se=>{const v=se.values[i];if(v==null||se.noTip)return;dots+=`<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="${se.color}" stroke="${C.surface}" stroke-width="2"/>`;rowsH+=`<div class="r"><span class="sw" style="background:${se.color}"></span>${esc(se.name)} <b>${fmt(v,o.dec??1)}${o.unit?" "+esc(o.unit):""}</b></div>`;});
    if(o.extraTip)rowsH+=o.extraTip(i);
    hd.innerHTML=dots;const ev2=(o.events||[]).find(e=>e.i===i);
    showTip(`<div class="t">${esc(o.tipTitle?o.tipTitle(i):o.labels[i])}</div>${rowsH||'<div style="color:var(--mute)">No entry</div>'}${ev2?`<div style="color:var(--warn-ink);margin-top:4px">⚑ ${esc(ev2.label)}</div>`:""}`,ev.clientX,ev.clientY);
  }
  function leave(){xh.setAttribute("opacity","0");hd.innerHTML="";hideTip();}
  svg.addEventListener("pointermove",move);svg.addEventListener("pointerdown",move);svg.addEventListener("pointerleave",leave);
  return {x,y};
}
function spark(vals,color){
  const W=120,H=36,n=vals.length;const v=vals.filter(x=>x!=null);if(v.length<2)return "";
  let lo=Math.min(...v),hi=Math.max(...v);if(hi-lo<1e-9){lo-=1;hi+=1;}
  const x=i=>2+i*(W-8)/(n-1),y=t=>4+(hi-t)*(H-10)/(hi-lo);
  const pts=[];vals.forEach((t,i)=>{if(t!=null)pts.push([x(i),y(t)]);});
  const d=smoothPath(pts);const lp=pts[pts.length-1];const id=uid("sp");
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${lp[0]} ${H} L${pts[0][0]} ${H}Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}

/* ================= Time chart (irregular dates) ================= */
function timeChart(el,o){
  const W=Math.max(260,el.clientWidth||320),H=o.height||170,m={t:14,r:16,b:26,l:40};
  const pts=o.points;const t0=o.t0.getTime(),t1=o.t1.getTime();
  const vals=pts.map(p=>p.v);if(o.band){if(o.band.lo!=null)vals.push(o.band.lo);if(o.band.hi!=null)vals.push(o.band.hi);}
  let lo=Math.min(...vals),hi=Math.max(...vals);const pad=(hi-lo)*.12||1;const tk=ticks(Math.max(0,lo-pad),hi+pad,4);lo=tk[0];hi=tk[tk.length-1];const td=tickDec(tk);
  const x=t=>m.l+(t-t0)*(W-m.l-m.r)/(t1-t0),y=v=>m.t+(hi-v)*(H-m.t-m.b)/(hi-lo);
  let s=`<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(o.aria)}">`;
  if(o.band){const bl=o.band.lo!=null?Math.max(o.band.lo,lo):lo,bh=o.band.hi!=null?Math.min(o.band.hi,hi):hi;s+=`<rect x="${m.l}" y="${y(bh)}" width="${W-m.l-m.r}" height="${Math.max(0,y(bl)-y(bh))}" fill="${C.good}" fill-opacity=".09"/>`;}
  s+=`<g class="grid">`;tk.forEach(t=>s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(t)}" y2="${y(t)}"/>`);s+=`</g><g class="axis">`;
  tk.forEach(t=>s+=`<text x="${m.l-6}" y="${y(t)+3.5}" text-anchor="end">${fmt(t,td)}</text>`);
  for(let yr=o.t0.getFullYear();yr<=o.t1.getFullYear()+1;yr++){const t=new Date(yr,0,1).getTime();if(t<t0||t>t1)continue;s+=`<line x1="${x(t)}" x2="${x(t)}" y1="${m.t}" y2="${H-m.b}" stroke="${C.line}"/><text x="${x(t)+4}" y="${H-8}">${yr}</text>`;}
  s+=`</g>`;
  const sorted=[...pts].sort((a,b)=>a.t-b.t);
  s+=`<path d="${sorted.map((p,j)=>(j?"L":"M")+x(p.t).toFixed(1)+" "+y(p.v).toFixed(1)).join(" ")}" fill="none" stroke="${o.color}" stroke-width="2" stroke-linejoin="round" stroke-opacity=".8"/>`;
  sorted.forEach((p,j)=>{const r=p.sm?2.5:p.big?6:5;const fill=p.unv?C.surface:(p.color||o.color);s+=`<circle data-j="${j}" data-r="${r}" cx="${x(p.t)}" cy="${y(p.v)}" r="${r}" fill="${fill}" stroke="${p.unv?C.warn:C.surface}" stroke-width="2"/>`;});
  s+=`<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/></svg>`;
  el.innerHTML=s;const svg=el.querySelector("svg");
  function move(ev){const r=svg.getBoundingClientRect();const px=(ev.clientX-r.left)*(W/r.width);let best=0,bd=1e9;sorted.forEach((p,j)=>{const d=Math.abs(x(p.t)-px);if(d<bd){bd=d;best=j;}});const p=sorted[best];
    svg.querySelectorAll("circle").forEach(c=>c.setAttribute("r",+c.dataset.j===best?"7":c.dataset.r));
    showTip(`<div class="t">${dLong(new Date(p.t))}</div><b>${fmt(p.v,o.dec)} ${esc(o.unit)}</b>${p.unv?' <span class="dagger">†</span>':""}<div style="color:var(--mute)">${esc(p.lab)}</div>`,ev.clientX,ev.clientY);}
  svg.addEventListener("pointermove",move);svg.addEventListener("pointerdown",move);svg.addEventListener("pointerleave",()=>{svg.querySelectorAll("circle").forEach(c=>c.setAttribute("r",c.dataset.r));hideTip();});
}

/* ================= Topographic contour canvas ================= */
const Contour=(function(){
  let cv=null,raf=0,z=0,last=0;
  const P=new Uint8Array(512);(function(){const p=[...Array(256).keys()];let s=7;for(let i=255;i>0;i--){s=(s*16807)%2147483647;const j=s%(i+1);[p[i],p[j]]=[p[j],p[i]];}for(let i=0;i<512;i++)P[i]=p[i&255];})();
  const fade=t=>t*t*t*(t*(t*6-15)+10),lerp=(a,b,t)=>a+(b-a)*t;
  function grad(h,x,y,z){const u=(h&15)<8?x:y,v=(h&15)<4?y:((h&15)===12||(h&15)===14?x:z);return ((h&1)?-u:u)+((h&2)?-v:v);}
  function noise(x,y,z){const X=Math.floor(x)&255,Y=Math.floor(y)&255,Z=Math.floor(z)&255;x-=Math.floor(x);y-=Math.floor(y);z-=Math.floor(z);const u=fade(x),v=fade(y),w=fade(z);
    const A=P[X]+Y,AA=P[A]+Z,AB=P[A+1]+Z,B=P[X+1]+Y,BA=P[B]+Z,BB=P[B+1]+Z;
    return lerp(lerp(lerp(grad(P[AA],x,y,z),grad(P[BA],x-1,y,z),u),lerp(grad(P[AB],x,y-1,z),grad(P[BB],x-1,y-1,z),u),v),lerp(lerp(grad(P[AA+1],x,y,z-1),grad(P[BA+1],x-1,y,z-1),u),lerp(grad(P[AB+1],x,y-1,z-1),grad(P[BB+1],x-1,y-1,z-1),u),v),w);}
  function draw(){
    if(!cv||!cv.isConnected)return;const ctx=cv.getContext("2d");const dpr=Math.min(2,devicePixelRatio||1);
    const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;if(cv.width!==Math.round(w*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const cell=14,cols=Math.ceil(w/cell)+1,rows=Math.ceil(h/cell)+1,f=[];
    for(let j=0;j<rows;j++){const r=[];for(let i=0;i<cols;i++){const nx=i*cell/220,ny=j*cell/220;r.push(noise(nx,ny,z)+.5*noise(nx*2.1,ny*2.1,z+9));}f.push(r);}
    const levels=11;ctx.lineWidth=1;
    for(let l=0;l<levels;l++){const th=-.75+l*1.5/levels;ctx.strokeStyle=C.contour;ctx.globalAlpha=l%4===0?1:.6;ctx.lineWidth=l%4===0?1.3:.8;ctx.beginPath();
      for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){const a=f[j][i],b=f[j][i+1],c=f[j+1][i+1],d=f[j+1][i];let k=0;if(a>th)k|=8;if(b>th)k|=4;if(c>th)k|=2;if(d>th)k|=1;if(k===0||k===15)continue;
        const x0=i*cell,y0=j*cell,ip=(p,q)=>(th-p)/(q-p);
        const T=[x0+cell*ip(a,b),y0],R=[x0+cell,y0+cell*ip(b,c)],B=[x0+cell*ip(d,c),y0+cell],Lp=[x0,y0+cell*ip(a,d)];
        const seg=(p,q)=>{ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);};
        switch(k){case 1:case 14:seg(Lp,B);break;case 2:case 13:seg(B,R);break;case 3:case 12:seg(Lp,R);break;case 4:case 11:seg(T,R);break;case 5:seg(Lp,T);seg(B,R);break;case 6:case 9:seg(T,B);break;case 7:case 8:seg(Lp,T);break;case 10:seg(T,R);seg(Lp,B);break;}}
      ctx.stroke();}
    ctx.globalAlpha=1;
  }
  function loop(t){raf=requestAnimationFrame(loop);if(document.hidden)return;if(t-last<70)return;last=t;z+=.0035;draw();}
  return {mount(el){cv=el;cancelAnimationFrame(raf);draw();if(!matchMedia("(prefers-reduced-motion: reduce)").matches)raf=requestAnimationFrame(loop);},redraw:draw};
})();

/* ================= TODAY ================= */
function renderToday(){
  const el=$("#v-today");const n=D.weeks.length,li=n-1,w=D.weeks[li];
  const dob=iso(L.dob);const age=ageAt(w.date,dob);
  const wt=latest("weight"),wt0=first("weight"),wtp=prevOf("weight",wt.i);
  const ba=latest("bodyAge"),ba0=first("bodyAge");const age0=ba0?ageAt(D.weeks[ba0.i].date,dob):age;
  const evNote=w.note?`<span class="chip flag">⚑ ${esc(w.note)}</span>`:"";
  // Where the weight went: split of change into fat, muscle, other
  const fi=firstIdx(D.weeks.map((_,i)=>compAt(i))),la=lastIdx(D.weeks.map((_,i)=>compAt(i)));
  const c0=compAt(fi),c1=compAt(la);let splitHTML="";
  if(c0&&c1){const parts=[["Fat",c1.fat-c0.fat,C.coral],["Skeletal muscle",c1.muscle-c0.muscle,C.teal],["Water, organs, bone",c1.other-c0.other,C.violet]];
    const tot=c1.w-c0.w;const losses=parts.filter(p=>p[1]<0);const lossSum=losses.reduce((a,p)=>a-p[1],0)||1;
    const fatShare=Math.round((c0.fat-c1.fat)/Math.max(.01,c0.w-c1.w)*100);
    splitHTML=`<div class="split"><div class="eyebrow">Where the ${fmt(Math.abs(tot),1)} kg went · W${D.weeks[fi].n} → W${D.weeks[la].n}</div>
      <div class="bar" role="img" aria-label="Weight change split into fat, muscle and other">${losses.map(p=>`<i style="width:${(-p[1]/lossSum*100).toFixed(1)}%;background:${p[2]}" title="${esc(p[0])}"></i>`).join("")}</div>
      <div class="rows">${parts.map(p=>`<div><span class="sw" style="background:${p[2]};margin-right:6px"></span>${esc(p[0])}<b class="num">${p[1]>0?"+":"−"}${fmt(Math.abs(p[1]),1)} kg</b></div>`).join("")}</div>
      <p class="note" style="margin-top:8px">${tot<0&&fatShare>0?`<b>${fatShare}%</b> of the weight you lost was fat.`:""} Fat and muscle kilos are your weight × the scale’s fat % and muscle %.</p></div>`;}
  const kpiHTML=KPI_KEYS.filter(k=>D.series[k]&&latest(k)).map(k=>{
    const M=MET[k],l=latest(k),f=first(k),p=prevOf(k,l.i);const dBase=l.v-f.v,dW=p?l.v-p.v:null;
    return `<button class="card kpi" type="button" data-goto="${k}" aria-label="${esc(M.label)} ${fmt(l.v,M.dec)} ${esc(M.unit)}. Open trend">
      <div class="row"><span class="lbl">${esc(M.label)}</span>${deltaHTML(dBase,M.dir,M.dec,"")}</div>
      <div class="val num">${fmt(l.v,M.dec)}<small>${esc(M.unit)}</small></div>
      ${spark(seriesOf(k),metCol(M))}
      <div class="row"><span class="wow">vs last log</span>${deltaHTML(dW,M.dir,M.dec,"")}</div></button>`;}).join("");
  // Long arc points
  const jPts=[];L.scans.dexa.forEach(s=>{if(!s.unverified)jPts.push({t:iso(s.date).getTime(),v:s.weight,lab:"DEXA scan · "+(s.lab||s.src),big:true,color:C.teal});});
  jPts.push({t:iso("2024-03-08").getTime(),v:75,lab:"Treadmill test record · Prima Diagnostics",color:C.amber});
  jPts.push({t:iso(L.scans.bia2025.date).getTime(),v:L.scans.bia2025.weight,lab:"NURA body composition (BIA)",color:C.amber});
  D.weeks.forEach((wk,i)=>{const v=D.series.weight[i];if(v!=null)jPts.push({t:wk.date.getTime(),v,lab:(wk.src==="app"?"App check-in · W":"Weekly log · W")+wk.n,sm:true});});
  jPts.sort((a,b)=>a.t-b.t);const jFirst=jPts[0],jLast=jPts[jPts.length-1];
  // Data health
  const iss=D.issues.map(x=>x.k==="date"?`<li>W${x.week} date reads <b>${esc(x.raw)}</b>; shown as ${esc(x.fixed)} to keep the weekly sequence.</li>`:`<li>W${x.week} ${esc((MET[x.k]||{label:x.k}).label)}: <b>“${esc(x.raw)}”</b> isn’t a number, so it’s left blank. Fix it in the sheet and the next sync picks it up.</li>`).join("");
  const now=new Date();const daysSince=Math.floor((now-w.date)/DAY);
  const gap=daysSince>10?`<li>Last log is <b>W${w.n} (${dLong(w.date)})</b>, ${daysSince} days ago. Add a check-in in the <a href="#log" style="color:var(--teal)">Log</a> tab or update the sheet.</li>`:"";
  const shadow=D.shadowed.length?`<li>${D.shadowed.length} app check-in${D.shadowed.length>1?"s fall":" falls"} inside weeks the sheet already covers, so the sheet values are shown.</li>`:"";
  el.innerHTML=`
  <div class="sechead"><div><div class="coord">Survey · ${D.weeks.length} weekly readings</div><h2>Today</h2></div><p>Week ${w.n} · ${dLong(w.date)}</p></div>
  <div class="card hero s8"><canvas id="topo" aria-hidden="true"></canvas>
    <div class="wk"><span class="chip mono">WEEK ${w.n} · ${dShort(w.date).toUpperCase()}</span>${w.src==="app"?'<span class="chip">Logged in app</span>':""}${evNote}</div>
    <div class="eyebrow">Body weight</div>
    <div class="bignum num">${fmt(wt.v,1)}<small>kg</small></div>
    <div class="heroDelta">${deltaHTML(wt.v-wt0.v,-1,1,"kg","since "+dShort(D.weeks[wt0.i].date))}${wtp?deltaHTML(wt.v-wtp.v,-1,1,"kg","vs last log"):""}</div>
    ${splitHTML}
  </div>
  <div class="card kpi s4"><div class="row"><span class="lbl">Body age · scale estimate</span>${deltaHTML(ba.v-ba0.v,-1,0,"yrs")}</div>
    <div class="val num">${fmt(ba.v,0)}<small>yrs</small></div>
    ${spark(seriesOf("bodyAge"),C.teal)}
    <p class="note" style="margin-top:6px">${ba.v<=age?"At or below your real age.":"Above your real age."} Started at ${fmt(ba0.v,0)} in W${D.weeks[ba0.i].n}.</p></div>
  <div class="kpis s12">${kpiHTML}</div>
  <div class="card s7"><div class="cardhead"><div><h3>Recomposition path</h3><p class="sub">Each dot is a week: body fat % across, skeletal muscle % up. Up and left is leaner and stronger.</p></div></div>
    <div class="chart" id="trajChart"></div>
    <div class="legend"><span><span class="sw" style="background:${mix(C.dim,C.teal,.15)}"></span>Earlier weeks</span><span><span class="sw" style="background:${C.teal}"></span>Recent weeks</span><span><span class="sw ln" style="background:${C.fg}"></span>3-week average path</span><span><span class="sw" style="background:transparent;box-shadow:inset 0 0 0 2px ${C.amber};border-radius:50%"></span>Event week</span></div></div>
  <div class="card s5"><div class="cardhead"><div><h3>Goal forecast</h3><p class="sub">Trend of the last 12 logs, projected forward</p></div>
    <div class="seg" role="group" aria-label="Forecast metric">${["weight","fat","waist"].map(k=>`<button type="button" data-fc="${k}" aria-pressed="${S.fcMetric===k}">${k==="fat"?"Body fat":MET[k].label.split(" ")[0]}</button>`).join("")}</div></div>
    <div class="chart" id="fcChart"></div><p class="note" id="fcText" style="margin-top:8px"></p></div>
  <div class="card s7"><div class="cardhead"><div><h3>The long arc · weight since ${dMY(new Date(jFirst.t))}</h3><p class="sub">DEXA scans, clinic records and weekly logs on one time axis</p></div>${deltaHTML(jLast.v-jFirst.v,-1,1,"kg")}</div>
    <div class="chart" id="jChart"></div>
    <div class="legend"><span><span class="sw" style="background:${C.teal};border-radius:50%"></span>DEXA scan</span><span><span class="sw" style="background:${C.amber};border-radius:50%"></span>Clinic record</span><span><span class="sw" style="background:${C.violet};border-radius:50%"></span>Weekly log</span></div></div>
  <div class="card health s5"><div class="cardhead"><div><h3>Data health</h3><p class="sub">What the last sync found</p></div><span class="status ${iss||gap?"warn":"good"}">${iss||gap?"▲ Check":"✓ Clean"}</span></div>
    <ul>${gap}${iss}${shadow}<li>The sheet syncs <b>every Monday, 7:00 PM IST</b> from ${esc(SHEET_NAME)}. App check-ins fill weeks the sheet hasn’t reached yet.</li></ul></div>`;
  Contour.mount($("#topo"));
  // gauge
  trajectory($("#trajChart"));
  forecast();
  timeChart($("#jChart"),{points:jPts,t0:new Date(new Date(jFirst.t).getFullYear(),new Date(jFirst.t).getMonth()-1,1),t1:new Date(new Date(jLast.t).getFullYear(),new Date(jLast.t).getMonth()+2,1),color:C.violet,unit:"kg",dec:1,height:190,aria:"Weight across all sources"});
  $$("[data-goto]",el).forEach(b=>b.addEventListener("click",()=>{S.metric=b.dataset.goto;go("trends");}));
  $$("[data-fc]",el).forEach(b=>b.addEventListener("click",()=>{S.fcMetric=b.dataset.fc;$$("[data-fc]",el).forEach(x=>x.setAttribute("aria-pressed",String(x===b)));forecast();}));
}
function gaugeSVG(el,o){
  const lo=Math.floor(Math.min(o.real,o.now,o.start)-4),hi=Math.ceil(Math.max(o.real,o.now,o.start)+4);
  const W=300,H=178,cx=150,cy=150,R=118;const ang=v=>Math.PI*(1-(v-lo)/(hi-lo));
  const pt=(v,r)=>[cx+r*Math.cos(ang(v)),cy-r*Math.sin(ang(v))];
  const arc=(a,b,r)=>{const p=pt(a,r),q=pt(b,r);return `M${p[0].toFixed(1)} ${p[1].toFixed(1)} A${r} ${r} 0 0 1 ${q[0].toFixed(1)} ${q[1].toFixed(1)}`;};
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Body age ${o.now}, real age ${o.real}, started at ${o.start}">`;
  s+=`<path d="${arc(lo,hi,R)}" fill="none" stroke="${C.line}" stroke-width="14" stroke-linecap="round"/>`;
  for(let v=lo;v<=hi;v++){const a=pt(v,R+12),b=pt(v,R+(v%5===0?20:16));s+=`<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${v%5===0?C.mute:C.line2}" stroke-width="1"/>`;if(v%5===0){const t=pt(v,R+31);s+=`<text x="${t[0].toFixed(1)}" y="${(t[1]+3).toFixed(1)}" text-anchor="middle" fill="${C.dim}" style="font-family:var(--f-mono)" font-size="9.5">${v}</text>`;}}
  // improvement span: start -> now (teal), remaining gap now -> real (coral) if above real
  s+=`<path d="${arc(Math.min(o.now,o.start),Math.max(o.now,o.start),R)}" fill="none" stroke="${C.teal}" stroke-opacity=".35" stroke-width="14"/>`;
  if(o.now>o.real)s+=`<path d="${arc(o.real,o.now,R)}" fill="none" stroke="${C.coral}" stroke-width="14" stroke-linecap="round"/>`;
  else s+=`<path d="${arc(o.now,o.real,R)}" fill="none" stroke="${C.teal}" stroke-width="14" stroke-linecap="round"/>`;
  const mk=(v,col,r1,r2,w)=>{const a=pt(v,r1),b=pt(v,r2);return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;};
  s+=mk(o.real,C.fg,R-16,R+16,2.5);
  const sp=pt(o.start,R);s+=`<circle cx="${sp[0].toFixed(1)}" cy="${sp[1].toFixed(1)}" r="5" fill="${C.surface}" stroke="${C.dim}" stroke-width="2"/>`;
  const np=pt(o.now,R);s+=`<circle cx="${np[0].toFixed(1)}" cy="${np[1].toFixed(1)}" r="9" fill="${C.teal}" stroke="${C.surface}" stroke-width="3"/>`;
  s+=`<text x="${cx}" y="${cy-30}" text-anchor="middle" fill="${C.fg}" style="font-family:var(--f-display)" font-size="54" font-weight="300">${fmt(o.now,0)}</text>`;
  s+=`<text x="${cx}" y="${cy-8}" text-anchor="middle" fill="${C.mute}" style="font-family:var(--f-body)" font-size="12">body age · real age ${o.real}</text>`;
  s+=`<text x="${cx}" y="${cy+18}" text-anchor="middle" fill="${C.dim}" style="font-family:var(--f-mono)" font-size="10">started at ${fmt(o.start,0)} (${esc(o.startLbl)})</text></svg>`;
  el.innerHTML=s;
}
function trajectory(el){
  const F=seriesOf("fat"),M=seriesOf("smWhole");const pts=[];D.weeks.forEach((w,i)=>{if(F[i]!=null&&M[i]!=null)pts.push({i,f:F[i],m:M[i]});});
  if(pts.length<2){el.innerHTML='<p class="note">Needs at least two weeks with both fat % and muscle %.</p>';return;}
  const W=Math.max(280,el.clientWidth||320),H=Math.round(Math.min(340,Math.max(240,W*.6))),m={t:16,r:16,b:34,l:42};
  const fx=ticks(Math.min(...pts.map(p=>p.f))-.4,Math.max(...pts.map(p=>p.f))+.4,5),my=ticks(Math.min(...pts.map(p=>p.m))-.3,Math.max(...pts.map(p=>p.m))+.3,4);
  const x=v=>m.l+(v-fx[0])*(W-m.l-m.r)/(fx[fx.length-1]-fx[0]),y=v=>m.t+(my[my.length-1]-v)*(H-m.t-m.b)/(my[my.length-1]-my[0]);
  const id=uid("tj");const N=pts.length;
  let s=`<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Weekly body fat percent against skeletal muscle percent"><defs><radialGradient id="${id}z" cx="0" cy="0" r="1"><stop offset="0" stop-color="${C.teal}" stop-opacity=".16"/><stop offset="1" stop-color="${C.teal}" stop-opacity="0"/></radialGradient><marker id="${id}a" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${C.fg}"/></marker></defs>`;
  s+=`<rect x="${m.l}" y="${m.t}" width="${(W-m.l-m.r)*.6}" height="${(H-m.t-m.b)*.6}" fill="url(#${id}z)"/>`;
  s+=`<text x="${m.l+8}" y="${m.t+14}" fill="${C.teal}" style="font-family:var(--f-mono)" font-size="10" letter-spacing="1">↖ LEANER &amp; STRONGER</text>`;
  s+=`<g class="grid">`;fx.forEach(t=>s+=`<line x1="${x(t)}" x2="${x(t)}" y1="${m.t}" y2="${H-m.b}"/>`);my.forEach(t=>s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(t)}" y2="${y(t)}"/>`);s+=`</g><g class="axis">`;
  fx.forEach(t=>s+=`<text x="${x(t)}" y="${H-16}" text-anchor="middle">${fmt(t,tickDec(fx))}</text>`);my.forEach(t=>s+=`<text x="${m.l-6}" y="${y(t)+3.5}" text-anchor="end">${fmt(t,tickDec(my))}</text>`);
  s+=`<text x="${W-m.r}" y="${H-2}" text-anchor="end">BODY FAT % →</text></g>`;
  // MA path
  const k=3,ma=[];for(let j=k-1;j<N;j++){const sl=pts.slice(j-k+1,j+1);ma.push([x(sl.reduce((a,p)=>a+p.f,0)/k),y(sl.reduce((a,p)=>a+p.m,0)/k)]);}
  if(ma.length>1)s+=`<path d="${smoothPath(ma)}" fill="none" stroke="${C.fg}" stroke-width="1.8" stroke-opacity=".75" marker-end="url(#${id}a)"/>`;
  pts.forEach((p,j)=>{const t=N>1?j/(N-1):1;const col=mix(mix(C.dim,C.surface2,.3),C.teal,.15+.85*t);const ev=D.weeks[p.i].note;s+=`<circle cx="${x(p.f).toFixed(1)}" cy="${y(p.m).toFixed(1)}" r="${j===N-1?7:4.5}" fill="${col}" stroke="${ev?C.amber:C.surface}" stroke-width="${ev?2:1.5}"/>`;});
  const p0=pts[0],pN=pts[N-1];
  s+=`<text x="${x(p0.f)+9}" y="${y(p0.m)+4}" fill="${C.mute}" style="font-family:var(--f-mono)" font-size="10.5">W${D.weeks[p0.i].n}</text>`;
  s+=`<text x="${x(pN.f)+11}" y="${y(pN.m)+4}" fill="${C.fg}" style="font-family:var(--f-mono)" font-size="11" font-weight="600">W${D.weeks[pN.i].n}</text>`;
  s+=`<text x="${m.l+4}" y="${H-m.b-6}" fill="${C.dim}" style="font-family:var(--f-mono)" font-size="9.5">MUSCLE % ↑</text>`;
  s+=`<g class="hd"></g><rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/></svg>`;
  el.innerHTML=s;const svg=el.querySelector("svg"),hd=svg.querySelector(".hd");
  svg.addEventListener("pointermove",ev=>{const r=svg.getBoundingClientRect();const px=(ev.clientX-r.left)*(W/r.width),py=(ev.clientY-r.top)*(H/r.height);let best=null,bd=1e9;pts.forEach(p=>{const d=(x(p.f)-px)**2+(y(p.m)-py)**2;if(d<bd){bd=d;best=p;}});if(!best)return;
    hd.innerHTML=`<circle cx="${x(best.f)}" cy="${y(best.m)}" r="9" fill="none" stroke="${C.fg}" stroke-width="1.5"/>`;const wk=D.weeks[best.i];
    showTip(`<div class="t">${esc(wkTitle(best.i))}</div><div class="r"><span class="sw" style="background:${C.coral}"></span>Body fat <b>${fmt(best.f,1)}%</b></div><div class="r"><span class="sw" style="background:${C.teal}"></span>Skeletal muscle <b>${fmt(best.m,1)}%</b></div>${wk.note?`<div style="color:var(--warn-ink);margin-top:4px">⚑ ${esc(wk.note)}</div>`:""}`,ev.clientX,ev.clientY);});
  svg.addEventListener("pointerleave",()=>{hd.innerHTML="";hideTip();});
}
function forecast(){
  const el=$("#fcChart");if(!el)return;const k=S.fcMetric,M=MET[k];const vals=seriesOf(k);const goal=GOALS[k];
  const idx=[];vals.forEach((v,i)=>{if(v!=null)idx.push(i);});const use=idx.slice(-12);
  const xs=use.map(i=>(D.weeks[i].date-D.weeks[use[0]].date)/(7*DAY)),ys=use.map(i=>vals[i]);const lr=linreg(xs,ys);
  const li=idx[idx.length-1],lastD=D.weeks[li].date,cur=vals[li];
  const horizon=16;const n=D.weeks.length;const tot=n+horizon;
  const labels=[];for(let i=0;i<tot;i++)labels.push(i<n?"W"+D.weeks[i].n:"W"+(D.weeks[n-1].n+(i-n+1)));
  const actual=vals.concat(new Array(horizon).fill(null));
  let proj=new Array(tot).fill(null),eta=null,txt="";
  const xAt=i=>xs[xs.length-1]+(i-li)*1;
  const fitAt=i=>lr.a+lr.b*xAt(i);
  if(lr){for(let i=li;i<tot;i++)proj[i]=i===li?cur:cur+(fitAt(i)-fitAt(li));
    const slope=lr.b;const toward=goal!=null&&(goal-cur)*slope>0;
    if(goal!=null&&Math.abs(goal-cur)<(M.dec?0.05:0.5))txt=`You’re at your ${esc(M.label.toLowerCase())} goal of ${fmt(goal,M.dec)} ${esc(M.unit)}.`;
    else if(toward){const wks=(goal-cur)/slope;eta=new Date(lastD.getTime()+wks*7*DAY);txt=`At the recent pace (${slope<0?"−":"+"}${fmt(Math.abs(slope),2)} ${esc(M.unit)} a week) you reach <b>${fmt(goal,M.dec)} ${esc(M.unit)}</b> around <b>${dLong(eta)}</b>${GOALS.date?(eta<=iso(GOALS.date)?`, before your ${dMY(iso(GOALS.date))} target.`:`, after your ${dMY(iso(GOALS.date))} target.`):"."}`;}
    else txt=`The last 12 logs trend ${slope>0?"up":"down"} (${slope<0?"−":"+"}${fmt(Math.abs(slope),2)} ${esc(M.unit)} a week), away from your goal of ${fmt(goal,M.dec)} ${esc(M.unit)}.`;
    txt+=` <span style="color:var(--dim)">Projection starts from your last log on ${dShort(lastD)}. Change goals in Log.</span>`;}
  const cone=(x,y,W,H,m)=>{if(!lr)return "";const up=[],dn=[];for(let i=li;i<tot;i++){const c=cur+(fitAt(i)-fitAt(li));const e=lr.sd*Math.sqrt((i-li)*.6+ (i>li?1:0)*.4)*1.2;up.push([x(i),y(c+e)]);dn.push([x(i),y(c-e)]);}return `<path d="M${up.map(p=>p[0].toFixed(1)+" "+p[1].toFixed(1)).join(" L")} L${dn.reverse().map(p=>p[0].toFixed(1)+" "+p[1].toFixed(1)).join(" L")}Z" fill="${metCol(M)}" fill-opacity=".1"/>`;};
  const ext=[];if(goal!=null)ext.push(goal);if(lr)ext.push(cur+(fitAt(tot-1)-fitAt(li)));
  lineChart(el,{series:[{name:M.label,color:metCol(M),values:actual,area:true},{name:"Projection",color:metCol(M),values:proj,dash:true,ghost:true,thin:true,noTip:false}],labels,n:tot,unit:M.unit,dec:M.dec,height:200,band:cone,extraVals:ext,
    hlines:goal!=null?[{v:goal,color:C.amber,label:"goal"}]:[],aria:M.label+" forecast",tipTitle:i=>i<n?wkTitle(i):`Projected · ${labels[i]}`,r:44});
  $("#fcText").innerHTML=txt;
}

/* ================= BODY ================= */
const FIG={
  trunk:"M70 80 C84 72 116 72 130 80 C140 84 146 90 147 102 C148 130 140 150 136 172 C134 188 138 206 140 224 L141 244 C128 249 112 251 100 247 C88 251 72 249 59 244 L60 224 C62 206 66 188 64 172 C60 150 52 130 53 102 C54 90 60 84 70 80 Z",
  arm:"M53 94 C44 96 38 105 37 119 C35 139 34 153 33 169 C31 191 27 212 25 233 C27 240 35 241 38 236 C41 214 45 194 48 174 C51 158 54 142 55 126 C56 114 56 102 53 94 Z",
  leg:"M60 240 C72 248 88 252 98 249 C99 281 97 305 95 331 C93 361 91 391 89 418 C84 424 76 424 72 418 C70 391 66 363 65 333 C63 301 59 271 60 240 Z"
};
const REG_NAMES={trunk:"Trunk",armR:"Right arm",armL:"Left arm",legR:"Right leg",legL:"Left leg"};
function figureSVG(vals,colFn,labels,sel){
  const id=uid("fg");const mirror='transform="matrix(-1 0 0 1 200 0)"';const skin=mix(C.surface2,C.line2,.4);
  const regions=[["trunk",FIG.trunk,""],["armR",FIG.arm,""],["armL",FIG.arm,mirror],["legR",FIG.leg,""],["legL",FIG.leg,mirror]];
  let g=`<defs><radialGradient id="${id}glow" cx="50%" cy="45%" r="50%"><stop offset="0" stop-color="${C.teal}" stop-opacity=".12"/><stop offset="1" stop-color="${C.teal}" stop-opacity="0"/></radialGradient>
    <pattern id="${id}topo" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 6 Q3 3 6 6 T12 6" fill="none" stroke="${C.fg}" stroke-opacity=".10" stroke-width=".8"/></pattern>
    <clipPath id="${id}clip"><ellipse cx="100" cy="40" rx="20" ry="25"/><path d="${FIG.trunk}"/><path d="${FIG.arm}"/><path d="${FIG.arm}" ${mirror}/><path d="${FIG.leg}"/><path d="${FIG.leg}" ${mirror}/></clipPath>
    <linearGradient id="${id}scan" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.teal}" stop-opacity="0"/><stop offset=".85" stop-color="${C.teal}" stop-opacity=".35"/><stop offset="1" stop-color="${C.fg}" stop-opacity=".8"/></linearGradient></defs>
    <ellipse cx="180" cy="215" rx="160" ry="220" fill="url(#${id}glow)"/>
    <g transform="translate(80,6)">
    <ellipse cx="100" cy="40" rx="20" ry="25" fill="${skin}"/><path d="M92 63 h16 v14 q-8 4 -16 0z" fill="${skin}"/>
    <ellipse cx="30" cy="248" rx="7" ry="11" fill="${skin}"/><ellipse cx="170" cy="248" rx="7" ry="11" fill="${skin}"/>
    <ellipse cx="80" cy="430" rx="11" ry="6" fill="${skin}"/><ellipse cx="120" cy="430" rx="11" ry="6" fill="${skin}"/>`;
  regions.forEach(([k,d,tr])=>{g+=`<path class="region${sel===k?" sel":""}" data-r="${k}" d="${d}" ${tr} fill="${colFn(vals[k])}"/>`;});
  g+=`<g clip-path="url(#${id}clip)" pointer-events="none"><rect x="0" y="0" width="200" height="440" fill="url(#${id}topo)"/><rect class="scanline" x="0" y="-26" width="200" height="26" fill="url(#${id}scan)"/></g></g>`;
  let lab="";
  (labels||[]).forEach(t=>{const left=t.side==="L";const tx=t.x+80,lx=left?6:354;
    lab+=`<line x1="${tx}" y1="${t.y+6}" x2="${left?78:282}" y2="${t.y+6}" stroke="${C.dim}" stroke-width="1" stroke-dasharray="2 2"/><circle cx="${tx}" cy="${t.y+6}" r="3" fill="${C.fg}"/>
    <text x="${lx}" y="${t.y+1}" text-anchor="${left?"start":"end"}" fill="${C.mute}" style="font-family:var(--f-mono)" font-size="9" letter-spacing=".8">${esc(t.k)}</text>
    <text x="${lx}" y="${t.y+19}" text-anchor="${left?"start":"end"}" fill="${C.fg}" style="font-family:var(--f-display)" font-size="16" font-weight="500">${esc(t.v)}</text>
    ${t.d?`<text x="${lx}" y="${t.y+33}" text-anchor="${left?"start":"end"}" fill="${t.dc||C.mute}" style="font-family:var(--f-body)" font-size="10.5" font-weight="600">${esc(t.d)}</text>`:""}`;});
  return `<svg viewBox="0 0 360 450" role="img" aria-label="Body map">${g}${lab}</svg>`;
}
function renderBody(){
  const el=$("#v-body");const n=D.weeks.length;if(S.wk==null||S.wk>n-1)S.wk=n-1;const i=S.wk;const w=D.weeks[i];
  const srcBtns=`<div class="seg" role="group" aria-label="Data source"><button type="button" data-src="weekly" aria-pressed="${S.bodySrc==="weekly"}">Weekly scale</button><button type="button" data-src="dexa" aria-pressed="${S.bodySrc==="dexa"}">DEXA scans</button><button type="button" data-src="tape" aria-pressed="${S.bodySrc==="tape"}">Tape</button></div>`;
  let figure="",below="",legend="",title="",sub="";
  const dS=(k,j)=>{const a=seriesOf(k);const f=firstIdx(a);if(a[j]==null||f<0)return null;return a[j]-a[f];};
  const dcol=(d,dir)=>judge(d,dir)==="good"?"var(--good-ink)":judge(d,dir)==="bad"?"var(--bad-ink)":C.mute;
  if(S.bodySrc==="weekly"){
    const mode=S.bodyMode;const fatMode=mode!=="muscle";const pre=fatMode?"sf":"sm";const dir=fatMode?-1:1;
    const v=k=>seriesOf(pre+k)[i];const d=k=>dS(pre+k,i);
    let colFn,vals;
    if(mode==="change"){vals={trunk:dS("sfTrunk",i),armR:dS("sfArms",i),armL:dS("sfArms",i),legR:dS("sfLegs",i),legL:dS("sfLegs",i)};colFn=x=>x==null?C.surface2:divRamp(x/3);}
    else{const dom=fatMode?[10,28]:[20,55];vals={trunk:v("Trunk"),armR:v("Arms"),armL:v("Arms"),legR:v("Legs"),legL:v("Legs")};colFn=x=>x==null?C.surface2:ramp(fatMode?"fat":"muscle",(x-dom[0])/(dom[1]-dom[0]));
      legend=`<div class="legendBar"><span>${dom[0]}%</span><div class="grad" style="background:linear-gradient(90deg,${ramp(fatMode?"fat":"muscle",0)},${ramp(fatMode?"fat":"muscle",.55)},${ramp(fatMode?"fat":"muscle",1)})"></div><span>${dom[1]}%</span></div>`;}
    if(mode==="change")legend=`<div class="legendBar"><span>−3 pts</span><div class="grad" style="background:linear-gradient(90deg,${divRamp(-1)},${divRamp(0)},${divRamp(1)})"></div><span>+3 pts</span></div>`;
    const P=mode==="change"?"sf":pre;
    const lbl=(k,name,x,y,side)=>{const val=seriesOf(P+k)[i],dd=dS(P+k,i);const f0=firstIdx(seriesOf(P+k));return {k:name.toUpperCase(),v:mode==="change"?(dd==null?"—":(dd>0?"+":"−")+fmt(Math.abs(dd),1)+" pts"):fmt(val,1)+"%",d:dd==null?"":mode==="change"?`now ${fmt(val,1)}% fat`:`${arrow(dd)} ${fmt(Math.abs(dd),1)} since W${D.weeks[f0].n}`,dc:mode==="change"?C.mute:dcol(dd,P==="sf"?-1:1),x,y,side};};
    figure=figureSVG(vals,colFn,[lbl("Arms","Arms",33,150,"L"),lbl("Legs","Legs",80,330,"L"),lbl("Trunk","Trunk",120,140,"R"),lbl("Whole","Whole body",128,250,"R")],S.region);
    title=mode==="change"?"Where fat came off":fatMode?"Subcutaneous fat by region":"Skeletal muscle by region";
    sub=mode==="change"?`Change in subcutaneous fat % since W${D.weeks[firstIdx(seriesOf("sfTrunk"))].n} · teal = less fat`:`Smart-scale segmental reading · ${wkTitle(i)}`;
    below=`<div class="scrub"><button class="iconbtn" type="button" id="playBtn" aria-label="${S.playing?"Pause":"Play"} week by week">${S.playing?'<svg width="14" height="14" viewBox="0 0 14 14"><rect x="2" y="1" width="3.5" height="12" rx="1" fill="currentColor"/><rect x="8.5" y="1" width="3.5" height="12" rx="1" fill="currentColor"/></svg>':'<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 1.5v11l9.5-5.5z" fill="currentColor"/></svg>'}</button>
      <input type="range" id="wkRange" min="0" max="${n-1}" value="${i}" aria-label="Week"><span class="mono" style="font-size:12px;min-width:44px;text-align:right">W${w.n}</span></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;flex-wrap:wrap"><div class="seg" role="group" aria-label="Metric"><button type="button" data-bm="fat" aria-pressed="${mode==="fat"}">Fat</button><button type="button" data-bm="muscle" aria-pressed="${mode==="muscle"}">Muscle</button><button type="button" data-bm="change" aria-pressed="${mode==="change"}">Change</button></div>${w.note?`<span class="chip flag">⚑ ${esc(w.note)}</span>`:""}</div>`;
  } else if(S.bodySrc==="dexa"){
    // Every DEXA scan is selectable. Scans without per-region numbers (Sep 2026 RxDx) colour the figure by whole-body fat %.
    const sc=L.scans.dexa.filter(x=>!x.unverified||S.unv);const yi=Math.min(S.dexaIdx??sc.length-1,sc.length-1);const s=sc[yi];
    const base=sc.find(x=>x.regions);const prev=yi>0?sc[yi-1]:null;const dom=[20,45];const colFn=x=>x==null?C.surface2:ramp("fat",(x-dom[0])/(dom[1]-dom[0]));
    if(s.regions){
      const vals={trunk:s.regions.trunk,armR:s.regions.armR,armL:s.regions.armL,legR:s.regions.legR,legL:s.regions.legL};
      const lb=(key,name,x,y,side)=>{const d=base&&s!==base?s.regions[key]-base.regions[key]:null;return {k:name,v:fmt(s.regions[key],1)+"%",d:d==null?"":`${arrow(d)} ${fmt(Math.abs(d),1)} vs ${base.date.slice(0,4)}`,dc:dcol(d,-1),x,y,side};};
      figure=figureSVG(vals,colFn,[lb("armR","R ARM",33,150,"L"),lb("legR","R LEG",80,330,"L"),lb("trunk","TRUNK",120,140,"R"),lb("armL","L ARM",167,200,"R"),lb("legL","L LEG",120,330,"R")],S.region);
      title="DEXA regional fat";sub=`Tissue % fat · ${dLong(iso(s.date))} · ${esc(s.src.split(" (")[0])}`;
    } else {
      const vals={trunk:s.bf,armR:s.bf,armL:s.bf,legR:s.bf,legL:s.bf};const pv=prev?dMY(iso(prev.date)):"";
      const wl=(k,v,unit,dec,pk,dir,x,y,side)=>{const d=prev&&prev[pk]!=null&&s[pk]!=null?s[pk]-prev[pk]:null;return {k,v:fmt(v,dec)+unit,d:d==null?"":`${arrow(d)} ${fmt(Math.abs(d),dec)}${unit==="%"?" pts":unit} vs ${pv}`,dc:dcol(d,dir),x,y,side};};
      figure=figureSVG(vals,colFn,[wl("BODY FAT",s.bf,"%",1,"bf",-1,33,150,"L"),wl("FAT MASS",s.fatKg," kg",1,"fatKg",-1,80,330,"L"),wl("LEAN MASS",s.leanKg," kg",1,"leanKg",1,120,140,"R"),wl("VISCERAL FAT",s.vat," cm²",0,"vat",-1,120,330,"R")],S.region);
      title="DEXA whole-body fat";sub=`${dLong(iso(s.date))} · ${esc(s.lab||s.src.split(" (")[0])} · whole body only, so every region shows the same ${fmt(s.bf,1)}%`;
    }
    legend=`<div class="legendBar"><span>${dom[0]}%</span><div class="grad" style="background:linear-gradient(90deg,${ramp("fat",0)},${ramp("fat",.55)},${ramp("fat",1)})"></div><span>${dom[1]}%</span></div>`;
    below=`<div class="seg" role="group" aria-label="Scan" style="margin-top:10px">${sc.map((x,j)=>`<button type="button" data-dx="${j}" aria-pressed="${j===yi}">${dMY(iso(x.date))}${x.regions?"":" *"}</button>`).join("")}</div>${s.regions?"":`<p class="note" style="margin-top:8px"><b>*</b> ${esc(dMY(iso(s.date)))} ${esc(s.lab||"")}: these whole-body values come from your project notes. The arm, leg and trunk split is in the RxDx report PDF, which isn’t in your Drive or email yet. Add it and each region fills in.</p>`}`;
  } else {
    const t=k=>{const a=seriesOf(k);const li=lastIdx(a.slice(0,i+1));return li<0?null:{v:a[li],d:a[li]-a[firstIdx(a)]};};
    const vals={trunk:null,armR:null,armL:null,legR:null,legL:null};
    const tl=(k,name,x,y,side,dir)=>{const r=t(k);if(!r)return {k:name,v:"—",x,y,side};return {k:name,v:fmt(r.v,1)+'"',d:`${arrow(r.d)} ${fmt(Math.abs(r.d),1)}" since first`,dc:dcol(r.d,dir),x,y,side};};
    figure=figureSVG(vals,()=>mix(C.surface2,C.violet,.25),[tl("bicepsR","R BICEPS",38,112,"L",1),tl("forearmR","R FOREARM",32,186,"L",0),tl("thighR","R THIGH",80,262,"L",0),tl("calfR","R CALF",82,356,"L",0),tl("chest","CHEST",120,100,"R",0),tl("waist","WAIST",128,180,"R",-1),tl("thighL","L THIGH",120,262,"R",0),tl("calfL","L CALF",118,356,"R",0)]);
    title="Tape measurements";sub=`Latest reading up to W${w.n} · inches`;
    below=`<div class="scrub"><span></span><input type="range" id="wkRange" min="0" max="${n-1}" value="${i}" aria-label="Week"><span class="mono" style="font-size:12px;min-width:44px;text-align:right">W${w.n}</span></div><p class="note" style="margin-top:8px">Calf and forearm logging starts at W29. Left biceps and forearm are in Trends.</p>`;
  }
  // Region slope: first vs selected week, fat and muscle
  const slope=["Whole","Trunk","Arms","Legs"].map(k=>{const fa=seriesOf("sf"+k),mu=seriesOf("sm"+k);const f0=fa[firstIdx(fa)],m0=mu[firstIdx(mu)];
    const row=(a,b,lo,hi,col,dir,unit)=>{if(a==null||b==null)return "";const px=v=>((v-lo)/(hi-lo)*100).toFixed(1);const d=b-a;return `<div style="position:relative;height:16px"><div style="position:absolute;left:0;right:0;top:7px;height:2px;background:var(--line)"></div><div style="position:absolute;top:7px;height:2px;left:${Math.min(px(a),px(b))}%;width:${Math.abs(px(b)-px(a))}%;background:${col}"></div><div title="Start" style="position:absolute;top:3px;left:calc(${px(a)}% - 5px);width:10px;height:10px;border-radius:50%;border:2px solid ${col};background:var(--surface)"></div><div title="Now" style="position:absolute;top:2px;left:calc(${px(b)}% - 6px);width:12px;height:12px;border-radius:50%;background:${col}"></div></div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--mute)"><span class="num">${fmt(a,1)} → <b style="color:var(--fg)">${fmt(b,1)}${unit}</b></span>${deltaHTML(d,dir,1,"pts")}</div>`;};
    return `<div class="r"><b>${k==="Whole"?"Whole body":k}</b><div style="display:grid;gap:6px">${row(f0,fa[i],10,30,C.coral,-1,"% fat")}${row(m0,mu[i],20,55,C.teal,1,"% muscle")}</div></div>`;}).join("");
  const dx=L.scans.dexa;const showDx=dx.filter(s=>!s.unverified||S.unv);
  const row=(name,key,dec,unit,dir)=>`<tr><td>${name}</td>${showDx.map((s,j)=>{const v=s[key],pv=j>0?showDx[j-1][key]:null;const dd=(v!=null&&pv!=null)?`<div class="dd">${deltaHTML(v-pv,dir,dec,"")}</div>`:"";return `<td class="num${j===showDx.length-1?" now":""}">${v!=null?fmt(v,dec)+(unit||""):"—"}${s.unverified?' <span class="dagger">†</span>':""}${dd}</td>`;}).join("")}</tr>`;
  const labsUsed=[...new Set(showDx.map(s=>s.lab||"DEXA"))];
  const dxNote=showDx.find(s=>s.fromNotes);
  const bia=L.scans.bia2025;const yA=+showDx[0].date.slice(0,4),yB=Math.max(+showDx[showDx.length-1].date.slice(0,4),bia?+bia.date.slice(0,4):0);
  const yrs=[];for(let y=yA;y<=yB;y++)yrs.push(y);
  const strip=`<div class="yrStrip" style="--n:${yrs.length}" role="list" aria-label="Body composition scans by year"><i style="left:calc(50% / ${yrs.length});right:calc(50% / ${yrs.length})"></i>${yrs.map(y=>{const d=showDx.filter(s=>s.date.startsWith(String(y)));const b=bia&&bia.date.startsWith(String(y))?bia:null;
    if(d.length){const s=d[d.length-1];return `<div class="y dexa" role="listitem"><span class="yy">${y}</span><span class="dt"></span><span class="v num">${fmt(s.bf,1)}%</span><span class="k">DEXA · ${esc(s.lab||"")}${s.fromNotes?"*":""}</span></div>`;}
    if(b)return `<div class="y bia" role="listitem"><span class="yy">${y}</span><span class="dt"></span><span class="v num">${fmt(b.bf,1)}%</span><span class="k">Scale (BIA)</span></div>`;
    return `<div class="y none" role="listitem"><span class="yy">${y}</span><span class="dt"></span><span class="v">—</span><span class="k">No scan</span></div>`;}).join("")}</div>`;
  el.innerHTML=`
  <div class="sechead"><div><div class="coord">Regional survey</div><h2>Body map</h2></div><p>Where the change is happening</p></div>
  <div class="card s7"><div class="cardhead"><div><h3>${title}</h3><p class="sub">${sub}</p></div></div>
    <div style="margin-bottom:6px">${srcBtns}</div>
    <div class="figWrap">${figure}</div>${legend}${below}</div>
  <div class="card s5"><div class="cardhead"><div><h3>Region change since W${D.weeks[0].n}</h3><p class="sub">Hollow dot = first log, solid = W${w.n}</p></div></div>
    <div class="slope">${slope}</div>
    <div class="cardhead" style="margin:20px 0 6px"><div><h3>Clinical DEXA, year over year</h3><p class="sub">${showDx.length} whole-body scans · ${esc(labsUsed.join(" & "))} · % = total body fat</p></div></div>
    ${strip}
    <div class="tblWrap"><table class="dexaTbl"><thead><tr><th>Measure</th>${showDx.map((s,j)=>`<th${j===showDx.length-1?' class="now"':""}>${dMY(iso(s.date))}<span class="lab">${esc(s.lab||"")}${s.fromNotes?"*":""}</span></th>`).join("")}</tr></thead><tbody>
      ${row("Weight","weight",1," kg",-1)}${row("Body fat","bf",1,"%",-1)}${row("Fat mass","fatKg",1," kg",-1)}${row("Lean mass","leanKg",1," kg",1)}${row("Bone mineral","boneKg",2," kg",1)}${row("Visceral fat area","vat",0," cm²",-1)}${row("Fat mass index","fmi",2,"",-1)}${row("Appendicular lean/h²","almi",1,"",1)}${row("Android/gynoid","ag",2,"",-1)}
    </tbody></table></div>
    <p class="note" style="margin-top:10px">Small arrows show the change from the previous scan.${dxNote?` <b>*</b> ${esc(dMY(iso(dxNote.date)))} values are from your project notes. Your RxDx invoice confirms the whole-body DEXA, but the report PDF is not uploaded yet. RxDx entered your height as ${dxNote.heightCm} cm (NURA used 175), which lifts fat mass index and lean/h² a little: at 175 cm they would be about ${fmt(dxNote.fatKg/1.75/1.75,1)} and ${fmt(dxNote.almi*Math.pow(dxNote.heightCm/175,2),1)}. Different clinics use different machines, so read the 2023 → 2026 lean-mass jump with care.`:""} There was no scan in 2024. Dec 2025 was a smart-scale (BIA) reading, so it sits in the strip but not in the table: the two methods are not comparable.</p></div>`;
  $$("[data-src]",el).forEach(b=>b.addEventListener("click",()=>{S.bodySrc=b.dataset.src;stopPlay();renderBody();}));
  $$("[data-bm]",el).forEach(b=>b.addEventListener("click",()=>{S.bodyMode=b.dataset.bm;renderBody();}));
  $$("[data-dx]",el).forEach(b=>b.addEventListener("click",()=>{S.dexaIdx=+b.dataset.dx;renderBody();}));
  const rg=$("#wkRange");if(rg)rg.addEventListener("input",()=>{S.wk=+rg.value;stopPlay();renderBody();$("#wkRange").focus();});
  const pb=$("#playBtn");if(pb)pb.addEventListener("click",()=>{if(S.playing){stopPlay();renderBody();return;}if(S.wk>=n-1)S.wk=0;S.playing=setInterval(()=>{if(S.wk>=n-1)stopPlay();else S.wk++;renderBody();},450);renderBody();$("#playBtn").focus();});
  $$(".region",el).forEach(p=>{const r=p.dataset.r;
    p.addEventListener("pointermove",ev=>{let body="";if(S.bodySrc==="weekly"){const part=r==="trunk"?"Trunk":r.startsWith("arm")?"Arms":"Legs";body=`<div class="r"><span class="sw" style="background:${C.coral}"></span>Subcut. fat <b>${fmt(seriesOf("sf"+part)[i],1)}%</b></div><div class="r"><span class="sw" style="background:${C.teal}"></span>Muscle <b>${fmt(seriesOf("sm"+part)[i],1)}%</b></div>${r!=="trunk"?'<div style="color:var(--dim);font-size:11px">The scale reports both sides together</div>':""}`;}
      else if(S.bodySrc==="dexa"){const sc=L.scans.dexa.filter(x=>!x.unverified||S.unv);const s=sc[Math.min(S.dexaIdx??sc.length-1,sc.length-1)];body=s.regions?`<div class="r">Tissue fat <b>${fmt(s.regions[r],1)}%</b></div>${s.leanReg&&s.leanReg[r]!=null?`<div class="r">Lean <b>${fmt(s.leanReg[r],2)} kg</b></div>`:""}`:`<div class="r">Whole-body fat <b>${fmt(s.bf,1)}%</b></div><div style="color:var(--dim);font-size:11px">No regional split for this scan yet</div>`;}
      showTip(`<div class="t">${esc(REG_NAMES[r])}</div>${body}`,ev.clientX,ev.clientY);});
    p.addEventListener("pointerleave",hideTip);});
}
function stopPlay(){if(S.playing){clearInterval(S.playing);S.playing=null;}}

/* ================= TRENDS ================= */
function renderTrends(){
  const el=$("#v-trends");const k=D.series[S.metric]?S.metric:"weight";const M=MET[k];const vals=seriesOf(k);const n=D.weeks.length;
  const labels=D.weeks.map(w=>"W"+w.n);
  const events=D.weeks.map((w,i)=>w.note?{i,label:w.note}:null).filter(Boolean);
  const l=latest(k),f=first(k);const col=metCol(M);
  const chips=TREND_CHIPS.filter(x=>D.series[x]&&latest(x)).map(x=>`<button class="pill" type="button" data-m="${x}" aria-pressed="${x===k}">${esc(MET[x].label)}</button>`).join("");
  const nn=vals.filter(v=>v!=null);const minV=Math.min(...nn),maxV=Math.max(...nn);
  // butterfly symmetry
  const pairs=[["Grip","gripR","gripL","kg"],["Biceps","bicepsR","bicepsL",'"'],["Thigh","thighR","thighL",'"'],["Calf","calfR","calfL",'"'],["Forearm","forearmR","forearmL",'"']];
  const bf=pairs.filter(p=>D.series[p[1]]&&D.series[p[2]]).map(([nm,r,lf,u])=>{const R=seriesOf(r),Lf=seriesOf(lf);let idx=-1;for(let j=n-1;j>=0;j--)if(R[j]!=null&&Lf[j]!=null){idx=j;break;}if(idx<0)return "";
    const mx=Math.max(R[idx],Lf[idx]);const asym=Math.abs(R[idx]-Lf[idx])/mx*100;const lo=Math.min(R[idx],Lf[idx])*.8;const pct=v=>((v-lo)/(mx-lo)*100).toFixed(1);
    return `<div class="r"><div class="side l"><i style="width:${pct(Lf[idx])}%"></i><span class="num">${fmt(Lf[idx],1)}${u}</span></div><div class="nm">${nm}<small>${fmt(asym,1)}% gap</small></div><div class="side r"><i style="width:${pct(R[idx])}%"></i><span class="num">${fmt(R[idx],1)}${u}</span></div></div>`;}).join("");
  // heat
  const hk=HEAT_KEYS.filter(x=>D.series[x]);
  let heat=`<div class="heat" style="grid-template-columns:96px repeat(${n-1},minmax(8px,1fr))">`;let g=0,b=0;
  hk.forEach(x=>{const a=seriesOf(x);heat+=`<div class="rl">${esc(MET[x].label)}</div>`;for(let j=1;j<n;j++){const d=a[j]!=null&&a[j-1]!=null?a[j]-a[j-1]:null;const jd=d==null?"none":judge(d,MET[x].dir);if(jd==="good")g++;else if(jd==="bad")b++;
    const mag=d==null?0:Math.min(1,Math.abs(d)/(Math.abs(maxAbsDelta(a))||1));const bg=jd==="good"?mix(C.surface2,C.teal,.35+.65*mag):jd==="bad"?mix(C.surface2,C.coral,.35+.65*mag):jd==="neutral"?C.line2:C.surface;
    heat+=`<div class="c" style="background:${bg}" data-h="${esc(MET[x].label)}|W${D.weeks[j].n}|${d==null?"no entry":(d>0?"+":"")+fmt(d,MET[x].dec)+" "+MET[x].unit}"></div>`;}});
  heat+=`<div></div>`;for(let j=1;j<n;j++)heat+=`<div class="xl">${(j===1||j===n-1||D.weeks[j].n%4===0)?D.weeks[j].n:""}</div>`;heat+=`</div>`;
  const cols=["weight","fat","visceral","waist","smWhole","bodyAge","bmi","rmr","gripR","gripL"].filter(x=>D.series[x]);
  const tbl=`<table class="logTbl"><thead><tr><th>Week</th><th>Date</th>${cols.map(c=>`<th>${esc(MET[c].label)}</th>`).join("")}</tr></thead><tbody>${D.weeks.map((w,j)=>`<tr class="${w.src==="app"?"app":""}"><td>W${w.n}${w.note?` <span title="${esc(w.note)}" style="color:var(--warn)">⚑</span>`:""}${w.src==="app"?" ·app":""}</td><td>${dShort(w.date)}</td>${cols.map(c=>`<td class="num">${fmt(seriesOf(c)[j],MET[c].dec)}</td>`).join("")}</tr>`).reverse().join("")}</tbody></table>`;
  el.innerHTML=`
  <div class="sechead"><div><div class="coord">Elevation profiles</div><h2>Trends</h2></div><p>W${D.weeks[0].n}–W${D.weeks[n-1].n} · ${n} weekly logs</p></div>
  <div class="card s8"><div class="scrollrow" role="group" aria-label="Metric">${chips}</div>
    <div class="cardhead" style="margin-top:12px"><div><h3>${esc(M.label)} <span style="color:var(--mute);font-weight:500">${esc(M.unit)}</span></h3>
      <p class="sub">Now ${fmt(l.v,M.dec)} · start ${fmt(f.v,M.dec)} · range ${fmt(minV,M.dec)}–${fmt(maxV,M.dec)}</p></div>${deltaHTML(l.v-f.v,M.dir,M.dec,M.unit)}</div>
    <div class="chart" id="tChart"></div>
    <div class="legend"><span><span class="sw" style="background:${col}"></span>${esc(M.label)}</span>${S.ma?`<span><span class="sw ln" style="background:${C.fg}"></span>3-week average</span>`:""}${GOALS[k]!=null?`<span><span class="sw ln" style="background:${C.amber}"></span>Goal</span>`:""}<span><span style="color:${C.amber}">⚑</span>Event week</span>
      <label class="toggle" style="margin-left:auto" for="maT"><input type="checkbox" id="maT" ${S.ma?"checked":""}>Show average</label></div></div>
  <div class="card s4"><div class="cardhead"><div><h3>Left vs right</h3><p class="sub">Latest paired reading · left side on the left</p></div></div>
    <div class="bfly">${bf}</div><p class="note" style="margin-top:12px">Gap is the difference as a share of the larger side. Under 5% is typical.</p></div>
  <div class="card s6"><div class="cardhead"><div><h3>What your weight is made of</h3><p class="sub">Weight split into fat, skeletal muscle and everything else, in kg</p></div></div>
    <div class="chart" id="stackChart"></div>
    <div class="legend"><span><span class="sw" style="background:${C.coral}"></span>Fat</span><span><span class="sw" style="background:${C.teal}"></span>Skeletal muscle</span><span><span class="sw" style="background:${C.violet}"></span>Water, organs, bone</span></div></div>
  <div class="card s6"><div class="cardhead"><div><h3>Week-on-week scoreboard</h3><p class="sub">Each cell compares a week with the one before. Deeper colour = bigger move.</p></div><span class="chip num">${g} better · ${b} worse</span></div>
    <div class="heatWrap">${heat}</div>
    <div class="legend"><span><span class="sw" style="background:${C.teal}"></span>Right way</span><span><span class="sw" style="background:${C.coral}"></span>Wrong way</span><span><span class="sw" style="background:${C.line2}"></span>No change</span></div></div>
  <div class="card s12"><details class="tbl"><summary>Weekly log as a table</summary><div class="tblWrap">${tbl}</div></details></div>`;
  const series=[{name:M.label,color:col,values:vals,area:true,dots:true}];
  if(S.ma)series.push({name:"3-week average",color:C.fg,values:movingAvg(vals,3),thin:true,ghost:true,endLabel:false});
  lineChart($("#tChart"),{series,labels,events,unit:M.unit,dec:M.dec,height:250,aria:M.label+" by week",tipTitle:wkTitle,hlines:GOALS[k]!=null?[{v:GOALS[k],color:C.amber,label:"goal"}]:[],extraVals:[]});
  stackChart($("#stackChart"));
  $$("[data-m]",el).forEach(bt=>bt.addEventListener("click",()=>{S.metric=bt.dataset.m;renderTrends();}));
  $("#maT").addEventListener("change",e=>{S.ma=e.target.checked;renderTrends();});
  $$(".heat .c",el).forEach(c=>{c.addEventListener("pointermove",ev=>{const [a,bb,d]=c.dataset.h.split("|");showTip(`<div class="t">${esc(bb)}</div><b>${esc(a)}</b> ${esc(d)}`,ev.clientX,ev.clientY);});c.addEventListener("pointerleave",hideTip);});
  const act=el.querySelector('.pill[aria-pressed="true"]');if(act&&S.tab==="trends")act.scrollIntoView({block:"nearest",inline:"center"});
}
function maxAbsDelta(a){let m=0;for(let j=1;j<a.length;j++)if(a[j]!=null&&a[j-1]!=null)m=Math.max(m,Math.abs(a[j]-a[j-1]));return m;}
function stackChart(el){
  const n=D.weeks.length;const comp=D.weeks.map((_,i)=>compAt(i));const idx=comp.map((c,i)=>c?i:-1).filter(i=>i>=0);if(idx.length<2){el.innerHTML='<p class="note">Needs weight, fat % and muscle %.</p>';return;}
  const W=Math.max(280,el.clientWidth||320),H=230,m={t:12,r:12,b:28,l:36};const maxW=Math.max(...idx.map(i=>comp[i].w));const tk=ticks(0,maxW,4);const top=tk[tk.length-1];
  const x=i=>m.l+i*(W-m.l-m.r)/(n-1),y=v=>m.t+(top-v)*(H-m.t-m.b)/top;
  const layers=[["fat",C.coral,"Fat"],["muscle",C.teal,"Skeletal muscle"],["other",C.violet,"Water, organs, bone"]];
  let s=`<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Weight split into fat, muscle and other by week"><g class="grid">`;tk.forEach(t=>s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(t)}" y2="${y(t)}"/>`);s+=`</g><g class="axis">`;tk.forEach(t=>s+=`<text x="${m.l-6}" y="${y(t)+3.5}" text-anchor="end">${t}</text>`);
  const every=Math.max(1,Math.ceil(n/((W-m.l-m.r)/48)));D.weeks.forEach((w,i)=>{if(i%every===0||i===n-1){if(i!==n-1&&n-1-i<every*.6)return;s+=`<text x="${x(i)}" y="${H-8}" text-anchor="middle">W${w.n}</text>`;}});s+=`</g>`;
  let base=idx.map(()=>0);
  layers.forEach(([key,col])=>{const topv=idx.map((i,j)=>base[j]+comp[i][key]);const up=idx.map((i,j)=>[x(i),y(topv[j])]);const dn=idx.map((i,j)=>[x(i),y(base[j])]).reverse();
    s+=`<path d="M${up.map(p=>p[0].toFixed(1)+" "+p[1].toFixed(1)).join(" L")} L${dn.map(p=>p[0].toFixed(1)+" "+p[1].toFixed(1)).join(" L")}Z" fill="${col}" fill-opacity=".85" stroke="${C.surface}" stroke-width="1.5"/>`;base=topv;});
  const li=idx[idx.length-1];let acc=0;layers.forEach(([key])=>{const v=comp[li][key];s+=`<text x="${x(li)-6}" y="${y(acc+v/2)+4}" text-anchor="end" fill="${C.bg}" style="font-family:var(--f-mono)" font-size="11" font-weight="600">${fmt(v,1)}</text>`;acc+=v;});
  s+=`<line class="xh" x1="0" x2="0" y1="${m.t}" y2="${H-m.b}" stroke="${C.fg}" stroke-width="1" opacity="0"/><rect x="${m.l}" y="0" width="${W-m.l-m.r}" height="${H}" fill="transparent"/></svg>`;
  el.innerHTML=s;const svg=el.querySelector("svg"),xh=svg.querySelector(".xh");
  svg.addEventListener("pointermove",ev=>{const r=svg.getBoundingClientRect();const px=(ev.clientX-r.left)*(W/r.width);let i=Math.round((px-m.l)/((W-m.l-m.r)/(n-1)));i=Math.max(0,Math.min(n-1,i));const c=comp[i];xh.setAttribute("x1",x(i));xh.setAttribute("x2",x(i));xh.setAttribute("opacity",".4");
    showTip(`<div class="t">${esc(wkTitle(i))}</div>${c?layers.map(([k2,col,nm])=>`<div class="r"><span class="sw" style="background:${col}"></span>${nm} <b>${fmt(c[k2],1)} kg</b></div>`).join("")+`<div style="color:var(--mute)">Total ${fmt(c.w,1)} kg</div>`:'<div style="color:var(--mute)">No entry</div>'}`,ev.clientX,ev.clientY);});
  svg.addEventListener("pointerleave",()=>{xh.setAttribute("opacity","0");hideTip();});
}

/* ================= LABS ================= */
function labStatus(mk,v){const r=mk.ref;if(v==null)return "none";
  if(r.lo!=null&&v<r.lo)return (r.warnLo!=null&&v>=r.warnLo)?"warn":(r.warnLo==null?"warn":"bad");
  if(r.hi!=null&&v>r.hi)return (r.warnHi!=null&&v<=r.warnHi)?"warn":(r.warnHi==null?"warn":"bad");
  return "good";}
const ST_TXT={good:"✓ In range",warn:"▲ Borderline",bad:"■ Out of range",none:"— No data"};
function stCol(st){return st==="good"?C.good:st==="warn"?C.warn:st==="bad"?C.bad:C.dim;}
function vis(p){return p&&(S.unv||!p.unverified);}
function mkDec(mk){const dc=v=>{const t=String(v).split(".")[1];return t?t.length:0;};const vs0=mk.r.filter(r=>vis(L.panels[r.p]));if(!vs0.length)return 1;const mx=Math.max(...vs0.map(r=>dc(r.v)));const vs=vs0.map(r=>r.v).sort((a,b)=>a-b);const med=vs[Math.floor(vs.length/2)];if(med>=100)return 0;if(med>=10)return Math.min(mx,1);return Math.min(Math.max(mx,1),2);}
function byDate(a,b){const A=L.panels[a.p],B=L.panels[b.p];if(A.date!==B.date)return A.date<B.date?-1:1;return (A.prio||0)-(B.prio||0);}
function pickYear(mk,yr){const rs=mk.r.filter(x=>{const p=L.panels[x.p];return vis(p)&&+p.date.slice(0,4)===yr;}).sort(byDate);return rs.length?rs[rs.length-1]:null;}
/* Direction of change from a to b, judged by what is healthy for this marker */
function dirRule(mk,a,b){if(a==null||b==null||!a)return null;const pct=(b-a)/Math.abs(a);const r=mk.ref;let dir="steady";
  if(mk.better==="lower"||mk.better==="higher"){
    /* both readings comfortably inside the healthy side of the range: small moves there are not called better or worse */
    const comfy=v=>mk.better==="lower"?(r.hi!=null&&v<=.6*r.hi&&(r.lo==null||v>=r.lo)):(r.lo!=null&&v>=2*r.lo&&(r.hi==null||v<=r.hi));
    if(Math.abs(pct)>=.05&&!(comfy(a)&&comfy(b)))dir=((pct<0)===(mk.better==="lower"))?"better":"worse";}
  else if(r.lo!=null&&r.hi!=null){const w=r.hi-r.lo,o=r.opt,inO=v=>o&&v>=o[0]&&v<=o[1],b0=r.lo+.2*w,b1=r.hi-.2*w,inB=v=>v>=b0&&v<=b1,mg=v=>Math.min(v-r.lo,r.hi-v);
    if(!(inO(a)&&inO(b))&&!(inB(a)&&inB(b)&&Math.abs(pct)<.15)){const d=(mg(b)-mg(a))/w;if(Math.abs(d)>=.08)dir=d>0?"better":"worse";}}
  else{const bd=r.lo!=null?r.lo:r.hi,mg=v=>r.lo!=null?v-r.lo:r.hi-v;const d=(mg(b)-mg(a))/Math.abs(bd);if(Math.abs(d)>=.05)dir=d>0?"better":"worse";}
  return {dir,pct};}
function readings(mk){return mk.r.filter(x=>vis(L.panels[x.p])).map(x=>({...x,pn:L.panels[x.p]})).sort(byDate);}
/* Latest test vs your usual = median of up to 3 previous visible tests */
function trendOf(mk){const rs=readings(mk);if(rs.length<2)return null;const last=rs[rs.length-1];const prev=rs.slice(Math.max(0,rs.length-4),rs.length-1).map(r=>r.v).sort((a,b)=>a-b);const k=prev.length;const med=k%2?prev[(k-1)/2]:(prev[k/2-1]+prev[k/2])/2;const d=dirRule(mk,med,last.v);if(!d)return null;return {dir:d.dir,pct:d.pct,med,n:k,last};}
function trendChip(mk){const t=trendOf(mk);if(!t)return "";const p=Math.round(Math.abs(t.pct)*100);const ar=t.dir==="steady"?"→":t.pct<0?"↓":"↑";const lbl=t.dir==="steady"?"steady":t.dir==="better"?"better":"worse";
  return `<span class="trend ${t.dir}" title="Latest test vs the median of your previous ${t.n} test${t.n>1?"s":""}">${ar} ${t.dir==="steady"?"":p+"% vs usual · "}${lbl}</span>`;}
function onWatch(mk){const rs=readings(mk);if(!rs.length)return false;const t=trendOf(mk);return (t&&t.dir==="worse")||labStatus(mk,rs[rs.length-1].v)!=="good";}
function orbit(el){
  const mks=L.markers;const N=mks.length;const W=560,H=560,cx=280,cy=280,R0=118,R1=206;
  const cats=[...new Set(mks.map(m=>m.cat))];const gapA=.06;const step=(2*Math.PI-gapA*cats.length)/N;
  let a=-Math.PI/2+gapA/2;const pos=[];cats.forEach(c=>{const g=mks.filter(m=>m.cat===c);const a0=a;g.forEach(mk=>{pos.push({mk,a:a+step/2});a+=step;});pos.push({cat:c,a0,a1:a});a+=gapA;});
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="All biomarkers on one dial, each against its reference range">`;
  [R0,(R0+R1)/2,R1].forEach((r,j)=>s+=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.line}" stroke-width="1" ${j===1?'stroke-dasharray="2 4"':""}/>`);
  s+=`<text x="${cx}" y="${cy-8}" text-anchor="middle" fill="${C.fg}" style="font-family:var(--f-display)" font-size="40" font-weight="300" id="orbN"></text><text x="${cx}" y="${cy+14}" text-anchor="middle" fill="${C.mute}" style="font-family:var(--f-body)" font-size="12" id="orbL"></text><text x="${cx}" y="${cy+32}" text-anchor="middle" fill="${C.dim}" style="font-family:var(--f-mono)" font-size="10" id="orbS"></text>`;
  let inRange=0,total=0;
  pos.forEach(p=>{
    if(p.cat){const r=R0-22;const am=(p.a0+p.a1)/2;const ar=(t,rr)=>[cx+rr*Math.cos(t),cy+rr*Math.sin(t)];const q0=ar(p.a0+.01,R0-8),q1=ar(p.a1-.01,R0-8);
      s+=`<path d="M${q0[0].toFixed(1)} ${q0[1].toFixed(1)} A${R0-8} ${R0-8} 0 0 1 ${q1[0].toFixed(1)} ${q1[1].toFixed(1)}" fill="none" stroke="${C.line2}" stroke-width="2"/>`;
      const t=ar(am,r);const deg=am*180/Math.PI;const flip=deg>0&&deg<180;s+=`<text x="${t[0].toFixed(1)}" y="${t[1].toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="${C.mute}" style="font-family:var(--f-mono)" font-size="8" letter-spacing=".6" transform="rotate(${(flip?deg-90:deg+90).toFixed(1)} ${t[0].toFixed(1)} ${t[1].toFixed(1)})">${esc(p.cat.toUpperCase())}</text>`;return;}
    const mk=p.mk;const rs=readings(mk);if(!rs.length)return;const ref=mk.ref;
    const vals=rs.map(r=>r.v);const lo=ref.lo!=null?ref.lo:0;const hi=ref.hi!=null?ref.hi:(ref.lo*1.8);
    const d0=Math.min(lo-(hi-lo)*.35,...vals),d1=Math.max(hi+(hi-lo)*.35,...vals);const rad=v=>R0+(v-d0)/(d1-d0)*(R1-R0);
    const ca=Math.cos(p.a),sa=Math.sin(p.a);const P2=(r)=>[cx+r*ca,cy+r*sa];
    const bLo=P2(rad(ref.lo!=null?ref.lo:d0)),bHi=P2(rad(ref.hi!=null?ref.hi:d1));
    const last=rs[rs.length-1],firstR=rs[0];const st=labStatus(mk,last.v);total++;if(st==="good")inRange++;
    const lp=P2(rad(last.v)),fp=P2(rad(firstR.v));const lab=P2(R1+14);const deg=p.a*180/Math.PI;const flip=deg>90&&deg<270;
    s+=`<g class="spoke${S.orbitSel===mk.id?" sel":""}" data-id="${mk.id}" tabindex="0" role="button" aria-label="${esc(mk.name)} ${fmt(last.v,mkDec(mk))} ${esc(mk.unit)}, ${ST_TXT[st]}">
      <line class="hl" x1="${P2(R0-6)[0].toFixed(1)}" y1="${P2(R0-6)[1].toFixed(1)}" x2="${P2(R1+8)[0].toFixed(1)}" y2="${P2(R1+8)[1].toFixed(1)}" stroke="${C.fg}" stroke-opacity=".25" stroke-width="16" stroke-linecap="round" opacity="0"/>
      <line x1="${P2(R0)[0].toFixed(1)}" y1="${P2(R0)[1].toFixed(1)}" x2="${P2(R1)[0].toFixed(1)}" y2="${P2(R1)[1].toFixed(1)}" stroke="${C.line2}" stroke-width="1"/>
      <line x1="${bLo[0].toFixed(1)}" y1="${bLo[1].toFixed(1)}" x2="${bHi[0].toFixed(1)}" y2="${bHi[1].toFixed(1)}" stroke="${C.good}" stroke-opacity=".45" stroke-width="7" stroke-linecap="round"/>
      ${rs.length>1?`<line x1="${fp[0].toFixed(1)}" y1="${fp[1].toFixed(1)}" x2="${lp[0].toFixed(1)}" y2="${lp[1].toFixed(1)}" stroke="${C.fg}" stroke-opacity=".5" stroke-width="1.2" stroke-dasharray="2 2"/><circle cx="${fp[0].toFixed(1)}" cy="${fp[1].toFixed(1)}" r="3" fill="${C.surface}" stroke="${C.mute}" stroke-width="1.2"/>`:""}
      <circle cx="${lp[0].toFixed(1)}" cy="${lp[1].toFixed(1)}" r="6" fill="${last.pn.unverified?C.surface:stCol(st)}" stroke="${last.pn.unverified?stCol(st):C.surface}" stroke-width="2"/>
      <text x="${lab[0].toFixed(1)}" y="${lab[1].toFixed(1)}" text-anchor="${flip?"end":"start"}" dominant-baseline="middle" fill="${st==="good"?C.mute:C.fg}" style="font-family:var(--f-body)" font-size="10.5" font-weight="${st==="good"?500:700}" transform="rotate(${(flip?deg+180:deg).toFixed(1)} ${lab[0].toFixed(1)} ${lab[1].toFixed(1)})">${esc(mk.name.replace(/ \(.*\)/,""))}</text></g>`;});
  s+=`</svg>`;el.innerHTML=s;
  $("#orbN",el).textContent=`${inRange}/${total}`;$("#orbL",el).textContent="markers in range";$("#orbS",el).textContent="latest test of each";
  $$(".spoke",el).forEach(g=>{const pick=()=>{S.orbitSel=g.dataset.id;$$(".spoke",el).forEach(x=>x.classList.toggle("sel",x===g));renderMarkerDetail();};
    g.addEventListener("click",pick);g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();pick();}});
    g.addEventListener("pointermove",ev=>{const mk=L.markers.find(m=>m.id===g.dataset.id);const rs=readings(mk);const last=rs[rs.length-1];const st=labStatus(mk,last.v);showTip(`<div class="t">${esc(mk.cat)} · ${dMY(iso(last.pn.date))}</div><b>${esc(mk.name)}</b> ${fmt(last.v,mkDec(mk))} ${esc(mk.unit)}${last.pn.unverified?' <span class="dagger">†</span>':""}<div style="color:var(--mute)">Ref ${esc(mk.ref.text)} · ${ST_TXT[st]}</div><div style="color:var(--dim);font-size:11px">Hollow dot = first test (${dMY(iso(rs[0].pn.date))})</div>`,ev.clientX,ev.clientY);});
    g.addEventListener("pointerleave",hideTip);});
}
function renderMarkerDetail(){
  const box=$("#mkDetail");if(!box)return;const mk=L.markers.find(m=>m.id===S.orbitSel)||L.markers[0];const rs=readings(mk);const dd=mkDec(mk);
  if(!rs.length){box.innerHTML=`<h3>${esc(mk.name)}</h3><p class="note">No visible readings.</p>`;return;}
  const last=rs[rs.length-1];const st=labStatus(mk,last.v);
  box.innerHTML=`<div class="cardhead"><div><div class="eyebrow">${esc(mk.cat)}</div><h3 style="font-size:18px;margin-top:4px">${esc(mk.name)}</h3><p class="sub">Reference ${esc(mk.ref.text)} ${esc(mk.unit)}</p></div><span class="status ${st}">${ST_TXT[st]}</span></div>
    <div style="display:flex;align-items:baseline;gap:8px"><span class="num" style="font-family:var(--f-display);font-size:44px;font-weight:300;letter-spacing:-.03em">${fmt(last.v,dd)}</span><span style="color:var(--mute)">${esc(mk.unit)} · ${dMY(iso(last.pn.date))}${last.pn.unverified?' <span class="dagger">†</span>':""}</span></div>
    <div class="chart" id="mkChart" style="margin-top:8px"></div>${mk.note?`<p class="note">${esc(mk.note)}</p>`:""}
    <div class="readings">${rs.slice().reverse().map(r=>`<div><span>${dLong(iso(r.pn.date))}</span><b class="num">${fmt(r.v,dd)}${r.pn.unverified?' <span class="dagger">†</span>':""}</b><span>${esc(r.pn.lab)}</span></div>`).join("")}</div>`;
  const r=mk.ref;timeChart($("#mkChart"),{points:rs.map(x=>({t:iso(x.pn.date).getTime(),v:x.v,unv:!!x.pn.unverified,lab:x.pn.lab,color:stCol(labStatus(mk,x.v))})),t0:new Date(2022,8,1),t1:new Date(2026,11,1),band:{lo:r.lo??(r.hi!=null?0:null),hi:r.hi??null},color:C.violet,unit:mk.unit,dec:dd,height:170,aria:mk.name+" over time"});
}
function stripDots(mk,rs){
  if(!rs.length)return "";const t0=new Date(2022,8,1).getTime(),t1=new Date(2026,11,1).getTime();
  return `<i class="sl"></i>`+rs.map(r=>{const c=stCol(labStatus(mk,r.v));const x=(iso(r.pn.date).getTime()-t0)/(t1-t0)*100;return `<i class="sd" style="left:${x.toFixed(1)}%;${r.pn.unverified?`background:var(--surface2);border-color:${c}`:`background:${c}`}"></i>`;}).join("");
}
function reviewCard(){const R=L.review;if(!R)return "";
  const item=(id,txt,col)=>`<li><button type="button" data-mk="${esc(id)}"><i style="background:${col}"></i><span>${esc(txt)}</span></button></li>`;
  return `<div class="card review s12"><div class="cardhead"><div><div class="eyebrow">Latest report review</div><h3 style="font-size:17px;margin-top:4px">${esc(R.title)}</h3></div><span class="status good">✓ From uploaded PDF</span></div>
    <p class="lead">${esc(R.summary)}</p>
    <div class="rvGrid">
      <div><h4>Moving the right way</h4><ul>${R.better.map(([id,t])=>item(id,t,C.teal)).join("")}</ul></div>
      <div><h4>Watch · moving the wrong way</h4><ul>${R.watch.map(([id,t])=>item(id,t,C.coral)).join("")}</ul></div>
      <div><h4>Next steps</h4><ol>${R.next.map((t,i)=>`<li><b>${String(i+1).padStart(2,"0")}</b><span>${esc(t)}</span></li>`).join("")}</ol></div>
    </div>
    <p class="note" style="margin-top:12px"><b style="color:var(--fg)">Minor flags:</b> ${esc(R.minor)}</p>${R.context?`<p class="note" style="margin-top:6px"><b style="color:var(--fg)">Context:</b> ${esc(R.context)}</p>`:""}</div>`;}
const TRI=[{p:"thy25d",lbl:"Dec 2025",sub:"Thyrocare · baseline"},{p:"hea26",lbl:"Sep 2026",sub:"Healthians"},{p:"hea26n",lbl:"Nov 2026",sub:"Healthians"}];
const CAT_ORDER=["Glucose","Lipids & heart","Inflammation","Liver","Kidney","Vitamins","Blood count","Hormones"];
function valAt(mk,p){const r=mk.r.find(x=>x.p===p);return r?r.v:null;}
function dirTxt(d){return !d?"":d.dir==="better"?"better":d.dir==="worse"?"worse":"steady";}
function dirArrow(d){return !d?"":d.dir==="steady"?"→":d.pct<0?"↓":"↑";}
function decOf(v){const t=String(v).split(".")[1];return t?t.length:0;}
function minDec(mk){const vs=mk.r.map(r=>r.v);const srt=[...vs].sort((x,y)=>x-y);const med=srt[Math.floor(srt.length/2)];return (med<100&&vs.some(v=>decOf(v)>0))?1:0;}
function fv(mk,v){return fmt(v,Math.max(decOf(v),minDec(mk)));}
function fdelta(mk,a,b){return fmt(Math.abs(b-a),Math.max(decOf(a),decOf(b),minDec(mk)));}
function triCards(){
  const mks=L.markers.filter(m=>valAt(m,"hea26n")!=null);let nb=0,nw=0,ns=0,nn=0;
  const groups=CAT_ORDER.map(c=>[c,mks.filter(m=>m.cat===c)]).filter(g=>g[1].length);
  const html=groups.map(([c,list])=>`<div class="triGroup"><h4>${esc(c)}</h4><div class="triGrid">${list.map(mk=>{
    const a=valAt(mk,"thy25d"),m=valAt(mk,"hea26"),b=valAt(mk,"hea26n");const dA=dirRule(mk,a,b),dM=dirRule(mk,m,b);const dd=mkDecAll(mk);
    if(dA){if(dA.dir==="better")nb++;else if(dA.dir==="worse")nw++;else ns++;}else nn++;
    const st=labStatus(mk,b);
    return `<button type="button" class="tri" data-mk="${mk.id}"><div class="th"><span class="n">${esc(mk.name)}</span><span class="u">${esc(mk.unit)}</span></div>
      <div class="tc" data-tri="${mk.id}"></div>
      <div class="tf"><span class="status ${st}">${ST_TXT[st]}</span></div>
      <div class="tv"><span>vs Dec 25</span>${dA?`<b class="trend ${dA.dir}">${dirArrow(dA)} ${fdelta(mk,a,b)} · ${dirTxt(dA)}</b>`:`<b class="trend steady">no Dec 2025 test</b>`}</div>
      <div class="tv"><span>vs Sep 26</span>${dM?`<b class="trend ${dM.dir}">${dirArrow(dM)} ${fdelta(mk,m,b)} · ${dirTxt(dM)}</b>`:`<b class="trend steady">no Sep value</b>`}</div></button>`;}).join("")}</div></div>`).join("");
  return {html,nb,nw,ns,nn,total:mks.length};}
function mkDecAll(mk){const dc=v=>{const t=String(v).split(".")[1];return t?t.length:0;};const vs=mk.r.map(r=>r.v);const mx=Math.max(...vs.map(dc));const srt=[...vs].sort((a,b)=>a-b);const med=srt[Math.floor(srt.length/2)];if(med>=100)return Math.min(mx,1);if(med>=10)return Math.min(mx,2);return Math.min(Math.max(mx,1),3);}
function drawTri(box,mk){
  const W=Math.max(140,box.clientWidth||160),H=104,padX=22,top=20,bot=20;const dd=mkDecAll(mk);
  const pts=TRI.map((t,i)=>({i,v:valAt(mk,t.p),unv:!!L.panels[t.p].unverified})).filter(p=>p.v!=null);if(!pts.length){box.innerHTML="";return;}
  const vs=pts.map(p=>p.v);let lo=Math.min(...vs),hi=Math.max(...vs);const span=Math.max(hi-lo,Math.abs(hi)*.08||1);lo-=span*.45;hi+=span*.45;
  const x=i=>padX+i*(W-2*padX)/2,y=v=>top+(hi-v)*(H-top-bot)/(hi-lo);const r=mk.ref;
  let s=`<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(mk.name)}: ${pts.map(p=>TRI[p.i].lbl+" "+fv(mk,p.v)).join(", ")}">`;
  const bl=r.lo!=null?Math.max(r.lo,lo):lo,bh=r.hi!=null?Math.min(r.hi,hi):hi;if(bh>bl)s+=`<rect x="0" y="${y(bh)}" width="${W}" height="${y(bl)-y(bh)}" fill="${C.good}" fill-opacity=".09"/>`;
  [r.lo,r.hi].forEach(t=>{if(t!=null&&t>lo&&t<hi)s+=`<line x1="0" x2="${W}" y1="${y(t)}" y2="${y(t)}" stroke="${C.good}" stroke-opacity=".5" stroke-dasharray="3 3"/>`;});
  for(let k=1;k<pts.length;k++){const p0=pts[k-1],p1=pts[k];s+=`<line x1="${x(p0.i)}" y1="${y(p0.v)}" x2="${x(p1.i)}" y2="${y(p1.v)}" stroke="${C.fg}" stroke-opacity=".45" stroke-width="1.5" ${p0.unv||p1.unv?'stroke-dasharray="3 3"':""}/>`;}
  pts.forEach(p=>{const last=p.i===2;const st=labStatus(mk,p.v);const col=last?stCol(st):C.mute;const above=y(p.v)>top+14;
    s+=`<circle cx="${x(p.i)}" cy="${y(p.v)}" r="${last?5.5:4.5}" fill="${p.unv?C.surface:col}" stroke="${p.unv?C.warn:C.surface}" stroke-width="2"/>
    <text x="${x(p.i)}" y="${above?y(p.v)-9:y(p.v)+16}" text-anchor="middle" fill="${last?C.fg:C.mute}" style="font-family:var(--f-mono)" font-size="${last?11:10}" font-weight="${last?600:400}">${fv(mk,p.v)}${p.unv?"†":""}</text>`;});
  TRI.forEach((t,i)=>s+=`<text x="${x(i)}" y="${H-4}" text-anchor="middle" fill="${C.dim}" style="font-family:var(--f-mono)" font-size="9">${t.lbl.replace(" 20","·")}</text>`);
  box.innerHTML=s+`</svg>`;}
function yearRows(){
  const yrs=[2022,2023,2024,2025,2026];
  const groups=CAT_ORDER.map(c=>[c,L.markers.filter(m=>m.cat===c&&readings(m).length)]).filter(g=>g[1].length);
  return groups.map(([c,list])=>`<div class="triGroup"><h4>${esc(c)}</h4><div class="yrGrid">${list.map(mk=>{const dd=mkDecAll(mk);
    const cells=yrs.map(y=>{const r=pickYear(mk,y);const n=mk.r.filter(x=>vis(L.panels[x.p])&&+L.panels[x.p].date.slice(0,4)===y).length;
      return `<div class="yc"><span class="yy">${y}</span><b class="${r?labStatus(mk,r.v):"none"}">${r?fv(mk,r.v)+(L.panels[r.p].unverified?"†":""):"—"}</b><span class="yn">${n>1?n+" tests":n===1?dMY(iso(L.panels[r.p].date)).split(" ")[0]:""}</span></div>`;}).join("");
    const f=yrs.map(y=>pickYear(mk,y)).filter(Boolean);const d=f.length>1?dirRule(mk,f[0].v,f[f.length-1].v):null;
    return `<button type="button" class="yr" data-mk="${mk.id}"><div class="th"><span class="n">${esc(mk.name)}</span><span class="u">${esc(mk.unit)} · ref ${esc(mk.ref.text)}</span></div>
      <div class="yc-chart" data-yr="${mk.id}"></div><div class="ycs">${cells}</div>
      ${d?`<div class="tv"><span>${f[0].pn?"":""}${L.panels[f[0].p].date.slice(0,4)} → ${L.panels[f[f.length-1].p].date.slice(0,4)}</span><b class="trend ${d.dir}">${dirArrow(d)} ${fv(mk,f[0].v)} → ${fv(mk,f[f.length-1].v)} · ${dirTxt(d)}</b></div>`:""}</button>`;}).join("")}</div></div>`).join("");}
function drawYear(box,mk){
  const yrs=[2022,2023,2024,2025,2026];const W=Math.max(200,box.clientWidth||300),H=78,pad=W/10,top=10,bot=10;
  const rs=readings(mk);if(!rs.length){box.innerHTML="";return;}const latest=yrs.map(y=>pickYear(mk,y));
  const vs=rs.map(r=>r.v);let lo=Math.min(...vs),hi=Math.max(...vs);const span=Math.max(hi-lo,Math.abs(hi)*.08||1);lo-=span*.15;hi+=span*.15;
  const x=i=>pad+i*(W-2*pad)/4,y=v=>top+(hi-v)*(H-top-bot)/(hi-lo);const r=mk.ref;
  let s=`<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(mk.name)} by year">`;
  const bl=r.lo!=null?Math.max(r.lo,lo):lo,bh=r.hi!=null?Math.min(r.hi,hi):hi;if(bh>bl)s+=`<rect x="0" y="${y(bh)}" width="${W}" height="${y(bl)-y(bh)}" fill="${C.good}" fill-opacity=".09"/>`;
  yrs.forEach((yv,i)=>s+=`<line x1="${x(i)}" x2="${x(i)}" y1="${top-4}" y2="${H-bot+4}" stroke="${C.line}"/>`);
  rs.forEach(rr=>{const i=yrs.indexOf(+rr.pn.date.slice(0,4));if(i<0)return;const dx=((+rr.pn.date.slice(5,7))-6.5)/12*(W-2*pad)/4*.6;s+=`<circle cx="${x(i)+dx}" cy="${y(rr.v)}" r="2.6" fill="${C.mute}" fill-opacity=".45"/>`;});
  const pts=latest.map((r2,i)=>r2?{i,v:r2.v,unv:!!L.panels[r2.p].unverified}:null).filter(Boolean);
  if(pts.length>1)s+=`<path d="${pts.map((p,k)=>(k?"L":"M")+x(p.i).toFixed(1)+" "+y(p.v).toFixed(1)).join(" ")}" fill="none" stroke="${C.violet}" stroke-width="2" stroke-linejoin="round"/>`;
  pts.forEach(p=>{const st=labStatus(mk,p.v);s+=`<circle cx="${x(p.i)}" cy="${y(p.v)}" r="5" fill="${p.unv?C.surface:stCol(st)}" stroke="${p.unv?C.warn:C.surface}" stroke-width="2"/>`;});
  box.innerHTML=s+`</svg>`;}
function drawLabMinis(el){$$("[data-tri]",el).forEach(b=>drawTri(b,L.markers.find(m=>m.id===b.dataset.tri)));$$("[data-yr]",el).forEach(b=>drawYear(b,L.markers.find(m=>m.id===b.dataset.yr)));}
function renderLabs(){
  const el=$("#v-labs");if(!S.labView)S.labView="three";const years=[2022,2023,2024,2025,2026];const cats=["All","Watch list",...new Set(L.markers.map(m=>m.cat))];
  const opt=sel=>years.map(y=>`<option value="${y}" ${y===sel?"selected":""}>${y}</option>`).join("");
  const heads=["hba1c","ldl","vitd","alt"].map(id=>{const mk=L.markers.find(m=>m.id===id);const a=pickYear(mk,S.from),b=pickYear(mk,S.to);const st=labStatus(mk,b?b.v:null);const dl=a&&b?b.v-a.v:null;const dir=mk.better==="lower"?-1:mk.better==="higher"?1:0;const dc=mkDec(mk);
    return `<div class="card headTile"><div class="nm">${esc(mk.name)}</div><div class="ft"><span class="a num">${a?fmt(a.v,dc):"—"}</span><span style="color:var(--dim)">→</span><span class="b num">${b?fmt(b.v,dc):"—"}</span><span style="font-size:11px;color:var(--mute)">${esc(mk.unit)}</span>${b&&L.panels[b.p].unverified?'<span class="dagger">†</span>':""}</div>
      <div class="yr">${a?dMY(iso(L.panels[a.p].date)):S.from+" · no test"} → ${b?dMY(iso(L.panels[b.p].date)):S.to+" · no test"}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:6px;flex-wrap:wrap"><span class="status ${st}">${ST_TXT[st]}</span>${dir&&dl!=null?deltaHTML(dl,(labStatus(mk,a.v)==="good"&&st==="good")?0:dir,dc,""):""}</div></div>`;}).join("");
  const list=L.markers.filter(m=>S.cat==="All"||(S.cat==="Watch list"?onWatch(m):m.cat===S.cat)).map(mk=>{const a=pickYear(mk,S.from),b=pickYear(mk,S.to);const rs=readings(mk);const lastR=rs[rs.length-1];const st=labStatus(mk,lastR?lastR.v:null);const dd=mkDec(mk);
    return `<div class="mk"><button type="button" data-mk="${mk.id}" aria-pressed="${S.orbitSel===mk.id}">
      <div><div class="n">${esc(mk.name)}</div><div class="rf">${esc(mk.cat)} · ref ${esc(mk.ref.text)} ${esc(mk.unit)}</div></div>
      <div class="vals num">${(a||b)?`<span class="from">${a?fmt(a.v,dd):"—"} → </span>${b?fmt(b.v,dd):"—"}${b&&L.panels[b.p].unverified?' <span class="dagger">†</span>':""}`:`<span class="from">latest </span>${lastR?fmt(lastR.v,dd):"—"}`}<div>${trendChip(mk)}</div></div>
      <div class="meta"><span class="status ${st}">${ST_TXT[st]}${lastR?` · ${dMY(iso(lastR.pn.date))}`:""}</span><span class="strip" aria-hidden="true">${stripDots(mk,rs)}</span></div></button></div>`;}).join("");
  const vat=L.scans.vatCT;const vMax=240;
  const bars=vat.map(v=>`<div class="col"><span class="num" style="font-family:var(--f-display);font-size:16px">${fmt(v.v,0)}</span><i style="height:${(v.v/vMax*120).toFixed(0)}px"></i><span class="mono" style="font-size:10.5px;color:var(--mute)">${dMY(iso(v.date))}</span></div>`).join("");
  const panels=Object.entries(L.panels).filter(([,p])=>vis(p)).sort((a,b)=>a[1].date<b[1].date?1:-1);
  const unvCount=Object.values(L.panels).filter(p=>p.unverified).length;
  const seg=`<div class="card s12 labSeg"><div class="seg" role="group" aria-label="Labs view">
      <button type="button" data-lv="three" aria-pressed="${S.labView==="three"}">3 tests</button>
      <button type="button" data-lv="years" aria-pressed="${S.labView==="years"}">By year</button>
      <button type="button" data-lv="all" aria-pressed="${S.labView==="all"}">All markers</button></div></div>`;
  const head=`<div class="sechead"><div><div class="coord">Bloodwork · 2022–2026</div><h2>Labs</h2></div><p>${L.markers.length} biomarkers · ${Object.keys(L.panels).length-unvCount} reports</p></div>`;
  if(S.labView==="three"){const T=triCards();
    el.innerHTML=`${head}${seg}${reviewCard()}
    <div class="card s12"><div class="cardhead"><div><h3>Three tests side by side</h3><p class="sub">Baseline Thyrocare 28 Dec 2025 → Healthians 14 Sep 2026 → Healthians 27 Nov 2026. Each card has its own scale; the green band is the reference range. Every value is checked against its report PDF.</p></div></div>
      <div class="triSum"><span><b class="trend better">${T.nb}</b> better than Dec 2025</span><span><b class="trend worse">${T.nw}</b> worse</span><span><b class="trend steady">${T.ns}</b> steady</span><span><b class="trend steady">${T.nn}</b> not tested in Dec 2025</span></div>
      ${T.html}</div>`;
    drawLabMinis(el);bindLabs(el);return;}
  if(S.labView==="years"){
    el.innerHTML=`${head}${seg}<div class="card s12"><div class="cardhead"><div><h3>Year by year, 2022–2026</h3><p class="sub">Each year shows its latest test (big dot and value). Small grey dots are every other test that year. Dec 2025 uses the Thyrocare report, matching your baseline.</p></div>
</div>${yearRows()}</div>`;
    drawLabMinis(el);bindLabs(el);return;}
  el.innerHTML=`${head}${seg}
  <div class="card s12"><div class="cmp"><label class="mono" for="yFrom" style="font-size:11px;color:var(--mute)">COMPARE</label><select id="yFrom">${opt(S.from)}</select><span style="color:var(--dim)">→</span><label class="mono" for="yTo" style="font-size:11px;color:var(--mute)" hidden>TO</label><select id="yTo" aria-label="Compare to year">${opt(S.to)}</select>
    <span class="note">Uses the latest test inside each year</span>
    ${(Object.values(L.panels).some(p=>p.unverified)||L.scans.dexa.some(x=>x.unverified))?`<label class="toggle" style="margin-left:auto" for="unvT"><input type="checkbox" id="unvT" ${S.unv?"checked":""}>Include <span class="dagger">†</span> values from project notes</label>`:""}</div></div>
  <div class="heads s12">${heads}</div>
  <div class="card orbit s7"><div class="cardhead"><div><h3>Biomarker orbit</h3><p class="sub">Every marker on one dial. Green segment = reference range, solid dot = latest test, hollow dot = first test. Tap a spoke.</p></div></div>
    <div id="orbit"></div>
    <div class="legend"><span><span class="sw" style="background:${C.good};border-radius:50%"></span>In range</span><span><span class="sw" style="background:${C.warn};border-radius:50%"></span>Borderline</span><span><span class="sw" style="background:${C.bad};border-radius:50%"></span>Out of range</span><span><span class="sw" style="background:transparent;box-shadow:inset 0 0 0 2px ${C.warn};border-radius:50%"></span>† from notes</span></div></div>
  <div class="card s5" id="mkDetail"></div>
  <div class="card s12"><div class="scrollrow" role="group" aria-label="Category">${cats.map(c=>`<button class="pill" type="button" data-cat="${esc(c)}" aria-pressed="${c===S.cat}">${esc(c)}</button>`).join("")}</div>
    <p class="note" style="margin:10px 2px 12px">Status reflects the most recent test${S.unv?"":" from an uploaded report"}. Tap a marker to open it beside the orbit.</p>
    <div class="markers">${list}</div></div>
  <div class="card s6"><div class="cardhead"><div><h3>Visceral fat area · CT</h3><p class="sub">NURA abdominal CT · cm² · above 100 is flagged as visceral obesity</p></div></div>
    <div class="vat">${bars}<div style="position:absolute;left:0;right:0;bottom:${(100/vMax*120+24).toFixed(0)}px;border-top:1px dashed ${C.warn};opacity:.7"></div><span class="mono" style="position:absolute;left:0;bottom:${(100/vMax*120+28).toFixed(0)}px;font-size:10.5px;color:var(--warn-ink)">100 cm²</span></div>
    <p class="note">Down 37% from 2022 to 2023, then flat to Dec 2025. Fatty-liver CT value: ${L.scans.liverCT.map(x=>`${fmt(x.v,0)} (${x.date.slice(0,4)})`).join(" · ")}, all above the 50 cut-off for normal. Blood pressure: ${L.scans.bp.map(x=>`${x.sys}/${x.dia}`).join(" → ")}.</p></div>
  <div class="card s6"><div class="cardhead"><div><h3>Sources</h3><p class="sub">Every value traces back to one of these</p></div></div>
    <div class="srcList">${panels.map(([,p])=>`<div><span class="mono">${dLong(iso(p.date))}</span><span><b style="color:var(--fg);font-weight:600">${esc(p.lab)}</b>${p.unverified?' <span class="dagger">†</span>':""} · ${esc(p.file)}</span></div>`).join("")}</div>
    <p class="note" style="margin-top:12px">${Object.values(L.panels).some(p=>p.unverified)?'<span class="dagger">†</span> ':""}${esc(L.notes[0])}</p></div>`;
  orbit($("#orbit"));renderMarkerDetail();bindLabs(el,true);
  $("#yFrom").addEventListener("change",e=>{S.from=+e.target.value;renderLabs();});
  $("#yTo").addEventListener("change",e=>{S.to=+e.target.value;renderLabs();});
  {const ut=$("#unvT");if(ut)ut.addEventListener("change",e=>{S.unv=e.target.checked;renderLabs();renderBody();});}
  $$("[data-cat]",el).forEach(b=>b.addEventListener("click",()=>{S.cat=b.dataset.cat;renderLabs();}));
  $$("[data-mk]",el).forEach(b=>b.addEventListener("click",()=>{S.orbitSel=b.dataset.mk;$$("[data-mk]",el).forEach(x=>x.setAttribute("aria-pressed",String(x===b)));$$("#orbit .spoke").forEach(x=>x.classList.toggle("sel",x.dataset.id===S.orbitSel));renderMarkerDetail();if(innerWidth<960)$("#mkDetail").scrollIntoView({behavior:"smooth",block:"start"});}));
}

function bindLabs(el,full){
  $$("[data-lv]",el).forEach(b=>b.addEventListener("click",()=>{S.labView=b.dataset.lv;renderLabs();}));
  if(!full){const u=$("#unvT",el);if(u)u.addEventListener("change",e=>{S.unv=e.target.checked;renderLabs();renderBody();});
    $$("[data-mk]",el).forEach(b=>b.addEventListener("click",()=>{S.orbitSel=b.dataset.mk;S.labView="all";renderLabs();const d=$("#mkDetail");if(d)d.scrollIntoView({behavior:"smooth",block:"start"});}));}}

/* ================= LOG (in-app check-ins + goals) ================= */
function nextMonday(d){const x=new Date(d.getFullYear(),d.getMonth(),d.getDate()+7);return x;}
function renderLog(){
  const el=$("#v-log");const lastSheet=SHEET.weeks[SHEET.weeks.length-1];const lastAny=D.weeks[D.weeks.length-1];
  const today=new Date();let def=nextMonday(lastAny.date);if(def>today)def=new Date(today.getFullYear(),today.getMonth(),today.getDate());
  const draft=store("atlas.draft")||{};
  const writable=DB_STATE==="ready"?CAN_WRITE!==false:DB_STATE==="local";
  const where=DB_STATE==="ready"?"Saved to this tracker, so it shows on every device you open it on.":DB_STATE==="local"?"Saved in this browser only. Open the tracker signed in to claude.ai to keep check-ins everywhere.":"Connecting to storage…";
  const lockedMsg=DB_STATE==="ready"&&CAN_WRITE===false?`<p class="msg err" style="margin-top:8px">You can view this tracker but not add to it. Ask the owner for edit access.</p>`:"";
  const fields=LOG_FIELDS.map(([k,lab,unit,mn,mx])=>{const last=latest(k);return `<div class="field"><label for="f-${k}">${esc(lab)} <small>${esc(unit)}${last?` · last ${fmt(last.v,MET[k].dec)}`:""}</small></label><input id="f-${k}" name="${k}" type="number" inputmode="decimal" step="any" min="${mn}" max="${mx}" value="${draft[k]!=null?esc(draft[k]):""}" placeholder="${last?fmt(last.v,MET[k].dec).replace(/,/g,""):""}"></div>`;}).join("");
  const entries=CHECKINS.slice().sort((a,b)=>a.date<b.date?1:-1).map(c=>{const inSheet=iso(c.date)<=new Date(lastSheet.date.getTime()+3*DAY);
    const bits=LOG_FIELDS.filter(([k])=>typeof c[k]==="number").map(([k,lab,unit])=>`${lab} ${fmt(c[k],MET[k].dec)}${unit==="%"?"%":" "+unit}`).join(" · ");
    return `<div class="entry"><div><div class="d">${dLong(iso(c.date))}${inSheet?' <span class="chip" style="margin-left:6px">sheet covers this week</span>':""}</div><div class="v">${esc(bits)||"No values"}${c.note?` · ${esc(c.note)}`:""}</div></div>
      <div class="acts">${writable?`<button class="btn" type="button" data-edit="${esc(c.id)}">Edit</button><button class="btn danger" type="button" data-del="${esc(c.id)}">Delete</button>`:""}</div></div>`;}).join("");
  el.innerHTML=`
  <div class="sechead"><div><div class="coord">Field notes</div><h2>Log</h2></div><p>Add this week’s reading and set your targets</p></div>
  <div class="card s7"><div class="cardhead"><div><h3>Weekly check-in</h3><p class="sub">${esc(where)}</p></div><span class="status ${DB_STATE==="ready"?"good":DB_STATE==="local"?"warn":"none"}">${DB_STATE==="ready"?"● Synced storage":DB_STATE==="local"?"▲ This device":"… Connecting"}</span></div>
    <form id="ciForm" novalidate>
      <div class="form"><div class="field"><label for="f-date">Date <small>Monday of the week</small></label><input id="f-date" name="date" type="date" value="${esc(draft.date||toISO(def))}" required></div>${fields}
      <div class="field full"><label for="f-note">Note <small>optional, e.g. travel, illness, festival</small></label><input id="f-note" name="note" type="text" maxlength="80" value="${esc(draft.note||"")}" placeholder="Anything that explains this week"></div></div>
      <div class="formfoot"><button class="btn primary" type="submit" ${writable?"":"disabled"}>Save check-in</button><button class="btn" type="button" id="ciClear">Clear</button><span class="msg" id="ciMsg" role="status"></span></div>
    </form>${lockedMsg}
    <p class="note" style="margin-top:12px">Your Google Sheet stays the source of truth. Check-ins dated after its last week (W${lastSheet.n}, ${dShort(lastSheet.date)}) appear across the app right away, marked as app entries. Once the sheet catches up, its values take over.</p></div>
  <div class="card s5"><div class="cardhead"><div><h3>Goals</h3><p class="sub">Used by the forecast and the goal lines in Trends</p></div></div>
    <form id="goalForm" novalidate><div class="form" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <div class="field"><label for="g-weight">Target weight <small>kg</small></label><input id="g-weight" type="number" step="0.1" min="40" max="150" value="${GOALS.weight??""}"></div>
      <div class="field"><label for="g-fat">Target body fat <small>%</small></label><input id="g-fat" type="number" step="0.1" min="5" max="40" value="${GOALS.fat??""}"></div>
      <div class="field"><label for="g-waist">Target waist <small>in</small></label><input id="g-waist" type="number" step="0.1" min="24" max="50" value="${GOALS.waist??""}"></div>
      <div class="field"><label for="g-date">By <small>date</small></label><input id="g-date" type="date" value="${esc(GOALS.date||"")}"></div></div>
      <div class="formfoot"><button class="btn primary" type="submit" ${writable?"":"disabled"}>Save goals</button><span class="msg" id="gMsg" role="status"></span></div></form>
    <div id="goalProg" style="margin-top:16px;display:grid;gap:12px"></div></div>
  <div class="card s7"><div class="cardhead"><div><h3>App check-ins</h3><p class="sub">${CHECKINS.length} saved</p></div></div>
    <div class="entries">${entries||`<div class="empty">No check-ins yet. Your first one appears here and on Today as week ${lastSheet.n+1}.</div>`}</div>
    <div id="delConfirm"></div></div>
  <div class="card s5"><div class="cardhead"><div><h3>Copy for the sheet</h3><p class="sub">Every weekly reading as tab-separated rows, ready to paste</p></div></div>
    <textarea class="ta" id="csvOut" readonly aria-label="Weekly data as text"></textarea>
    <div class="formfoot"><button class="btn" type="button" id="copyBtn">Copy to clipboard</button><span class="msg" id="copyMsg" role="status"></span></div></div>`;
  // goal progress bars
  const gp=[["weight","Weight"],["fat","Body fat"],["waist","Waist"]].map(([k,lab])=>{const g=GOALS[k];const f=first(k),l=latest(k);if(g==null||!f||!l)return "";const span=f.v-g;const done=span?Math.max(0,Math.min(1,(f.v-l.v)/span)):1;
    return `<div><div style="display:flex;justify-content:space-between;font-size:12px"><b style="font-weight:600">${lab}</b><span class="num" style="color:var(--mute)">${fmt(f.v,1)} → <b style="color:var(--fg)">${fmt(l.v,1)}</b> → ${fmt(g,1)} ${MET[k].unit}</span></div><div style="height:8px;border-radius:99px;background:var(--surface2);margin-top:6px;overflow:hidden"><div style="height:100%;width:${(done*100).toFixed(0)}%;background:${C.teal};border-radius:99px"></div></div><div style="font-size:11px;color:var(--dim);margin-top:3px">${Math.round(done*100)}% of the way from W${D.weeks[f.i].n}</div></div>`;}).join("");
  $("#goalProg").innerHTML=gp;
  // csv
  const cols=["weight","fat","visceral","smWhole","bodyAge","waist","gripR","gripL","rmr"];
  $("#csvOut").value=["Week\tDate\tSource\t"+cols.map(c=>MET[c].label).join("\t"),...D.weeks.map((w,j)=>`W${w.n}\t${toISO(w.date)}\t${w.src}\t`+cols.map(c=>{const v=seriesOf(c)[j];return v==null?"":v;}).join("\t"))].join("\n");
  const f=$("#ciForm");
  f.addEventListener("input",()=>{const o={};new FormData(f).forEach((v,k)=>o[k]=v);store("atlas.draft",o);});
  $("#ciClear").addEventListener("click",()=>{store("atlas.draft",{});renderLog();});
  f.addEventListener("submit",async e=>{e.preventDefault();const msg=$("#ciMsg");msg.className="msg";
    const date=$("#f-date").value;if(!date){msg.textContent="Pick the date of the week.";msg.className="msg err";$("#f-date").setAttribute("aria-invalid","true");return;}
    const rec={date,note:$("#f-note").value.trim().slice(0,80),updatedAt:new Date().toISOString()};let any=false,bad=null;
    LOG_FIELDS.forEach(([k,lab,unit,mn,mx])=>{const inp=$("#f-"+k);inp.removeAttribute("aria-invalid");const raw=inp.value.trim();if(raw==="")return;const v=parseFloat(raw);if(isNaN(v)||v<mn||v>mx){bad=bad||`${lab} should be between ${mn} and ${mx} ${unit}.`;inp.setAttribute("aria-invalid","true");return;}rec[k]=v;any=true;});
    if(bad){msg.textContent=bad;msg.className="msg err";return;}
    if(!any){msg.textContent="Enter at least one reading, such as weight.";msg.className="msg err";return;}
    msg.textContent="Saving…";
    try{await saveCheckin(rec);store("atlas.draft",{});msg.textContent=`Saved ${dLong(iso(date))}.`;msg.className="msg ok";}catch(err){msg.textContent=`Couldn’t save: ${err&&err.message?err.message:"storage refused the write"}. Your entries are still in the form.`;msg.className="msg err";}
  });
  $("#goalForm").addEventListener("submit",async e=>{e.preventDefault();const msg=$("#gMsg");const num=id=>{const v=parseFloat($(id).value);return isNaN(v)?null:v;};
    const g={weight:num("#g-weight"),fat:num("#g-fat"),waist:num("#g-waist"),date:$("#g-date").value||null};msg.textContent="Saving…";msg.className="msg";
    try{await saveGoals(g);msg.textContent="Goals saved.";msg.className="msg ok";}catch(err){msg.textContent="Couldn’t save goals. Try again.";msg.className="msg err";}});
  $$("[data-edit]",el).forEach(b=>b.addEventListener("click",()=>{const c=CHECKINS.find(x=>x.id===b.dataset.edit);if(!c)return;const o={date:c.date,note:c.note||""};LOG_FIELDS.forEach(([k])=>{if(typeof c[k]==="number")o[k]=c[k];});store("atlas.draft",o);renderLog();$("#f-date").focus();$("#ciForm").scrollIntoView({behavior:"smooth",block:"start"});}));
  $$("[data-del]",el).forEach(b=>b.addEventListener("click",()=>{const c=CHECKINS.find(x=>x.id===b.dataset.del);if(!c)return;const box=$("#delConfirm");
    box.innerHTML=`<div class="entry" style="margin-top:10px;border-color:color-mix(in srgb,var(--bad) 45%,transparent)"><div><div class="d">Delete the ${dLong(iso(c.date))} check-in?</div><div class="v">This can’t be undone.</div></div><div class="acts"><button class="btn" type="button" id="delNo">Keep</button><button class="btn danger" type="button" id="delYes">Delete</button></div></div>`;
    $("#delNo").addEventListener("click",()=>box.innerHTML="");$("#delYes").addEventListener("click",async()=>{try{await deleteCheckin(c.id);}catch(err){box.innerHTML=`<p class="msg err">Couldn’t delete. Try again.</p>`;}});$("#delYes").focus();}));
  $("#copyBtn").addEventListener("click",()=>{const ta=$("#csvOut");const ok=()=>{$("#copyMsg").textContent="Copied.";$("#copyMsg").className="msg ok";};
    try{navigator.clipboard.writeText(ta.value).then(ok,()=>{ta.focus();ta.select();$("#copyMsg").textContent="Text selected. Press Ctrl+C or ⌘C to copy.";});}catch(e){ta.focus();ta.select();$("#copyMsg").textContent="Text selected. Press Ctrl+C or ⌘C to copy.";}});
}

/* ================= Storage (db capability, local fallback) ================= */
async function initStore(){
  let db=null;
  try{db=window.claude&&window.claude.use?await window.claude.use("db"):null;}catch(e){db=null;}
  if(!db){DB_STATE="local";CHECKINS=store("atlas.checkins")||[];GOALS={...DEFAULT_GOALS,...(store("atlas.goals")||{})};refresh();return;}
  DB=db;
  try{const user=await window.claude.use("user");if(user){const ce=await user.canEdit();CAN_WRITE=ce;}}catch(e){}
  let gotC=false,gotG=false;
  const timer=setTimeout(()=>{if(!gotC&&!gotG){DB_STATE="local";CHECKINS=store("atlas.checkins")||[];refresh();}},10000);
  db.collection("checkins").onSnapshot(snap=>{gotC=true;clearTimeout(timer);DB_STATE="ready";CHECKINS=snap.docs.map(d=>({...d.data(),id:d.id})).filter(c=>typeof c.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(c.date));refresh();},err=>{clearTimeout(timer);if(!gotC){DB_STATE="local";CHECKINS=store("atlas.checkins")||[];refresh();}});
  db.doc("settings/goals").onSnapshot(snap=>{gotG=true;if(snap.exists){const g=snap.data()||{};GOALS={...DEFAULT_GOALS,...pickGoals(g)};}refresh();},()=>{});
}
function pickGoals(g){const o={};["weight","fat","waist"].forEach(k=>{if(typeof g[k]==="number")o[k]=g[k];else if(g[k]===null)o[k]=null;});if(typeof g.date==="string"||g.date===null)o.date=g.date;return o;}
async function saveCheckin(rec){
  const id=rec.date;
  if(DB_STATE==="ready"&&DB){await DB.collection("checkins").doc(id).set(rec);return;}
  const all=(store("atlas.checkins")||[]).filter(c=>c.id!==id);all.push({...rec,id});store("atlas.checkins",all);CHECKINS=all;refresh();
}
async function deleteCheckin(id){
  if(DB_STATE==="ready"&&DB){await DB.collection("checkins").doc(id).delete();return;}
  const all=(store("atlas.checkins")||[]).filter(c=>c.id!==id);store("atlas.checkins",all);CHECKINS=all;refresh();
}
async function saveGoals(g){
  if(DB_STATE==="ready"&&DB){await DB.doc("settings/goals").set(g);return;}
  store("atlas.goals",g);GOALS={...DEFAULT_GOALS,...g};refresh();
}
let refreshT=0;
function refresh(){clearTimeout(refreshT);refreshT=setTimeout(()=>{if(!SHEET)return;const keepFocus=document.activeElement&&document.activeElement.id;D=mergeCheckins(SHEET);header();renderAll();if(keepFocus&&$("#"+keepFocus)&&!/^f-|^g-/.test(keepFocus))$("#"+keepFocus).focus({preventScroll:true});},60);}

/* ================= Shell ================= */
function go(tab,fromHash){
  if(!VIEWS.includes(tab))tab="today";S.tab=tab;
  $$(".tabs a[data-tab]").forEach(a=>{if(a.dataset.tab===tab)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
  $$(".view").forEach(v=>v.classList.toggle("active",v.id==="v-"+tab));
  if(!fromHash){try{history.replaceState(null,"","#"+tab);}catch(e){}}
  window.scrollTo({top:0});
  if(D)renderTab(tab);
}
function renderTab(t){({today:renderToday,body:renderBody,trends:renderTrends,labs:renderLabs,log:renderLog})[t]();}
function renderAll(){if(!D)return;stopPlay();renderTab(S.tab);
  // Pre-render others lazily so switching is instant and hidden views stay current
  VIEWS.filter(v=>v!==S.tab).forEach(v=>$("#v-"+v).dataset.stale="1");}
function header(){
  const w=D.weeks[D.weeks.length-1];const f=new Date(SNAP.fetchedAt);const dob=iso(L.dob);
  $("#whoLine").textContent=`Priyam Dutta · ${D.weeks.length} weeks logged`;
  $("#syncText").textContent=isNaN(f)?"Synced":`Sheet synced ${f.toLocaleDateString("en-IN",{day:"numeric",month:"short"})}`;
  $("#railFoot").innerHTML=`<div class="eyebrow" style="margin-bottom:6px">Sources</div>Sheet syncs every Monday 7:00 PM IST from the <b>Priyam</b> tab. Next: <b>${nextSync()}</b><br><br>Latest log: <b>W${w.n}</b> · ${dLong(w.date)}${w.src==="app"?" (app)":""}<br>App check-ins: <b>${CHECKINS.length}</b>`;
}
function nextSync(){const now=new Date();const ist=new Date(now.getTime()+(now.getTimezoneOffset()+330)*6e4);const d=new Date(ist);d.setHours(19,0,0,0);let add=(1-d.getDay()+7)%7;if(add===0&&ist>=d)add=7;d.setDate(d.getDate()+add);return d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});}
async function getJSON(u){const r=await fetch(u,{cache:"no-store"});if(!r.ok)throw new Error(u+" returned "+r.status);return r.json();}
async function boot(){
  readTheme();
  try{
    const [s,l]=await Promise.all([getJSON(SHEET_URL),getJSON(LABS_URL)]);
    SNAP=s;L=l;SHEET=parseSheet(s);
    try{const g=store("atlas.goals");if(g)GOALS={...DEFAULT_GOALS,...g};}catch(e){}
    D=mergeCheckins(SHEET);header();
    const h=(location.hash||"").replace("#","");go(VIEWS.includes(h)?h:"today",true);
    initStore();
  }catch(e){$("#main").innerHTML=`<div class="card err"><h3>Couldn’t load the data</h3><p class="note" style="margin-top:6px">${esc(e.message)}. Refresh the page. If it keeps happening, the last sheet sync may have written a broken file.</p></div>`;}
}
$$(".tabs a[data-tab]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();go(a.dataset.tab);}));
addEventListener("hashchange",()=>{const h=location.hash.replace("#","");if(VIEWS.includes(h)&&h!==S.tab)go(h,true);});
let rz,lastW=innerWidth;addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(()=>{if(Math.abs(innerWidth-lastW)<40)return;lastW=innerWidth;if(D&&S.tab!=="log")renderTab(S.tab);},200);});
const mq=matchMedia("(prefers-color-scheme: dark)");const onTheme=()=>{readTheme();if(D&&S.tab!=="log")renderTab(S.tab);else Contour.redraw();};
mq.addEventListener&&mq.addEventListener("change",onTheme);
new MutationObserver(onTheme).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
boot();
})();
