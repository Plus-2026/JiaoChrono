using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Threading;
using System.Windows.Media;
using System.Reflection;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Security.Cryptography;
using System.Net.Http;
using System.Net.Http.Headers;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Web.WebView2.Core;
using Forms=System.Windows.Forms;
using Map=System.Collections.Generic.Dictionary<string,object>;
[assembly: AssemblyTitle("饺子时间 · JiaoChrono")]
[assembly: AssemblyProduct("JiaoChrono")]
[assembly: AssemblyVersion("2.0.1.0")]
[assembly: AssemblyFileVersion("2.0.1.0")]
[assembly: AssemblyInformationalVersion("2.0.1")]
// The standalone csc build must opt into .NET 4.8 defaults, including OS TLS negotiation.
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

partial class Chrono : Window {
    static string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"JiaoChrono");
    static string file {get{return Path.Combine(root,"calendar-v2.json");}}
    static JavaScriptSerializer json=new JavaScriptSerializer{ MaxJsonLength=32*1024*1024 };
    static HttpClient client=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false}){Timeout=TimeSpan.FromSeconds(95),MaxResponseContentBufferSize=2097152};
    class State {
        public Map db {get;set;}
        public string secret {get;set;}
        public Dictionary<string,string> alerts {get;set;}
        public State(){alerts=new Dictionary<string,string>();}
    }
    State state=new State();
    WebView2 web=new WebView2();
    Forms.NotifyIcon tray;
    bool exit, ready;
    DispatcherTimer timer=new DispatcherTimer{Interval=TimeSpan.FromSeconds(1)};
    static string Get(Map obj,string key){object v;return obj!=null&&obj.TryGetValue(key,out v)?Convert.ToString(v):"";}
    Map Prefs {get{return state.db==null?null:(Map)state.db["prefs"];}}
    static string Protect(string key){
        return String.IsNullOrEmpty(key)?"":Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(key),null,DataProtectionScope.CurrentUser));
    }
    string Secret(Map p,Map m){
        if(Get(m,"key")!=""||Get(m,"clear")=="True")return Get(m,"key").Trim();
        if(Get(p,"url")!=Get(Prefs,"url")||String.IsNullOrEmpty(state.secret))return "";
        try{return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(state.secret),null,DataProtectionScope.CurrentUser));}
        catch{throw new Exception("请重新输入 API Key");}
    }
    void Save(State next){
        using(var f=new FileStream(file+".tmp",FileMode.Create,FileAccess.Write,FileShare.None)){
            var b=Encoding.UTF8.GetBytes(json.Serialize(next)); f.Write(b,0,b.Length); f.Flush(true);
        }
        if(File.Exists(file))File.Replace(file+".tmp",file,file+".bak");else File.Move(file+".tmp",file);
        state=next;
    }
    [STAThread] public static void Main(){
        string name="Local\\JiaoChrono.1";
#if TEST
        root=Path.GetFullPath("build/test-profile");
        Directory.CreateDirectory(root);
        if(File.Exists(file))File.Move(file,file+".previous-"+DateTime.UtcNow.Ticks);
        File.WriteAllText(Path.Combine(root,"calendar.json"),"{\"db\":{\"prefs\":{\"view\":\"day\",\"first\":0,\"sound\":\"静默\"},\"tasks\":[{\"id\":\"versionOne\",\"title\":\"旧版日程\",\"start\":\"2020-05-12T09:00\",\"end\":\"\",\"remind\":\"\",\"color\":\"#635BEE\",\"icon\":\"users\",\"notes\":\"\",\"done\":false,\"strong\":false}],\"days\":{},\"states\":[]}}");
        name+=".test";
#endif
        bool first;
        using(var mutex=new Mutex(true,name,out first))
        using(var ev=new EventWaitHandle(false,EventResetMode.AutoReset,name+".restore")){
            if(!first){ev.Set();return;}
            try{
                Directory.CreateDirectory(root);
                var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
                var win=new Chrono();
                var handle=ThreadPool.RegisterWaitForSingleObject(ev,(x,y)=>win.Dispatcher.BeginInvoke(new Action(win.Restore)),null,Timeout.Infinite,false);
                app.Run(win);handle.Unregister(null);
            }catch(Exception e){Error(e);}
        }
    }
    static void Error(Exception e){
#if TEST
        File.WriteAllText("build/fail.log",e.ToString()); Environment.Exit(1);
#else
        MessageBox.Show(e.Message,"饺子时间",MessageBoxButton.OK,MessageBoxImage.Error);
#endif
    }
    void Restore(){Show();if(WindowState==WindowState.Minimized)WindowState=WindowState.Normal;Activate();web.Focus();}
    public Chrono(){
        Title="饺子时间  ·  JiaoChrono"; Width=1200;Height=805;MinWidth=870;MinHeight=590;
        WindowStartupLocation=WindowStartupLocation.CenterScreen;
        Width=Math.Min(Width,SystemParameters.WorkArea.Width);Height=Math.Min(Height,SystemParameters.WorkArea.Height);
        ConfigureFrame();
        string legacy=Path.Combine(root,"calendar.json");
        if(!File.Exists(file)&&File.Exists(legacy))File.Copy(legacy,file);
        if(File.Exists(file)){
            try{state=json.Deserialize<State>(File.ReadAllText(file));if(state==null||state.db==null)throw new InvalidDataException();}
            catch{
                if(!File.Exists(file+".bak"))throw new Exception("无法读取日历，原文件已保留。\n"+file);
                state=json.Deserialize<State>(File.ReadAllText(file+".bak"));
                File.Move(file,file+".damaged-"+DateTime.Now.Ticks);
                Save(state);
                MessageBox.Show("已从上一份备份恢复日历。","饺子时间");
            }
        }
#if INSTALLED
        if(Get(Prefs,"login")=="True"&&!File.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup),"JiaoChrono-Tray.lnk"))){
            try{SetLogin(true);}catch{Prefs["login"]=false;}
        }
