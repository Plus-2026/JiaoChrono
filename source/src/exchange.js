const head=['任务名称','开始时间','结束时间','详情','提醒','醒目','优先级','类型','分钟','截止日','项目','完成','底色','图标','提前分钟'];
function exportData(d){
 const {tasks,days,states,rules,projects}=d;
 return JSON.stringify({version:2,tasks,days,states,rules,projects},null,2)
}
function exportRows(d){
 return [head,...d.tasks.map(t=>[t.title,t.start,t.end,t.notes,t.remind,t.strong?'是':'否','P'+t.priority,t.kind==='flex'?'弹性':'固定',t.minutes,t.due,d.projects.find(p=>p.id===t.project)?.name||'',t.done?'是':'否',t.color,t.icon,t.lead].map(String))]
}
function csvText(rows){return rows.map(r=>r.map(x=>'"'+String(x??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')}
function csvRows(text){
 let rows=[],r=[],f='',quote=false;text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){if(quote&&text[i+1]==='"'){f+='"';i++}else quote=!quote}
  else if(!quote&&(c===','||c==='\n'||c==='\r')){
   r.push(f);f='';
   if(c!==','){rows.push(r);r=[];if(c==='\r'&&text[i+1]==='\n')i++}
  }else f+=c
 }
 ensure(!quote,'CSV 引号未闭合');if(r.length||f)rows.push([...r,f]);return rows
}
function asTime(v,date=false){
 if(!v)return '';
 if(/^\d{5}(\.\d+)?$/.test(v)){
   let s=new Date(Math.round((Number(v)-25569)*86400)*1000).toISOString().slice(0,16);
   return date?s.slice(0,10):s
 }
 let x=String(v).trim().replaceAll('/','-').replace(' ','T').replace(/:00$/,(s,i)=>i>13?'':s);
 x=x.replace(/^(\d{4})-(\d\d?)-(\d\d?)(?:T(\d\d?):(\d\d))?$/,(_,y,m,d,h,n)=>y+'-'+pad(m)+'-'+pad(d)+(h?'T'+pad(h)+':'+n:''));
 return date?x.slice(0,10):x.length===10?x+'T00:00':x
}
function fromRows(rows){
 ensure(rows.length>0&&rows[0][0]==='任务名称'&&rows[0][1]==='开始时间','请使用导出的表头，前两列为任务名称、开始时间');
 let out=initial();
 for(const r of rows.slice(1)){
  if(!r.some(Boolean))continue;
  let [title,start,end,notes,remind,strong,priority,kind,minutes,due,project,done,color,icon,lead]=r.map(x=>(x||'').replace(/^'(?=[=+\-@\t\r])/,''));
  let t={...makeTask(asTime(start)),title,notes:notes||'',end:asTime(end),remind:asTime(remind),strong:strong==='是',done:done==='是',priority:Number((priority||'P2').replace('P','')),kind:kind==='弹性'?'flex':'fixed',minutes:Number(minutes||60),due:asTime(due,true),lead:Number(lead||-1)};
  if(project){let p=out.projects.find(x=>x.name===project);if(!p){p={id:uid(),name:project,color:colors[0],due:'',goal:''};out.projects.push(p)}t.project=p.id}
  if(color)t.color=color;if(icon)t.icon=icon;
  out.tasks.push(validate(t))
 }
 return out
}
const icsTime=s=>s.replace(/[-:]/g,'')+'00';
const cleanICS=s=>s.replaceAll('\\','\\\\').replace(/\r?\n/g,'\\n').replaceAll(',','\\,').replaceAll(';','\\;').replaceAll('\r','');
function icsText(d){
 let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//JiaoChrono//2.0//ZH'];
 const now=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 for(const t of d.tasks.filter(t=>t.start)){
   lines.push('BEGIN:VEVENT','UID:'+t.id+'@jiaochrono','DTSTAMP:'+now,'DTSTART:'+icsTime(t.start),'SUMMARY:'+cleanICS(t.title),'PRIORITY:'+([1,3,5,9][t.priority]));
   if(t.end)lines.push('DTEND:'+icsTime(t.end));if(t.notes)lines.push('DESCRIPTION:'+cleanICS(t.notes));
   if(t.remind)lines.push('BEGIN:VALARM','TRIGGER:-PT'+minuteDiff(t.start,t.remind)+'M','ACTION:DISPLAY','DESCRIPTION:'+cleanICS(t.title),'END:VALARM');
   lines.push('END:VEVENT')
 }
 lines.push('END:VCALENDAR');
 return lines.map(line=>{
  let s='',n=0;
  for(let ch of line){let bytes=new TextEncoder().encode(ch).length;if(n+bytes>72){s+='\r\n ';n=1}s+=ch;n+=bytes}return s
 }).join('\r\n')+'\r\n'
}
function icsLocal(raw,zone){
 const v=raw.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(?:\d\d)?(Z)?)?$/);
 ensure(v,'无法识别的日历时间');
 let s=v[1]+'-'+v[2]+'-'+v[3]+'T'+(v[4]||'00')+':'+(v[5]||'00');
 if(v[6])return stamp(new Date(s+'Z'));
 if(zone){
   let fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
   let base=Date.parse(s+'Z'),utc=base;
   for(let i=0;i<2;i++)utc+=base-Date.parse(fmt.format(new Date(utc)).replace(' ','T')+'Z');
   return stamp(new Date(utc))
 }
 return s
}
function parseICS(text){
 let out=initial(),unescape=s=>s.replace(/\\([nN,;\\])/g,(_,v)=>/[nN]/.test(v)?'\n':v);
 for(let match of text.replace(/\r?\n[ \t]/g,'').matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/gi)){
  let [main,alarm]=match[1].split('BEGIN:VALARM');
  const get=k=>main.match(new RegExp('^'+k+'(?:;([^:]*))?:(.*)$','mi'));
  const dt=k=>{let m=get(k);return m?icsLocal(m[2].trim(),m[1]?.match(/TZID=([^;]+)/)?.[1]):''};
  let t=makeTask(dt('DTSTART'));t.title=unescape(get('SUMMARY')?.[2]||'未命名日程');t.end=dt('DTEND');t.notes=unescape(get('DESCRIPTION')?.[2]||'');
  let pri=Number(get('PRIORITY')?.[2]||5);t.priority=pri===1?0:pri<5?1:pri>5?3:2;
  let a=alarm?.match(/TRIGGER:-?P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?/i);
  if(a)t.remind=shift(t.start,-(Number(a[1]||0)*1440+Number(a[2]||0)*60+Number(a[3]||0)));
  validate(t);
  if(get('RRULE')){
    const fields=Object.fromEntries(get('RRULE')[2].trim().split(';').map(x=>x.split('=')));
    ensure(Object.keys(fields).every(k=>['FREQ','COUNT','INTERVAL','BYDAY','WKST'].includes(k))&&(!fields.BYDAY||fields.FREQ==='WEEKLY')&&!get('EXDATE')&&!get('RECURRENCE-ID'),'包含暂不支持的 ICS 重复例外，请先展开重复日程');
    addRule(out,t,{unit:({DAILY:'day',WEEKLY:'week',MONTHLY:'month',YEARLY:'year'})[fields.FREQ],days:fields.BYDAY?fields.BYDAY.split(',').map(x=>['SU','MO','TU','WE','TH','FR','SA'].indexOf(x)):[],every:Number(fields.INTERVAL||1),count:Number(fields.COUNT||0)})
  }else out.tasks.push(t)
 }
 return out
}
function mergeData(db,data){
 const d=structuredClone(db);
 ensure(data&&Array.isArray(data.tasks)&&data.tasks.length<=20000,'请使用有效的日历文件（最多 2 万条）');
 ensure(data.tasks.length||data.projects?.length||Object.keys(data.days||{}).length,'未找到日程');
 const seen=new Set(d.tasks.map(t=>JSON.stringify([t.title,t.start,t.due])));
 const refs=new Map(),rules=new Map();let count=0,duplicates=0,marked=0;
 for(let p of data.projects||[]){
   ensure(typeof p.name==='string'&&p.name&&p.name.length<=80&&colorOK(p.color)&&(!p.due||valid(p.due,true)),'项目数据有误');
   let item=d.projects.find(x=>x.name===p.name);
   if(!item){item={id:uid(),name:p.name,color:p.color,due:p.due||'',goal:String(p.goal||'').slice(0,1200)};d.projects.push(item)}
   refs.set(p.id,item.id)
 }
 function task(a){
   const t=makeTask('');for(const k of Object.keys(t))if(k!=='id'&&Object.hasOwn(a,k))t[k]=a[k];
   t.project=refs.get(a.project)||'';return validate(t)
 }
 for(let r of data.rules||[]){
  checkRule(r);ensure(Number.isInteger(r.cursor)&&r.cursor>=0&&r.cursor<=100000,'重复序号无效');
  const item={id:uid(),unit:r.unit,every:r.every,count:r.count,days:r.days,cursor:r.cursor,base:task(r.base)};
  rules.set(r.id,item)
 }
 for(let x of data.tasks){
   let t=task(x);let k=JSON.stringify([t.title,t.start,t.due]);
   if(seen.has(k)){duplicates++;continue}seen.add(k);
   if(rules.has(x.rid)){
     let r=rules.get(x.rid);ensure(Number.isInteger(x.idx)&&x.idx>=0&&x.idx<r.cursor,'重复任务格式无效');
     if(!d.rules.includes(r))d.rules.push(r);t.rid=r.id;t.idx=x.idx
   }
   d.tasks.push(t);count++
 }
 for(let s of data.states||[]){
  ensure(typeof s.name==='string'&&s.name.length<=12&&colorOK(s.color),'状态无效');
  if(!d.states.some(x=>x.name===s.name))d.states.push({name:s.name,color:s.color,icon:'tag'})
 }
 for(let [date,name] of Object.entries(data.days||{})){
   ensure(valid(date,true)&&d.states.some(s=>s.name===name),'日期状态无效');
   if(!d.days[date]){d.days[date]=name;marked++}
 }
 return {d,count,duplicates,marked}
}
function exchange(){
 overlay('exchange','导入与导出','<h3>合并到本地日历</h3><p class="hint">相同名称、开始时间和截止日的任务将跳过。</p>'+B('readFile',ic('folder-open')+'选择 ICS、Excel、CSV 或 JSON','outline')+
 '<h3>导出日历</h3><div class="exports">'+Object.entries({json:'完整日程 · JSON',ics:'已排期 · ICS',xlsx:'任务表 · Excel',csv:'任务表 · CSV',png:'当前窗口 · PNG',pdf:'当前视图 · PDF'}).map(([k,label])=>B('writeFile:'+k,label,'outline')).join('')+'</div><p class="hint">JSON 保留项目、状态与重复关系。导出不含密钥及 AI 记忆。</p>','','transfer')
}
let incoming;
async function readFile(){
 let r=await call('fileRead');if(!r)return;
 let src=r.kind==='json'?JSON.parse(r.text):r.kind==='ics'?parseICS(r.text):fromRows(r.rows||csvRows(r.text));
 incoming={...mergeData(db,src),rev:generation};
 const old=incoming.d.tasks.slice(db.tasks.length).filter(x=>x.remind&&x.remind<stamp(new Date())&&!x.done);
 overlay('exchange','导入预览','<p>新增 '+incoming.count+' 项任务、'+incoming.marked+' 个日期状态，跳过 '+incoming.duplicates+' 项重复任务。</p><p class="hint">已过期的 '+old.length+' 个提醒将自动忽略。</p>',saveButtons('applyFile','合并'),'transfer');
 incoming.silent=old.map(t=>t.id+'@'+t.remind)
}
async function writeFile(kind){
 let info={kind};
 if(kind==='json')info.text=exportData(db);
 if(kind==='ics')info.text=icsText(db);
 if(kind==='csv')info.text=csvText(exportRows(db));
 if(kind==='xlsx')info.rows=exportRows(db);
 if(kind==='pdf'||kind==='png'){
  closeModal();chatOpen=false;drawChat();document.body.classList.add('printing');
  await new Promise(resolve=>setTimeout(resolve,320))
 }
 try{if(await call('fileSave',info))flash('导出完成')}finally{document.body.classList.remove('printing')}
}
if(typeof module!=='undefined')Object.assign(module.exports,{exportData,exportRows,csvText,csvRows,fromRows,icsText,parseICS,mergeData});
