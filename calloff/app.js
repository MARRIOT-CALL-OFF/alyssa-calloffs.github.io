/* Call Off List (Alyssa's). Everything lives on this phone and works with no signal.
   Every add, edit and delete also waits in a line here ("outbox") and goes to the master sheet
   as soon as there's service. The sheet keeps every change forever. */
(function(){
"use strict";
const KEY="calloff-v1";
const DEFAULT_LISTS={staff:["Trish","Aliki","Savannah","Fred","Lea","Kaylie","Tayanna","Stephanie","Nick"],shifts:["AM","MID","PM","AUDIT","Night"],reasons:["Sick","Car trouble","Car accident","Family","Personal","No call/no show","Other"],notice:["Same day","1 day","2+ days","No notice","Partial shift"]};
// The call offs from the Excel list. They're already on the master sheet under these same IDs.
// The call offs themselves are never stored in these files (anyone can open the website).
// A phone gets them from the master sheet with the restore code.
const SEEDS=[];
let store={entries:[],lists:structuredClone(DEFAULT_LISTS),me:"",outboxN:0,lastOk:null,lastErr:""};
const S={get entries(){return store.entries},get lists(){return store.lists},tab:"home",loaded:true,
  logPerson:"all",logReason:"all",logMonth:"all",cal:null,calSel:null,person:null,readOnly:false,syncing:false,installEvt:null};
const $=s=>document.querySelector(s);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const isStandalone=()=>{try{return window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true}catch(e){return false}};
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
function deviceName(){const u=navigator.userAgent;if(/iphone/i.test(u))return"iPhone";if(/ipad/i.test(u))return"iPad";if(/android/i.test(u))return"Android phone";if(/windows/i.test(u))return"Windows computer";if(/mac/i.test(u))return"Mac";return"Browser"}
function newId(p){return p+"-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,7).toUpperCase()}
function fmtStamp(iso){if(!iso)return"never";const d=new Date(iso);return d.toLocaleDateString(undefined,{month:"short",day:"numeric"})+", "+d.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"})}
const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_L=["January","February","March","April","May","June","July","August","September","October","November","December"];
const DOW=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
function startOfMonth(d){return new Date(d.getFullYear(),d.getMonth(),1)}
function iso(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function parse(s){const [y,m,d]=String(s).split("-").map(Number);return new Date(y,(m||1)-1,d||1)}
function ym(s){return String(s).slice(0,7)}
const todayIso=()=>iso(new Date());
function norm(v){return String(v??"").trim()}
function same(a,b){return norm(a).toLowerCase()===norm(b).toLowerCase()}
function reasonColor(r){const k=norm(r).toLowerCase();
  if(k.includes("no call"))return"var(--r-ncns)";if(k.includes("sick"))return"var(--r-sick)";if(k.includes("car"))return"var(--r-car)";
  if(k.includes("family"))return"var(--r-family)";if(k.includes("personal"))return"var(--r-personal)";return"var(--r-other)"}
const isPartial=e=>norm(e.notice).toLowerCase().includes("partial");
const isNCNS=e=>norm(e.reason).toLowerCase().includes("no call");
function sorted(){return [...S.entries].sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||"").localeCompare(String(a.createdAt||"")))}
function forPerson(n){return S.entries.filter(e=>same(e.name,n))}
function thisMonth(list){const k=ym(todayIso());return list.filter(e=>ym(e.date)===k)}
function last90(list){const c=new Date();c.setDate(c.getDate()-90);const k=iso(c);return list.filter(e=>e.date>=k)}
function level(n){const m=thisMonth(forPerson(n)).length,ncns=forPerson(n).some(isNCNS);
  if(m>=3||ncns&&m>=1)return["high","High"];if(m>=2)return["watch","Watch"];return["ok","OK"]}
function allPeople(){const set=[...S.lists.staff];S.entries.forEach(e=>{if(e.name&&!set.some(n=>same(n,e.name)))set.push(norm(e.name))});return set}
function countBy(list,key){const m=new Map();list.forEach(e=>{const v=norm(e[key])||"—";const k=[...m.keys()].find(x=>same(x,v))||v;m.set(k,(m.get(k)||0)+1)});return [...m.entries()].sort((a,b)=>b[1]-a[1])}
function fmtLong(s){const d=parse(s);return DOW[d.getDay()]+", "+MONTHS[d.getMonth()]+" "+d.getDate()+", "+d.getFullYear()}
function daysAgo(s){const ms=parse(todayIso())-parse(s);const n=Math.round(ms/864e5);return n===0?"today":n===1?"yesterday":n+" days ago"}

/* ---------- tabs ---------- */
const ICONS={home:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',log:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',people:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',set:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'};
const TABS=[["home","Home"],["log","Log"],["cal","Calendar"],["set","More"]];
function renderTabs(){$("#tabs").innerHTML=TABS.map(([k,l])=>`<button type="button" data-tab="${k}" ${S.tab===k?'aria-current="page"':""}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${l}</button>`).join("")}
function go(t){if(t===S.tab&&!S.person){window.scrollTo(0,0);return}S.tab=t;S.person=null;nav();render();window.scrollTo(0,0)}

/* ---------- views ---------- */
function itemHTML(e){const d=parse(e.date);
  return `<button class="item" type="button" data-edit="${esc(e.id)}"><div class="date-chip"><b>${d.getDate()}</b><span>${MONTHS[d.getMonth()]}</span></div>
  <div style="min-width:0"><div class="who">${esc(e.name)} ${e.shift?`<span class="muted" style="font-weight:500">· ${esc(e.shift)}</span>`:""}</div>
  <div class="meta">${esc(e.notice||"")}${e.coveredBy&&e.coveredBy!=="-"?` · covered by ${esc(e.coveredBy)}`:""}${e.notes?` · ${esc(e.notes)}`:""}</div></div>
  <span class="tag"><span class="dot" style="background:${reasonColor(e.reason)}"></span>${esc(e.reason||"—")}</span></button>`}
function emptyHTML(title,body){return `<div class="empty"><b>${esc(title)}</b>${esc(body)}</div>`}
function loadingNote(){return S.tab==="home"?installBanner():""}
function barsHTML(pairs,color){if(!pairs.length)return `<p class="muted" style="margin:0">Nothing logged yet.</p>`;const max=Math.max(...pairs.map(p=>p[1]));
  return `<div class="bars">${pairs.map(([k,v])=>`<div class="bar"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(k)}</span><div class="track"><div class="fill" style="width:${v/max*100}%;${color?`background:${reasonColor(k)}`:""}"></div></div><b class="num">${v}</b></div>`).join("")}</div>`}

function vLog(){
  const months=[...new Set(S.entries.map(e=>ym(e.date)))].sort().reverse();
  let list=sorted();
  if(S.logPerson!=="all")list=list.filter(e=>same(e.name,S.logPerson));
  if(S.logReason!=="all")list=list.filter(e=>same(e.reason,S.logReason));
  if(S.logMonth!=="all")list=list.filter(e=>ym(e.date)===S.logMonth);
  const groups=[];list.forEach(e=>{const k=ym(e.date);let g=groups.find(x=>x.k===k);if(!g)groups.push(g={k,items:[]});g.items.push(e)});
  const reasons=[...new Set([...S.lists.reasons,...S.entries.map(e=>norm(e.reason)).filter(Boolean)].map(r=>r))].filter((r,i,a)=>a.findIndex(x=>same(x,r))===i);
  return `<div class="view">${loadingNote()}
  <div class="filters">
    <select class="chip" id="fPerson" aria-label="Person"><option value="all">Everyone</option>${allPeople().map(n=>`<option ${same(S.logPerson,n)?"selected":""}>${esc(n)}</option>`).join("")}</select>
    <select class="chip" id="fReason" aria-label="Reason"><option value="all">All reasons</option>${reasons.map(r=>`<option ${same(S.logReason,r)?"selected":""}>${esc(r)}</option>`).join("")}</select>
    <select class="chip" id="fMonth" aria-label="Month"><option value="all">All months</option>${months.map(k=>{const d=parse(k+"-01");return `<option value="${k}" ${S.logMonth===k?"selected":""}>${MONTHS_L[d.getMonth()]} ${d.getFullYear()}</option>`}).join("")}</select>
  </div>
  <div class="muted num" style="font-size:13px">${list.length} call off${list.length===1?"":"s"} shown · tap one to edit</div>
  ${groups.length?groups.map(g=>{const d=parse(g.k+"-01");return `<section class="card"><div class="row between"><h2>${MONTHS_L[d.getMonth()]} ${d.getFullYear()}</h2><span class="muted num">${g.items.length}</span></div><div class="list">${g.items.map(itemHTML).join("")}</div></section>`}).join("")
   :`<div class="card">${emptyHTML(S.loaded?"Nothing matches":"Loading the list…",S.loaded?"Try another filter, or log a call off.":"")}</div>`}
  </div>`}

function vCal(){
  const m=S.cal,y=m.getFullYear(),mo=m.getMonth(),days=new Date(y,mo+1,0).getDate(),lead=m.getDay();
  const k=iso(m).slice(0,7),inMonth=S.entries.filter(e=>ym(e.date)===k);
  let cells=DOW.map(d=>`<div class="dow">${d[0]}</div>`).join("");
  for(let i=0;i<lead;i++)cells+=`<div class="day out" aria-hidden="true"></div>`;
  for(let d=1;d<=days;d++){const di=iso(new Date(y,mo,d)),es=inMonth.filter(e=>e.date===di);
    cells+=`<button type="button" class="day ${di===todayIso()?"today":""} ${S.calSel===di?"sel":""}" data-day="${di}" aria-label="${fmtLong(di)}, ${es.length} call offs"><span class="n">${d}</span>${es.slice(0,3).map(e=>`<span class="who" style="background:${reasonColor(e.reason)}">${esc(e.name)}</span>`).join("")}${es.length>3?`<span class="n">+${es.length-3}</span>`:""}</button>`}
  const sel=S.calSel&&ym(S.calSel)===k?inMonth.filter(e=>e.date===S.calSel):null;
  // year grid
  const people=allPeople(),yr=y;
  const grid=`<table class="grid"><thead><tr><th>Name</th>${MONTHS.map(x=>`<th>${x[0]}${x[1]}</th>`).join("")}<th>Yr</th></tr></thead><tbody>${people.map(n=>{const pe=forPerson(n).filter(e=>e.date.startsWith(yr+"-"));let tot=0;
    return `<tr><td>${esc(n)}</td>${MONTHS.map((_,i)=>{const c=pe.filter(e=>parse(e.date).getMonth()===i).length;tot+=c;return `<td class="num ${c>=2?"hot":""}">${c||""}</td>`}).join("")}<td class="num"><b>${tot||""}</b></td></tr>`}).join("")}</tbody></table>`;
  return `<div class="view">${loadingNote()}
  <div class="month-head"><button class="icon-btn" type="button" data-cal="-1" aria-label="Previous month">‹</button><h2>${MONTHS_L[mo]} ${y}</h2><button class="icon-btn" type="button" data-cal="1" aria-label="Next month">›</button></div>
  <div class="row muted" style="font-size:13px;gap:14px;flex-wrap:wrap"><span class="num">${inMonth.length} call off${inMonth.length===1?"":"s"}</span><button class="back" type="button" data-cal="0">Today</button></div>
  <div class="cal">${cells}</div>
  ${sel?`<section class="card"><h2>${fmtLong(S.calSel)}</h2>${sel.length?`<div class="list">${sel.map(itemHTML).join("")}</div>`:`<p class="muted" style="margin:8px 0 0">No call offs this day.</p>`}<div style="margin-top:10px"><button class="btn" type="button" data-new-date="${S.calSel}">+ Log for this day</button></div></section>`:""}
  <section class="card"><div class="row between" style="margin-bottom:8px"><h2>${yr} at a glance</h2><span class="label">red = 2+</span></div><div class="grid-wrap">${grid}</div></section>
  </div>`}

function spark(name){const now=new Date();let out="";for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1),k=iso(d).slice(0,7);const c=forPerson(name).filter(e=>ym(e.date)===k).length;out+=`<i class="${c?"on":""}" style="height:${Math.min(100,c*34+10)}%" title="${MONTHS[d.getMonth()]}: ${c}"></i>`}return `<div class="spark" aria-label="Last 6 months">${out}</div>`}