#endif
        tray=new Forms.NotifyIcon{Icon=System.Drawing.Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location),Text="饺子时间 · JiaoChrono",Visible=true};
        player.MediaFailed+=(s,e)=>{if(alarm!=null)System.Media.SystemSounds.Exclamation.Play();else if(ready)Post(new{eventName="mediaError"});};
        tray.DoubleClick+=(s,e)=>Restore();
        var menu=new Forms.ContextMenuStrip();
        menu.Items.Add("打开饺子时间",null,(s,e)=>Restore());
        menu.Items.Add("新建任务",null,(s,e)=>{Restore();if(ready)Post(new{eventName="create"});});
        menu.Items.Add("快速输入",null,(s,e)=>Quick());
        menu.Items.Add("桌面组件",null,(s,e)=>{if(ready)Post(new{eventName="widget"});});
        menu.Items.Add(new Forms.ToolStripSeparator());
        menu.Items.Add("退出",null,(s,e)=>Quit());tray.ContextMenuStrip=menu;
        Closing+=(s,e)=>{if(!exit){e.Cancel=true;Hide();}};
        Application.Current.SessionEnding+=(s,e)=>{exit=true;tray.Dispose();};
        Loaded+=Boot;
        timer.Tick+=(s,e)=>{CheckAlarm();TickPanel();};timer.Start();
    }
    void Quit(){exit=true;timer.Stop();ReleaseKey();tray.Dispose();player.Close();web.Dispose();Application.Current.Shutdown();}
    async void Boot(object sender,RoutedEventArgs e){
        Loaded-=Boot;
        if(Environment.GetCommandLineArgs().Contains("--tray"))Hide();
        try{
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(root,"WebView"));
            await web.EnsureCoreWebView2Async(env);
            var c=web.CoreWebView2;
            c.Settings.AreDefaultContextMenusEnabled=false;c.Settings.AreDevToolsEnabled=false;
            c.Settings.IsPasswordAutosaveEnabled=false;c.Settings.IsGeneralAutofillEnabled=false;
            c.Settings.AreBrowserAcceleratorKeysEnabled=false;c.Settings.IsZoomControlEnabled=false;
            c.Settings.AreHostObjectsAllowed=false;
            c.NewWindowRequested+=(s,a)=>a.Handled=true;
            bool loading=true;
            c.NavigationStarting+=(s,a)=>{if(!loading||(!a.Uri.StartsWith("data:text/html")&&a.Uri!="about:blank"))a.Cancel=true;loading=false;};
            c.WebMessageReceived+=Handle;
            using(var sr=new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("app.html")))c.NavigateToString(sr.ReadToEnd());
#if TEST
            await Smoke();
