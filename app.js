'use strict';
const KEY='modeer-v1';
const TYPES=['عميل','مشروع','تاسك','مسار'], PLUR=['العملاء','المشاريع','التاسكات','المسارات'];
const PRIO={3:'مهم جدًا',2:'متوسط',1:'عادي'};
let S={nodes:[],sessions:[],timer:null,notified:{}};
try{const r=localStorage.getItem(KEY);if(r)S=Object.assign(S,JSON.parse(r))}catch(e){alert('تعذر قراءة البيانات المحفوظة')}
// تتبع التغييرات عشان المزامنة تدمج بدل ما تستبدل
const body=n=>JSON.stringify({...n,mod:undefined});
let snap,snapTimer,syncLater;
const remember=()=>{snap=new Map(S.nodes.map(n=>[n.id,body(n)]));snapTimer=JSON.stringify(S.timer)};
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){alert('تعذر الحفظ على الجهاز')}};
S.deleted=S.deleted||{};remember();
const save=()=>{
  const now=Date.now();S.deleted=S.deleted||{};
  for(const n of S.nodes){if(snap.get(n.id)!==body(n))n.mod=now;snap.delete(n.id);delete S.deleted[n.id]}
  for(const id of snap.keys())S.deleted[id]=now;
  if(JSON.stringify(S.timer)!==snapTimer)S.timerMod=now;
  remember();persist();
  clearTimeout(syncLater);syncLater=setTimeout(()=>sync(),3000);
};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const get=id=>S.nodes.find(n=>n.id===id);
const kids=id=>S.nodes.filter(n=>n.parent===id).sort((a,b)=>a.order-b.order);
const chain=n=>{const a=[];while(n){a.unshift(n);n=get(n.parent)}return a};
const tree=n=>[n,...kids(n.id).flatMap(tree)];
const spent=n=>{const ids=new Set(tree(n).map(x=>x.id));let t=S.sessions.filter(s=>ids.has(s.node)).reduce((a,s)=>a+s.end-s.start,0);if(S.timer&&ids.has(S.timer.node))t+=Date.now()-S.timer.start;return t};
const plan=n=>n.plan||kids(n.id).reduce((a,c)=>a+plan(c),0);
// الدقيقة الزيادة عن الوقت المخطط = خصم 0.5 من 100
const score=n=>{const p=plan(n),m=spent(n)/60000;return p&&m?Math.max(0,100-Math.max(0,m-p)*0.5):null};
const avg=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null;
const dur=ms=>{const m=Math.round(ms/60000);return m<60?m+' د':Math.floor(m/60)+' س '+(m%60?m%60+' د':'')};
const clock=ms=>{const s=Math.floor(ms/1000);return [s/3600,s/60%60,s%60].map(v=>String(Math.floor(v)).padStart(2,'0')).join(':')};
const fmt=d=>d?new Date(d).toLocaleString('ar-EG',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):'';
const left=d=>{const m=Math.round((new Date(d)-Date.now())/60000),a=Math.abs(m);const t=a<60?a+' دقيقة':a<1440?Math.round(a/60)+' ساعة':Math.round(a/1440)+' يوم';return m>=0?'باقي '+t:'متأخر '+t};
const dayKey=d=>{d=new Date(d);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};

const onDay=(x,k)=>[x.begin,x.due].some(d=>d&&dayKey(d)===k);
let tab=0,cur=null,calM=new Date(),calSel=dayKey(Date.now()),period=0;