function vPeople(){
  if(S.person)return vPerson(S.person);
  const ppl=allPeople().map(n=>({n,all:forPerson(n),m:thisMonth(forPerson(n)),l:level(n)})).sort((a,b)=>b.m.length-a.m.length||b.all.length-a.all.length||a.n.localeCompare(b.n));
  const mo=thisMonth(S.entries);
  return `<div class="view">${loadingNote()}${thanksBanner()}
  ${S.entries.length?"":firstRunCard()}
  <button class="log-btn" type="button" data-new><span class="plus">+</span>Log a call off</button>
  <div class="row between" style="align-items:baseline"><h2>Everyone</h2><span class="muted num" style="font-size:13px">${MONTHS_L[new Date().getMonth()]}: ${mo.length} call off${mo.length===1?"":"s"}</span></div>
  <div class="muted" style="font-size:13px;margin-top:-8px">Tap a name for the full breakdown. Bars show the last 6 months.</div>
  <div class="people">${ppl.map(p=>{const last=sorted().find(e=>same(e.name,p.n));return `<button class="person" type="button" data-person="${esc(p.n)}"><div class="row between"><span class="nm">${esc(p.n)}</span><span class="flag ${p.l[0]}">${p.l[1]}</span></div>
    <div class="line"><span>This month</span><b class="num">${p.m.length}</b></div><div class="line"><span>Total</span><b class="num">${p.all.length}</b></div>${p.all.some(isPartial)?`<div class="line"><span>Left mid-shift</span><b class="num">${p.all.filter(isPartial).length}</b></div>`:""}
    <div class="line"><span>Last</span><b>${last?MONTHS[parse(last.date).getMonth()]+" "+parse(last.date).getDate():"—"}</b></div>${spark(p.n)}</button>`}).join("")}</div></div>`}

