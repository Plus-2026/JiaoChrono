'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=(name,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" aria-hidden="true">'+(glyphs[name]||glyphs.tag)+'</svg>';
const B=(action,html,cls='',title='')=>'<button type="button" data-a="'+esc(action)+'" class="'+cls+'"'+(title?' title="'+esc(title)+'" aria-label="'+esc(title)+'"':'')+'>'+html+'</button>';
const ib=(act,icon,title,cls='')=>B(act,ic(icon),'ib '+cls,title);
const views={day:'日',week:'周',month:'月',year:'年'};
let db=initial(), day=today(), mini=day, view='day', filter='all', undo=[], alerts={}, hasKey=false;
let original, repeat, draft, config, clearKey=false, statusDay, popup, picker, pickYear, colorTarget, searchMode, page='', editIndex=-1, stateDraft;
let speaking=false, chatOpen=false, thread=[], pending=new Map(),savedPromise=Promise.resolve(),generation=0;
const native=window.chrome?.webview;
function call(cmd,obj={}){
 if(!native)return Promise.reject(Error('请从桌面版打开'));
 return new Promise((resolve,reject)=>{const id=uid();pending.set(id,{resolve,reject});native.postMessage({id,cmd,...obj})})
}
native?.addEventListener('message',({data:r})=>{
 if(r.eventName==='mediaError'){flash('无法播放此音频，请选择其他文件');return}
 if(r.eventName==='create'){if(!page)edit();return}
 if(r.eventName==='alerts'){alerts=r.alerts;render();if(page==='alarms')searchDialog(true);return}
 if(r.eventName){desktopEvent(r);return}
 const x=pending.get(r.id);if(!x)return;pending.delete(r.id);if(r.error)x.reject(Error(r.error));else x.resolve(r.data)
});
function flash(text,canUndo=false){
 const el=$('#toast');clearTimeout(flash.timer);
 el.innerHTML=esc(text)+(canUndo?B('undo','撤销'):'');el.classList.add('show');
 flash.timer=setTimeout(()=>el.classList.remove('show'),canUndo?6500:3500)
}
function snapshot(){return {tasks:db.tasks,days:db.days,states:db.states,projects:db.projects,rules:db.rules,memory:db.memory}}
function commit(next,message='',extra={},history=true){
 if(history){undo.push(snapshot());if(undo.length>30)undo.shift()}
 let prev=db; db=next;generation++;let g=generation;
 const payload=structuredClone({db,...extra});
 savedPromise=savedPromise.then(async()=>{
  try{const r=await call('save',payload);hasKey=r.hasKey;alerts=r.alerts;if(r.keyWarning)flash(r.keyWarning);if(g===generation)render();return true}
  catch(e){if(g===generation){db=prev;if(history)undo.pop();render()}flash('保存失败 · '+e.message);return false}
 });
 render();if(message)flash(message,history);return savedPromise
}
let taskCache,cacheRef;const sorted=()=>cacheRef===db.tasks?taskCache:(cacheRef=db.tasks,taskCache=[...db.tasks].sort((a,b)=>a.start.localeCompare(b.start)));
const visible=t=>filter==='all'||(filter==='done')===t.done;
const tasksAt=d=>sorted().filter(t=>t.start&&visible(t)&&onDay(t,d));
const stateAt=d=>db.states.find(s=>s.name===db.days[d]);
const monthText=d=>d.slice(0,4)+'年'+Number(d.slice(5,7))+'月';
const dateText=d=>Number(d.slice(5,7))+'月'+Number(d.slice(8,10))+'日';
const weekday=d=>'星期'+weekdays[local(d).getDay()];
const short=s=>s.slice(5).replace('T',' ');
const arrowPair=prefix=>ib(prefix+'Prev','chevron-left','上一页')+ib(prefix+'Next','chevron-right','下一页');
const segment=(values,selected,prefix)=>'<div class="segment">'+Object.entries(values).map(([k,v])=>B(prefix+':'+k,v,k===selected?'active':'')).join('')+'</div>';
function gridDates(d,fixed=false){
 let first=d.slice(0,8)+'01',start=week(first,db.prefs.first),last=month(first,1);
 let count=fixed?42:35;if(plus(start,count)<last)count=42;
 return seq(count,i=>plus(start,i))
}
function weekRow(){return '<div class="seven dow">'+seq(7,i=>'<span>'+weekdays[(db.prefs.first+i)%7]+'</span>').join('')+'</div>'}
function miniCal(d,selected,action='jump',small=false){
 let marked=new Map();const dates=gridDates(d,small);
 for(const t of db.tasks)if(visible(t)){
    let x=t.start.slice(0,10);if(x<dates[0])x=dates[0];
    while(x<=dates.at(-1)&&onDay(t,x)){marked.set(x,t.color);if(x===dates.at(-1))break;x=plus(x,1)}
 }
 return weekRow()+'<div class="seven mini">'+dates.map(x=>{
   if(small&&x.slice(0,7)!==d.slice(0,7))return '<span></span>';
   const c=stateAt(x)?.color||marked.get(x);
   return B(action+':'+x,Number(x.slice(-2))+(c?'<i style="--c:'+c+'"></i>':''),[x===selected?'selected':'',x===today()?'today':'',x.slice(0,7)!==d.slice(0,7)?'outside':''].join(' '),x)
 }).join('')+'</div>'
}
function side(){
 let list=sorted().filter(t=>t.start).filter(t=>view==='day'?onDay(t,day):view==='week'?t.start<plus(week(day,db.prefs.first),7)&&(onDay(t,week(day,db.prefs.first))||t.start>=week(day,db.prefs.first)):t.start.slice(0,view==='month'?7:4)===day.slice(0,view==='month'?7:4)||onDay(t,day.slice(0,view==='month'?7:4)+(view==='month'?'-01':'-01-01')));
 return '<aside><div class="brand"><img src="'+brand+'"><div>饺子时间<small>JiaoChrono</small></div></div>'+B('new',ic('plus',20)+'新建任务','primary add','新建任务')+rail()+
 '<section class="sidecal"><div class="row"><strong>'+monthText(mini)+'</strong><div class="flex">'+arrowPair('mini')+'</div></div>'+miniCal(mini,day)+'</section>'+
 '<div class="filters"><h5>任务筛选</h5>'+[['all','layers','全部任务',list.length],['open','circle','待完成',list.filter(t=>!t.done).length],['done','circle-check','已完成',list.filter(t=>t.done).length]].map(([key,i,title,count])=>B('filter:'+key,ic(i)+title+'<small>'+count+'</small>',filter===key?'chosen':'')).join('')+'</div>'+
 '<div class="sideFoot">'+B('settings',ic('settings')+'设置')+B('undo',ic('undo-2'),'ib '+(undo.length?'':'dim'),'撤销 Ctrl+Z')+'</div></aside>'
}
function render(){
 applyTheme();cacheRef=null;
 const current=space+projectId+day+view+filter+hourly,bodyTop=current===render.key?$('.body')?.scrollTop||0:0,sideTop=$('aside')?.scrollTop||0;render.key=current;
 const timeline=!space&&hourly&&['day','week'].includes(view);
 const content=space?({inbox,projects:projectView,reports}[space])():timeline?gridTime():({day:daily,week:weekly,month:monthly,year:yearly}[view])();
 $('#app').innerHTML=side()+'<main>'+toolbar()+'<div class="body '+(space?'workspace':timeline?'timeline':view)+'">'+content+'</div></main>';
 $('.body').scrollTop=timeline&&current!==render.previous?440:bodyTop;render.previous=current;$('aside').scrollTop=sideTop;bindDrag();
}
function statusButton(d,compact=false){
 let s=stateAt(d);
 return s?B('status:'+d,'<span class="tint" style="--c:'+s.color+'">'+ic(s.icon,15)+esc(s.name)+'</span>','status',s.name):
 B('status:'+d,ic('smile-plus',compact?15:17)+(compact?'状态':'设置状态'),'status blank','设置当日状态')
}
function daily(){
 let list=tasksAt(day),start=week(day,db.prefs.first);
 return '<div class="strip">'+seq(7,i=>{
   let d=plus(start,i),s=stateAt(d);
   return B('select:'+d,'<em>周'+weekdays[local(d).getDay()]+'</em><b>'+Number(d.slice(-2))+'</b>'+(s||tasksAt(d).length?'<i style="--c:'+(s?.color||'#675BF1')+'"></i>':''),d===day?'selected':d===today()?'today':'',s?.name||d)
 }).join('')+'</div><div class="dayTitle row"><div class="flex"><h1>'+dateText(day)+'</h1><span>'+weekday(day)+'</span><span class="lunar">'+lunar(day)+'</span>'+(day===today()?'<small class="now">今天</small>':'')+'</div>'+statusButton(day)+'</div>'+
 (list.length?'<div class="agenda">'+list.map(t=>card(t,day)).join('')+B('new',ic('plus')+'添加任务','append')+'</div>':
 '<div class="empty"><img src="'+(document.documentElement.classList.contains('dark')?mascot:emptyArt)+'"><h3>'+(filter==='all'?'这一天还没有安排':'没有符合条件的任务')+'</h3>'+B(filter==='all'?'new':'filter:all',filter==='all'?ic('plus',17)+'添加任务':'查看全部任务','outline accent')+'</div>')
}
function timeRange(t,d){
 let from=t.start.startsWith(d)?t.start.slice(11):short(t.start);
 return from+(t.end?' – '+(t.end.startsWith(d)?t.end.slice(11):short(t.end)):'')
}
function card(t,d){
 let when=alerts[t.id+'@'+t.remind];
 let alarmText=when==='ok'?'已确认':(when||t.remind).slice(0,10)===d?(when||t.remind).slice(11,16):short(when||t.remind).slice(0,11);
 return '<div class="entry '+(t.done?'finished':'')+'" style="--c:'+t.color+'"><div class="times"><b>'+(t.start.startsWith(d)?t.start.slice(11):'跨天')+'</b><small>'+(t.end?(t.end.startsWith(d)?t.end.slice(11):short(t.end)):'')+'</small></div><div class="line"><i></i></div><div class="task">'+
 B('edit:'+t.id,'<span class="logo">'+ic(t.icon,23)+'</span><span class="info"><strong>'+esc(t.title)+'</strong>'+(t.notes?'<span class="note">'+esc(t.notes)+'</span>':'')+'<span class="meta">'+ic('clock',14)+timeRange(t,d)+taskMeta(t)+(t.remind?ic(t.strong?'bell-ring':'bell',14)+alarmText+(t.strong?' · 醒目':''):'')+'</span></span>','taskBody')+
 ib('done:'+t.id,t.done?'circle-check':'circle',t.done?'标记为待完成':'标记为已完成','check')+'</div></div>'
}
function chip(t,d){
 return B('edit:'+t.id,'<span class="tint" style="--c:'+t.color+'">'+ic(t.icon,14)+'<span>'+(t.start.startsWith(d)?t.start.slice(11):'跨天')+(view==='week'?'<br>':' ')+esc(t.title)+'</span></span>','chip '+(t.done?'finished':''),t.title+' · '+timeRange(t,d))
}
function weekly(){
 let start=week(day,db.prefs.first);
 return '<div class="weekCols">'+seq(7,i=>{
   let d=plus(start,i);
   return '<section data-drop="'+d+'" class="'+(d===today()?'current':'')+'">'+B('jump:'+d,weekday(d)+'<b>'+Number(d.slice(-2))+'</b>','weekNum')+statusButton(d,true)+'<div class="weekItems">'+tasksAt(d).map(t=>chip(t,d)).join('')+ib('new:'+d,'plus','添加任务','weekAdd')+'</div></section>'
 }).join('')+'</div>'
}
function monthly(){
 let days=gridDates(day);let limit=Math.min(3,Math.max(1,Math.floor(((innerHeight-224)/ (days.length/7)-53)/27)));
 return weekRow()+'<div class="monthGrid" style="--rows:'+days.length/7+'">'+days.map(d=>{
   let s=stateAt(d),list=tasksAt(d);
   return '<section data-drop="'+d+'" data-a="new:'+d+'" class="'+(day.slice(0,7)!==d.slice(0,7)?'faded':'')+'"><div class="row">'+B('jump:'+d,Number(d.slice(-2)),d===today()?'selected':'','查看当日')+'<small class="moon">'+lunar(d,true)+'</small>'+
   (s?B('status:'+d,'<span class="tint" style="--c:'+s.color+'">'+esc(s.name)+'</span>','badge',s.name):ib('status:'+d,'smile-plus','设置状态','reveal'))+'</div>'+
   list.slice(0,limit).map(t=>chip(t,d)).join('')+(list.length>limit?B('jump:'+d,'另有 '+(list.length-limit)+' 项','more'):'')+'</section>'
 }).join('')+'</div>'
}
function yearly(){
 return seq(12,i=>{let d=day.slice(0,4)+'-'+pad(i+1)+'-01';return '<section>'+B('month:'+d,(i+1)+' 月'+ic('chevron-right',15),'yearHead')+miniCal(d,today(),'jump',true)+'</section>'}).join('')
}
function select(d,v=view){if(!valid(d,true)||d<'1001-01-01'||d>'9998-12-31')return;day=mini=d;view=v;space='';let next=structuredClone(db);if(next.rules.length&&extend(next,d.slice(0,4)+'-12-31'))commit(next,'',{},false);else render();closePop()}
function overlay(name,title,content,foot='',cls=''){
 page=name;closePop();$('#toast').classList.remove('show');$('#app').inert=true;
 $('#modal').innerHTML='<div class="shade"><article role="dialog" aria-label="'+esc(title)+'" class="'+cls+'"><div class="row head"><h2>'+esc(title)+'</h2>'+ib('close','x','关闭')+'</div><div class="content">'+content+'</div>'+(foot?'<footer>'+foot+'</footer>':'')+'</article></div>'
}
function closeModal(){applyTheme();if(page==='settings')call('stop').catch(()=>{});page='';$('#app').inert=false;$('#modal').innerHTML='';closePop()}
function closePop(){$('#pop').innerHTML='';popup=null}
function showPop(anchor,html,cls=''){
 let rect=anchor.getBoundingClientRect();popup=anchor;
 $('#pop').innerHTML='<div class="popover '+cls+'">'+html+'</div>';
 let box=$('.popover');box.style.left=Math.max(10,Math.min(rect.left,innerWidth-box.offsetWidth-12))+'px';
 box.style.top=Math.max(10,Math.min(innerHeight-box.offsetHeight-10,rect.bottom+6+box.offsetHeight>innerHeight&&rect.top>box.offsetHeight?rect.top-box.offsetHeight-6:rect.bottom+6))+'px'
}
const saveButtons=(act,label='保存')=>B('close','取消','outline')+B(act,label,'primary');
const field=(label,html)=>'<label class="field"><span>'+label+'</span>'+html+'</label>';
const input=(id,value='',placeholder='',max=120,type='text')=>'<input type="'+type+'" id="'+id+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'" maxlength="'+max+'" autocomplete="off">';
function edit(date=day,t){
 original=t?JSON.stringify(t):'';repeat={unit:'week',count:1,every:1,days:[]};
 let now=new Date(); now.setMinutes(now.getMinutes()+30-now.getMinutes()%30);
 draft=t?{...t}:makeTask(date===today()?(ymd(now)===date?stamp(now):date+'T23:59'):date+'T09:00');
 if(t?.rid){let rule=db.rules.find(r=>r.id===t.rid);repeat={unit:rule.unit,count:rule.count,every:rule.every,days:rule.days}}
 if(!t){draft.project=space==='projects'?projectId:'';draft.lead=db.prefs.defaultLead;if(draft.lead>=0)draft.remind=shift(draft.start,-draft.lead)}
 overlay('task',t?'编辑任务':'新建任务',input('title',draft.title,'任务名称',120)+'<div id="extra"></div><div id="schedule"></div><div id="identity"></div>'+
 '<textarea id="notes" rows="2" maxlength="4000" placeholder="添加详情">'+esc(draft.notes)+'</textarea>',
 (t?ib('remove','trash-2','删除任务','danger')+ib('copy','copy','复制任务'):'')+B('repeat',t?.rid?'更改周期':'设置重复','outline')+'<span class="grow"></span>'+saveButtons('saveTask'),'editor');
 extraFields();schedule();identity();$('#title').focus()
}
function schedule(){
 const rep=$('[data-a="repeat"]');if(rep)rep.hidden=draft.kind==='flex';
 if(draft.kind==='flex')return flexSchedule();
 const dt=k=>B('pick:'+k,ic(k==='remind'?'bell':'calendar-days',16)+draft[k].replace('T','  '),'dt');
 $('#schedule').innerHTML='<div class="two">'+field('开始时间',dt('start'))+field('结束时间',draft.end?'<div class="flex">'+dt('end')+ib('noEnd','x','移除结束时间')+'</div>':B('addEnd',ic('plus',16)+'添加结束时间','dt hint'))+'</div>'+
 '<div class="row reminder"><div class="flex">'+B('alarmOptions',ic('bell',16)+(draft.remind?'提醒':'不提醒')+ic('chevron-down',15),'outline')+(draft.remind?dt('remind'):'')+'</div><label class="flex"><input id="strong" type="checkbox" '+(draft.strong?'checked':'')+'>醒目提醒</label></div>'
}
function palette(c){
 return '<div class="palette">'+colors.map(x=>B('color:'+x,'<i style="--c:'+x+'">'+(x.toLowerCase()===c.toLowerCase()?ic('check',16):'')+'</i>','',x)).join('')+'<label class="rainbow" title="自定义颜色"><input type="color" value="'+c+'" id="customColor">'+ic('plus',14)+'</label></div>'
}
function identity(){
 colorTarget=draft;
 $('#identity').innerHTML='<div class="row"><span class="label">任务标识</span><span class="tint" style="--c:'+draft.color+'">'+ic(draft.icon,16)+icons[draft.icon]+'</span></div>'+palette(draft.color)+'<div class="logos" style="--c:'+draft.color+'">'+Object.entries(icons).map(([i,name])=>ib('icon:'+i,i,name,draft.icon===i?'on':'')).join('')+'</div>'
}
function updateStart(start){ draft=revise(draft,{start});schedule();identity() }
function pick(anchor,key){
 let value=key==='projectDue'?(editingProject.due||day)+'T00:00':key==='due'?(draft.due||day)+'T00:00':key==='goto'?day+'T00:00':draft[key]||draft.start;
 picker={anchor,key,d:value.slice(0,10),m:value.slice(0,10),h:value.slice(11,13),min:value.slice(14)};pickYear=false;drawPick()
}
function drawPick(){
 let {anchor,key,d,m,h,min}=picker;
 const col=(key,n,v)=>'<div class="numCol">'+seq(n,i=>B('num:'+key+':'+pad(i),pad(i),v===pad(i)?'selected':'')).join('')+'</div>';
 let body=pickYear?'<div class="chooseMonth">'+seq(12,i=>B('pickMonth:'+pad(i+1),i+1+' 月')).join('')+'</div>':miniCal(m,d,'pickDay');
 showPop(anchor,'<div class="flex"><div class="datePart"><div class="row">'+B('toggleYear',pickYear?m.slice(0,4)+'年':monthText(m)+ic('chevron-down',14))+'<div class="flex">'+arrowPair('p')+'</div></div>'+body+'</div>'+
 (['goto','due','projectDue'].includes(key)?'':'<div class="clock"><b id="pickTime">'+h+' : '+min+'</b><div class="flex">'+col('h',24,h)+col('min',60,min)+'</div></div>')+'</div><div class="row chooseFoot">'+B('now','今天','accent')+B('acceptPick','确定','primary')+'</div>','datePicker');
 document.querySelectorAll('.numCol .selected').forEach(e=>e.parentNode.scrollTop=e.offsetTop-e.parentNode.offsetTop-70)
}
function acceptPick(){
 let {key,d,h,min}=picker;let v=d+'T'+h+':'+min;ensure(valid(v),'无效时间');
 if(key==='goto')return select(d);if(['due','projectDue'].includes(key))return setDate(key,d);
 if(key==='start')updateStart(v);else {draft[key]=v;schedule()}closePop()
}
