package com.jiaochrono.calendar;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;

public final class Floating extends Service {
    static volatile Floating live;
    WindowManager wm;
    WindowManager.LayoutParams lp;
    LinearLayout panel;
    FrameLayout content;
    Handler handler=new Handler(Looper.getMainLooper());
    volatile int height;
    boolean mini;
    int oldW,oldH;
    int dp(int n){return Alert.dp(this,n);}
    int contentHeight(){return height;}
    int width(){return getResources().getDisplayMetrics().widthPixels;}
    int screenH(){return getResources().getDisplayMetrics().heightPixels;}
    @Override public IBinder onBind(Intent i){return null;}
    @Override public int onStartCommand(Intent i,int flags,int id){
        if(!Settings.canDrawOverlays(this)||i==null||"stop".equals(i.getAction())){stopSelf();return START_NOT_STICKY;}
        if(live!=null)return START_NOT_STICKY;
        NotificationManager nm=getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("panel","悬浮日历",NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,Floating.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
        startForeground(208,new Notification.Builder(this,"panel").setSmallIcon(R.drawable.bell).setContentTitle("饺子时间 · 悬浮日历")
          .setContentIntent(PendingIntent.getActivity(this,1,new Intent(this,Main.class),PendingIntent.FLAG_IMMUTABLE))
          .addAction(new Notification.Action.Builder(null,"关闭悬浮窗",stop).build()).setOngoing(true).build());
        try{createPanel();live=this;handler.post(update);}catch(Exception e){stopSelf();}
        return START_NOT_STICKY;
    }
    void createPanel(){
        wm=getSystemService(WindowManager.class);
        SharedPreferences p=getSharedPreferences("panel",0);
        lp=new WindowManager.LayoutParams(p.getInt("w",dp(270)),p.getInt("h",dp(235)),WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
        lp.gravity=Gravity.TOP|Gravity.LEFT;lp.x=p.getInt("x",dp(7));lp.y=p.getInt("y",dp(85));
        panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg=new GradientDrawable();bg.setColor(0xff6554e8);bg.setCornerRadius(dp(18));panel.setBackground(bg);panel.setClipToOutline(true);panel.setElevation(dp(6));
        LinearLayout bar=new LinearLayout(this);panel.addView(bar,-1,dp(35));
        TextView move=button("  ⠿   饺子时间");move.setGravity(Gravity.CENTER_VERTICAL);
        move.setOnTouchListener(new Drag(false));bar.addView(move,new LinearLayout.LayoutParams(0,-1,1));
        TextView fold=button("−"),quit=button("×");
        bar.addView(fold,dp(43),-1);bar.addView(quit,dp(43),-1);
        quit.setOnClickListener(v->stopSelf());
        fold.setOnClickListener(v->{
            if(!mini){oldW=lp.width;oldH=lp.height;lp.width=dp(187);lp.height=dp(35);}
            else{lp.width=oldW;lp.height=oldH;}
            mini=!mini;fold.setText(mini?"＋":"−");clamp();wm.updateViewLayout(panel,lp);
        });
        content=new FrameLayout(this);panel.addView(content,new LinearLayout.LayoutParams(-1,0,1));
        TextView resize=button("◢");resize.setTextColor(0xff9488f0);resize.setOnTouchListener(new Drag(true));
        content.addView(resize,new FrameLayout.LayoutParams(dp(32),dp(30),Gravity.BOTTOM|Gravity.RIGHT));
        clamp();wm.addView(panel,lp);
    }
    TextView button(String s){TextView b=new TextView(this);b.setTextColor(Color.WHITE);b.setText(s);b.setGravity(Gravity.CENTER);b.setTextSize(15);return b;}
    void clamp(){
        lp.width=Math.min(width(),Math.max(dp(mini?180:220),lp.width));lp.height=Math.min(screenH()-dp(70),Math.max(dp(mini?35:146),lp.height));
        lp.x=Math.max(0,Math.min(width()-lp.width,lp.x));lp.y=Math.max(0,Math.min(screenH()-dp(64)-lp.height,lp.y));
        if(!mini)height=(int)(lp.height/getResources().getDisplayMetrics().density)-35;
    }
    final class Drag implements View.OnTouchListener {
        final boolean resize;int x,y,w,h;float a,b;
        Drag(boolean resize){this.resize=resize;}
        public boolean onTouch(View v,MotionEvent e){
            if(e.getAction()==0){a=e.getRawX();b=e.getRawY();x=lp.x;y=lp.y;w=lp.width;h=lp.height;return true;}
            int dx=(int)(e.getRawX()-a),dy=(int)(e.getRawY()-b);
            if(resize){lp.width=w+dx;lp.height=h+dy;}else{lp.x=x+dx;lp.y=y+dy;}
            clamp();
            if(e.getAction()==MotionEvent.ACTION_UP){
                if(lp.x<dp(28))lp.x=0;if(width()-lp.width-lp.x<dp(28))lp.x=width()-lp.width;
                if(!mini)getSharedPreferences("panel",0).edit().putInt("w",lp.width).putInt("h",lp.height).putInt("x",lp.x).putInt("y",lp.y).apply();
                if(resize)refresh();
            }
            wm.updateViewLayout(panel,lp);return true;
        }
    }
    @Override public void onConfigurationChanged(android.content.res.Configuration newConfig){
        super.onConfigurationChanged(newConfig);if(live==this){clamp();wm.updateViewLayout(panel,lp);refresh();}
    }
    final Runnable update=new Runnable(){public void run(){
        if(!Settings.canDrawOverlays(Floating.this)){stopSelf();return;}
        refresh();handler.postDelayed(this,60000);
    }};
    void refresh(){Store.worker.execute(()->{try{Widget.updateAll(this,Store.read(this));}catch(Exception ignored){}});}
    void render(RemoteViews rv,boolean dark,int alpha){
        handler.post(()->{
            if(live!=this)return;
            try{
                View v=rv.apply(this,content);
                if(content.getChildCount()>1)content.removeViewAt(0);
                v.setBackgroundColor(dark?0xff201f31:0xfffaf9ff);panel.setAlpha(alpha/100f);
                content.addView(v,0,new FrameLayout.LayoutParams(-1,-1));
            }catch(Exception e){stopSelf();}
        });
    }
    @Override public void onDestroy(){
        handler.removeCallbacksAndMessages(null);if(live==this)live=null;
        if(panel!=null&&panel.isAttachedToWindow())wm.removeView(panel);
        stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();
    }
}