function firstRunCard(){
  const url=COSync.syncUrl();
  return `<section class="card first-run"><h2>Bring in the call off list</h2>
  <p class="muted" style="margin:6px 0 10px;font-size:14px">This phone doesn't have any call offs yet. Type the restore code to load every call off from the master sheet.</p>
  <form class="add-row" data-restore><input class="input" id="restoreCode" inputmode="numeric" autocomplete="off" placeholder="Restore code"><button class="btn primary" type="submit" ${url?"":"disabled"}>Load</button></form>
  <div id="restoreMsg"></div></section>`}

function vPerson(n){
  const all=sorted().filter(e=>same(e.name,n)),m=thisMonth(all),d90=last90(all),l=level(n);
  const covered=S.entries.filter(e=>same(e.coveredBy,n)).length;
  const wk=[0,0,0,0,0,0,0];all.forEach(e=>wk[parse(e.date).getDay()]++);const wmax=Math.max(1,...wk);
  const ncns=all.filter(isNCNS).length;
  // longest gap / streaks: consecutive days
  let runs=0;for(let i=0;i<all.length-1;i++){if((parse(all[i].date)-parse(all[i+1].date))/864e5===1)runs++}
  const yr=new Date().getFullYear();
  return `<div class="view">
  <button class="back" type="button" data-back>‹ Everyone</button>
  <div class="hero-p"><div><h2>${esc(n)}</h2><div class="muted">${all.length?`Last call off ${daysAgo(all[0].date)}`:"No call offs logged"}</div></div><span class="flag ${l[0]}">${l[1]}</span></div>
  <div class="stats"><div class="stat"><b class="num">${m.length}</b><span>This month</span></div><div class="stat"><b class="num">${d90.length}</b><span>Last 90 days</span></div>
    <div class="stat"><b class="num">${all.filter(e=>e.date.startsWith(yr+"-")).length}</b><span>${yr}</span></div><div class="stat"><b class="num">${all.length}</b><span>All time</span></div></div>
  <div class="stats"><div class="stat"><b class="num">${ncns}</b><span>No call/no show</span></div><div class="stat"><b class="num">${all.filter(isPartial).length}</b><span>Left mid-shift</span></div>
    <div class="stat"><b class="num">${all.filter(e=>{const v=norm(e.notice).toLowerCase();return v.includes("no notice")||v==="same day"}).length}</b><span>Short notice</span></div><div class="stat"><b class="num">${covered}</b><span>Covered for others</span></div></div>
  ${runs?`<div class="muted" style="font-size:13px;margin-top:-6px">${runs} time${runs===1?"":"s"} called off two days in a row</div>`:""}
  <div class="two"><section class="card"><h2 style="margin-bottom:10px">By reason</h2>${barsHTML(countBy(all,"reason"),true)}</section>
    <section class="card"><h2 style="margin-bottom:10px">By notice</h2>${barsHTML(countBy(all,"notice"))}</section>
    <section class="card"><h2 style="margin-bottom:10px">By shift</h2>${barsHTML(countBy(all,"shift"))}</section>
    <section class="card"><h2 style="margin-bottom:10px">Who covered</h2>${barsHTML(countBy(all.filter(e=>norm(e.coveredBy)&&norm(e.coveredBy)!=="-"),"coveredBy"))}</section></div>
  <section class="card"><h2 style="margin-bottom:10px">Day of the week</h2><div class="week">${wk.map((c,i)=>`<div class="col"><div class="colbar"><i style="height:${c/wmax*100}%"></i></div><b class="num" style="color:var(--ink)">${c}</b>${DOW[i]}</div>`).join("")}</div></section>
  <section class="card"><div class="row between"><h2>Every call off</h2><button class="btn" type="button" data-new-person="${esc(n)}">+ Log</button></div>${all.length?`<div class="list">${all.map(itemHTML).join("")}</div>`:emptyHTML("Nothing yet","")}</section>
  </div>`}

