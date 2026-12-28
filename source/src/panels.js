function statusDialog(d){
 statusDay=d;editIndex=-1;stateDraft={name:'',color:colors[0],icon:'tag'};colorTarget=stateDraft;
 overlay('status',dateText(d)+' · 每日状态','<div class="stateGrid">'+db.states.map((s,i)=>'<div class="flex">'+
 B('assign:'+i,'<span class="tint" style="--c:'+s.color+'">'+ic(s.icon)+esc(s.name)+(db.days[d]===s.name?ic('check',15):'')+'</span>')+ib('modify:'+i,'pencil','编辑状态')+'</div>').join('')+'</div>'+
 '<div id="manage"></div>',B('unset','清除当天状态','outline')+'<span class="grow"></span>'+B('customState',ic('plus')+'自定义状态','primary'),'compact')
}
function manage(index){
 editIndex=index;stateDraft=index<0?{name:'',color:colors[2],icon:'tag'}:{...db.states[index]};colorTarget=stateDraft;
 $('#manage').innerHTML='<div class="manage">'+input('stateName',stateDraft.name,'状态名称',12)+'<div id="statePalette">'+palette(stateDraft.color)+'</div><div class="row">'+(index>=0?B('deleteState','删除状态','danger'):'<span></span>')+B('saveState',index>=0?'保存修改':'创建并使用','outline accent')+'</div></div>';
 $('#stateName').focus()
}
function assign(name){
 let n=structuredClone(db);if(name)n.days[statusDay]=name;else delete n.days[statusDay];commit(n,'状态已更新');closeModal()
}
function saveState(remove=false){
 let n=structuredClone(db),name=$('#stateName').value.trim(),old=db.states[editIndex]?.name;
 if(!remove){
  ensure(name,'请填写状态名称');ensure(!n.states.some((s,i)=>s.name===name&&i!==editIndex),'已有同名状态');
  stateDraft.name=name;
  if(editIndex<0){n.states.push(stateDraft);n.days[statusDay]=name}else n.states[editIndex]=stateDraft
 }else n.states.splice(editIndex,1);
 if(old)for(const d of Object.keys(n.days))if(n.days[d]===old){if(remove)delete n.days[d];else n.days[d]=name}
 commit(n,remove?'已删除状态及其日期标记':'已保存状态');closeModal()
}
const providers={'OpenAI':'https://api.openai.com/v1','DeepSeek':'https://api.deepseek.com/v1','通义千问':'https://dashscope.aliyuncs.com/compatible-mode/v1','硅基流动':'https://api.siliconflow.cn/v1','本地服务':'http://localhost:11434/v1','自定义':''};
const options=(id,list,selected)=>'<select id="'+id+'">'+list.map(s=>'<option '+(s===selected?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select>';
function settings(tab='general'){
 config={...db.prefs};clearKey=false;
 overlay('settings','设置',segment({general:'日历',look:'外观',audio:'提醒',desk:'桌面',ai:'模型',planning:'规划',memory:'记忆'},tab,'tab')+
 '<section id="general">'+field('每周第一天',options('first',Array.from(weekdays,x=>'星期'+x),'星期'+weekdays[config.first]))+field('启动视图',options('startup',Object.values(views).map(x=>x+'视图'),views[config.view]+'视图'))+
 '<div class="about"><img src="'+brand+'"><b>饺子时间</b> JiaoChrono <small>v2.0.1</small></div></section>'+
 '<section id="audio">'+field('提醒铃声',options('sound',['清铃','晨光','和弦','水滴','回响','静默','自定义'],config.sound))+'<div id="customLine"></div><div class="flex">'+B('play',ic('play',15)+'试听','outline')+B('stop',ic('square',14)+'停止','outline')+'</div><p class="hint">关闭窗口后驻留托盘，退出程序后停止提醒。</p></section>'+
 '<section id="ai">'+field('服务提供商',options('provider',Object.keys(providers),config.provider))+field('API 地址',input('url',config.url,'https://…/v1',600))+
 field('模型名称',input('model',config.model,'输入服务商提供的模型 ID',200))+
 field('API Key','<div class="flex">'+input('key','',hasKey?'已加密保存，留空沿用':'请输入密钥',2048,'password')+ib('clearKey','trash-2','清除已保存的密钥')+'</div>')+
 '<div class="flex">'+B('test',ic('plug-zap',16)+'测试连接','outline accent')+'<span id="testResult"></span></div><p class="hint">使用助手时，会将指令、近期对话和日程摘要发送至所选服务。</p></section>',
 saveButtons('saveSettings'),'settings');
 moreSettings(config);settingsTab(tab);soundLine()
}
function settingsTab(k){
 document.querySelectorAll('.settings section').forEach(x=>x.hidden=x.id!==k);
 document.querySelectorAll('.settings .segment button').forEach(x=>x.classList.toggle('active',x.dataset.a==='tab:'+k))
}
function soundLine(){
 $('#customLine').innerHTML=$('#sound').value==='自定义'?'<div class="flex">'+B('choose',ic('folder-open')+'选择音频','outline')+'<span>'+esc(config.custom.split(/[\\/]/).pop())+'</span></div>':''
}
function getConfig(){
 return {...config,first:$('#first').selectedIndex,view:Object.keys(views)[$('#startup').selectedIndex],sound:$('#sound').value,provider:$('#provider').value,url:$('#url').value.trim().replace(/\/+$/,''),model:$('#model').value.trim()}
}
function credentials(){return {key:$('#key').value.trim(),clear:clearKey}}
async function testConnection(btn){
 let out=$('#testResult');btn.disabled=true;out.textContent='连接中…';out.className='';
 try{let t=Date.now();await call('test',{prefs:getConfig(),...credentials()});out.textContent='连接成功 · '+(Date.now()-t)+' ms';out.className='ok'}
 catch(e){out.textContent=e.message;out.className='danger'}finally{btn.disabled=false}
}
function searchDialog(alarms=false){
 searchMode=alarms;
 overlay(alarms?'alarms':'search',alarms?'提醒中心':'搜索任务',alarms?'':input('query','','搜索任务名称或详情') , '', 'search');
 $('.search .content').insertAdjacentHTML('beforeend','<div id="results"></div>');if(!alarms)$('#query').focus();matches()
}
function matches(){
 let q=($('#query')?.value||'').toLowerCase();
 let list=sorted().filter(t=>searchMode?t.remind&&!t.done&&alerts[t.id+'@'+t.remind]!=='ok':(t.title+' '+t.notes).toLowerCase().includes(q));
 const due=t=>alerts[t.id+'@'+t.remind]||t.remind;
 if(searchMode)list.sort((a,b)=>due(a).localeCompare(due(b)));
 $('#results').innerHTML=list.map(t=>B('locate:'+t.id,'<span class="tint" style="--c:'+t.color+'">'+ic(t.icon)+'</span><span>'+esc(t.title)+'</span><small>'+(searchMode?(t.strong?'醒目 · ':'')+due(t).slice(0,16):t.start||'待安排').replace('T',' ')+'</small>','match')).join('')||'<p class="hint">'+(searchMode?'暂无待提醒任务':'未找到任务')+'</p>'
}
function drawChat(){
 $('#assistant').innerHTML=chatOpen?ic('x',24):'<img src="'+mascot+'">'+'<b>AI 助手</b>';$('#assistant').classList.toggle('opened',chatOpen);
 if(!chatOpen){$('#chat').innerHTML='';return}
 const unsent=$('#prompt')?.value||'';
 $('#chat').innerHTML='<div class="chatBox"><div class="head row"><h2>'+ic('sparkles',21)+' 饺子助手</h2><div class="flex">'+ib('resetChat','message-square-plus','新对话')+ib('configAI','settings','模型设置')+ib('assistant','x','关闭')+'</div></div><div class="history">'+
 (thread.length?thread.map(x=>'<div class="msg '+x.role+'">'+esc(x.text)+(x.rev&&generation===x.rev?B('undo','撤销','accent'):'')+'</div>').join(''):
 '<div class="intro"><img src="'+mascot+'"><h3>今天有什么安排？</h3>'+(db.prefs.model?B('example','明天上午 9 点开科研会，8:55 提醒我','outline')+B('example','把本周六和周日设为休息','outline'):B('configAI',ic('settings',16)+'配置模型','outline accent'))+'</div>')+
 (speaking?'<div class="msg bot">正在处理…</div>':'')+'</div><div class="composer"><textarea id="prompt" maxlength="2000" rows="2" placeholder="告诉我你的安排…">'+esc(unsent)+'</textarea>'+ib('send','arrow-up','发送','primary')+'</div></div>';
 $('.history').scrollTop=$('.history').scrollHeight;$('#prompt').focus()
}
async function send(){
 let req=$('#prompt').value.trim();if(!req||speaking)return;
 if(!db.prefs.model){flash('请先在设置中配置模型');return}
 let g=generation,messages=promptFor(db,day,req,thread.map(x=>({role:x.role,text:x.text.slice(0,800)})));
 $('#prompt').value='';thread.push({role:'user',text:req});speaking=true;drawChat();
 try{
  await savedPromise;
  const plan=parsePlan(await call('ask',{messages}));
  ensure(g===generation,'日程已变动，请重新发送指令');
  const {next,focus,results}=applyPlan(db,plan);
  if(results.length){
   const rev=generation+1;ensure(await commit(next),'保存失败，请重试');
   if(focus){filter='all';select(focus,'day')}
   thread.push({role:'bot',text:'已处理 '+results.length+' 项\n'+results.slice(0,10).join('\n')+(results.length>10?'\n…':''),rev})
  }else thread.push({role:'bot',text:typeof plan.reply==='string'?plan.reply:'请补充任务信息'})
 }catch(e){thread.push({role:'bot',text:'未更改日历 · '+e.message})}
 finally{speaking=false;drawChat()}
}