const P={users:'<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 5.2a3.2 3.2 0 010 5.8M18 14c1.9.8 3 2.6 3 5"/>',
cal:'<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/>',chart:'<path d="M5 20v-8M12 20V5M19 20v-5"/>',
play:'<path d="M8 5.5v13l10-6.5z"/>',stop:'<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',timer:'<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5M9.5 2.5h5"/>',
check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',more:'<path d="M5.5 12h.01M12 12h.01M18.5 12h.01"/>',back:'<path d="M5 12h14M13 6l6 6-6 6"/>',
edit:'<path d="M5 19h3.5L19 8.5 15.500 5 5 15.500zM13.500 7l3.500 3.500"/>',order:'<path d="M8 19V5M4.500 8.500L8 5l3.500 3.500M16 5v14M12.500 15.500L16 19l3.500-3.500"/>',
swap:'<path d="M5 8h13M14.500 4.500L18 8l-3.500 3.500M19 16H6M9.500 12.500L6 16l3.500 3.500"/>',trash:'<path d="M4 7h16M9 7V4.500h6V7M6.500 7l1 13h9l1-13"/>'};
const ic=k=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
const late=n=>n.due&&!n.done&&new Date(n.due)<Date.now();
const running=n=>S.timer&&tree(n).some(x=>x.id===S.timer.node);
const badge=n=>n.done?['ok','تم']:running(n)?['ok','قيد التنفيذ']:late(n)?['bad','متأخر']:null;
function row(n,showPath){
  const s=n.done?score(n):null,b=badge(n),c=kids(n.id);
  const info=[c.length?`${PLUR[n.type+1]}: ${c.filter(x=>x.done).length} من ${c.length}`:'',plan(n)?'مخطط '+dur(plan(n)*60000):'',spent(n)?'مستغرق '+dur(spent(n)):'',s!=null?'تقييم '+Math.round(s):''].filter(Boolean);
  const when=[n.begin&&!n.done?'البداية '+fmt(n.begin):'',n.due?'التسليم '+fmt(n.due)+(n.done?'':' ('+left(n.due)+')'):''].filter(Boolean);
  const meta=[n.prio===3?PRIO[3]:'',n.tag?'#'+n.tag:''].filter(Boolean);
  return `<div class="row ${n.done?'done':''}" data-id="${n.id}">
  ${n.type?`<button class="chk" data-done="${n.id}" aria-label="إنهاء">${n.done?ic('check'):''}</button>`:''}
  <div class="t">${showPath&&chain(n).length>1?`<small class="trail">${chain(n).slice(0,-1).map(x=>esc(x.name)).join(' ‹ ')}</small>`:''}<b>${esc(n.name)}</b>
  ${b?`<span class="badge ${b[0]}">${b[1]}</span>`:''}
  ${[info,when,meta].filter(a=>a.length).map(a=>`<small>${esc(a.join(' · '))}</small>`).join('')}</div>
  ${n.type&&!n.done&&!running(n)?`<button class="icon" data-start="${n.id}" aria-label="ابدأ التايمر">${ic('play')}</button>`:''}
  <button class="icon" data-menu="${n.id}" aria-label="خيارات">${ic('more')}</button></div>`;
}
const open=()=>S.nodes.filter(n=>n.type&&!n.done);
const byPrio=(a,b)=>(b.prio||0)-(a.prio||0)||new Date(a.due||'2999')-new Date(b.due||'2999');