function vSet(){
  const sec=(key,title,help)=>`<section class="card"><h2>${title}</h2><p class="muted" style="margin:4px 0 10px;font-size:13px">${help}</p>
    <div class="edit-list">${S.lists[key].map((v,i)=>`<span class="tag">${esc(v)}<button type="button" data-rm="${key}:${i}" aria-label="Remove ${esc(v)}" ${S.readOnly?"disabled":""}>×</button></span>`).join("")}</div>
    <form class="add-row" data-add="${key}"><input class="input" id="add-${key}" placeholder="Add…" ${S.readOnly?"disabled":""}><button class="btn" type="submit" ${S.readOnly?"disabled":""}>Add</button></form></section>`;
  return `<div class="view">${backupCard()}
  ${sec("staff","Staff","Who can be picked when logging. Removing a name keeps their past call offs.")}
  ${sec("shifts","Shifts","Shift choices on the log form.")}
  ${sec("reasons","Reasons","No call/no show and anything with “sick” or “car” get their own colors.")}
  ${sec("notice","Notice given","How much warning they gave.")}
  <section class="card"><h2>How flags work</h2><p class="muted" style="margin:6px 0 0;font-size:13px"><b>Watch</b> means 2 call offs this month. <b>High</b> means 3 or more this month, or any no call/no show with a call off this month.</p></section>
  </div>`}

