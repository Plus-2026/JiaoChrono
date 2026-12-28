const fs=require('node:fs');
const dir='build/android/',read=f=>fs.readFileSync(f,'utf8'),img=f=>'data:image/png;base64,'+fs.readFileSync(dir+'images/'+f+'.png','base64');
const lib="const brand='"+img('icon')+"',mascot='"+img('assistant')+"',emptyArt='"+img('empty')+"',glyphs="+read('assets/glyphs.json')+";";
const css=['src/style.css','src/new.css','android/web/mobile.css'].map(read).join('\n');
let scripts=['app','panels','workspace','exchange','events'].map(x=>read('src/'+x+'.js')).join('\n');
scripts=scripts.replaceAll('2.0.1','2.0.3');
function replace(a,b){if(!scripts.includes(a))throw Error('Upstream contract changed: '+a);scripts=scripts.replace(a,()=>b)}
replace('const native=window.chrome?.webview;',read('android/web/bridge.js'));
replace("init().catch(e=>flash(e.message));",read('android/web/mobile.js')+'\ninit().then(mobileReady).catch(e=>flash(e.message));');
replace('const r=await call(\'load\');',"const r=await call('load');permissions=r.access;");
replace('if(db.prefs.brief||db.prefs.autoBrief)openBrief().catch(e=>flash(e.message));else render();','render();if(db.prefs.brief||db.prefs.autoBrief)openBrief().catch(e=>flash(e.message));');
replace('window.addEventListener(\'resize\',()=>{closePop();if(view===\'month\')render()});',"window.addEventListener('resize',()=>{if(!page&&!popup&&!chatOpen)render()});");
replace('关闭窗口后驻留托盘，退出程序后停止提醒。','');
replace('提醒显示器', '醒目提醒显示器');
replace("['主屏幕','跟随鼠标','所有显示器',...screens]","['主屏幕','所有显示器',...screens]");
replace("if(e.button||!e.target.matches('.resize,.hourLane'))return;","if(e.pointerType==='touch'||e.button||!e.target.matches('.resize,.hourLane'))return;");
replace("if(e.target.id==='prompt'&&e.key==='Enter'&&!e.shiftKey)","if(e.target.id==='prompt'&&e.key==='Enter'&&e.ctrlKey)");
const html=read('src/index.html').replace('/*LIB*/',()=>lib).replace('/*STYLE*/',()=>css).replace('/*CORE*/',()=>read('src/core.js')).replace('/*APP*/',()=>scripts)
.replace("img-src data:", "img-src data:; frame-src 'none'; base-uri 'none'; form-action 'none'");
new Function(read('src/core.js')+'\n'+scripts);
fs.writeFileSync(dir+'assets/index.html',html);
// Short synthesized notification timbres. No recording or music resources.
for(const [id,freq,tau,partial] of [['clear',1050,.32,2.74],['dawn',672,.49,2.01],['water',870,.14,1.72],['chord',554,.55,1.5],['echo',783,.26,2.43]]){
 const hz=24000,len=hz*2,data=Buffer.alloc(44+2*len);
 data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);data.writeUInt32LE(hz,24);data.writeUInt32LE(hz*2,28);data.writeUInt16LE(2,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(2*len,40);
 function tone(t){if(t<0)return 0;const a=2*Math.PI*freq*(t+(id==='water'?.05*(1-Math.exp(-16*t)):0));return (.69*Math.sin(a)+.25*Math.sin(a*partial))*Math.exp(-t/tau)*Math.min(1,t*145)}
 for(let i=0;i<len;i++)data.writeInt16LE(Math.round(23200*(tone(i/hz)+(id==='echo'?.43*tone(i/hz-.28):0))),44+2*i);
 fs.writeFileSync(dir+'res/raw/'+id+'.wav',data);
}