function render(){
  const n=cur&&get(cur);if(cur&&!n)cur=null;
  let h='',m='';
  if(tab===0){
    const level=n?n.type+1:0;
    h=`<h1>${n?'<button class="icon" data-go="'+(n.parent||'')+'" aria-label="رجوع">'+ic('back')+'</button>':''}<span>${esc(n?n.name:'العملاء')}</span></h1>`;
    if(n)h+=`<div class="path"><a data-go="">العملاء</a>${chain(n).map(x=>` ‹ <a data-go="${x.id}">${esc(x.name)}</a>`).join('')}</div>`;
    if(n)m+=row(n);
    if(level<4){
      const list=kids(n?n.id:null);
      m+=`<h2>${PLUR[level]}</h2>`+(list.map(x=>row(x)).join('')||'<div class="empty">لسه فاضي. ضيف أول واحد.</div>');
      m+=`<button class="pri" data-add="${level}">+ ${TYPES[level]}</button> `;
      if(level===3)m+='<button data-tpl="1">+ تصوير، مونتاج، نشر، بوستات</button>';
    }
    if(!n)m+=`<h2>المزامنة</h2><button data-act="syncform">${cfg?'الإعدادات':'تفعيل المزامنة'}</button> ${cfg?'<button data-act="syncnow">زامن دلوقتي</button>':''}<p class="note" id="sync">${esc(syncMsg)}</p>`;
    if(!n)m+=`<h2>النسخ الاحتياطي</h2><button data-act="export">حفظ نسخة</button> <button data-act="import">استرجاع نسخة</button>`;
  }else if(tab===1){
    h='<h1>المواعيد</h1>';
    const at=x=>new Date(x.begin||x.due);const next=open().filter(x=>x.begin||x.due).sort((a,b)=>at(a)-at(b))[0];
    if(next)m+='<h2>اللي جاي عليك</h2>'+row(next,1);
    m+='<h2>الأهم فالأقل</h2>'+(open().sort(byPrio).slice(0,6).map(x=>row(x,1)).join('')||'<div class="empty">مفيش حاجة مفتوحة.</div>');
    m+='<h2>التايم لاين</h2>'+open().filter(x=>x.begin||x.due).sort((a,b)=>at(a)-at(b)).map(x=>row(x,1)).join('');
    m+=`<button data-act="ics">${ic('cal')} ابعت المواعيد لتقويم الجهاز</button>`;
    const y=calM.getFullYear(),mo=calM.getMonth(),first=(new Date(y,mo,1).getDay()+1)%7,count=new Date(y,mo+1,0).getDate();
    m+=`<h2><button data-cal="-1">‹ السابق</button> ${calM.toLocaleString('ar-EG',{month:'long',year:'numeric'})} <button data-cal="1">التالي ›</button></h2><div class="cal">`+['سبت','أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة'].map(d=>`<small>${d}</small>`).join('')+'<span></span>'.repeat(first);
    for(let d=1;d<=count;d++){const k=dayKey(new Date(y,mo,d)),c=S.nodes.filter(x=>onDay(x,k)).length;m+=`<button class="${c?'has':''} ${k===calSel?'sel':''}" data-day="${k}">${d}${c?'<br>•'+c:''}</button>`}
    m+='</div><h2>مواعيد اليوم المختار</h2>'+(S.nodes.filter(x=>onDay(x,calSel)).map(x=>row(x,1)).join('')||'<div class="empty">مفيش مواعيد.</div>');
  }else{
    h='<h1>الإحصائيات</h1>';
    const now=new Date(),d0=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const starts=[d0,new Date(d0-((d0.getDay()+1)%7)*864e5),new Date(now.getFullYear(),now.getMonth(),1),new Date(now.getFullYear(),0,1)];
    const from=+starts[period];
    m+=['اليوم','الأسبوع','الشهر','السنة'].map((t,i)=>`<button class="${i===period?'pri':''}" data-period="${i}">${t}</button>`).join(' ');
    const done=S.nodes.filter(x=>x.type&&x.done>=from),sc=avg(done.map(score).filter(v=>v!=null));
    const time=S.sessions.filter(s=>s.start>=from).reduce((a,s)=>a+s.end-s.start,0);
    m+=`<div class="big">${sc??'—'}<small>${sc!=null?' / 100':''}</small></div><p style="text-align:center">وقت الشغل: ${dur(time)}</p><h2>الإنجاز</h2><table><tr><th></th><th>تم</th><th>لم يتم</th><th>التقييم</th></tr>`;
    PLUR.forEach((name,t)=>{const all=S.nodes.filter(x=>x.type===t);
      const fin=t?all.filter(x=>x.done>=from):all.filter(x=>kids(x.id).length&&kids(x.id).every(c=>c.done));
      const not=t?all.filter(x=>!x.done&&(!x.due||new Date(x.due)<=Math.max(Date.now(),from))):all.filter(x=>!fin.includes(x));
      const v=avg((t?fin:done.filter(x=>fin.some(c=>chain(x)[0]===c))).map(score).filter(z=>z!=null));
      m+=`<tr><th>${name}</th><td>${fin.length}</td><td>${not.length}</td><td>${v??'—'}</td></tr>`});
    m+='</table><h2>تطور الشهور</h2>';
    const months={};S.nodes.filter(x=>x.type&&x.done).forEach(x=>{const v=score(x);if(v==null)return;const d=new Date(x.done),k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');(months[k]=months[k]||[]).push(v)});
    let prev=null;const rows=Object.keys(months).sort().map(k=>{const v=avg(months[k]),diff=prev==null?'':v>prev?` ▲ ${v-prev}`:v<prev?` ▼ ${prev-v}`:' =';prev=v;return `<p>${k}: <b>${v}</b>/100${diff}</p><div class="meter"><i style="width:${v}%"></i></div>`});
    m+=rows.reverse().join('')||'<div class="empty">التقييم بيظهر بعد ما تخلص تاسك ليها وقت مخطط ومتسجل عليها تايمر.</div>';
  }
  $('#head').innerHTML=h.replace('</h1>',`<button class="icon end" data-act="pick" aria-label="ابدأ تايمر">${ic('timer')}</button></h1>`);$('#main').innerHTML=m;
  $('#nav').innerHTML=[['users','العملاء'],['cal','المواعيد'],['chart','الإحصائيات']].map(([k,t],i)=>`<button class="${i===tab?'on':''}" data-tab="${i}">${ic(k)}<span>${t}</span></button>`).join('');
  bar();
}
function bar(){
  const t=S.timer,n=t&&get(t.node);
  $('#bar').innerHTML=n?`<div class="pill"><i class="dot"></i><span class="name">${esc(n.name)}</span><time>${clock(Date.now()-t.start)}</time><button class="icon" data-act="stop" aria-label="إيقاف">${ic('stop')}</button></div>`:'';
}

function dialog(html){const d=$('#dlg');d.innerHTML=html+'<div class="stack"><button data-act="close">إغلاق</button></div>';if(!d.open)d.showModal()}
const close=()=>$('#dlg').close();
const local=d=>{if(!d)return'';d=new Date(d);return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)};

function form(type,node,parent){
  const v=node||{prio:2,remind:30};
  const parents=type?S.nodes.filter(x=>x.type===type-1):[];
  if(type&&!parents.length){dialog(`<p>ضيف ${TYPES[type-1]} الأول.</p>`);return}
  dialog(`<h2>${node?'تعديل':'إضافة'} ${TYPES[type]}</h2><form id="f" data-type="${type}" data-id="${node?node.id:''}">
  <label>الاسم<input name="name" required value="${esc(v.name)}"></label>
  ${type?`<label>تابع لـ<select name="parent">${parents.map(p=>`<option value="${p.id}" ${p.id===(node?node.parent:parent)?'selected':''}>${esc(chain(p).map(x=>x.name).join(' › '))}</option>`).join('')}</select></label>`:''}
  <label>ميعاد البداية<input type="datetime-local" name="begin" value="${local(v.begin)}"></label>
  <label>الديدلاين (آخر ميعاد للتسليم)<input type="datetime-local" name="due" value="${local(v.due)}"></label>
  <label>المدة المخططة (بالدقايق)<input type="number" min="0" name="plan" value="${v.plan||''}"></label>
  <label>الأهمية<select name="prio">${[3,2,1].map(p=>`<option value="${p}" ${p==v.prio?'selected':''}>${PRIO[p]}</option>`).join('')}</select></label>
  <label>التذكير قبلها بـ (دقايق)<input type="number" min="0" name="remind" value="${v.remind??30}"></label>
  <label>Tag<input name="tag" value="${esc(v.tag)}"></label>
  <div class="stack"><button class="pri">حفظ</button></div></form>`);
}
function menu(id){
  const n=get(id);if(!n)return;
  dialog(`<h2>${esc(n.name)}</h2><div class="stack">
  <button data-edit="${id}">${ic('edit')} تعديل (الاسم، الوقت، المدة، التذكير، الأهمية، Tag، المكان)</button>
  ${n.type?`<button data-start="${id}">${ic('play')} ابدأ تايمر</button>`:''}
  <button data-reorder="${id}">${ic('order')} بدّل ترتيبه مع...</button>
  ${n.type===2?`<button data-swap="${id}">${ic('swap')} بدّل ميعاد المهمة (مرة واحدة للمشروع)</button>`:''}
  <button class="danger" data-del="${id}">${ic('trash')} حذف</button></div>`);
}
function start(id){stop();S.timer={node:id,start:Date.now()};save();close();render()}
function stop(){if(!S.timer)return;S.sessions.push({node:S.timer.node,start:S.timer.start,end:Date.now()});S.timer=null;save()}
function toggle(id){
  const n=get(id);
  if(n.done){delete n.done}else{
    if(S.timer&&tree(n).some(x=>x.id===S.timer.node))stop();
    n.done=Date.now();const s=score(n);
    if(s!=null)dialog(`<p style="text-align:center">خلصت «${esc(n.name)}»</p><div class="big">${Math.round(s)}/100</div>`);
  }
  save();render();
}
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click()}
function ics(){
  const z=d=>new Date(d).toISOString().replace(/[-:]|\.\d{3}/g,'');
  const t=s=>String(s).replace(/([\\;,])/g,'\\$1');
  const ev=open().flatMap(n=>[n.due&&[n,n.due,''],n.begin&&[n,n.begin,'-b']]).filter(x=>x&&new Date(x[1])>Date.now()).map(([n,when,k])=>['BEGIN:VEVENT','UID:'+n.id+k+'@modeer','DTSTAMP:'+z(Date.now()),'DTSTART:'+z(when),'DURATION:PT'+(plan(n)||30)+'M','SUMMARY:'+(k?'ابدأ: ':'تسليم: ')+t(chain(n).map(x=>x.name).join(' - ')),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+t(n.name),'TRIGGER:-PT'+(n.remind??30)+'M','END:VALARM','END:VEVENT'].join('\r\n'));
  if(!ev.length)return dialog('<p>مفيش مواعيد جاية.</p>');
  download('modeer.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//modeer//AR',...ev,'END:VCALENDAR'].join('\r\n'),'text/calendar');
}
function importFile(){
  const i=document.createElement('input');i.type='file';i.accept='.json';
  i.onchange=async()=>{try{const d=JSON.parse(await i.files[0].text());if(!Array.isArray(d.nodes)||!Array.isArray(d.sessions))throw 0;if(confirm('هيتم استبدال البيانات الحالية. موافق؟')){S=Object.assign({timer:null,notified:{}},d);cur=null;save();render()}}catch(e){alert('الملف مش نسخة صحيحة')}};
  i.click();
}
function pick(){
  const l=open().sort(byPrio);
  dialog('<h2>هتشتغل على إيه؟</h2><div class="stack">'+(l.map(n=>`<button data-start="${n.id}">${esc(chain(n).map(x=>x.name).join(' › '))}</button>`).join('')||'<p>ضيف مشروع أو تاسك الأول.</p>')+'</div>');
}