/* ---------- sheet (log / edit) ---------- */
let form=null;
function openSheet(entry,preset){
  form=entry?{...entry}:{id:null,date:(preset&&preset.date)||todayIso(),name:(preset&&preset.name)||"",shift:"",reason:"",notice:"",coveredBy:"",notes:""};
  form.armed=false;drawSheet();try{history.pushState({tab:S.tab,person:S.person,sheet:true},"")}catch(e){}}
function choiceGroup(key,opts){return `<div class="choices">${opts.map(o=>`<button type="button" class="choice" data-pick="${key}" data-val="${esc(o)}" aria-pressed="${same(form[key],o)}">${esc(o)}</button>`).join("")}</div>`}
function drawSheet(){
  const staff=allPeople(),cover=[...new Set([...staff,...S.entries.map(e=>norm(e.coveredBy)).filter(v=>v&&v!=="-")])];
  $("#sheetHost").innerHTML=`<div class="scrim" data-close><div class="sheet" role="dialog" aria-modal="true" aria-label="${form.id?"Edit call off":"Log a call off"}">
   <div class="grab"></div><div class="row between"><h2 style="font-size:19px">${form.id?"Edit call off":"Log a call off"}</h2><button class="icon-btn" type="button" data-x aria-label="Close">×</button></div>
   <div class="field"><span class="label">Who</span>${choiceGroup("name",staff)}</div>
   <div class="field"><label class="label" for="fDate">Date</label><input class="input" type="date" id="fDate" value="${esc(form.date)}"></div>
   <div class="field"><span class="label">Shift</span>${choiceGroup("shift",S.lists.shifts)}</div>
   <div class="field"><span class="label">Reason</span>${choiceGroup("reason",S.lists.reasons)}</div>
   <div class="field"><span class="label">Notice given</span>${choiceGroup("notice",S.lists.notice)}</div>
   <div class="field"><label class="label" for="fCover">Covered by</label><input class="input" id="fCover" list="coverList" value="${esc(form.coveredBy==="-"?"":form.coveredBy)}" placeholder="Name, or leave blank if nobody"><datalist id="coverList">${cover.map(c=>`<option value="${esc(c)}">`).join("")}</datalist></div>
   <div class="field"><label class="label" for="fNotes">Notes</label><textarea class="input" id="fNotes" placeholder="e.g. called at 6am for 7:30 shift">${esc(form.notes)}</textarea></div>
   <div id="formErr"></div>
   <div class="sheet-actions">${form.id?`<button class="btn danger ${form.armed?"armed":""}" type="button" data-del>${form.armed?"Tap again to delete":"Delete"}</button>`:""}
     <div class="right"><button class="btn" type="button" data-x>Cancel</button><button class="btn primary" type="button" data-save ${S.readOnly?"disabled":""}>${form.id?"Save changes":"Save"}</button></div></div>
  </div></div>`}
function closeSheet(fromBack){const was=!!form;$("#sheetHost").innerHTML="";form=null;if(was&&!fromBack&&history.state&&history.state.sheet){S.skipPop=true;history.back()}}
function readForm(){form.date=$("#fDate").value;form.coveredBy=norm($("#fCover").value);form.notes=norm($("#fNotes").value)}
/* ---------- Thanksgiving: only on the 4th Thursday of November ---------- */
function isThanksgiving(d){d=d||new Date();return d.getMonth()===10&&d.getDay()===4&&d.getDate()>=22&&d.getDate()<=28}
function thanksBanner(){if(!isThanksgiving())return"";
  return `<div class="tg-card"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${LEAF}"/><path d="M12 22V9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg><div><b>Happy Thanksgiving${store.me?", "+esc(store.me):""}!</b><span>Hope the shift is an easy one.</span></div></div>`}
const LEAF="M12 1.5c-1.2 2.3-3.6 3-5.6 2.4.6 2-.3 3.6-2.2 4.4 1.9 1 2.4 2.6 1.5 4.4 2-.2 3.4.6 3.9 2.3L12 13.5l2.4 1.5c.5-1.7 1.9-2.5 3.9-2.3-.9-1.8-.4-3.4 1.5-4.4-1.9-.8-2.8-2.4-2.2-4.4-2 .6-4.4-.1-5.6-2.4z";
function paintSeason(){
  const host=document.getElementById("season");if(!host)return;
  if(!isThanksgiving()){host.innerHTML="";document.documentElement.classList.remove("tg");return}
  document.documentElement.classList.add("tg");
  if(host.childElementCount)return;
  const cols=["#D9773B","#E3A33A","#B5452F","#C9603A","#E8B15A"];let out="";
  for(let i=0;i<16;i++){const x=(i*61)%100,s=18+(i*7)%22,d=14+(i*5)%12,dl=-((i*3.7)%d),r=(i*47)%360;
    out+=`<svg class="leaf" viewBox="0 0 24 24" style="left:${x}%;width:${s}px;height:${s}px;color:${cols[i%cols.length]};animation-duration:${d}s;animation-delay:${dl}s;--r:${r}deg"><path d="${LEAF}" fill="currentColor"/></svg>`}
  host.innerHTML=out}

