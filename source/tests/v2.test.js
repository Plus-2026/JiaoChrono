const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs');
const api={exports:{}};
new Function('module',['core','exchange'].map(x=>fs.readFileSync('src/'+x+'.js','utf8')).join('\n'))(api);
const {upgrade,initial,makeTask,addRule,extend,changeSeries,autoPlan,summary,applyPlan,exportData,exportRows,csvText,csvRows,fromRows,icsText,parseICS,mergeData,promptFor}=api.exports;
const fixed=(start='2027-01-04T09:00')=>({...makeTask(start),title:'例会'});
const flex=(priority=2)=>({...makeTask(''),kind:'flex',title:'写作',minutes:60,lead:10,priority});
const clock={now:'2027-01-04T08:00',from:'2027-01-04',span:1};
test('1.0 日历原有项目、偏好与任务编号保留',()=>{
 let d=upgrade({tasks:[{id:'abcd',title:'旧日程',start:'2026-03-19T16:00'}],days:{},prefs:{first:1}});
 assert.equal(d.tasks[0].id,'abcd');assert.equal(d.tasks[0].kind,'fixed');assert.equal(d.prefs.first,1);assert.equal(d.prefs.lunar,true)
});
test('自动分配按优先级，避开固定会议、午休和缓冲间隔',()=>{
 let d=initial();let t={...fixed(),end:'2027-01-04T11:00'};d.tasks=[t,flex(3),flex(0)];
 let out=autoPlan(d,clock);assert.equal(out.changed.length,2);
 assert.equal(d.tasks[2].start,'2027-01-04T13:10');assert.equal(d.tasks[2].remind,'2027-01-04T13:00');
 assert.equal(d.tasks[1].start,'2027-01-04T14:20');assert.equal(t.start,'2027-01-04T09:00')
});
test('排期考虑休息日、项目截止日、个人偏好',()=>{
 let d=initial();d.projects=[{id:'p',name:'学习',due:'2027-01-04'}];d.tasks=[{...flex(),project:'p'},flex()];d.days['2027-01-04']='休息';
 let r=autoPlan(d,{...clock,span:2});assert.equal(r.missed.length,1);assert.equal(d.tasks[0].start,'');assert.equal(d.tasks[1].start,'2027-01-05T09:00')
});
test('自动重排处理冲突，固定及已完成日程不动',()=>{
 let d=initial();let a={...flex(),start:'2027-01-04T09:00',end:'2027-01-04T10:00'};
 d.tasks=[fixed(),a,{...flex(),start:'2027-01-04T10:00',end:'2027-01-04T11:00',done:true}];
 autoPlan(d,{...clock,reflow:true});assert.equal(a.start,'2027-01-04T13:10');assert.equal(d.tasks[2].start,'2027-01-04T10:00');
 assert.throws(()=>applyPlan(d,{actions:[{op:'update',id:d.tasks[0].id,title:'错误'},{op:'plan'}]}))
});
test('持续任务生成、单次跳过、后续与全部编辑、停止重复',()=>{
 let d=initial();addRule(d,fixed(),{unit:'week',days:[1,3,5],every:1,count:0});
 assert.equal(d.tasks[1].start,'2027-01-06T09:00');let t=d.tasks[2];changeSeries(d,t,null,'one');
 let x=d.tasks[1];changeSeries(d,x,{...x,title:'晨会'},'future');extend(d,'2031-02-01');
 assert.equal(d.tasks[0].title,'例会');assert.equal(d.tasks.at(-1).title,'晨会');assert.ok(!d.tasks.some(y=>y.start===t.start));
 changeSeries(d,d.tasks[6],null,'future');extend(d,'2032-02-01');assert.equal(d.tasks.length,6);
 changeSeries(d,d.tasks[1],null,'all');assert.equal(d.tasks.length,0);assert.equal(d.rules.length,0)
});
test('双周、闰月与月末同星期',()=>{
 let d=initial();addRule(d,fixed(),{unit:'week',days:[],every:2,count:3});assert.equal(d.tasks[1].start,'2027-01-18T09:00');
 let e=initial();addRule(e,fixed('2027-01-29T09:00'),{unit:'last',days:[],every:1,count:3});assert.equal(e.tasks[1].start,'2027-02-26T09:00')
});
test('跨日统计只计入当日交集，未定时间的任务不计入',()=>{
 let d=initial();d.tasks=[{...fixed('2027-01-03T22:00'),end:'2027-01-04T01:10'},flex()];let x=summary(d,'2027-01-04','2027-01-05');assert.equal(x.total,1);assert.equal(x.minutes,70)
});
test('记忆写入受控，AI 上下文不发送密钥或本地铃声',()=>{
 let d=initial(),plan={actions:[{op:'remember',text:'上午优先写作'}]};assert.throws(()=>applyPlan(d,plan));
 d.prefs.learn=true;d.prefs.custom='secret.mp3';d=applyPlan(d,plan).next;
 let q=JSON.stringify(promptFor(d,'2027-01-04','规划',[]));assert.ok(q.includes('上午优先写作'));assert.ok(!q.includes('secret.mp3'))
});
test('JSON 备份保留重复关系，重导无重复，危险颜色无效',()=>{
 let d=initial();d.memory=['不应导出'];addRule(d,fixed(),{unit:'month',days:[],every:1,count:3});
 let s=exportData(d);assert.ok(!s.includes('不应导出'));let next=mergeData(initial(),JSON.parse(s)).d;
 assert.equal(next.rules.length,1);assert.equal(next.tasks[0].rid,next.rules[0].id);
 let n=mergeData(next,JSON.parse(s));assert.equal(n.count,0);assert.equal(n.duplicates,3);
 assert.throws(()=>mergeData(next,{tasks:[{...fixed(),color:'red;'}]}))
});
test('CSV 中英文逗号、引号、换行、公式前缀和空时间往返',()=>{
 let d=initial();d.tasks=[{...fixed(),title:'=1+1',notes:'多行\n"文字",内容'},flex()];let text=csvText(exportRows(d));assert.ok(text.includes("'=1+1"));
 let n=fromRows(csvRows(text));assert.equal(n.tasks[0].title,'=1+1');assert.equal(n.tasks[0].notes,d.tasks[0].notes);assert.equal(n.tasks[1].start,'')
});
test('ICS 转义、行折叠、提醒和本地时间往返',()=>{
 let d=initial();d.tasks=[{...fixed(),title:'重复测试'.repeat(12),notes:'一，二,三;四\n内容',remind:'2027-01-04T08:55'}];
 let s=icsText(d),t=parseICS(s).tasks[0];assert.equal(t.title,d.tasks[0].title);assert.equal(t.notes,d.tasks[0].notes);assert.equal(t.remind,d.tasks[0].remind)
});
test('ICS 解析 UTC 与每周重复，拒绝不能保真的例外规则',()=>{
 let text='BEGIN:VEVENT\nDTSTART:20270104T090000Z\nSUMMARY:远程会议\nRRULE:FREQ=WEEKLY;COUNT=3\nEND:VEVENT';
 let d=parseICS(text);assert.equal(d.tasks.length,3);assert.equal(new Date(d.tasks[0].start).toISOString(),'2027-01-04T09:00:00.000Z');assert.throws(()=>parseICS(text.replace('COUNT=3','BYSETPOS=-1')))
});
test('周一到周五规则在周末创建时从周一开始',()=>{
 const d=initial();addRule(d,fixed('2027-01-02T09:00'),{unit:'work',every:1,days:[],count:6});
 assert.equal(d.tasks[0].start,'2027-01-04T09:00');assert.equal(d.tasks.at(-1).start,'2027-01-11T09:00')
});
test('同类提醒只有在允许后才学习，能影响下一次创建',()=>{
 const d=initial();d.tasks=[1,2,3].map(i=>({...fixed('2027-01-0'+i+'T09:00'),remind:'2027-01-0'+i+'T08:50'}));
 api.exports.learnReminder(d,d.tasks[2]);assert.equal(d.memory.length,0);
 d.prefs.learn=true;api.exports.learnReminder(d,d.tasks[2]);assert.equal(d.memory.length,1);
 const plan=applyPlan(d,{actions:[{op:'create',title:'例会',start:'2027-01-05T09:00'}]});assert.equal(plan.next.tasks.at(-1).remind,'2027-01-05T08:50')
});
test('冲突无解时不覆盖固定日程，弹性任务退回待安排',()=>{
 const d=initial();d.tasks=[{...fixed(),end:'2027-01-04T19:00'},{...flex(),start:'2027-01-04T09:10',end:'2027-01-04T10:10'}];
 const p=autoPlan(d,{...clock,reflow:true});assert.equal(p.missed.length,1);assert.equal(d.tasks[1].start,'');assert.equal(d.tasks[0].start,'2027-01-04T09:00')
});
test('每月首个同星期从符合条件的日期起算',()=>{
 const d=initial();addRule(d,fixed('2027-01-15T09:00'),{unit:'first',every:1,days:[],count:2});
 assert.equal(d.tasks[0].start,'2027-02-05T09:00');assert.equal(d.tasks[1].start,'2027-03-05T09:00')
});
