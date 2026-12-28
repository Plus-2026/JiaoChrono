const cp=require('child_process'),fs=require('fs'),{pathToFileURL}=require('url'),path=require('path');
const browser=process.env.CHROME_PATH||path.join(process.env.ProgramFiles||'','Google/Chrome/Application/chrome.exe');
const child=cp.spawn(browser,['--headless=new','--remote-debugging-pipe','--no-first-run','--disable-background-networking','--disable-sync','--user-data-dir='+path.resolve('build/mobile-status/profile'),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
let data='',n=0;
const callbacks=new Map();
child.stdio[4].setEncoding('utf8');
child.stdio[4].on('data',part=>{
 data+=part;
 while(data.includes('\0')){
  let idx=data.indexOf('\0'),r=JSON.parse(data.slice(0,idx));data=data.slice(idx+1);if(r.id)callbacks.get(r.id)?.(r.result||r.error);
  if(r.method==='Runtime.exceptionThrown')console.log(r.params.exceptionDetails.exception?.description?.slice(0,300))
 }
});
const send=(method,params={},sessionId)=>new Promise(resolve=>{callbacks.set(++n,resolve);child.stdio[3].write(JSON.stringify({method,params,id:n,sessionId})+'\0')});

const dir='build/mobile-status';
fs.mkdirSync(dir,{recursive:true});
function mock(){
 const reply=(m,deliver)=>queueMicrotask(()=>deliver({id:m.id,data:m.cmd==='load'?{access:{notifications:true,exact:true,full:true},alerts:{}}:true}));
 window.JiaoAndroid={post:raw=>reply(JSON.parse(raw),jcReceive)};
}
function inspect(viewName,example){
 const long='科研项目集中研讨交流活动';
 db=initial();db.prefs.first=0;
 db.states.push({name:long,icon:'tag',color:'#E260B0'});
 db.days={'2026-12-29':'旅行','2027-01-02':'夜班'};
 if(example)db.tasks.push({...makeTask('2026-12-27T09:00'),title:'项目例会',icon:'briefcase-business',color:'#FFB329'});
 else Object.assign(db.days,{'2026-12-30':long,'2026-12-31':'白班','2027-01-01':'休息'});
 select(viewName==='week'?'2026-12-27':'2026-12-30',viewName);
 const grid=viewName==='month'&&innerWidth>760;
 const buttons=[...document.querySelectorAll(grid?'.monthGrid .badge':'.body .status:not(.blank)')];
 const bad=[],widths={};
 for(const btn of buttons){
  const label=btn.querySelector('.tint'),svg=label.querySelector('svg'),box=label.getBoundingClientRect();
  const range=document.createRange();range.selectNodeContents(label.lastChild);
  const rects=[...range.getClientRects()];
  if(!grid)rects.push(svg.getBoundingClientRect());
  const cell=grid&&btn.closest('section').getBoundingClientRect();
  widths[label.textContent]=Math.round(box.width);
  const clipped=rects.some(r=>r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1||!r.width);
  const row=btn.closest('.weeklist .row');
  const overlap=row&&(box.right>row.querySelector('.ib').getBoundingClientRect().left||box.left<row.querySelector('.weekday').getBoundingClientRect().right);
  if(clipped||overlap||box.left<0||box.right>innerWidth+1||label.scrollWidth>label.clientWidth+1||
     (cell&&(box.bottom>cell.bottom+1||box.right>cell.right+1||box.left<cell.left-1)))bad.push(label.textContent);
 }
 if(buttons.length!==((viewName==='week'||grid)?(example?2:5):1))bad.push('count='+buttons.length);
 return {bad,widths};
}
(async()=>{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
 const run=(method,params)=>send(method,params,sessionId);
 const evaluate=async expression=>{
  const r=await run('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);
  return r.result.value;
 };
 const resize=width=>run('Emulation.setDeviceMetricsOverride',{mobile:true,width,height:width>=760?390:844,deviceScaleFactor:1});
 let total=0,fail=0;
 {
  const label='android';
  const html=fs.readFileSync('build/android/assets/index.html','utf8');
  const file=path.resolve(dir,label+'.html');
  fs.writeFileSync(file,html.replace('<script>',()=>'<script>('+mock+')()</script><script>'));
  await resize(390);await run('Page.navigate',{url:pathToFileURL(file).href});
  await new Promise(r=>setTimeout(r,350));
  if(!await evaluate("document.body.dataset.loaded==='yes'"))throw Error(label+' startup');
  const result=await evaluate('('+inspect+')("week",true)');
  console.log(label,JSON.stringify(result));
  if(result.bad.length)fail++;
  await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
  const shot=await run('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(dir+'/'+label+'.png',Buffer.from(shot.data,'base64'));
  if(!await evaluate("document.querySelector('[data-a=\"status:2026-12-29\"]').click();const opened=page==='status'&&statusDay==='2026-12-29';closeModal();opened"))throw Error('status action');
  for(const width of [320,360,390,420,600,760,768,844,1024]){
   await resize(width);
   for(const view of ['week','day','month']){
    const r=await evaluate('('+inspect+')("'+view+'",false)');
    total++;if(r.bad.length){fail++;console.log(label,width,view,JSON.stringify(r))}
   }
  }
 }
 console.log({total,fail});process.exitCode=fail?1:0;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{send('Browser.close');child.unref()});
setTimeout(()=>{child.kill();process.exit(2)},30000).unref()