/* ---------- install + backup ---------- */
function installBanner(){
  if(isStandalone())return"";
  const img=`<img src="icons/icon-192.png" alt="" width="40" height="40" style="border-radius:10px;flex:none">`;
  if(isIOS())return `<div class="banner">${img}<div><b>Put it on your Home Screen first</b>Tap the Share button <span aria-hidden="true">(square with the arrow)</span>, then <b style="display:inline">Add to Home Screen</b>. Open it from there from now on, so all your call offs stay together.</div></div>`;
  if(S.installEvt)return `<div class="banner">${img}<div style="flex:1"><b>Install the app</b>Puts Call Offs on your home screen. Works with no signal.</div><button class="btn primary" type="button" data-install>Install</button></div>`;
  return `<div class="banner">${img}<div><b>Add it to your home screen</b>Tap the browser menu (⋮), then <b style="display:inline">Add to Home screen</b> or <b style="display:inline">Install app</b>.</div></div>`;
}
function syncState(){
  const url=COSync.syncUrl();
  if(!url)return["wait",store.outboxN?store.outboxN+" waiting":"Backup off"];
  if(store.outboxN)return[store.lastErr&&navigator.onLine?"err":"wait",store.outboxN+" waiting"];
  if(store.lastErr)return["err","Backup failed"];
  return["ok","Backed up"];
}
function backupCard(){
  const [cls,label]=syncState(),url=COSync.syncUrl();
  const why=!url?"The master sheet link isn't set up yet. Everything is saved on this phone and goes to the sheet once it is."
    :store.outboxN&&!navigator.onLine?"No signal. Changes are saved on this phone and go to the master sheet when there's service."
    :store.lastErr?"The last try didn't go through. It tries again by itself.":"Every change is on the master sheet.";
  return `<section class="card"><div class="row between" style="margin-bottom:8px"><h2>Master sheet backup</h2><span class="sync ${cls}"><i></i><span>${esc(label)}</span></span></div>
  <p class="muted" style="margin:0 0 10px;font-size:13px">${esc(why)}</p>
  <dl class="kv"><dt>Last backup</dt><dd>${esc(store.lastOk?fmtStamp(new Date(store.lastOk).toISOString()):"never")}</dd><dt>Waiting to send</dt><dd class="num">${store.outboxN}</dd><dt>Using this phone</dt><dd>${esc(store.me||"—")}</dd></dl>
  <div class="row" style="margin-top:12px;flex-wrap:wrap"><button class="btn primary" type="button" data-sync ${url?"":"disabled"}>Back up now</button><button class="btn" type="button" data-rename>Change name</button></div>
  <details style="margin-top:12px"><summary class="muted" style="font-size:13px;cursor:pointer">Restore from the master sheet</summary>
    <p class="muted" style="font-size:13px;margin:8px 0">For a new phone. Replaces what's on this phone with the master sheet's list. Needs the restore code.</p>
    <form class="add-row" data-restore><input class="input" id="restoreCode" inputmode="numeric" autocomplete="off" placeholder="Restore code"><button class="btn" type="submit" ${url?"":"disabled"}>Restore</button></form>
    <div id="restoreMsg"></div></details></section>`;
}
function paintSync(){const [cls,label]=syncState();const p=$("#syncPill");p.className="sync "+cls;p.querySelector("span").textContent=label}

function render(){renderTabs();
  const n=S.entries.length;$("#sub").textContent=`${n} call off${n===1?"":"s"} logged`;
  paintSync();
  $("#main").innerHTML={home:vPeople,log:vLog,cal:vCal,set:vSet}[S.tab]()}

/* ---------- Back button: goes to the last screen in the app, never out of it ---------- */
function nav(){try{history.pushState({tab:S.tab,person:S.person},"","#"+S.tab)}catch(e){}}
window.addEventListener("popstate",e=>{
  if(S.skipPop){S.skipPop=false;return}
  if(form){closeSheet(true);return}
  const st=e.state;
  if(!st||st.floor){   // reached the bottom: stay in the app on Home
    S.tab="home";S.person=null;render();window.scrollTo(0,0);
    try{history.pushState({tab:"home",person:null},"","#home")}catch(x){}
    return}
  S.tab=st.tab||"home";S.person=st.person||null;render();window.scrollTo(0,0)});