// ===== المزامنة: ملف data.json في ريبو GitHub خاص =====
const SKEY='modeer-sync';
let cfg=null,syncing=false,syncMsg='';
try{cfg=JSON.parse(localStorage.getItem(SKEY))}catch(e){}
function merge(a,b){
  const deleted={...a.deleted};
  for(const [id,t] of Object.entries(b.deleted||{}))deleted[id]=Math.max(t,deleted[id]||0);
  const m=new Map();
  for(const n of [...b.nodes,...a.nodes]){const o=m.get(n.id);if(!o||(n.mod||0)>=(o.mod||0))m.set(n.id,n)}
  for(const [id,n] of m)if(deleted[id]>=(n.mod||0))m.delete(id);else delete deleted[id];
  const ses=new Map();
  for(const x of [...b.sessions,...a.sessions]){const k=x.node+x.start,o=ses.get(k);if(!o||x.end<o.end)ses.set(k,x)}
  const newer=(b.timerMod||0)>(a.timerMod||0)?b:a;
  let timer=newer.timer;
  if(timer&&(!m.has(timer.node)||ses.has(timer.node+timer.start)))timer=null;
  return {nodes:[...m.values()].sort((x,y)=>x.id<y.id?-1:1),sessions:[...ses.values()].filter(x=>m.has(x.node)).sort((x,y)=>x.start-y.start||(x.node<y.node?-1:1)),deleted,timer,timerMod:newer.timerMod||0};
}
const enc=t=>{const u=new TextEncoder().encode(t);let b='';for(const c of u)b+=String.fromCharCode(c);return btoa(b)};
const gh=(path,opt={},accept='application/vnd.github+json')=>fetch('https://api.github.com/repos/'+cfg.repo+path,{...opt,cache:'no-store',headers:{Authorization:'Bearer '+cfg.token,Accept:accept}});
function status(t){syncMsg=t;const e=$('#sync');if(e)e.textContent=t}
async function sync(retry){
  if(!cfg||syncing)return;
  if(!navigator.onLine)return status('من غير نت، هتتزامن لما يرجع');
  syncing=true;status('بتتزامن...');
  try{
    const info=await gh('');
    if(!info.ok)throw new Error(info.status===401?'الـ Token غلط أو انتهى':'مش لاقي الريبو أو الـ Token ملوش صلاحية عليه');
    if(!(await info.json()).private)throw new Error('الريبو ده عام. لازم يكون Private');
    const r=await gh('/contents/data.json');let remote=null,sha;
    if(r.ok){sha=(await r.json()).sha;const raw=await gh('/contents/data.json',{},'application/vnd.github.raw+json');if(!raw.ok)throw new Error('تعذر قراءة البيانات');remote=await raw.json()}
    else if(r.status!==404)throw new Error('خطأ '+r.status);
    const mine={nodes:S.nodes,sessions:S.sessions,deleted:S.deleted,timer:S.timer,timerMod:S.timerMod||0};
    const all=remote?merge(mine,remote):merge(mine,{nodes:[],sessions:[]});
    const before=JSON.stringify(merge(mine,{nodes:[],sessions:[]}));
    Object.assign(S,all);remember();persist();
    if(JSON.stringify(all)!==before){render()}
    if(!remote||JSON.stringify(merge(remote,{nodes:[],sessions:[]}))!==JSON.stringify(all)){
      const w=await gh('/contents/data.json',{method:'PUT',body:JSON.stringify({message:'sync',content:enc(JSON.stringify(all)),sha})});
      if((w.status===409||w.status===422)&&!retry){syncing=false;return sync(true)}
      if(!w.ok)throw new Error(w.status===403||w.status===404?'الـ Token محتاج صلاحية Contents: Read and write':'خطأ في الرفع '+w.status);
    }
    status('آخر مزامنة '+new Date().toLocaleTimeString('ar-EG',{hour:'numeric',minute:'2-digit'}));
  }catch(e){status('المزامنة فشلت: '+e.message)}
  syncing=false;
}
function syncForm(){
  dialog(`<h2>المزامنة</h2><form id="s">
  <label>الريبو الخاص<input name="repo" dir="ltr" required value="${esc(cfg?.repo||'hemarahiim-dotcom/modeer-data')}"></label>
  <label>Token<input name="token" type="password" dir="ltr" required autocomplete="off" value="${esc(cfg?.token)}"></label>
  <div class="stack"><button class="pri">حفظ ومزامنة</button>${cfg?'<button type="button" class="danger" data-act="unsync">إيقاف المزامنة على الجهاز ده</button>':''}</div></form>`);
}
function unsync(){cfg=null;localStorage.removeItem(SKEY);syncMsg='';close();render()}
addEventListener('online',()=>sync());
addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});
setInterval(()=>{if(document.visibilityState==='visible')sync()},60000);

