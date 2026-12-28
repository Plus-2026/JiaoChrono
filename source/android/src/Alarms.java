package com.jiaochrono.calendar;

import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.json.*;

public final class Alarms extends BroadcastReceiver {
    static final int FLAGS=PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;
    static final String TICK="jc.tick";
    static String key(JSONObject t){return t.optString("id")+"@"+t.optString("remind");}
    static Intent intent(Context c,Class<?> type,String act,String key){
        return new Intent(c,type).setAction(act).setData(new Uri.Builder().scheme("jc").authority("alert").appendPath(key).build());
    }
    static PendingIntent action(Context c,String key,int delay){
        return PendingIntent.getBroadcast(c,delay,intent(c,Alarms.class,"decision",key).putExtra("delay",delay),FLAGS);
    }
    static Uri sound(Context c,JSONObject p){
        int raw;
        switch(p.optString("sound")){
            case "静默":return null;
            case "自定义":
                String s=p.optString("custom");
                if(s.startsWith("content://"))return Uri.parse(s);
                return SettingsFallback();
            case "晨光":raw=R.raw.dawn;break;
            case "和弦":raw=R.raw.chord;break;
            case "水滴":raw=R.raw.water;break;
            case "回响":raw=R.raw.echo;break;
            default:raw=R.raw.clear;
        }
        return Uri.parse("android.resource://"+c.getPackageName()+"/raw/"+c.getResources().getResourceEntryName(raw));
    }
    static Uri SettingsFallback(){return RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);}
    static boolean display(Context c,JSONObject t,JSONObject p){
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if(!nm.areNotificationsEnabled())return false;
        String k=key(t),title=t.optString("title"),start=t.optString("start").replace('T',' ');
        boolean strong=t.optBoolean("strong");Uri sound=sound(c,p);
        String channel="jc2."+p.optString("sound")+"."+String.valueOf(sound).hashCode()+(strong?".alarm":"");
        NotificationChannel ch=new NotificationChannel(channel,(strong?"醒目提醒 · ":"日程提醒 · ")+p.optString("sound"),NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(sound!=null);
        ch.setSound(sound,new AudioAttributes.Builder().setUsage(strong?AudioAttributes.USAGE_ALARM:AudioAttributes.USAGE_NOTIFICATION_EVENT).build());
        try{nm.createNotificationChannel(ch);}catch(Exception e){ch.setSound(SettingsFallback(),null);nm.createNotificationChannel(ch);}
        Intent details=intent(c,Alert.class,"show",k).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi=PendingIntent.getActivity(c,0,details,FLAGS);
        Notification.Builder b=new Notification.Builder(c,channel)
            .setSmallIcon(R.drawable.bell).setColor(0xff6554e8).setContentTitle(title).setContentText(start)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setCategory(strong?Notification.CATEGORY_ALARM:Notification.CATEGORY_REMINDER)
            .setStyle(new Notification.BigTextStyle().bigText(start+"\n"+t.optString("notes")))
            .setContentIntent(pi).setDeleteIntent(action(c,k,0)).setOngoing(strong)
            .addAction(new Notification.Action.Builder(null,"推迟 5 分钟",action(c,k,5)).build())
            .addAction(new Notification.Action.Builder(null,"确认",action(c,k,0)).build());
        if(strong&&(Build.VERSION.SDK_INT<34||nm.canUseFullScreenIntent()))b.setFullScreenIntent(pi,true);
        nm.notify(k,1,b.build());
        Main a=Main.front.get();
        if(strong&&a!=null)a.runOnUiThread(()->{if(Main.front.get()==a)a.startActivity(details);});
        return true;
    }
    static void schedule(Context c,JSONObject s){
        try{scan(c,s);}catch(Exception e){android.util.Log.e("JiaoChrono","Reminder scheduling: "+e.getClass().getSimpleName());}
    }
    static long millis(LocalDateTime d){return d.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();}
    static void scan(Context c,JSONObject s) throws Exception {
        JSONObject p=Store.prefs(s),alerts=Store.section(s,"alerts"),active=Store.section(s,"active"),repeat=Store.section(s,"repeat");
        JSONArray tasks=Store.tasks(s);NotificationManager nm=c.getSystemService(NotificationManager.class);
        AlarmManager am=c.getSystemService(AlarmManager.class);
        LocalDateTime now=LocalDateTime.now(),quietEnd=null;
        int start=p.optInt("quietStart",22),end=p.optInt("quietEnd",7),hour=now.getHour();
        if(p.optBoolean("quiet")&&(start<end?hour>=start&&hour<end:hour>=start||hour<end))
            quietEnd=now.toLocalDate().plusDays(hour>=end?1:0).atTime(end,0);
        HashSet<String> valid=new HashSet<>();boolean dirty=false;
        long next=Long.MAX_VALUE;
        for(int i=0;i<tasks.length();i++){
            JSONObject t=tasks.optJSONObject(i);
            if(t==null||t.optBoolean("done")||t.optString("remind").isEmpty())continue;
            String k=key(t),when=alerts.optString(k,t.optString("remind"));
            if("ok".equals(when))continue;
            valid.add(k);
            if(active.has(k))continue;
            LocalDateTime d;
            try{d=LocalDateTime.parse(when);}catch(Exception e){continue;}
            if(!d.isAfter(now)&&quietEnd!=null)d=quietEnd;
            if(!d.isAfter(now)){
                boolean sent=false;
                try{sent=display(c,t,p);}catch(RuntimeException ignored){}
                if(!sent){next=Math.min(next,System.currentTimeMillis()+900000);continue;}
                dirty=true;
                if(!repeat.optBoolean(k)){active.put(k,true);continue;}
                d=now.plusMinutes(5).truncatedTo(ChronoUnit.SECONDS);
                alerts.put(k,d.toString());
            }
            next=Math.min(next,millis(d));
        }
        for(JSONObject f:new JSONObject[]{active,repeat}){
            for(Iterator<String> it=f.keys();it.hasNext();){
                String k=it.next();if(!valid.contains(k)){it.remove();nm.cancel(k,1);dirty=true;}
            }
        }
        if(dirty)Store.write(c,s);
        PendingIntent tick=PendingIntent.getBroadcast(c,0,new Intent(c,Alarms.class).setAction(TICK),FLAGS);
        if(next==Long.MAX_VALUE){am.cancel(tick);return;}
        next=Math.max(next,System.currentTimeMillis()+500);
        if(Build.VERSION.SDK_INT<31||am.canScheduleExactAlarms()){
            try{am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,tick);return;}catch(SecurityException ignored){}
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,tick);
    }
    static void decide(Context c,JSONObject s,String k,int delay) throws Exception{
        JSONObject active=Store.section(s,"active"),repeat=Store.section(s,"repeat");
        if(!active.has(k)&&!repeat.has(k))return;
        active.remove(k);repeat.remove(k);
        String value="ok";
        if(delay!=0){
            LocalDateTime now=LocalDateTime.now();
            if(delay==-5)repeat.put(k,true);
            value=(delay==-1?now.toLocalDate().plusDays(1).atTime(9,0):now.plusMinutes(Math.abs(delay))).truncatedTo(ChronoUnit.SECONDS).toString();
        }
        Store.section(s,"alerts").put(k,value);
        Store.write(c,s);
        c.getSystemService(NotificationManager.class).cancel(k,1);
        Alert.dismiss(k);
    }
    static void handle(Context c,Intent i) throws Exception{
        JSONObject s=Store.read(c);
        String action=i.getAction();
        if("decision".equals(action))decide(c,s,i.getData().getLastPathSegment(),i.getIntExtra("delay",0));
        if(Intent.ACTION_BOOT_COMPLETED.equals(action)||Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)){
            s.put("active",new JSONObject());Store.write(c,s);
        }
        if("toggle".equals(action)){
            String id=i.getData().getLastPathSegment();JSONArray tasks=Store.tasks(s);
            for(int j=0;j<tasks.length();j++){
                JSONObject t=tasks.getJSONObject(j);
                if(id.equals(t.optString("id"))){t.put("done",!t.optBoolean("done"));Store.write(c,s);Store.revision++;break;}
            }
        }
        schedule(c,s);Widget.updateAll(c,s);
        Main main=Main.front.get();
        if(main!=null&&main.ready)main.js("mobileSync("+Store.response(s,true)+","+main.access()+")");
    }
    @Override public void onReceive(Context c,Intent i){
        PendingResult result=goAsync();
        Store.worker.execute(()->{try{handle(c,i);}catch(Exception e){android.util.Log.e("JiaoChrono","Reminder dispatch failed");}finally{result.finish();}});
    }
}
