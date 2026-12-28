using System;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Media;
using System.Windows.Controls;
using System.Collections.Generic;
using System.Collections;
using Map=System.Collections.Generic.Dictionary<string,object>;

partial class Chrono {
    Window alarm;
    List<Window> copies=new List<Window>();
    string active;
    MediaPlayer player=new MediaPlayer();
    static IEnumerable<Map> Tasks(Map db){
        if(db!=null)foreach(Map t in (IEnumerable)db["tasks"])yield return t;
    }
    static string Key(Map t){return Get(t,"id")+"@"+Get(t,"remind");}
    string Due(Map t){
        string value;
        return state.alerts.TryGetValue(Key(t),out value)?value:Get(t,"remind");
    }
    void Play(Map p){
        string path=Get(p,"custom");
        switch(Get(p,"sound")){
            case "静默":player.Stop();return;
            case "晨光":path="Alarm03.wav";break;
            case "和弦":path="Windows Notify.wav";break;
            case "水滴":path="Windows Notify Messaging.wav";break;
            case "回响":path="Alarm07.wav";break;
            case "自定义":break;
            default:path="Windows Notify Calendar.wav";break;
        }
        if(!Path.IsPathRooted(path))path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"Media",path);
        if(!File.Exists(path)){System.Media.SystemSounds.Exclamation.Play();return;}
        player.Close();player.Open(new Uri(path));player.Volume=0.85;player.Play();
    }
    void CheckAlarm(){
        string now=DateTime.Now.ToString("yyyy-MM-ddTHH:mm:ss",System.Globalization.CultureInfo.InvariantCulture);
        if(Get(Prefs,"quiet")=="True"){
            int a=Int32.Parse(Get(Prefs,"quietStart")),b=Int32.Parse(Get(Prefs,"quietEnd")),h=DateTime.Now.Hour;
            if(a<b?h>=a&&h<b:h>=a||h<b){if(alarm!=null)Dismiss();return;}
        }
        var t=Tasks(state.db).Where(x=>Get(x,"done")!="True"&&Get(x,"remind")!=""&&Due(x)!="ok"&&String.CompareOrdinal(Due(x),now)<=0)
            .OrderByDescending(x=>Get(x,"strong")=="True").ThenBy(x=>Due(x)).FirstOrDefault();
        if(alarm!=null){
            if(t!=null&&active==Key(t)+"|"+json.Serialize(t)){alarm.Topmost=true;return;}
            Dismiss();
        }
        if(t!=null)ShowAlarm(t);
    }
    void Dismiss(){
        var old=alarm;alarm=null;player.Stop();
        foreach(var w in copies)w.Close();copies.Clear();if(old!=null)old.Close();
    }
    void Ack(bool later){Snooze(later?DateTime.Now.AddMinutes(5):DateTime.MinValue);}
    void Snooze(DateTime when){
        var next=new State{db=state.db,secret=state.secret,alerts=new Dictionary<string,string>(state.alerts)};
        next.alerts[active.Split('|')[0]]=when!=DateTime.MinValue?when.ToString("yyyy-MM-ddTHH:mm:ss",System.Globalization.CultureInfo.InvariantCulture):"ok";
        try{Save(next);}catch(Exception e){Error(e);return;}
        Dismiss();if(ready)Post(new{eventName="alerts",alerts=state.alerts});CheckAlarm();
    }
    static SolidColorBrush Ink(string color){return new SolidColorBrush((Color)ColorConverter.ConvertFromString(color));}
    void ShowAlarm(Map t){
        bool big=Get(t,"strong")=="True";
        active=Key(t)+"|"+json.Serialize(t);
        string choice=Get(Prefs,"screen");
        var screens=System.Windows.Forms.Screen.AllScreens;
        var selected=choice=="跟随鼠标"?System.Windows.Forms.Screen.FromPoint(System.Windows.Forms.Cursor.Position):
            screens.FirstOrDefault(x=>x.DeviceName==choice)??System.Windows.Forms.Screen.PrimaryScreen;
        foreach(var screen in choice=="所有显示器"?screens:new[]{selected})BuildAlert(t,big,ScreenRect(screen,big));
        Play(Prefs);
    }
    void BuildAlert(Map t,bool big,Rect area){
        var win=new Window{
            Title="饺子时间 · 提醒",WindowStyle=WindowStyle.None,ResizeMode=ResizeMode.NoResize,Topmost=true,
            WindowStartupLocation=WindowStartupLocation.Manual,ShowInTaskbar=false,ShowActivated=big,
            Background=big?Ink("#201E50"):Brushes.Transparent,AllowsTransparency=!big,
            FontFamily=new FontFamily("Microsoft YaHei UI"),Width=big?area.Width:398,
            Height=big?area.Height:Double.NaN,Left=big?area.Left:area.Right-412,Top=area.Top
        };
        if(alarm==null)alarm=win;else copies.Add(win);
        win.Closing+=(s,e)=>{if(alarm!=null&&!exit)e.Cancel=true;};
        if(!big){
            win.SizeToContent=SizeToContent.Height;
            win.SizeChanged+=(s,e)=>win.Top=area.Bottom-win.ActualHeight-12;
        }
        var box=new StackPanel{VerticalAlignment=VerticalAlignment.Center,Margin=new Thickness(big?48:24),MaxWidth=big?1100:356};
        var border=new Border{Child=box,CornerRadius=new CornerRadius(big?0:18),Background=big?
            (Brush)new LinearGradientBrush(Ink("#262155").Color,Ink("#5040B0").Color,65):Brushes.White,
            BorderBrush=Ink("#DFDFF3"),BorderThickness=new Thickness(big?0:1)};
        win.Content=border;
        Action<string,double,string,bool> label=(text,size,hex,bold)=>{
            if(String.IsNullOrWhiteSpace(text))return;
            var block=new TextBlock{Text=text,FontSize=size,Foreground=Ink(hex),FontWeight=bold?FontWeights.Bold:FontWeights.Normal,
                TextAlignment=big?TextAlignment.Center:TextAlignment.Left,TextWrapping=TextWrapping.Wrap,TextTrimming=TextTrimming.CharacterEllipsis,
                MaxHeight=size*(big?(SystemParameters.PrimaryScreenHeight<740?2.55:3.9):3.2),Margin=new Thickness(0,0,0,big?18:10),ToolTip=text};
            box.Children.Add(block);
        };
        label("饺子时间   /   "+(big?"醒目提醒":"任务提醒"),big?20:13,big?"#D8D5FF":"#6256DB",true);
        label(Get(t,"title"),big?Math.Max(32,Math.Min(Math.Min(72,win.Width/21),SystemParameters.PrimaryScreenHeight/14)):23,big?"#FFFFFF":"#22243A",true);
        var end=Get(t,"end");
        label(Get(t,"start").Replace('T',' ')+(end==""?"":"   –   "+(end.Substring(0,10)==Get(t,"start").Substring(0,10)?end.Substring(11):end.Replace('T',' '))),big?28:15,big?"#E3E2FF":"#59587A",false);
        var notes=Get(t,"notes");
        label(notes.Length>160?notes.Substring(0,160)+"…":notes,big?20:14,big?"#D7D6FF":"#76778D",false);
        var other=new WrapPanel{HorizontalAlignment=HorizontalAlignment.Center,MaxWidth=big?680:345};
        foreach(int mm in new[]{10,15,30,60}){
            var delay=mm;
            other.Children.Add(Btn(mm==60?"1 小时":mm+" 分",()=>Snooze(DateTime.Now.AddMinutes(delay))));
        }
        other.Children.Add(Btn("明早 9 点",()=>Snooze(DateTime.Today.AddDays(1).AddHours(9))));
        var input=new TextBox{Width=55,Text="20",VerticalContentAlignment=VerticalAlignment.Center,TextAlignment=TextAlignment.Center};
        other.Children.Add(input);
        other.Children.Add(Btn("分钟后",()=>{int m;if(Int32.TryParse(input.Text,out m)&&m>0&&m<=525600)Snooze(DateTime.Now.AddMinutes(m));else input.Text="15";}));
        other.Children.Add(Btn("每 5 分钟响铃",()=>{
            var loop=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromMinutes(5)};
            loop.Tick+=(s,e)=>{if(alarm!=null&&win.IsVisible)Play(Prefs);else loop.Stop();};win.Closed+=(s,e)=>loop.Stop();loop.Start();other.Visibility=Visibility.Collapsed;
        }));
        other.Visibility=Visibility.Collapsed;
        var more=Btn("其他推迟选项  ⌄",()=>other.Visibility=other.Visibility==Visibility.Visible?Visibility.Collapsed:Visibility.Visible);
        more.HorizontalAlignment=HorizontalAlignment.Center;box.Children.Add(more);box.Children.Add(other);
        var row=new StackPanel{Orientation=Orientation.Horizontal,HorizontalAlignment=HorizontalAlignment.Center,Margin=new Thickness(0,big?28:9,0,0)};
        foreach(bool delay in new[]{true,false}){
            var btn=new Button{Content=delay?"推迟 5 分钟":"确认",Width=big?200:162,Height=big?60:42,
                Background=Ink(delay?(big?"#5D51AD":"#EFEEFF"):(big?"#FFFFFF":"#6056E6")),
                Foreground=Ink(delay?(big?"#FFFFFF":"#5146B9"):(big?"#433590":"#FFFFFF")),
                BorderThickness=new Thickness(0),Margin=new Thickness(5,0,5,0),Cursor=System.Windows.Input.Cursors.Hand,
                FontSize=big?20:15,FontWeight=FontWeights.SemiBold};
            var style=new Style(typeof(Border));style.Setters.Add(new Setter(Border.CornerRadiusProperty,new CornerRadius(10)));btn.Resources.Add(typeof(Border),style);
            btn.Click+=(s,e)=>Ack(delay);row.Children.Add(btn);
        }
        box.Children.Add(row);
        win.Show();
        if(big&&win==alarm)win.Activate();
    }
}