#endif
        }catch(Exception err){Error(err);Quit();}
    }
    void Post(object msg){if(!exit)web.CoreWebView2.PostWebMessageAsJson(json.Serialize(msg));}
    async void Handle(object s, CoreWebView2WebMessageReceivedEventArgs e){
        string id="";
        try{
            var m=json.Deserialize<Map>(e.WebMessageAsJson); id=Get(m,"id");
            object data=null;
            switch(Get(m,"cmd")){
                case "load":
                    ready=true;DesktopSync();data=new{screens=Forms.Screen.AllScreens.Select(x=>x.DeviceName).ToArray(),keyWarning=keyWarning,db=state.db,hasKey=!String.IsNullOrEmpty(state.secret),alerts=state.alerts};break;
                case "save":
                    var db=(Map)m["db"];var p=(Map)db["prefs"];
                    var keep=Get(m,"key")==""&&Get(m,"clear")!="True"&&Get(p,"url")==Get(Prefs,"url");
                    var next=new State{db=db,secret=keep?state.secret:Protect(Get(m,"key").Trim())};
                    foreach(var t in Tasks(db)){
                        var k=Key(t); if(state.alerts.ContainsKey(k))next.alerts[k]=state.alerts[k];
                    }
                    if(m.ContainsKey("silent"))foreach(string k in (System.Collections.IEnumerable)m["silent"])next.alerts[k]="ok";
                    if((Get(p,"login")=="True")!=(Get(Prefs,"login")=="True"))SetLogin(Get(p,"login")=="True");
                    Save(next); DesktopSync();data=new{keyWarning=keyWarning,hasKey=!String.IsNullOrEmpty(state.secret),alerts=state.alerts};break;
                case "ask":
                case "test":
                    bool test=Get(m,"cmd")=="test";
                    var config=test?(Map)m["prefs"]:Prefs;
                    object messages=test?(object)new[]{new{role="user",content="Reply only OK."}}:m["messages"];
                    data=await Request(config,Secret(config,m),messages);break;
                case "widgetRefresh":DesktopSync();break;
                case "quick":Quick();break;
                case "result":QuickResult(Get(m,"text"));break;
                case "fileRead":data=ReadCalendar();break;
                case "fileSave":data=await WriteCalendar(m);break;
                case "choose":
                    var picker=new Microsoft.Win32.OpenFileDialog{Filter="音频文件|*.wav;*.mp3;*.m4a;*.wma"};
                    if(picker.ShowDialog(this)==true)data=picker.FileName;break;
                case "play": if(alarm==null)Play((Map)m["prefs"]);break;
                case "stop": if(alarm==null)player.Stop();break;
                default:throw new Exception("无效请求");
            }
            Post(new{id=id,data=data});
        }catch(Exception err){
            string message=err is TaskCanceledException?"连接超时":err is HttpRequestException?ConnectionError(err):err.Message;
            Post(new{id=id,error=message});
        }
    }
    static string ConnectionError(Exception err){
        for(var cause=err;cause!=null;cause=cause.InnerException){
            var arg=cause as ArgumentException;
            if(arg!=null&&arg.ParamName=="sslProtocolType")return "TLS 协议设置不兼容，请更新软件";
            var web=cause as System.Net.WebException;
            if(web==null)continue;
            switch(web.Status){
                case System.Net.WebExceptionStatus.TrustFailure:return "服务证书验证失败";
                case System.Net.WebExceptionStatus.SecureChannelFailure:return "无法建立 TLS 安全连接";
                case System.Net.WebExceptionStatus.NameResolutionFailure:return "无法解析服务域名";
                case System.Net.WebExceptionStatus.ProxyNameResolutionFailure:return "无法解析代理服务器地址";
                case System.Net.WebExceptionStatus.ConnectFailure:return "无法连接服务器，请检查地址和代理";
                case System.Net.WebExceptionStatus.Timeout:return "连接超时";
            }
        }
        return "连接中断，请检查网络和代理";
    }
    static async Task<string> Request(Map p,string key,object messages){
        var url=Get(p,"url").Trim().TrimEnd('/');
        Uri u;
        if(!Uri.TryCreate(url,UriKind.Absolute,out u)||!(u.Scheme=="https"||u.Scheme=="http"&&u.IsLoopback)||u.UserInfo!=""||u.Query!=""||u.Fragment!="")
            throw new Exception("请使用 HTTPS 地址或本机 HTTP 地址");
        if(!u.IsLoopback&&key=="")throw new Exception("请输入 API Key");
        if(Get(p,"model").Trim()=="")throw new Exception("请填写模型名称");
        if(!url.EndsWith("/chat/completions"))url+="/chat/completions";
        using(var req=new HttpRequestMessage(HttpMethod.Post,url)){
            if(key!=""){
                if(key.Any(ch=>ch<33||ch>126))throw new Exception("API Key 格式有误");
                req.Headers.Authorization=new AuthenticationHeaderValue("Bearer",key);
            }
            req.Content=new StringContent(json.Serialize(new{model=Get(p,"model"),messages=messages,stream=false}),Encoding.UTF8,"application/json");
            using(var r=await client.SendAsync(req)){
                if(!r.IsSuccessStatusCode){
                    int n=(int)r.StatusCode;
                    throw new Exception("HTTP "+n+" · "+(n==401||n==403?"验证失败，请检查密钥及权限":n==429?"请求受限，请检查额度":n==404?"请检查服务地址与模型名称":"服务请求失败"));
                }
                var body=await r.Content.ReadAsStringAsync();
                try{
                    var response=new JavaScriptSerializer().DeserializeObject(body) as Map;
                    var first=(Map)((object[])response["choices"])[0];
                    var result=Get((Map)first["message"],"content");
                    if(String.IsNullOrWhiteSpace(result))throw new Exception();
                    return result;
                }catch{throw new Exception("模型未返回有效文本，请检查 Chat Completions 兼容性");}
            }
        }
    }
}
