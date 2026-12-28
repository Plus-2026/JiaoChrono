using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Threading;
using System.Windows.Media;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Shell;
using Forms=System.Windows.Forms;

partial class Chrono {
    Window panel,capture;
    StackPanel panelList;
    TextBlock panelClock,captureStatus;
    TextBox captureText;
    Border frame;
    Button maxButton,submit;
    string panelStamp,registered="",keyWarning="";
    bool sending;
    const int hotId=0x4943;
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr hwnd,int id,uint modifiers,uint key);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr hwnd,int id);
    IntPtr HandleValue{get{return new WindowInteropHelper(this).Handle;}}
    static Button Btn(string title,Action click,bool primary=false){
        var b=new Button{Content=title,Cursor=Cursors.Hand,Padding=new Thickness(11,6,11,6),Margin=new Thickness(2),
            FontSize=13,Foreground=Ink(primary?"#FFFFFF":"#5349B7"),Background=Ink(primary?"#6254E4":"#EFEEFF"),BorderThickness=new Thickness(0)};
        var st=new Style(typeof(Border));st.Setters.Add(new Setter(Border.CornerRadiusProperty,new CornerRadius(8)));b.Resources.Add(typeof(Border),st);
        b.Click+=(s,e)=>click();return b;
    }
    static TextBlock Txt(string title,double size,string hex){
        return new TextBlock{Text=title,FontSize=size,Foreground=Ink(hex),VerticalAlignment=VerticalAlignment.Center,TextTrimming=TextTrimming.CharacterEllipsis};
    }
    void ConfigureFrame(){
        WindowChrome.SetWindowChrome(this,new WindowChrome{CaptionHeight=32,ResizeBorderThickness=new Thickness(6),GlassFrameThickness=new Thickness(0),CornerRadius=new CornerRadius(8),UseAeroCaptionButtons=false});
        var layout=new DockPanel();var line=new DockPanel{LastChildFill=false};
        frame=new Border{Background=Ink("#F8F9FD"),Child=line,Height=34};
        DockPanel.SetDock(frame,Dock.Top);layout.Children.Add(frame);layout.Children.Add(web);Content=layout;
        Action<string,Action> add=(label,act)=>{
            var b=Btn(label,act);b.FontFamily=new FontFamily("Segoe MDL2 Assets");b.Margin=new Thickness(0);b.Width=46;
            b.Background=Brushes.Transparent;b.Foreground=Ink("#676984");b.FontSize=11;
            WindowChrome.SetIsHitTestVisibleInChrome(b,true);DockPanel.SetDock(b,Dock.Right);line.Children.Add(b);
            if(label=="\uE922")maxButton=b;
        };
        add("\uE8BB",()=>Close());add("\uE922",()=>WindowState=WindowState==WindowState.Maximized?WindowState.Normal:WindowState.Maximized);add("\uE921",()=>WindowState=WindowState.Minimized);
        StateChanged+=(s,e)=>{maxButton.Content=WindowState==WindowState.Maximized?"\uE923":"\uE922";layout.Margin=new Thickness(WindowState==WindowState.Maximized?7:0);};
        var caption=Txt("   JiaoChrono   /   2.0",12,"#868BA4");caption.Margin=new Thickness(10,0,0,0);line.Children.Add(caption);
        SourceInitialized+=(s,e)=>HwndSource.FromHwnd(HandleValue).AddHook(OnMessage);
    }
    IntPtr OnMessage(IntPtr h,int msg,IntPtr w,IntPtr l,ref bool handled){
        if(msg==0x0312&&w.ToInt32()==hotId){handled=true;Quick();}
        if(msg==0x007e){Dispatcher.BeginInvoke(new Action(()=>{if(alarm!=null)Dismiss();if(panel!=null){panel.Left=SystemParameters.WorkArea.Right-panel.Width-20;panel.Top=60;}}));}
        return IntPtr.Zero;
    }
    void ReleaseKey(){if(registered!="")UnregisterHotKey(HandleValue,hotId);registered="";}
    void SetLogin(bool enable){
#if INSTALLED
        string path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup),"JiaoChrono-Tray.lnk");
        if(enable){
            dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell",true));
            dynamic shortcut=shell.CreateShortcut(path);
            shortcut.TargetPath=Assembly.GetExecutingAssembly().Location;
            shortcut.WorkingDirectory=AppDomain.CurrentDomain.BaseDirectory;
            shortcut.Arguments="--tray";
            shortcut.Description="饺子时间";
            shortcut.Save();
        }else if(File.Exists(path))File.Delete(path);
        using(var key=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run",true)){
            if(key!=null&&Convert.ToString(key.GetValue("JiaoChrono")).EndsWith("\\JiaoChrono.exe\" --tray",StringComparison.OrdinalIgnoreCase))
                key.DeleteValue("JiaoChrono",false);
        }