/* ---------- changes ---------- */
function makeOp(t,extra){return Object.assign({opId:newId("C"),t,at:new Date().toISOString(),by:store.me||"Unknown",device:deviceName()},extra)}
async function commit(op){
  try{await COSync.commit({entries:store.entries,lists:store.lists},op);if(op)store.outboxN++;return true}
  catch(e){toast("This phone couldn't save that. Try again.");return false}
}
async function save(){readForm();
  if(!form.name){$("#formErr").innerHTML=`<div class="note">Pick who called off.</div>`;return}
  if(!form.date){$("#formErr").innerHTML=`<div class="note">Pick a date.</div>`;return}
  const e={id:form.id||newId("E"),date:form.date,name:form.name,shift:form.shift||"",reason:form.reason||"",notice:form.notice||"",coveredBy:form.coveredBy||"",notes:form.notes||"",createdAt:form.createdAt||new Date().toISOString()};
  const wasNew=!form.id;let op=null;
  if(wasNew){store.entries.push(e);op=makeOp("add",{entry:e})}
  else{const i=store.entries.findIndex(x=>x.id===e.id);const before=store.entries[i];
    const changed=["date","name","shift","reason","notice","coveredBy","notes"].some(k=>norm(before&&before[k])!==norm(e[k]));
    if(i>=0)store.entries[i]=e;else store.entries.push(e);
    if(changed)op=makeOp("edit",{entry:e})}
  if(!await commit(op))return;
  closeSheet();render();toast(wasNew?"Call off saved":"Changes saved");sync()}
async function del(){if(!form.armed){readForm();form.armed=true;drawSheet();return}
  const i=store.entries.findIndex(x=>x.id===form.id);let op=null;
  if(i>=0){const e=store.entries[i];store.entries.splice(i,1);op=makeOp("delete",{entry:e})}
  if(!await commit(op))return;
  closeSheet();render();toast("Call off deleted. The master sheet keeps a copy.");sync()}
let tt;function toast(m){$("#toastHost").innerHTML=`<div class="toast" role="status">${esc(m)}</div>`;clearTimeout(tt);tt=setTimeout(()=>$("#toastHost").innerHTML="",2600)}
async function saveLists(changed){if(await commit(makeOp("lists",{lists:structuredClone(store.lists),changed})))toast("List updated");sync()}

/* ---------- the trip to the master sheet ---------- */
async function refreshStatus(){
  try{const [ob,ok,err]=await Promise.all([COSync.get("outbox"),COSync.get("lastOk"),COSync.get("lastErr")]);
    store.outboxN=Array.isArray(ob)?ob.length:0;store.lastOk=ok||null;store.lastErr=err||""}catch(e){/* keep what we had */}
  paintSync();if(S.tab==="set"&&!form)render()}
async function sync(){
  if(!COSync.syncUrl()||S.syncing)return;
  if(!navigator.onLine){paintSync();askBackgroundSync();return}
  S.syncing=true;
  try{const r=await COSync.withLock(()=>COSync.syncAll({timeout:30000}));if(r&&!r.ok&&r.offline)askBackgroundSync()}
  catch(e){/* tries again later */}
  finally{S.syncing=false;await refreshStatus()}
}
// Android: lets the phone send waiting changes by itself once there's signal, even with the app closed.
async function askBackgroundSync(){try{const reg=await navigator.serviceWorker.ready;if(reg.sync)await reg.sync.register("co-push")}catch(e){/* not on this phone */}}
async function restore(code){
  const msg=t=>{const m=$("#restoreMsg");if(m)m.innerHTML=`<div class="note" style="margin-top:8px">${esc(t)}</div>`};
  if(!code){msg("Type the restore code.");return}
  await sync();
  if(store.outboxN){msg("This phone has changes the sheet doesn't have yet. Get signal and tap Back up now first, so nothing is lost.");return}
  try{
    const r=await fetch(COSync.syncUrl()+"?action=restore&code="+encodeURIComponent(code),{cache:"no-store"});const out=await r.json();
    if(!out.ok){msg(out.error==="code"?"That restore code isn't right.":"The sheet couldn't send the list. Try again.");return}
    store.entries.length=0;(out.entries||[]).forEach(e=>store.entries.push({...e,createdAt:e.createdAt||""}));
    const L=out.lists||{};["staff","shifts","reasons","notice"].forEach(k=>{if(Array.isArray(L[k])&&L[k].length)store.lists[k]=L[k]});
    await commit(null);render();toast(`Restored ${store.entries.length} call offs from the master sheet`);
  }catch(e){msg("Couldn't reach the master sheet. Check your signal and try again.")}
}

/* ---------- who's using it ---------- */
function askName(){
  const sugg=["Alyssa",...S.lists.staff].filter((v,i,a)=>a.findIndex(x=>same(x,v))===i);
  $("#welcomeHost").innerHTML=`<div class="welcome"><div class="card"><img src="icons/icon-192.png" alt=""><h2 style="font-size:20px">Who's using this app?</h2>
  <p class="muted" style="margin:0;font-size:14px">Your name goes next to every change on the master sheet, so there's a record of who logged what.</p>
  <div class="choices">${sugg.map(n=>`<button type="button" class="choice" data-me="${esc(n)}" aria-pressed="${same(store.me,n)}">${esc(n)}</button>`).join("")}</div>
  <form class="add-row" data-me-form><input class="input" id="meInput" placeholder="Or type your name" value="${esc(store.me)}" autocomplete="name"><button class="btn primary" type="submit">Done</button></form></div></div>`}
