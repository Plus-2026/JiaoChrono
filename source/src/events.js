async function action(el){
 let [a,b,c]=el.dataset.a.split(':'),n=a.endsWith('Next')?1:-1;
 const find=()=>db.tasks.find(t=>t.id===b);
 if(['saveTask','remove','scope'].includes(a)&&original)ensure(JSON.stringify(db.tasks.find(t=>t.id===draft.id))===original,'这项任务已变动，请重新打开');
 switch(a){
 case 'view':select(day,b);break;
 case 'filter':space='';filter=b;render();break;
 case 'today':select(today());break;
 case 'select':select(b);break;
 case 'jump':select(b,'day');break;
 case 'month':select(b,'month');break;
 case 'goto':pick(el,'goto');break;
 case 'goPrev':case 'goNext':select(view==='month'||view==='year'?month(day,n*(view==='month'?1:12)):plus(day,n*(view==='week'?7:1)));break;
 case 'miniPrev':case 'miniNext':mini=month(mini,n);render();break;
 case 'status':statusDialog(b);break;
 case 'assign':assign(db.states[b].name);break;
 case 'unset':assign('');break;
 case 'modify':manage(+b);break;
 case 'customState':manage(-1);break;
 case 'saveState':saveState();break;
 case 'deleteState':if(el.dataset.confirm)saveState(true);else{el.textContent='确认删除所有日期上的此状态';el.dataset.confirm='1'}break;
 case 'new':edit(b||day);break;
 case 'edit':edit(null,find());break;
 case 'done':commit({...db,tasks:db.tasks.map(t=>t.id===b?{...t,done:!t.done}:t)},find().done?'已恢复任务':'任务已完成');break;
 case 'remove':scheduleChange(true,null,el);break;
  case 'copy':original='';repeat={unit:'week',count:1,every:1,days:[]};$('[data-a="repeat"]').textContent='设置重复';delete draft.rid;delete draft.idx;draft.done=false;draft.id=uid();$('.editor h2').textContent='复制任务';el.previousElementSibling.remove();el.remove();extraFields();$('#title').focus();break;
 case 'repeat':cycleEditor(el);break;
 case 'once':case 'batch':cycleSave(a==='batch');break;
 case 'saveTask':scheduleChange(false,null,el);break;
 case 'close':closeModal();break;
 case 'addEnd':draft.end=shift(draft.start,60);schedule();pick($('[data-a="pick:end"]'),'end');break;
 case 'noEnd':draft.end='';schedule();break;
 case 'pick':pick(el,b);break;
 case 'acceptPick':acceptPick();break;
 case 'num':picker[b]=c;$('#pickTime').textContent=picker.h+' : '+picker.min;el.parentElement.querySelector('.selected')?.classList.remove('selected');el.classList.add('selected');el.parentElement.scrollTop=el.offsetTop-el.parentElement.offsetTop-80;break;
 case 'toggleYear':pickYear=!pickYear;drawPick();break;
 case 'pickMonth':picker.m=picker.m.slice(0,5)+b+'-01';pickYear=false;drawPick();break;
 case 'pNext':case 'pPrev':picker.m=month(picker.m,pickYear?n*12:n);drawPick();break;
 case 'pickDay':picker.d=picker.m=b;drawPick();break;
 case 'now':picker.d=picker.m=today();pickYear=false;drawPick();break;
 case 'alarmOptions':
 showPop(el,[['none','不提醒'],['0','开始时'],['5','提前 5 分钟'],['10','提前 10 分钟'],['15','提前 15 分钟'],['30','提前 30 分钟'],['60','提前 1 小时'],['1440','提前 1 天'],['custom','自定义时间']].map(([k,v])=>B('offset:'+k,v)).join(''),'menu');break;
 case 'offset':closePop();draft.remind=b==='none'?'':shift(draft.start,b==='custom'?-5:-Number(b));if(!draft.remind)draft.strong=false;schedule();if(b==='custom')pick($('[data-a="pick:remind"]'),'remind');break;
 case 'icon':draft.icon=b;identity();break;
 case 'color':colorTarget.color=b;refreshColor();break;
 case 'search':searchDialog();break;
 case 'alarms':searchDialog(true);break;
 case 'locate':closeModal();filter='all';select(find().start.slice(0,10),'day');edit(null,find());break;
 case 'settings':settings();break;
 case 'tab':settingsTab(b);break;
 case 'clearKey':clearKey=true;$('#key').value='';$('#key').placeholder='保存后清除密钥';break;
 case 'choose':{let path=await call('choose');if(path&&page==='settings'){config.custom=path;soundLine()}break}
 case 'play':ensure($('#sound').value!=='自定义'||config.custom,'请选择音频文件');await call('play',{prefs:getConfig()});break;
 case 'stop':await call('stop');break;
 case 'test':await testConnection(el);break;
 case 'saveSettings':{
   let prefs=getConfig();ensure(prefs.sound!=='自定义'||prefs.custom,'请选择音频文件');
   let memory=readMore(prefs),secret=credentials();
   if(prefs.url!==db.prefs.url){thread=[];drawChat()}
   if(memory.join('\n')!==db.memory.join('\n'))for(const u of undo)u.memory=memory.slice();
   closeModal();commit({...db,prefs,memory,briefCache:prefs.autoBrief&&prefs.url===db.prefs.url?db.briefCache:null},'设置已保存',secret,false);break}
 case 'assistant':chatOpen=!chatOpen;drawChat();break;
 case 'configAI':if(page&&page!=='settings'){flash('请先完成当前编辑');break}chatOpen=false;drawChat();if(page==='settings')settingsTab('ai');else settings('ai');break;
 case 'example':$('#prompt').value=el.textContent;$('#prompt').focus();break;
 case 'resetChat':if(!speaking){thread=[];drawChat()}break;
 case 'send':await send();break;
 default:return moreAction(a,b,c,el);
 case 'undo':if(undo.length){commit({...db,...undo.pop()},'已撤销',{},false);drawChat()}else flash('没有可撤销的更改');break;
 }
}
function refreshColor(){if(page==='task')identity();else $('#statePalette').innerHTML=palette(stateDraft.color)}
document.addEventListener('click',e=>{
 if(skipClick)return;let el=e.target.closest('[data-a]');
 if(popup&&!e.target.closest('#pop'))closePop();
 if(el)action(el).catch(err=>flash(err.message))
});
document.addEventListener('input',e=>{
 if(e.target.id==='query')matches();
 if(['url','model','key'].includes(e.target.id))$('#testResult').textContent='';
 if(e.target.id==='url')$('#key').placeholder=hasKey&&e.target.value.trim()===db.prefs.url?'已加密保存，留空沿用':'请输入密钥'
});
document.addEventListener('change',e=>{
 let el=e.target;
 if(['period','forever'].includes(el.id))cycleOptions();
 if(el.id==='priority')draft.priority=el.selectedIndex;
 if(el.id==='projectSelect')draft.project=el.value;
 if(el.id==='minutes')draft.minutes=+el.value;
 if(el.id==='lead'){draft.lead=+el.value;if(draft.lead<0)draft.strong=false;schedule()}
 if(['theme','mode','accent'].includes(el.id)){if(el.id==='accent')$('#theme').value='自定义';applyTheme({theme:$('#theme').value,mode:$('#mode').value,accent:$('#accent').value})}
 if(el.id==='strong'&&draft.kind==='flex'){draft.strong=el.checked;if(draft.strong&&draft.lead<0)draft.lead=0;schedule();return}
 if(el.id==='strong'){draft.strong=el.checked;if(el.checked&&!draft.remind){draft.remind=draft.start;schedule()}}
 if(el.id==='customColor'){colorTarget.color=el.value;refreshColor()}
 if(el.id==='sound'){call('stop').catch(()=>{});soundLine()}
 if(el.id==='provider'){
   $('#url').value=providers[el.value];$('#model').value='';$('#key').value='';$('#testResult').textContent='';
   $('#key').placeholder=hasKey&&$('#url').value===db.prefs.url?'已加密保存，留空沿用':'请输入密钥'
 }
});
document.addEventListener('keydown',e=>{
 if(e.isComposing)return;
 if(e.key==='Escape'){
  if(popup)closePop();else if(chatOpen){chatOpen=false;drawChat()}else if(page)closeModal();return
 }
 if(e.target.id==='prompt'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();return}
 if(e.ctrlKey&&e.key==='Enter'&&page==='task')$('[data-a="saveTask"]').click();
 if(page||popup||e.target.matches('input,textarea,select'))return;
 if(e.ctrlKey&&['k','n','z'].includes(e.key.toLowerCase())){e.preventDefault();$('[data-a="'+({k:'search',n:'new',z:'undo'}[e.key.toLowerCase()])+'"]').click()}
 if(!space&&(e.key==='ArrowLeft'||e.key==='ArrowRight'))$('[data-a="go'+(e.key==='ArrowLeft'?'Prev':'Next')+'"]').click()
});
window.addEventListener('resize',()=>{closePop();if(view==='month')render()});
let last=today();
setInterval(()=>{document.querySelectorAll('.nowLine').forEach(x=>x.style.top=minuteDiff(stamp(new Date()),today()+'T00:00')+'px');if(last!==today()){if(day===last)day=mini=today();last=today();const n=structuredClone(db);if(extend(n))commit(n,'',{},false);else render()}},15000);
async function init(){
 const r=await call('load');db=upgrade(r.db||initial());screens=r.screens||[];if(r.keyWarning)flash(r.keyWarning);hasKey=r.hasKey;alerts=r.alerts;view=db.prefs.view;
 if(extend(db))await commit(db,'',{},false);
 if(db.prefs.brief||db.prefs.autoBrief)openBrief().catch(e=>flash(e.message));else render();drawChat();document.body.dataset.loaded='yes'
}
init().catch(e=>flash(e.message));