let press,long=false,sx,sy;
addEventListener('pointerdown',e=>{long=false;const r=e.target.closest('.row');if(!r||e.target.closest('button'))return;sx=e.clientX;sy=e.clientY;press=setTimeout(()=>{long=true;menu(r.dataset.id)},300)});
addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-sx,e.clientY-sy)>10)clearTimeout(press)});
['pointerup','pointercancel'].forEach(t=>addEventListener(t,()=>clearTimeout(press)));
addEventListener('contextmenu',e=>{const r=e.target.closest('.row');if(r){e.preventDefault();clearTimeout(press);menu(r.dataset.id)}});

addEventListener('click',e=>{
  if(long){long=false;e.preventDefault();return}
  const el=e.target.closest('[data-tab],[data-go],[data-add],[data-tpl],[data-act],[data-cal],[data-day],[data-period],[data-done],[data-menu],[data-edit],[data-start],[data-reorder],[data-with],[data-swap],[data-swapwith],[data-del],.row');
  if(!el)return;const d=el.dataset;
  if(d.tab){tab=+d.tab;render()}
  else if(d.go!==undefined){cur=d.go||null;render()}
  else if(d.add){form(+d.add,null,cur)}
  else if(d.tpl){['تصوير','مونتاج','نشر','بوستات'].forEach((name,i)=>S.nodes.push({id:uid(),type:3,parent:cur,name,prio:2,order:Date.now()+i}));save();render()}
  else if(d.cal){calM=new Date(calM.getFullYear(),calM.getMonth()+ +d.cal,1);render()}
  else if(d.day){calSel=d.day;render()}
  else if(d.period){period=+d.period;render()}
  else if(d.done){toggle(d.done)}
  else if(d.menu){menu(d.menu)}
  else if(d.edit){const n=get(d.edit);form(n.type,n)}
  else if(d.start){start(d.start)}
  else if(d.reorder){const n=get(d.reorder);dialog('<h2>بدّل مع</h2><div class="stack">'+kids(n.parent).filter(x=>x.id!==n.id).map(x=>`<button data-with="${x.id}" data-src="${n.id}">${esc(x.name)}</button>`).join('')+'</div>')}
  else if(d.with){const a=get(d.src),b=get(d.with);[a.order,b.order]=[b.order,a.order];save();close();render()}
  else if(d.swap){const n=get(d.swap),p=get(n.parent);
    if(p.swapped)return dialog('<p>استخدمت التبديل الوحيد للمشروع ده.</p>');
    const others=open().filter(x=>x.type===2&&x.parent===p.id&&x.id!==n.id);
    dialog('<h2>بدّل ميعادها مع</h2><div class="stack">'+(others.map(x=>`<button data-swapwith="${x.id}" data-src="${n.id}">${esc(x.name)} ${esc(fmt(x.due))}</button>`).join('')||'<p>مفيش تاسك تانية مفتوحة في المشروع.</p>')+'</div>')}
  else if(d.swapwith){const a=get(d.src),b=get(d.swapwith);[a.due,b.due]=[b.due,a.due];[a.begin,b.begin]=[b.begin,a.begin];get(a.parent).swapped=true;save();close();render()}
  else if(d.del){if(confirm('حذف العنصر وكل اللي جواه؟')){const ids=new Set(tree(get(d.del)).map(x=>x.id));if(S.timer&&ids.has(S.timer.node))S.timer=null;S.nodes=S.nodes.filter(x=>!ids.has(x.id));S.sessions=S.sessions.filter(x=>!ids.has(x.node));save();close();render()}}
  else if(d.act){({close,pick,stop:()=>{stop();render()},ics,export:()=>download('modeer-backup.json',JSON.stringify(S),'application/json'),import:importFile,syncform:syncForm,syncnow:()=>sync(),unsync})[d.act]()}
  else if(el.classList.contains('row')){tab=0;cur=d.id;render()}
});
addEventListener('submit',e=>{
  e.preventDefault();const f=e.target,v=Object.fromEntries(new FormData(f)),type=+f.dataset.type;
  if(f.id==='s'){cfg={repo:v.repo.trim(),token:v.token.trim()};try{localStorage.setItem(SKEY,JSON.stringify(cfg))}catch(e){}close();render();sync();return}
  const n=f.dataset.id?get(f.dataset.id):{id:uid(),type,parent:null,order:Date.now()};
  if(!v.name.trim())return;
  if(n.due!==v.due)delete S.notified[n.id];
  if(n.begin!==v.begin)delete S.notified[n.id+':b'];
  Object.assign(n,{name:v.name.trim(),parent:v.parent||null,begin:v.begin,due:v.due,plan:+v.plan||0,prio:+v.prio,remind:+v.remind||0,tag:v.tag.trim()});
  if(!f.dataset.id)S.nodes.push(n);
  save();close();render();
});
function remind(){
  if($('#dlg').open)return;
  const l=open(),now=Date.now();
  let key,head,text,n=l.find(n=>n.begin&&!S.notified[n.id+':b']&&now>=+new Date(n.begin)&&!running(n));
  if(n){key=n.id+':b';head='وقت البداية';text=n.name}
  else{n=l.find(n=>n.due&&!S.notified[n.id]&&now>=new Date(n.due)-(n.remind??30)*6e4);if(!n)return;key=n.id;head=n.name;text=left(n.due)}
  S.notified[key]=1;save();
  dialog(`<h2>${esc(head)}</h2><p>${esc(text)}</p><div class="stack"><button class="pri" data-start="${n.id}">${ic('play')} ابدأ التايمر</button></div>`);
  if(window.Notification&&Notification.permission==='granted')navigator.serviceWorker?.ready.then(r=>r.showNotification('مديري',{body:head+' · '+text}));
}
addEventListener('pointerup',()=>{if(window.Notification&&Notification.permission==='default')Notification.requestPermission()},{once:true});
setInterval(()=>{if(S.timer)bar();remind()},1000);
render();
sync();
const q=new URLSearchParams(location.search).get('a');
if(q==='client')form(0);if(q==='task')form(2);if(q==='project')form(1);if(q==='timer')pick();
if(q)history.replaceState(null,'',location.pathname);
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.();