async function setMe(n){n=norm(n);if(!n)return;store.me=n;try{await COSync.set("me",n)}catch(e){/* asks again next time */}$("#welcomeHost").innerHTML="";render()}

/* ---------- events ---------- */
document.addEventListener("click",e=>{
  const t=e.target.closest("button,[data-close]");if(!t)return;
  if(t.matches("[data-close]")&&e.target!==t)return;
  if(t.matches("[data-close]")||t.dataset.x!==undefined){closeSheet();return}
  if(t.dataset.me){setMe(t.dataset.me);return}
  if(t.dataset.tab){go(t.dataset.tab);return}
  if(t.dataset.new!==undefined){openSheet(null);return}
  if(t.dataset.newDate){openSheet(null,{date:t.dataset.newDate});return}
  if(t.dataset.newPerson){openSheet(null,{name:t.dataset.newPerson});return}
  if(t.dataset.edit){const en=S.entries.find(x=>x.id===t.dataset.edit);if(en)openSheet(en);return}
  if(t.dataset.person){S.tab="home";S.person=t.dataset.person;nav();render();window.scrollTo(0,0);return}
  if(t.dataset.back!==undefined){history.back();return}
  if(t.dataset.cal!==undefined){const v=+t.dataset.cal;S.cal=v===0?startOfMonth(new Date()):new Date(S.cal.getFullYear(),S.cal.getMonth()+v,1);if(v===0)S.calSel=todayIso();render();return}
  if(t.dataset.day){S.calSel=S.calSel===t.dataset.day?null:t.dataset.day;render();return}
  if(t.dataset.pick){readForm();const k=t.dataset.pick;form[k]=same(form[k],t.dataset.val)?"":t.dataset.val;form.armed=false;drawSheet();return}
  if(t.dataset.save!==undefined){save();return}
  if(t.dataset.del!==undefined){del();return}
  if(t.dataset.rm){const [k,i]=t.dataset.rm.split(":");const gone=S.lists[k].splice(+i,1)[0];render();saveLists(`${({staff:"Staff",shifts:"Shifts",reasons:"Reasons",notice:"Notice"})[k]}: removed ${gone}`);return}
  if(t.dataset.sync!==undefined){sync().then(()=>toast(store.outboxN?"Still waiting. Check your signal.":"Backed up to the master sheet"));return}
  if(t.dataset.rename!==undefined){askName();return}
  if(t.dataset.install!==undefined&&S.installEvt){S.installEvt.prompt();S.installEvt.userChoice.finally(()=>{S.installEvt=null;render()});return}
});
document.addEventListener("change",e=>{
  if(e.target.id==="fPerson"){S.logPerson=e.target.value;render()}
  if(e.target.id==="fReason"){S.logReason=e.target.value;render()}
  if(e.target.id==="fMonth"){S.logMonth=e.target.value;render()}
});
document.addEventListener("submit",e=>{
  if(e.target.closest("[data-me-form]")){e.preventDefault();setMe($("#meInput").value);return}
  if(e.target.closest("[data-restore]")){e.preventDefault();restore(norm($("#restoreCode").value));return}
  const f=e.target.closest("[data-add]");if(!f)return;e.preventDefault();const k=f.dataset.add,inp=f.querySelector("input"),v=norm(inp.value);
  if(!v||S.lists[k].some(x=>same(x,v)))return;S.lists[k].push(v);render();saveLists(`${({staff:"Staff",shifts:"Shifts",reasons:"Reasons",notice:"Notice"})[k]}: added ${v}`)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&form)closeSheet()});
window.addEventListener("online",()=>{paintSync();sync()});
window.addEventListener("offline",paintSync);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){paintSeason();sync()}});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();S.installEvt=e;if(S.tab==="home"&&!form)render()});
if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message",e=>{if(e.data&&e.data.t==="synced")refreshStatus()});

/* ---------- start ---------- */
(async function start(){
  S.cal=startOfMonth(new Date());
  const h=location.hash.slice(1);if(TABS.some(t=>t[0]===h))S.tab=h;if(h==="people")S.tab="home";
  let data=null;
  try{data=await COSync.get("data");store.me=(await COSync.get("me"))||""}catch(e){toast("This phone's storage didn't answer. Close the app and open it again.")}
  if(!data||!Array.isArray(data.entries)){data={entries:SEEDS.map(e=>({...e})),lists:structuredClone(DEFAULT_LISTS)};try{await COSync.set("data",data)}catch(e){/* shows the starting list anyway */}}
  store.entries=data.entries;store.lists=Object.assign(structuredClone(DEFAULT_LISTS),data.lists||{});
  try{history.replaceState({floor:true},"","#"+S.tab);history.pushState({tab:S.tab,person:null},"","#"+S.tab)}catch(e){/* plain links */}
  paintSeason();render();
  if(!store.me)askName();
  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){/* optional */}
  if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{/* still works online */});
  await refreshStatus();
  sync();
  setInterval(()=>{if(document.visibilityState==="visible")sync()},60000);
})();
})();
