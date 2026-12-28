using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Controls;
using Microsoft.Win32;
[assembly: AssemblyTitle("饺子时间安装程序")]
[assembly: AssemblyProduct("JiaoChrono Setup")]
[assembly: AssemblyVersion("2.0.1.0")]
[assembly: AssemblyFileVersion("2.0.1.0")]

class Wizard : Window {
#if PROBE
    const string id="{465D13B5-7716-4032-A762-AC521CAAAE47}", previous="{37E85044-3942-426E-A4DC-DF7AAC367630}", folder="JiaoChronoTest";
#else
    const string id="{866D4DAA-7819-4556-B0FE-113CF82ABBAB}", previous="{D5E1C8E5-7E5E-4EEB-B912-79CB874AB555}", folder="JiaoChrono";
#endif
    [DllImport("msi.dll",CharSet=CharSet.Unicode)] static extern int MsiQueryProductState(string product);
    static readonly string home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs",folder);
    static readonly string exe=Path.Combine(home,"JiaoChrono.exe");
    static readonly string log=Path.Combine(Path.GetTempPath(),folder+"-setup-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+".log");
    bool installed=MsiQueryProductState(id)==5, working=false, done=false,removed=false;
    bool upgrade=MsiQueryProductState(previous)==5;
    StackPanel body=new StackPanel();
    TextBlock heading,desc,foot;
    CheckBox desktop;
    Button next,cancel;
    ProgressBar progress;
    static Brush Paint(string hex){return (Brush)new BrushConverter().ConvertFromString(hex);}
    static TextBlock Label(string s,int size,string color){
        return new TextBlock{Text=s,Foreground=Paint(color),FontSize=size,TextWrapping=TextWrapping.Wrap,VerticalAlignment=VerticalAlignment.Center};
    }
    static Button ActionButton(string s,bool primary){
        var btn=new Button{Content=s,Height=42,MinWidth=primary?144:96,Background=Paint(primary?"#6454E8":"#EFEEFC"),Foreground=Paint(primary?"#FFFFFF":"#514A95"),BorderThickness=new Thickness(0),Margin=new Thickness(10,0,0,0),FontSize=14,Cursor=System.Windows.Input.Cursors.Hand};
        var style=new Style(typeof(Border));style.Setters.Add(new Setter(Border.CornerRadiusProperty,new CornerRadius(10)));btn.Resources.Add(typeof(Border),style);return btn;
    }
    static Image Art(string key,int size){
        var b=new BitmapImage();
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream(key)){
            b.BeginInit();b.CacheOption=BitmapCacheOption.OnLoad;b.StreamSource=stream;b.DecodePixelWidth=size*2;b.EndInit();
        }
        return new Image{Source=b,Width=size,Height=size};
    }
    public Wizard(){
        Title="饺子时间 · 安装向导";Width=670;SizeToContent=SizeToContent.Height;
        WindowStartupLocation=WindowStartupLocation.CenterScreen;ResizeMode=ResizeMode.CanMinimize;
        Background=Brushes.White;FontFamily=new FontFamily("Microsoft YaHei UI");
        var grid=new Grid{Background=Brushes.White};grid.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(230)});grid.ColumnDefinitions.Add(new ColumnDefinition());
        var panel=new StackPanel{VerticalAlignment=VerticalAlignment.Center};
        panel.Children.Add(Art("assistant",177));
        var name=Label("饺子时间",24,"#383361");name.FontWeight=FontWeights.Bold;name.HorizontalAlignment=HorizontalAlignment.Center;name.Margin=new Thickness(0,18,0,5);panel.Children.Add(name);
        var v=Label("JiaoChrono   ·   2.0.1",13,"#746BB1");v.HorizontalAlignment=HorizontalAlignment.Center;panel.Children.Add(v);
        grid.Children.Add(new Border{Child=panel,Background=new LinearGradientBrush(Color.FromRgb(240,239,255),Color.FromRgb(228,231,255),75)});
        body.Margin=new Thickness(32,34,32,28);Grid.SetColumn(body,1);grid.Children.Add(body);
        var badge=new StackPanel{Orientation=Orientation.Horizontal};badge.Children.Add(Art("logo",32));
        badge.Children.Add(Label("   JiaoChrono    /    Windows x64",13,"#7779A0"));body.Children.Add(badge);
        heading=Label(installed?"管理饺子时间":upgrade?"更新饺子时间":"安装饺子时间",25,"#24253F");heading.Margin=new Thickness(0,23,0,9);heading.FontWeight=FontWeights.Bold;body.Children.Add(heading);
        desc=Label(installed?"修复程序文件或卸载。个人日历和设置将保留。":upgrade?"从 2.0.0 升级，保留日历和模型设置。":"为当前账户安装，并添加到开始菜单。",14,"#555C77");body.Children.Add(desc);
        var dest=Label(home,13,"#5B5E7C");dest.TextWrapping=TextWrapping.Wrap;dest.ToolTip=home;
        body.Children.Add(new Border{Child=dest,Padding=new Thickness(12),Margin=new Thickness(0,18,0,14),Background=Paint("#F6F7FC"),CornerRadius=new CornerRadius(9)});
        desktop=new CheckBox{Content="  创建桌面快捷方式",IsChecked=true,FontSize=14,VerticalContentAlignment=VerticalAlignment.Center,Foreground=Paint("#373652")};
        if(upgrade)desktop.IsChecked=File.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"饺子时间 "+folder+".lnk"));
        if(installed)desktop.Visibility=Visibility.Collapsed;body.Children.Add(desktop);
        progress=new ProgressBar{Height=5,IsIndeterminate=true,Foreground=Paint("#6756E8"),Visibility=Visibility.Collapsed};
        body.Children.Add(progress);
        foot=Label("安装前，请从系统托盘退出已运行的饺子时间。",12,"#7C809F");foot.Margin=new Thickness(0,14,0,22);body.Children.Add(foot);
        var buttons=new StackPanel{Orientation=Orientation.Horizontal,HorizontalAlignment=HorizontalAlignment.Right};
        next=ActionButton(installed?"修复程序":upgrade?"立即更新":"立即安装",true);cancel=ActionButton(installed?"卸载":"取消",false);
        cancel.Click+=async(s,e)=>{
            if(!installed||done){Close();return;}
            if(MessageBox.Show(this,"确定卸载饺子时间？日历、个人偏好和已保存的密钥将保留。","卸载",MessageBoxButton.YesNo,MessageBoxImage.Question)==MessageBoxResult.Yes)await Run(true);
        };
        next.Click+=async(s,e)=>{
            if(!done){await Run(false);return;}
            if(!removed)try{Process.Start(new ProcessStartInfo(exe){WorkingDirectory=home,UseShellExecute=true});}catch(Exception err){MessageBox.Show(err.Message);}
            Close();
        };
        buttons.Children.Add(cancel);buttons.Children.Add(next);body.Children.Add(buttons);
        Closing+=(s,e)=>e.Cancel=working;Content=grid;
    }
    static bool RuntimeOK(){
        foreach(var baseDir in new[]{Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)}){
            var d=Path.Combine(baseDir,"Microsoft","EdgeWebView","Application");
            if(Directory.Exists(d))foreach(var sub in Directory.GetDirectories(d))if(File.Exists(Path.Combine(sub,"msedgewebview2.exe")))return true;
        }
        return false;
    }
    static bool AppRunning(){
        Mutex m;
        if(!Mutex.TryOpenExisting(@"Local\"+folder+".1",out m))return false;
        m.Dispose();return true;
    }
    async Task<int> Run(bool uninstall){
        int code=1;
        try{
            working=true;next.IsEnabled=cancel.IsEnabled=false;desktop.IsEnabled=false;progress.Visibility=Visibility.Visible;
            if(AppRunning())throw new Exception("请右键点击托盘里的饺子时间，选择“退出”后重试。");
            if(!uninstall&&!RuntimeOK())throw new Exception("未检测到 Microsoft Edge WebView2 Runtime，请先安装微软的 WebView2 运行时。");
            if(!installed&&MsiQueryProductState(previous)!=5&&File.Exists(exe))throw new Exception("安装目录里已存在其他副本，请先将原副本移至其他目录，避免覆盖。");
            foot.Text=uninstall?"正在卸载…":installed?"正在修复…":upgrade?"正在更新…":"正在安装…";
            bool link=desktop.IsChecked==true;
            code=await Task.Run(()=>Execute(uninstall,installed,link));
            if(code!=0&&code!=3010){
                string error=code==1618?"另一项安装正在进行，请稍后重试。":code==1638?"已安装其他版本，请在系统设置中查看。":"Windows Installer 返回 "+code+"。";
                throw new Exception(error+"\n日志位置  "+log);
            }
            removed=uninstall;done=true;
            heading.Text=removed?"已卸载饺子时间":installed?"修复完成":upgrade?"更新完成":"安装完成";
            desc.Text=removed?"个人日历和设置已保留。":"可从开始菜单打开饺子时间。";
            next.Content=removed?"完成":"打开饺子时间";cancel.Content="关闭";
            desktop.Visibility=Visibility.Collapsed;
            if(removed)cancel.Visibility=Visibility.Collapsed;
            foot.Text=code==3010?"请重新启动 Windows 以完成操作。":"";
            if(code==3010){next.Content="完成";removed=true;}
        }catch(Exception e){foot.Foreground=Paint("#BE414F");foot.Text=e.Message;code=1;}
        finally{working=false;progress.Visibility=Visibility.Collapsed;next.IsEnabled=cancel.IsEnabled=desktop.IsEnabled=true;}
        return code;
    }
    static int Execute(bool uninstall,bool repair,bool link){
        string dir=Path.Combine(Path.GetTempPath(),folder+"-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        string path=Path.Combine(dir,folder+".msi");
        try{
            string arguments;
            if(uninstall)arguments="/x "+id;
            else {
                using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))
                using(var output=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None))input.CopyTo(output);
                arguments="/i \""+path+"\" "+(repair?"REINSTALL=ALL REINSTALLMODE=vamus":"ADDLOCAL=Core"+(link?",Desktop":""));
            }
            var info=new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"msiexec.exe"),arguments+" /qn /norestart /L*v \""+log+"\""){UseShellExecute=false,CreateNoWindow=true};
            using(var p=Process.Start(info)){p.WaitForExit();return p.ExitCode;}
        }finally{try{if(File.Exists(path))File.Delete(path);Directory.Delete(dir);}catch(IOException){}}
    }
#if PROBE
    void Shot(string name){
        UpdateLayout();var target=new RenderTargetBitmap((int)ContentWidth(),(int)((FrameworkElement)Content).ActualHeight,96,96,PixelFormats.Pbgra32);
        target.Render((Visual)Content);var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(target));
        using(var f=File.Create("build/"+name+".png"))png.Save(f);
    }
    double ContentWidth(){return ((FrameworkElement)Content).ActualWidth;}
#endif
    [STAThread] static int Main(string[] args){
        bool first;
        using(var guard=new Mutex(true,"Local\\"+folder+".Setup",out first)){
            if(!first)return 1;
            var app=new Application();var w=new Wizard();
#if PROBE
            if(Array.IndexOf(args,"--probe")>=0)w.Loaded+=async(s,e)=>{
                await Task.Delay(300);w.Shot(w.installed?"repair":"installer");
                int result=await w.Run(false);await Task.Delay(300);w.Shot(w.installed?"repaired":"installed");
                if(result!=0)File.WriteAllText("build/setup-error.txt",w.foot.Text);
                app.Shutdown(result);
            };
#endif
            return app.Run(w);
        }
    }
}
