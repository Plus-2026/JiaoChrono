const drawer=(open=false)=>document.body.classList.toggle('drawer',open);
const base={render,side,applyTheme,action,moreSettings,settingsTab,commit,bindDrag,weekly,monthly};
let lastDark=null,askedForAlerts=false,dragJob=null;
function mobileSync(r,a){
 permissions=a;screens=a.screens||[];
 if(page==='settings')showAccess();
 if(r.revision>syncRevision&&r.db){
  db=upgrade(r.db);syncRevision=r.revision;undo=[];generation++;
 }
 alerts=r.alerts||{};render();
 if(page==='alarms')searchDialog(true);
}
function mobileRoute(route){
 drawer();
 if(route.startsWith('day:')&&valid(route.slice(4),true)){if(!page)select(route.slice(4),'day');return}
 if(page){flash('请先完成当前编辑');return}
 if(route==='new_event')edit();
 if(route==='assistant'){chatOpen=true;drawChat()}
 if(route==='quick')quickBox();
}
function mobileReady(){
 document.body.classList.add('loaded');
 call('ready').catch(e=>flash(e.message))
}
function mobileBack(){
 if(popup)closePop();
 else if(chatOpen){chatOpen=false;drawChat()}
 else if(page)closeModal();
 else if(document.body.classList.contains('drawer'))drawer();
 else if(space==='projects'&&projectId)switchSpace('projects');
 else if(space)switchSpace('');
 else if(hourly){hourly=false;render()}
 else return false;
 return true
}
function quickBox(){
 overlay('quick','快速输入','<textarea id="quickText" placeholder="记下任务或告诉助手你的安排…" rows="3" maxlength="120"></textarea>'+checkbox('useAI','交给饺子助手',!!db.prefs.model),saveButtons('capture','添加'),'compact');
 $('#quickText').focus()
}
function showAccess(){
 if($('#floating'))$('#floating').textContent=permissions.floating?'关闭悬浮窗':permissions.overlay?'打开悬浮窗':'授权悬浮窗';
 let slot=$('#access');if(!slot)return;
 slot.innerHTML=[['notify','通知权限','notifications'],['exact','准时提醒','exact'],['full','全屏提醒','full']].map(([id,label,k])=>
 B('allow:'+id,label+'<span class="grow"></span><span class="'+(permissions[k]?'ok':'accent')+'">'+(permissions[k]?'已开启':'去开启')+'</span>'+ic('chevron-right',16),'permit')).join('')
}
moreSettings=p=>{
 base.moreSettings(p);
 $('#audio .hint').remove();
 $('#audio').insertAdjacentHTML('afterbegin','<div id="access"></div>');
 showAccess();
 const mode=field('桌面小组件',options('widgetMode',['今日清单','下一项','迷你月历'],p.widgetMode));
 $('#desk').innerHTML=mode+field('不透明度','<input id="opacity" type="range" min="40" max="100" value="'+p.opacity+'">')+
 '<div class="flex">'+B('allow:widget',ic('plus')+'添加到桌面','outline')+'<button data-a="allow:floating" id="floating" class="outline"></button></div>'+
 '<h3 class="sectionTitle">快速输入</h3><div class="flex">'+B('quick','立即使用','outline')+(permissions.tile?B('allow:tile','添加快捷开关','outline accent'):'')+'</div><p class="hint">长按应用图标可新建任务、快速输入或打开助手。</p>'+
 '<div hidden><input id="login" type="checkbox"><input id="widget" type="checkbox"><input id="pin" type="checkbox"><input id="hotkey" value="关闭"></div>';
 showAccess();
 $('#general .about small').textContent='Android 2.0.3';
};
settingsTab=k=>{base.settingsTab(k);$('.settings .content').scrollTop=0};
applyTheme=(p=db.prefs)=>{
 base.applyTheme(p);document.documentElement.classList.remove('collapsed');
 if(p.mode==='跟随系统')document.documentElement.classList.toggle('dark',!!permissions.night);
 let dark=document.documentElement.classList.contains('dark');
 if(dark!==lastDark){lastDark=dark;call('color',{dark}).catch(()=>{})}
};
commit=(next,message='',extra={},history=true)=>{
 let ask=!askedForAlerts&&next.tasks!==db.tasks&&next.tasks.some(t=>!t.done&&t.remind)&&(!permissions.notifications||!permissions.exact||(!permissions.full&&next.tasks.some(t=>t.strong&&t.remind)));
 const result=base.commit(next,message,extra,history);
 if(ask){askedForAlerts=true;result.then(ok=>{
   if(!ok)return;
   if(!permissions.notifications)call('permission',{kind:'notify'});
   else if(!permissions.exact)flash('提醒可能延迟，可在「设置 → 提醒」开启准时提醒');
   else if(!permissions.full)flash('可在「设置 → 提醒」开启全屏提醒')
 })}
 return result
};
toolbar=()=>{
 let title=space?'<h2>'+({inbox:'弹性收件箱',projects:'项目与目标',reports:'简报与复盘'})[space]+'</h2>':B('goto',view==='year'?day.slice(0,4)+'年':monthText(day)+ic('chevron-down',16),'monthName');
 return '<header><div class="toprow row"><div class="flex">'+B('drawer','<img src="'+brand+'">','appLogo','菜单')+title+'</div><div class="flex tools">'+
 (!space?B('today','今天','outline'):'')+ib('search','search','搜索')+ib('alarms','bell','提醒中心',db.tasks.some(t=>t.remind&&!t.done&&alerts[t.id+'@'+t.remind]!=='ok')&&(!permissions.notifications||!permissions.exact)?'needsAccess':'')+ib('settings','settings','设置')+'</div></div>'+
 (!space?'<div class="row switcher">'+segment(views,view,'view')+'<div class="flex">'+(['day','week'].includes(view)?ib('hours',hourly?'layers':'clock',hourly?'列表':'时间轴',hourly?'accent':''):'')+arrowPair('go')+'</div></div>':'')+'</header>'
};
side=()=>'<div class="scrim" data-a="hideDrawer"></div>'+base.side().replace('<div class="filters">','<div class="utility">'+B('exchange',ic('folder-open')+'导入导出')+B('quick',ic('notebook-pen')+'快速输入')+'</div><div class="filters">');
render=()=>{
 base.render();
 let tabs=[['','calendar-days','日历'],['inbox','layers','收件箱'],['plus','plus','新建'],['projects','folder-open','项目'],['reports','chart-no-axes-combined','复盘']];
 $('main').insertAdjacentHTML('beforeend','<div class="dock">'+tabs.map(([k,i,t])=>B(k==='plus'?space==='inbox'?'flexNew':'new':'space:'+k,ic(i,k==='plus'?24:21)+'<small>'+t+'</small>',k==='plus'?'quickAdd':space===k?'currentTab':'')).join('')+'</div>');
 if(!space&&filter!=='all')$('.body').insertAdjacentHTML('afterbegin',B('filter:all',(filter==='done'?'已完成':'待完成')+ic('x',14),'filterPill'));
 if(view==='week'&&hourly&&!space)$('.hourGrid')?.classList.add('wideGrid');
};
weekly=()=>{
 if(innerWidth>760)return base.weekly();
 const first=week(day,db.prefs.first);
 return '<div class="weeklist">'+seq(7,i=>{
   let d=plus(first,i),list=tasksAt(d);
   return '<section data-drop="'+d+'"><div class="row">'+B('jump:'+d,'<b>'+Number(d.slice(-2))+'</b>周'+weekdays[local(d).getDay()]+'<small>'+lunar(d,true)+'</small>',d===today()?'weekday accent':'weekday')+'<div class="flex">'+statusButton(d,true)+ib('new:'+d,'plus','添加任务')+'</div></div>'+
    list.map(t=>card(t,d)).join('')+'</section>'
 }).join('')+'</div>'
};
monthly=()=>{
 if(innerWidth>760)return base.monthly();
 const dates=gridDates(day),list=tasksAt(day);
 return weekRow()+'<div class="seven mobileMonth">'+dates.map(d=>{
    let state=stateAt(d),all=tasksAt(d);
    return B('select:'+d,'<b>'+Number(d.slice(-2))+'</b><small '+(state?'style="--c:'+state.color+'" class="stateDot"':'')+'>'+esc(state?.name||lunar(d,true))+'</small><div>'+all.slice(0,4).map(t=>'<i style="--c:'+t.color+'"></i>').join('')+'</div>',(d===day?'selected ':d===today()?'today ':'')+(day.slice(0,7)===d.slice(0,7)?'':'outside'),d)
 }).join('')+'</div><div class="dayTitle row">'+B('jump:'+day,'<h2>'+dateText(day)+' · '+weekday(day)+'</h2>'+ic('chevron-right',14))+
 statusButton(day)+'</div>'+list.map(t=>card(t,day)).join('')+B('new',ic('plus')+'添加任务','append')
};
action=async el=>{
 const [a,b]=el.dataset.a.split(':');
 if(a==='drawer'){drawer(!document.body.classList.contains('drawer'));return}
 if(a==='hideDrawer'){drawer();return}
 if(!['miniNext','miniPrev'].includes(a))drawer();
 if(a==='allow')return call('permission',{kind:b});
 if(a==='alarms'){
    searchDialog(true);
    if(!permissions.notifications||!permissions.exact||!permissions.full)$('#results').insertAdjacentHTML('beforebegin',B('alertAccess',ic('bell')+(!permissions.notifications?'允许通知':!permissions.exact?'开启准时提醒':'开启全屏提醒')+ic('chevron-right',16),'outline accent'));
    return
 }
 if(a==='alertAccess'){settings('audio');return}
 if(a==='quick'){if(page==='settings')closeModal();quickBox();return}
 if(a==='capture'){
   let text=$('#quickText').value.trim(),ai=$('#useAI').checked;ensure(text,'请填写任务');
   if(ai)ensure(db.prefs.model,'请先在设置中配置模型');
   closeModal();await desktopEvent({eventName:'quick',text,ai});return
 }
 if(a==='test'||a==='saveSettings')document.activeElement?.blur();
 if(['pick','goto','alarmOptions','repeat','saveTask'].includes(a))document.activeElement?.blur();
 return base.action(el)
};
bindDrag=()=>{
 base.bindDrag();document.querySelectorAll('.mobileMonth button').forEach(x=>x.dataset.drop=x.dataset.a.split(':')[1]);
 document.querySelectorAll('[draggable]').forEach(el=>el.draggable=false)
};
document.addEventListener('change',e=>{if(e.target.id==='provider'&&e.target.value==='DeepSeek')$('#model').value='deepseek-flash'});
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea,.msg,.advice'))e.preventDefault()});
let swipe=null;
document.addEventListener('touchstart',e=>{
 if(page||chatOpen||popup||e.touches.length!==1||space||!e.target.closest('.body'))return;
 let {clientX:x,clientY:y}=e.touches[0];
 if(!hourly)swipe=[x,y];
 const item=e.target.closest('[data-task]'),lane=e.target.closest('.hourLane');
 if(!item&&!lane)return;
 const job=dragJob={x,y,item,lane,resize:e.target.matches('.resize'),start:lane?pointerTime(e.touches[0],lane):'',active:false};
 job.timer=setTimeout(()=>{
    if(dragJob!==job)return;
    job.active=true;swipe=null;skipClick=true;item?.classList.add('dragging');
    flash(job.resize?'拖动调整结束时间':item?'拖到日期或时间上改期':'拖动选择时段')
 },350)
},{passive:true});
function releaseTouch(){
 let job=dragJob;if(job){clearTimeout(job.timer);job.item?.classList.remove('dragging');clearDrag()}
 dragJob=null;swipe=null;if(job?.active){$('#toast').classList.remove('show');setTimeout(()=>skipClick=false,320)}
}
document.addEventListener('touchmove',e=>{
 let job=dragJob;if(!job)return;
 if(e.touches.length!==1)return releaseTouch();
 const p=e.touches[0],x=p.clientX,y=p.clientY;
 if(!job.active){if(Math.hypot(x-job.x,y-job.y)>9){clearTimeout(job.timer);dragJob=null}return}
 if(e.cancelable)e.preventDefault();
 const body=$('.body'),r=body.getBoundingClientRect();
 if(y<r.top+35)body.scrollTop-=14;else if(y>r.bottom-35)body.scrollTop+=14;
 if(x>innerWidth-28)body.scrollLeft+=12;else if(x<28)body.scrollLeft-=12;
 const lane=job.target=(job.resize||!job.item)?job.lane:document.elementFromPoint(x,y)?.closest('[data-drop]');
 clearDrag();if(!lane)return;
 lane.classList.add('target');job.value=lane.dataset.drop;
 if(lane.matches('.hourLane')){
    job.value=pointerTime(p,lane);lane.dataset.time=job.value.slice(11);
    lane.style.setProperty('--top',minuteDiff(job.value,lane.dataset.drop+'T00:00')+'px')
 }
},{passive:false});
document.addEventListener('touchend',e=>{
 const job=dragJob;
 try{
   if(job?.active){
    if(e.cancelable)e.preventDefault();
    if(!job.target||!job.value)return;
    if(!job.item){
     let {start,value}=job;edit(job.lane.dataset.drop);updateStart(start<value?start:value);draft.end=start===value?shift(start,60):start<value?value:start;schedule()
    }else{
     const id=job.item.dataset.task,t=db.tasks.find(t=>t.id===id);
     if(job.resize)moveTask(id,'',false,job.value);
     else moveTask(id,job.value.length===10?job.value+t.start.slice(10):job.value)
    }
   }else if(swipe){
     const dx=e.changedTouches[0].clientX-swipe[0],dy=e.changedTouches[0].clientY-swipe[1];
     if(Math.abs(dx)>72&&Math.abs(dx)>2*Math.abs(dy)&&$('.body').scrollWidth<=$('.body').clientWidth+1)$('[data-a="'+(dx<0?'goNext':'goPrev')+'"]')?.click()
   }
 }catch(err){setTimeout(()=>flash(err.message),20)}finally{releaseTouch()}
},{passive:false});
document.addEventListener('touchcancel',releaseTouch);
document.addEventListener('click',e=>{
 if(e.target.matches('.hourLane')&&!skipClick&&!resizeJob){
  edit(e.target.dataset.drop);updateStart(pointerTime(e,e.target));draft.end=shift(draft.start,60);schedule()
 }
});
