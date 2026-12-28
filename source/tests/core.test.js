const test=require('node:test'), assert=require('node:assert/strict');
const {series,initial,week,month,plus,valid,revise,onDay,parsePlan,applyPlan,promptFor}=require('../src/core');
const item={op:'create',title:'科研会',start:'2027-01-01T09:00',remind:'2027-01-01T08:55',icon:'flask-conical',end:'2027-01-01T10:00'};
const run=(db,...actions)=>applyPlan(db,{actions}).next;
test('跨年、闰日、周首',()=>{
 assert.equal(week('2027-01-01',0),'2026-12-27');assert.equal(week('2027-01-01',1),'2026-12-28');
 assert.equal(month('2024-01-31',1),'2024-02-29');assert.equal(month('2024-02-29',12),'2025-02-28');
 assert.equal(plus('2026-12-31',1),'2027-01-01');assert.equal(valid('2026-02-29T09:00'),false);assert.equal(valid('2026-01-23T24:00'),false)
});
test('批量日程以原日期为锚点，同步移动提醒',()=>{
 const t=run(initial(),{...item,start:'2028-01-31T09:00',end:'',remind:'2028-01-31T08:55'}).tasks[0];
 const group=series(t,'month',3);
 assert.equal(group[1].start,'2028-02-29T09:00');assert.equal(group[2].remind,'2028-03-31T08:55');
 assert.equal(new Set(group.map(t=>t.id)).size,3);assert.throws(()=>series(t,'week',0))
});
test('午夜边界',()=>{
 let t={...item,end:'2027-01-04T00:00'};
 assert.ok(onDay(t,'2027-01-02'));assert.ok(onDay(t,'2027-01-03'));assert.ok(!onDay(t,'2027-01-04'))
});
test('移动时间与保留显式覆盖',()=>{
 assert.deepEqual(revise(item,{start:'2026-12-31T23:55'}),{...item,start:'2026-12-31T23:55',remind:'2026-12-31T23:50',end:'2027-01-01T00:55'});
 assert.equal(revise(item,{start:'2027-01-01T11:00',remind:''}).remind,'')
});
test('AI 增删改与状态',()=>{
 const d=run(initial(),item,{op:'status',date:'2027-01-01',name:'科研日'});
 assert.equal(d.days['2027-01-01'],'科研日');assert.equal(d.tasks[0].remind,item.remind);
 const id=d.tasks[0].id,n=run(d,{op:'update',id,strong:true,start:'2027-01-02T09:30'});
 assert.equal(n.tasks[0].remind,'2027-01-02T09:25');assert.ok(n.tasks[0].strong);
 assert.equal(run(n,{op:'delete',id}).tasks.length,0);assert.equal(d.tasks.length,1)
});
test('错误指令整批拒绝',()=>{
 const d=initial();for(const bad of [{op:'delete',id:'? '},{...item,title:' '},{...item,end:item.start},{...item,icon:'toString'},{...item,remind:item.end},{...item,color:'red'},{op:'settings'}]){
 assert.throws(()=>run(d,{...item,title:'另一个任务'},bad));assert.deepEqual(d,initial())}
 assert.throws(()=>run(d,item,item));assert.throws(()=>parsePlan('not json'))
});
test('提示中不包含密钥、配置地址、音频路径或任务详情',()=>{
 const d=run(initial(),{...item,notes:'私密内容'});d.prefs.custom='私密内容.wav';d.prefs.url='私密内容';d.prefs.key='私密内容';
 assert.ok(!JSON.stringify(promptFor(d,'2026-12-31','今天有何安排',[])).includes('私密内容'))
});