#elif !TEST
        using(var registry=Microsoft.Win32.Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")){
            if(enable)registry.SetValue("JiaoChrono","\""+Assembly.GetExecutingAssembly().Location+"\" --tray");
            else registry.DeleteValue("JiaoChrono",false);
        }
#endif
    }
    bool Dark{
        get{
            var mode=Get(Prefs,"mode");
            return mode=="深色"||mode=="跟随系统"&&Convert.ToString(Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize","AppsUseLightTheme",1))=="0";
        }
    }
    void DesktopSync(){
        string key=Get(Prefs,"hotkey");if(key=="")key="Ctrl + Alt + J";
        if(registered!=key){
            ReleaseKey();keyWarning="";
            if(key!="关闭"){
                uint modifiers=(uint)(key.Contains("Alt")?3:6);
                if(RegisterHotKey(HandleValue,hotId,modifiers|0x4000,(uint)key.Last()))registered=key;
                else keyWarning="全局快捷键被占用，请在桌面设置中更换";
            }
        }
        frame.Background=Ink(Dark?"#1D2030":"#F8F9FD");
        foreach(var button in ((DockPanel)frame.Child).Children.OfType<Button>())button.Foreground=Ink(Dark?"#DBDCFF":"#545871");
        if(Get(Prefs,"widget")!="True"){if(panel!=null)panel.Close();return;}
        if(panel==null)CreatePanel();
        panel.Topmost=Get(Prefs,"pin")!="False";double op;
        if(double.TryParse(Get(Prefs,"opacity"),out op))panel.Opacity=Math.Max(.4,Math.Min(1,op/100));
        panelStamp=null;TickPanel();
    }
    static Window Floating(string title,double width,double height){
        return new Window{Title=title,Width=width,Height=height,WindowStyle=WindowStyle.None,WindowStartupLocation=WindowStartupLocation.Manual,
            ShowInTaskbar=false,Topmost=true,AllowsTransparency=true,Background=Brushes.Transparent,ResizeMode=ResizeMode.NoResize,FontFamily=new FontFamily("Microsoft YaHei UI")};
    }
    static Rect ScreenRect(Forms.Screen screen,bool full){
        var r=full?screen.Bounds:screen.WorkingArea;
        var dpi=VisualTreeHelper.GetDpi(Application.Current.MainWindow);
        return new Rect(r.X/dpi.DpiScaleX,r.Y/dpi.DpiScaleY,r.Width/dpi.DpiScaleX,r.Height/dpi.DpiScaleY);
    }
    void CreatePanel(){
        panel=Floating("饺子时间 · 桌面组件",330,360);panel.ShowActivated=false;
        panel.MinWidth=272;panel.MinHeight=198;panel.MaxWidth=600;panel.MaxHeight=820;
        var rect=SystemParameters.WorkArea;
        panel.Left=rect.Right-panel.Width-22;panel.Top=rect.Top+58;
        try{
            var pos=File.ReadAllLines(Path.Combine(root,"panel.txt")).Select(x=>double.Parse(x,System.Globalization.CultureInfo.InvariantCulture)).ToArray();
            if(pos.Length==4&&Forms.Screen.AllScreens.Any(x=>ScreenRect(x,false).Contains(pos[0]+50,pos[1]+30))){
                panel.Left=pos[0];panel.Top=pos[1];panel.Width=Math.Max(272,Math.Min(600,pos[2]));panel.Height=Math.Max(198,Math.Min(820,pos[3]));
            }
        }catch{}
        panel.LocationChanged+=(s,e)=>PersistPanel();panel.SizeChanged+=(s,e)=>PersistPanel();
        var shell=new DockPanel();
        var head=new DockPanel{Margin=new Thickness(0,0,0,10)};
        var close=Btn("×",()=>Post(new{eventName="widget"}));var add=Btn("＋",Quick);
        var open=Btn("日历",Restore);foreach(var b in new[]{close,add,open}){DockPanel.SetDock(b,Dock.Right);head.Children.Add(b);}
        panelClock=Txt("",18,"#6657DF");panelClock.FontWeight=FontWeights.Bold;head.Children.Add(panelClock);
        DockPanel.SetDock(head,Dock.Top);shell.Children.Add(head);
        var grip=new System.Windows.Controls.Primitives.Thumb{Height=12,Width=14,HorizontalAlignment=HorizontalAlignment.Right,Cursor=Cursors.SizeNWSE,Opacity=.35};
        grip.DragDelta+=(s,e)=>{panel.Width=Math.Max(272,Math.Min(600,panel.ActualWidth+e.HorizontalChange));panel.Height=Math.Max(198,Math.Min(820,panel.ActualHeight+e.VerticalChange));};
        DockPanel.SetDock(grip,Dock.Bottom);shell.Children.Add(grip);
        panelList=new StackPanel();shell.Children.Add(new ScrollViewer{Content=panelList,VerticalScrollBarVisibility=ScrollBarVisibility.Auto});
        var border=new Border{Child=shell,Padding=new Thickness(16,14,12,8),CornerRadius=new CornerRadius(20),BorderBrush=Ink("#D5D4F7"),BorderThickness=new Thickness(1)};
        border.MouseLeftButtonDown+=(s,e)=>{if(e.LeftButton==MouseButtonState.Pressed){panel.DragMove();
            var r=ScreenRect(Forms.Screen.FromHandle(new WindowInteropHelper(panel).Handle),false);
            if(Math.Abs(panel.Left-r.Left)<22)panel.Left=r.Left;
            if(Math.Abs(panel.Left+panel.Width-r.Right)<22)panel.Left=r.Right-panel.Width;
            if(Math.Abs(panel.Top-r.Top)<22)panel.Top=r.Top;
            if(Math.Abs(panel.Top+panel.Height-r.Bottom)<22)panel.Top=r.Bottom-panel.Height;
        }};
        panel.Content=border;panel.Closed+=(s,e)=>panel=null;panel.Show();
    }
    DispatcherTimer savePanel;
    void PersistPanel(){
        if(savePanel!=null)savePanel.Stop();
        savePanel=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(400)};
        savePanel.Tick+=(s,e)=>{
            savePanel.Stop();if(panel==null)return;
            try{File.WriteAllLines(Path.Combine(root,"panel.txt"),new[]{panel.Left,panel.Top,panel.ActualWidth,panel.ActualHeight}.Select(x=>x.ToString(System.Globalization.CultureInfo.InvariantCulture)));}catch{}
        };
        savePanel.Start();
    }
    void MiniMonth(bool dark){
        var now=DateTime.Today;var first=new DateTime(now.Year,now.Month,1);
        int startDay=Convert.ToInt32(Get(Prefs,"first"));int blanks=((int)first.DayOfWeek-startDay+7)%7;
        var grid=new System.Windows.Controls.Primitives.UniformGrid{Columns=7};
        string ink=dark?"#E3E3FF":"#454866";
        for(int i=0;i<7;i++){
            var text=Txt("日一二三四五六"[(i+startDay)%7].ToString(),12,"#9193A6");text.HorizontalAlignment=HorizontalAlignment.Center;grid.Children.Add(text);
        }
        for(int i=0;i<blanks;i++)grid.Children.Add(new Border());
        for(int i=1;i<=DateTime.DaysInMonth(now.Year,now.Month);i++){
            string date=first.AddDays(i-1).ToString("yyyy-MM-dd");
            var button=Btn(i.ToString(),()=>{Restore();Post(new{eventName="jump",date=date});},i==now.Day);
            if(i!=now.Day){
                button.Foreground=Ink(ink);
                button.Background=Tasks(state.db).Any(t=>Get(t,"start").StartsWith(date))?Ink(dark?"#433F76":"#E5E2FF"):Brushes.Transparent;
            }
            button.Padding=new Thickness(1,3,1,3);grid.Children.Add(button);
        }
        panelList.Children.Add(grid);
    }
    void TickPanel(){
        if(panel==null)return;
        string now=DateTime.Now.ToString("yyyy-MM-ddTHH:mm");
        if(panelStamp==now)return;panelStamp=now;
        bool dark=Dark;
        ((Border)panel.Content).Background=Ink(dark?"#222539":"#FBFBFF");panelClock.Text=now.Substring(11);panelClock.Foreground=Ink(dark?"#B8B1FF":"#6055E1");
        panelList.Children.Clear();string d=now.Substring(0,10);
        var list=Tasks(state.db).Where(x=>Get(x,"start").StartsWith(d)||(Get(x,"start")!=""&&String.CompareOrdinal(Get(x,"start"),d)<0&&String.CompareOrdinal(Get(x,"end"),d+"T00:00")>0)).OrderBy(x=>Get(x,"start")).ToList();
        string status=Get((System.Collections.Generic.Dictionary<string,object>)state.db["days"],d);
        var title=Txt(d.Substring(5)+"   "+status+"    已完成 "+list.Count(x=>Get(x,"done")=="True")+" / "+list.Count,13,dark?"#CBCBE5":"#696B87");
        title.Margin=new Thickness(3,0,0,10);panelList.Children.Add(title);
        if(Get(Prefs,"widgetMode")=="迷你月历"){MiniMonth(dark);return;}
        bool single=Get(Prefs,"widgetMode")=="下一项";
        var items=single?list.Where(t=>Get(t,"done")!="True"&&String.CompareOrdinal(Get(t,"end")==""?Get(t,"start"):Get(t,"end"),now)>=0).Take(1):list.AsEnumerable();
        foreach(var t in items){
            var id=Get(t,"id");bool done=Get(t,"done")=="True";
            var row=new DockPanel{Margin=new Thickness(0,4,0,4)};
            var check=Btn(done?"✓":"○",()=>Post(new{eventName="toggle",task=id}));
            check.Foreground=Ink(Get(t,"color"));row.Children.Add(check);
            var body=Btn(Get(t,"start").Substring(11)+"   "+Get(t,"title"),()=>{Restore();Post(new{eventName="locate",task=id});});
            body.ToolTip=Get(t,"title");body.HorizontalContentAlignment=HorizontalAlignment.Left;
            body.Foreground=Ink(dark?"#F0F1FF":"#36374D");body.Background=Brushes.Transparent;body.Opacity=done?.55:1;
            row.Children.Add(body);panelList.Children.Add(row);
            if(single){
                int mins=(int)Math.Ceiling((DateTime.Parse(Get(t,"start"))-DateTime.Now).TotalMinutes);
                var remaining=Txt(mins>0?mins+" 分钟后":"进行中",22,dark?"#BCB7FF":"#6254DA");
                remaining.Margin=new Thickness(6,12,0,0);panelList.Children.Add(remaining);
            }
        }
        if(!items.Any())panelList.Children.Add(Txt("暂无待办安排",14,"#9595AE"));
    }
    void Quick(){
        if(!ready)return;
        if(capture!=null&&!sending&&!capture.IsVisible&&captureText.Text==""){capture.Close();}if(capture!=null){capture.Show();capture.Activate();captureText.Focus();return;}
        capture=Floating("饺子时间 · 快速输入",586,128);
        var area=ScreenRect(Forms.Screen.FromPoint(Forms.Cursor.Position),false);
        capture.Left=area.Left+(area.Width-586)/2;capture.Top=area.Top+area.Height*.32;
        var stack=new StackPanel();var row=new DockPanel();
        var ai=new CheckBox{Content="AI 助手",IsChecked=Get(Prefs,"model")!="",IsEnabled=Get(Prefs,"model")!="",VerticalAlignment=VerticalAlignment.Center,Foreground=Ink(Dark?"#C5BFFF":"#6156DC"),Margin=new Thickness(6)};
        Action send=()=>{
            var text=captureText.Text.Trim();if(text==""||sending)return;
            sending=true;captureStatus.Text="正在处理…";submit.IsEnabled=false;
            Post(new{eventName="quick",text=text,ai=ai.IsChecked==true});
        };
        submit=Btn("发送",send,true);var close=Btn("×",()=>capture.Hide());
        foreach(Control b in new Control[]{close,submit,ai}){DockPanel.SetDock(b,Dock.Right);row.Children.Add(b);}
        captureText=new TextBox{MaxLength=1000,BorderThickness=new Thickness(0),FontSize=17,VerticalContentAlignment=VerticalAlignment.Center,
            Background=Brushes.Transparent,Foreground=Ink(Dark?"#F0F1FF":"#35354C"),Padding=new Thickness(4)};
        row.Children.Add(captureText);stack.Children.Add(row);
        captureStatus=Txt("饺子时间    ·    Enter 发送，关闭 AI 存入弹性收件箱",12,"#8785A0");captureStatus.Margin=new Thickness(5,11,4,0);stack.Children.Add(captureStatus);
        capture.Content=new Border{Child=stack,Padding=new Thickness(18,25,14,10),Background=Ink(Dark?"#222539":"#FFFFFF"),CornerRadius=new CornerRadius(20),BorderBrush=Ink("#ABA5F7"),BorderThickness=new Thickness(2)};
        capture.KeyDown+=(s,e)=>{if(e.Key==System.Windows.Input.Key.Enter){e.Handled=true;send();}if(e.Key==System.Windows.Input.Key.Escape)capture.Hide();};
        capture.Closed+=(s,e)=>capture=null;capture.Show();capture.Activate();captureText.Focus();
    }
    void QuickResult(string text){
        sending=false;if(capture==null)return;
        submit.IsEnabled=true;captureStatus.Text=text;captureStatus.ToolTip=text;
        if(text.StartsWith("✓")){captureText.Clear();var old=capture;var timer=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromSeconds(1.8)};
            timer.Tick+=(s,e)=>{timer.Stop();if(capture==old&&!sending&&captureText.Text=="")capture.Hide();};timer.Start();}
    }
}

