using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Net;
using System.Net.Sockets;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Microsoft.Web.WebView2.Core;

partial class Chrono {
    void Log(string s){File.AppendAllText("build/smoke.log",s+Environment.NewLine);}
    async Task<string> JS(string code){
        var r=await web.CoreWebView2.ExecuteScriptAsync("(()=>{try{"+code+"}catch(e){return 'ERROR '+e.stack}})()");
        if(r.Contains("ERROR"))throw new Exception(r);return r;
    }
    async Task WaitFor(string expr){
        for(int i=0;i<90;i++){
            if(await JS("return !!("+expr+")")=="true")return;
            await Task.Delay(100);
        }
        throw new Exception(expr+" failed: "+await JS("return document.body.innerText.slice(-450)"));
    }
    async Task Shot(string name){
        await Task.Delay(320);
        using(var f=File.Create("build/"+name+".png"))await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
        Log(name);
    }
    void Check(bool condition,string label){if(!condition)throw new Exception(label);Log(label);}
    async Task Mock(TcpListener server){
        for(int i=0;i<4;i++){
            using(var peer=await server.AcceptTcpClientAsync()){
                var stream=peer.GetStream();string h="";int count=0;
                while(!h.EndsWith("\r\n\r\n")){
                    int b=stream.ReadByte();if(b<0)throw new IOException();h+=(char)b;
                }
                foreach(var line in h.Split('\n'))if(line.StartsWith("Content-Length:",StringComparison.OrdinalIgnoreCase))count=Int32.Parse(line.Split(':')[1]);
                if(!h.Contains("Bearer local-test-key")||!h.Contains("POST /v1/chat/completions"))throw new Exception("bad headers");
                if(h.Contains("100-continue")){var cont=Encoding.ASCII.GetBytes("HTTP/1.1 100 Continue\r\n\r\n");stream.Write(cont,0,cont.Length);}
                byte[] bytes=new byte[count];int got=0;while(got<count){var read=stream.Read(bytes,got,count-got);if(read==0)throw new IOException();got+=read;}
                if(!Encoding.UTF8.GetString(bytes).Contains("test-model"))throw new Exception("bad model");
                var date=DateTime.Today.AddDays(1).ToString("yyyy-MM-dd");
                string content=i==0?"OK":i==2?"上午有一场会议，建议提前准备。":i==3?"{\"order\":[],\"reply\":\"优先安排重要事项\"}":json.Serialize(new{reply="完成",actions=new object[]{new{op="create",title="科研会",start=date+"T09:00",remind=date+"T08:55",icon="flask-conical"},new{op="status",date=date,name="白班"}}});
                byte[] response=Encoding.UTF8.GetBytes(json.Serialize(new{choices=new[]{new{message=new{content=content}}}}));
                var header=Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: "+response.Length+"\r\n\r\n");
                stream.Write(header,0,header.Length);stream.Write(response,0,response.Length);
            }
        }
    }
    void CaptureWindow(Window win,string name){
        win.UpdateLayout();var bmp=new RenderTargetBitmap((int)win.ActualWidth,(int)win.ActualHeight,96,96,PixelFormats.Pbgra32);bmp.Render(win);
        var encoder=new PngBitmapEncoder();encoder.Frames.Add(BitmapFrame.Create(bmp));
        using(var f=File.Create("build/"+name+".png"))encoder.Save(f);
    }
    async Task Smoke(){
        File.WriteAllText("build/fail.log","");File.WriteAllText("build/smoke.log","start\n");
        Check(AppDomain.CurrentDomain.SetupInformation.TargetFrameworkName==".NETFramework,Version=v4.8"
            &&ServicePointManager.SecurityProtocol==SecurityProtocolType.SystemDefault,"system TLS defaults");
        var badTls=new System.Net.Http.HttpRequestException("send",new WebException("receive",new ArgumentException("protocol","sslProtocolType")));
        Check(ConnectionError(badTls).Contains("TLS"),"TLS error details");
        await WaitFor("document.body.dataset.loaded==='yes'");Log("loaded");await WaitFor("db.tasks[0].id==='versionOne'&&db.tasks[0].priority===2&&db.version===2");Log("v1 migration");
        await JS("db=initial();db.prefs.sound='静默';render();window.hit=k=>document.querySelector('[data-a=\"'+k+'\"]').click()");
        await Shot("empty");
        Hide();await Task.Delay(150);Restore();await WaitFor("!!document.querySelector('header')");
        Log("tray restore");
        var readySound=new TaskCompletionSource<bool>();player.IsMuted=true;
        player.MediaOpened+=(a,b)=>readySound.TrySetResult(true);
        Play(new System.Collections.Generic.Dictionary<string,object>{{"sound","清铃"}});
        await Task.WhenAny(readySound.Task,Task.Delay(3500));Check(readySound.Task.IsCompleted,"ringtone loaded");player.Close();
        await JS("hit('new');$('#title').value='每周测试';hit('repeat');hit('batch');hit('saveTask')");
        await WaitFor("db.tasks.length===4&&pending.size===0");
        await JS("hit('undo');hit('status:'+day);hit('customState');$('#stateName').value='居家办公';hit('color:#3787F5');hit('saveState')");
        await WaitFor("db.days[day]==='居家办公'&&pending.size===0");
        await JS("hit('undo')");await WaitFor("!db.days[day]&&pending.size===0");Log("series and custom status");
        Width=880;Height=600;await Task.Delay(400);
        await JS("hit('new');hit('pick:start');hit('num:h:16');hit('num:min:32')");
        await WaitFor("$('#pickTime').textContent==='16 : 32'&&$('.popover').getBoundingClientRect().bottom<=innerHeight");
        await Shot("compact");await JS("hit('acceptPick');hit('close')");Width=1200;Height=805;await Task.Delay(350);
        await JS("hit('new');$('#title').value='实验数据复核';$('#notes').value='核对样本数量，整理图表';hit('icon:flask-conical');hit('color:#3787F5');hit('pick:start')");
        await Shot("picker");
        await JS("hit('num:h:09');hit('num:min:30');hit('acceptPick');hit('addEnd');hit('acceptPick');hit('saveTask')");
        await WaitFor("db.tasks.length===1&&pending.size===0");
        Check(Tasks(state.db).Count()==1,"native save");
        await JS("hit('status:'+day);hit('assign:0');for(const [title,time,color,icon] of [['项目进度会议','11:00',0,'users'],['午间休息','12:30',3,'coffee'],['去火车站','17:20',6,'train-front']]){const t=makeTask(day+'T'+time);db.tasks.push({...t,title,end:shift(t.start,60),color:colors[color],icon})}render();$('#toast').classList.remove('show')");
        await Shot("agenda");
        await JS("hit('view:week')");await Shot("week");
        await JS("hit('view:month')");await Shot("month");
        await WaitFor("$('.monthGrid').lastElementChild.getBoundingClientRect().bottom<innerHeight");
        await JS("hit('view:year')");await Shot("year");
        var server=new TcpListener(IPAddress.Loopback,0);server.Start();
        var mock=Task.Run(()=>Mock(server));
        int port=((IPEndPoint)server.LocalEndpoint).Port;
        await JS("hit('view:day');hit('settings');hit('tab:ai');$('#provider').value='自定义';$('#url').value='http://127.0.0.1:"+port+"/v1';$('#model').value='test-model';$('#key').value='local-test-key';hit('test')");
        await WaitFor("$('#testResult').className==='ok'");await Shot("settings");
        await JS("hit('saveSettings')");await WaitFor("hasKey&&pending.size===0");
        Check(!File.ReadAllText(file).Contains("local-test-key"),"key encrypted");
        await JS("hit('assistant');$('#prompt').value='明天白班，上午9点开科研会，8:55提醒我';$('#toast').classList.remove('show');hit('send')");
        await WaitFor("!speaking&&db.tasks.length===5");await Shot("assistant");
        Check(Tasks(state.db).Any(x=>Get(x,"remind").EndsWith("08:55")),"AI automatic change");
        await JS("hit('undo');hit('assistant')");await WaitFor("db.tasks.length===4&&pending.size===0");Log("undo");

        await JS("hit('space:reports');$('#toast').classList.remove('show');hit('insight')");
        await WaitFor("$('#advice').textContent.includes('提前准备')");await Shot("brief");
        await JS("hit('space:projects');hit('project');$('#projectName').value='学期研究计划';$('#goal').value='整理阶段性成果，完成一份可供讨论的初稿';hit('saveProject');hit('flexNew');$('#title').value='整理阅读笔记';$('#priority').selectedIndex=1;$('#priority').dispatchEvent(new Event('change',{bubbles:true}));hit('pick:due');hit('pickDay:'+plus(today(),6));hit('acceptPick');hit('saveTask')");
        await WaitFor("db.tasks.length===5&&db.tasks[4].priority===1&&db.tasks[4].project===db.projects[0].id&&db.tasks[4].due===plus(today(),6)&&pending.size===0");
        await JS("$('#toast').classList.remove('show')");await Shot("project");
        await JS("hit('space:inbox');hit('plan:fill')");
        await WaitFor("page==='result'&&!!db.tasks[4].start");await mock;server.Stop();Log("AI planning");await JS("hit('close')");await Shot("inbox");
        await JS("hit('space:');hit('today');hit('view:week');hit('hours');");
        await Shot("timeline");await WaitFor("Array.from(document.querySelectorAll('.block')).every(x=>x.offsetHeight===60)");Log("timeline 60 minutes");
        await JS("hit('hours');hit('view:month');window.beforeDrag=db.tasks[0].start;const c=document.querySelector('.chip[data-task=\"'+db.tasks[0].id+'\"]');const dt=new DataTransfer();c.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));const target=document.querySelector('.monthGrid [data-drop=\"'+plus(today(),1)+'\"]');target.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:dt}))");
        await WaitFor("db.tasks[0].start!==window.beforeDrag&&pending.size===0");
        await JS("hit('undo');hit('view:day');hit('settings');hit('tab:look');$('#mode').value='深色';$('#theme').value='松石';$('#widget').checked=true;hit('saveSettings')");
        await WaitFor("document.documentElement.classList.contains('dark')&&pending.size===0");
        await JS("$('#toast').classList.remove('show')");await Shot("dark");
        Check(panel!=null&&panel.IsVisible,"widget");
        CaptureWindow(panel,"widget");await JS("commit({...db,prefs:{...db.prefs,widgetMode:'迷你月历'}},'',{},false)");await WaitFor("pending.size===0");CaptureWindow(panel,"mini");Hide();bool handled=false;OnMessage(HandleValue,0x312,new IntPtr(hotId),IntPtr.Zero,ref handled);Check(handled,"shortcut dispatch");await Task.Delay(180);
        Check(capture!=null&&capture.IsVisible,"global input floating");CaptureWindow(capture,"quick");
        await JS("desktopEvent({eventName:'quick',text:'快速收件箱测试',ai:false})");
        await WaitFor("db.tasks.length===6&&pending.size===0");Check(captureStatus.Text.StartsWith("✓"),"hidden quick input");capture.Hide();Restore();
        await JS("hit('settings');$('#mode').value='浅色';$('#theme').value='紫藤';$('#widget').checked=false;hit('saveSettings');hit('exchange')");
        await WaitFor("pending.size===0");await Shot("exchange");await JS("hit('close')");
        var xfile=Path.Combine(root,"roundtrip-"+DateTime.UtcNow.Ticks+".xlsx");
        ExcelWrite(xfile,new string[][]{new[]{"任务名称","开始时间"},new[]{"组会","2027-02-10T09:00"}});
        Check(ExcelRead(xfile)[1][0]=="组会","XLSX roundtrip");
        var pdf=Path.Combine(root,"calendar-"+DateTime.UtcNow.Ticks+".pdf");
        Check(await web.CoreWebView2.PrintToPdfAsync(pdf)&&new FileInfo(pdf).Length>500,"PDF export");
        await JS("hit('new');$('#title').value='周期测试';hit('repeat');hit('batch');hit('saveTask')");
        await WaitFor("db.rules.length===1&&pending.size===0");
        await JS("edit(null,db.tasks.at(-2));$('#title').value='后续重复';hit('saveTask');hit('scope:future:0')");
        await WaitFor("db.tasks.at(-1).title==='后续重复'&&db.tasks.at(-3).title==='周期测试'&&pending.size===0");
        await JS("edit(null,db.tasks.at(-1));hit('remove');hit('scope:all:1')");
        await WaitFor("db.rules.length===0&&db.tasks.length===6&&pending.size===0");
        Log("scope and delete");
        await JS("hit('new');$('#title').value='更改周期';hit('repeat');hit('batch');hit('saveTask')");
        await WaitFor("db.tasks.length===10&&pending.size===0");
        await JS("edit(null,db.tasks.at(-2));hit('repeat');$('#period').value='每日';$('#count').value='3';hit('batch');hit('saveTask');hit('scope:future:0')");
        await WaitFor("db.tasks.length===11&&db.rules.length===2&&db.rules.at(-1).unit==='day'&&pending.size===0");
        await JS("hit('undo');hit('undo')");await WaitFor("db.tasks.length===6&&pending.size===0");Log("replace cadence");
        timer.Stop();
        var task=Tasks(state.db).First();
        foreach(bool big in new[]{false,true}){
            task["strong"]=big;task["remind"]=big?"2020-02-01T09:00":"2020-01-02T10:00";
            CheckAlarm();await Task.Delay(240);
            Check(alarm!=null&&alarm.Topmost&&alarm.IsVisible,"alert topmost "+big);
            var bmp=new RenderTargetBitmap((int)alarm.ActualWidth,(int)alarm.ActualHeight,96,96,PixelFormats.Pbgra32);bmp.Render(alarm);
            var encoder=new PngBitmapEncoder();encoder.Frames.Add(BitmapFrame.Create(bmp));
            using(var f=File.Create(big?"build/full.png":"build/small.png"))encoder.Save(f);
            Ack(!big);
            Check(alarm==null&&(big?Due(task)=="ok":DateTime.Parse(Due(task))>DateTime.Now.AddMinutes(4)),"ack "+big);
        }
        var persisted=json.Deserialize<State>(File.ReadAllText(file));
        Check(Tasks(persisted.db).Count()==6&&persisted.alerts.Count==2,"restore saved calendar");
        Check(File.ReadAllText(System.IO.Path.Combine(root,"calendar.json")).Contains("versionOne"),"original data retained");
        Log("PASS");Quit();
    }
}
