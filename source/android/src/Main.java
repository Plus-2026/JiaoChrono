package com.jiaochrono.calendar;

import android.app.*;
import android.appwidget.AppWidgetManager;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import org.json.*;

public final class Main extends Activity {
    static WeakReference<Main> front=new WeakReference<>(null);
    static final String PAGE="https://app.jiaochrono.invalid/index.html";
    WebView web;FrameLayout root;
    volatile boolean ready;
    boolean dark,asked;
    String route="";
    JSONObject pending;
    android.media.MediaPlayer player;
    static void insets(Activity a,View root,boolean light){
        Window w=a.getWindow();
        w.setStatusBarColor(Color.TRANSPARENT);w.setNavigationBarColor(Color.TRANSPARENT);
        if(Build.VERSION.SDK_INT>=30) {
            w.setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v,i)->{
                android.graphics.Insets s=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime()|WindowInsets.Type.displayCutout());
                v.setPadding(s.left,s.top,s.right,s.bottom);return WindowInsets.CONSUMED;
            });
        }
        if(Build.VERSION.SDK_INT>=29)w.setNavigationBarContrastEnforced(false);
        w.getDecorView().setSystemUiVisibility(light?View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR:0);
        root.requestApplyInsets();
    }
    @Override protected void onCreate(Bundle b){
        super.onCreate(b);
        root=new FrameLayout(this);setContentView(root);root.setBackgroundColor(Color.WHITE);insets(this,root,true);
        web=new WebView(this);root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setTextZoom(100);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                try{if(r.isForMainFrame()&&PAGE.equals(r.getUrl().toString()))return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));}catch(Exception ignored){}
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView v,String url){
                if(PAGE.equals(url))v.evaluateJavascript("typeof mobileReady==='function'",x->{
                    if("false".equals(x))Toast.makeText(Main.this,"请更新 Android 系统 WebView 后重试",Toast.LENGTH_LONG).show();
                });
            }
        });
        web.addJavascriptInterface(new Bridge(),"JiaoAndroid");
        readRoute(getIntent());
        web.loadUrl(PAGE);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
    }
    void readRoute(Intent i){
        String a=i.getAction();
        if(a!=null&&a.startsWith("com.jiaochrono."))route=a.substring("com.jiaochrono.".length());
        if(i.getData()!=null&&"jc".equals(i.getData().getScheme())&&"day".equals(i.getData().getHost())){
            String d=i.getData().getLastPathSegment();
            if(d!=null&&d.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))route="day:"+d;
        }
        launchRoute();
    }
    void launchRoute(){
        if(!ready||route.isEmpty())return;
        js("mobileRoute("+JSONObject.quote(route)+")");route="";
    }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);readRoute(i);}
    @Override protected void onResume(){
        super.onResume();front=new WeakReference<>(this);
        if(ready)refresh();
    }
    @Override public void onConfigurationChanged(Configuration config){
        super.onConfigurationChanged(config);
        if(ready)refresh();
    }
    void refresh(){
        Store.worker.execute(()->{
            try{
                JSONObject s=Store.read(this);Alarms.schedule(this,s);Widget.updateAll(this,s);
                js("mobileSync("+Store.response(s,true)+","+access()+")");
            }catch(Exception ignored){}
        });
    }
    @Override protected void onPause(){if(front.get()==this)front.clear();stopSound();super.onPause();}
    @Override protected void onDestroy(){
        ready=false;
        if(web!=null){web.removeJavascriptInterface("JiaoAndroid");root.removeAllViews();web.destroy();web=null;}
        super.onDestroy();
    }
    @Override public void onBackPressed(){back();}
    void back(){if(!ready)moveTaskToBack(true);else web.evaluateJavascript("mobileBack()",x->{if(!"true".equals(x))moveTaskToBack(true);});}
    void js(String code){runOnUiThread(()->{if(web!=null&&!isFinishing())web.evaluateJavascript(code,null);});}
    void reply(JSONObject m,Object data,String error){
        try{js("jcReceive("+new JSONObject().put("id",m.optString("id")).put("data",data==null?JSONObject.NULL:data).put("error",error)+")");}catch(Exception ignored){}
    }
    JSONObject access() throws Exception {
        NotificationManager nm=getSystemService(NotificationManager.class);
        JSONArray displays=new JSONArray();
        for(Display d:getSystemService(android.hardware.display.DisplayManager.class).getDisplays(android.hardware.display.DisplayManager.DISPLAY_CATEGORY_PRESENTATION))displays.put(d.getName());
        boolean night=(getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
        return new JSONObject().put("notifications",nm.areNotificationsEnabled()).put("night",night)
            .put("screens",displays).put("floating",Floating.live!=null).put("overlay",Settings.canDrawOverlays(this))
            .put("exact",Build.VERSION.SDK_INT<31||getSystemService(AlarmManager.class).canScheduleExactAlarms())
            .put("full",Build.VERSION.SDK_INT<34||nm.canUseFullScreenIntent())
            .put("tile",Build.VERSION.SDK_INT>=33);
    }
    void permission(String kind){
        try{
            if("notify".equals(kind)){
                if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED&&!asked){
                    asked=true;requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},1);
                }else startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
            }else if("exact".equals(kind)&&Build.VERSION.SDK_INT>=31)startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));
            else if("full".equals(kind)&&Build.VERSION.SDK_INT>=34)startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,Uri.parse("package:"+getPackageName())));
            else if("floating".equals(kind)){
                if(Floating.live!=null)stopService(new Intent(this,Floating.class));
                else if(!Settings.canDrawOverlays(this))startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));
                else startForegroundService(new Intent(this,Floating.class));
                root.postDelayed(this::refresh,700);
            }else if("widget".equals(kind)){
                if(!AppWidgetManager.getInstance(this).requestPinAppWidget(new ComponentName(this,Widget.class),null,null))toast("请长按桌面空白处，从小组件中添加饺子时间");
            }else if("tile".equals(kind)&&Build.VERSION.SDK_INT>=33){
                getSystemService(StatusBarManager.class).requestAddTileService(new ComponentName(this,QuickTile.class),"快速输入",android.graphics.drawable.Icon.createWithResource(this,R.drawable.bell),getMainExecutor(),result->{if(result<=0)toast("可在快捷设置的编辑菜单中添加快速输入");});
            }else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));
        }catch(Exception e){toast("请在系统设置中手动开启");}
    }
    void toast(String t){runOnUiThread(()->Toast.makeText(this,t,Toast.LENGTH_SHORT).show());}
    @Override public void onRequestPermissionsResult(int code,String[] p,int[] r){super.onRequestPermissionsResult(code,p,r);refresh();}
    void stopSound(){if(player!=null){player.release();player=null;}}
    void play(JSONObject p) throws Exception{
        stopSound();Uri uri=Alarms.sound(this,p);
        if(uri==null)return;
        player=new android.media.MediaPlayer();player.setDataSource(this,uri);
        player.setOnPreparedListener(x->{if(x==player)x.start();});player.setOnCompletionListener(x->stopSound());
        player.setOnErrorListener((x,a,b)->{toast("无法播放此音频");stopSound();return true;});player.prepareAsync();
    }
    final class Bridge {
        @JavascriptInterface public void post(String raw){
            Store.worker.execute(()->{
                JSONObject m;
                try{m=new JSONObject(raw);}catch(Exception e){return;}
                try{
                    String cmd=m.getString("cmd");
                    switch(cmd){
                        case "load":{
                            JSONObject s=Store.read(Main.this);
                            Alarms.schedule(Main.this,s);
                            JSONObject perms=access();
                            reply(m,Store.response(s,true).put("access",perms).put("screens",perms.getJSONArray("screens")),null);return;
                        }
                        case "save":reply(m,Store.save(Main.this,m),null);return;
                        case "test":case "ask":Store.model(Main.this,m);return;
                        default:runOnUiThread(()->dispatch(cmd,m));
                    }
                }catch(Exception e){reply(m,null,e instanceof IOException?e.getMessage():"操作失败，请检查本机存储或设置");}
            });
        }
    }
    void dispatch(String cmd,JSONObject m){
        if(web==null)return;
        try{
            switch(cmd){
                case "ready":ready=true;launchRoute();refresh();break;
                case "color":
                    dark=m.optBoolean("dark");int bg=dark?0xff1d2030:Color.WHITE;
                    web.setBackgroundColor(bg);root.setBackgroundColor(bg);insets(this,root,!dark);break;
                case "permission":permission(m.optString("kind"));break;
                case "choose":case "fileRead":case "fileSave":
                    if(pending!=null)throw new IOException("已有文件正在处理");
                    Intent i=Exchange.intent(m);startActivityForResult(i,41);pending=m;return;
                case "play":play(m.getJSONObject("prefs"));break;
                case "stop":stopSound();break;
                case "result":toast(m.optString("text"));break;
                default:throw new IOException("未识别的操作");
            }
            reply(m,true,null);
        }catch(Exception e){reply(m,null,"操作未完成，请检查系统权限和文件");}
    }
    @Override protected void onActivityResult(int code,int result,Intent intent){
        super.onActivityResult(code,result,intent);
        if(code!=41||pending==null)return;
        JSONObject m=pending;pending=null;
        if(result!=RESULT_OK||intent==null||intent.getData()==null){reply(m,null,null);return;}
        Uri uri=intent.getData();
        if(!"content".equals(uri.getScheme())){reply(m,null,"无法访问此文件");return;}
        Bitmap capture=null;
        if("fileSave".equals(m.optString("cmd"))&&("png".equals(m.optString("kind"))||"pdf".equals(m.optString("kind")))){
            if(web.getWidth()==0||web.getHeight()==0){reply(m,null,"请返回日历后重新导出");return;}
            capture=Bitmap.createBitmap(web.getWidth(),web.getHeight(),Bitmap.Config.ARGB_8888);
            web.draw(new Canvas(capture));
        }
        Bitmap bmp=capture;
        Store.network.execute(()->{
            try{reply(m,Exchange.handle(this,m,uri,bmp),null);}
            catch(Exception e){reply(m,null,"文件处理失败，请检查文件格式、大小和读写权限");}
            finally{if(bmp!=null)bmp.recycle();}
        });
    }
}
