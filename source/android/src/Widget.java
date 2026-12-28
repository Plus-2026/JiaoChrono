package com.jiaochrono.calendar;
import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.View;
import android.widget.RemoteViews;
import java.time.*;
import java.util.*;
import org.json.*;

public final class Widget extends AppWidgetProvider {
    @Override public void onReceive(Context c,Intent i){
        PendingResult result=goAsync();
        Store.worker.execute(()->{try{updateAll(c,Store.read(c));}catch(Exception ignored){}finally{result.finish();}});
    }
    static PendingIntent open(Context c,String day){
        Intent i=new Intent(c,Main.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("jc://day/"+day));
        return PendingIntent.getActivity(c,0,i,Alarms.FLAGS);
    }
    static void updateAll(Context c,JSONObject s){
        try{
            AppWidgetManager am=AppWidgetManager.getInstance(c);
            int[] ids=am.getAppWidgetIds(new ComponentName(c,Widget.class));
            Floating floating=Floating.live;
            if(floating!=null)ids=Arrays.copyOf(ids,ids.length+1);
            if(ids.length==0)return;
            JSONObject p=Store.prefs(s);String mode=p.optString("widgetMode","今日清单");JSONArray tasks=Store.tasks(s);
            LocalDate day=LocalDate.now();String now=LocalDateTime.now().toString().substring(0,16),d=day.toString();
            ArrayList<JSONObject> list=new ArrayList<>();Map<String,Integer> colors=new HashMap<>();
            boolean next=mode.equals("下一项"),mini=mode.equals("迷你月历");
            for(int j=0;j<tasks.length();j++){
                JSONObject t=tasks.getJSONObject(j);String start=t.optString("start");
                if(start.length()<16)continue;
                if(!t.optBoolean("done"))colors.put(start.substring(0,10),Color.parseColor(t.optString("color")));
                if(next?start.compareTo(now)>0&&!t.optBoolean("done"):start.startsWith(d)||(start.compareTo(d)<0&&t.optString("end").compareTo(d+"T00:00")>0))list.add(t);
            }
            Collections.sort(list,(a,b)->a.optString("start").compareTo(b.optString("start")));
            boolean dark=p.optString("mode").equals("深色")||(p.optString("mode").equals("跟随系统")&&(c.getResources().getConfiguration().uiMode&48)==32);
            int text=dark?0xfff4f3ff:0xff26253e,accent=dark?0xffbcb3ff:0xff6554e8;
            for(int id:ids){
                RemoteViews root=new RemoteViews(c.getPackageName(),R.layout.widget);
                root.setInt(R.id.panel,"setBackgroundColor",((p.optInt("opacity",95)*255/100)<<24)|(dark?0x201f31:0xfaf9ff));
                root.setOnClickPendingIntent(R.id.panel,open(c,d));
                root.setOnClickPendingIntent(R.id.plus,PendingIntent.getActivity(c,1,new Intent(c,Main.class).setAction("com.jiaochrono.quick"),Alarms.FLAGS));
                root.setTextColor(R.id.date,accent);root.setTextColor(R.id.plus,accent);root.setTextColor(R.id.timer,accent);
                String state=s.optJSONObject("db")==null?"":s.getJSONObject("db").getJSONObject("days").optString(d);
                root.setTextViewText(R.id.date,day.getMonthValue()+"月"+day.getDayOfMonth()+"日  周"+"日一二三四五六".charAt(day.getDayOfWeek().getValue()%7)+"  "+state);
                root.removeAllViews(R.id.lines);
                root.setViewVisibility(R.id.timer,View.GONE);
                int height=id==0?floating.contentHeight():am.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,180);
                if(mini){
                    int first=p.optInt("first"),offset=(day.withDayOfMonth(1).getDayOfWeek().getValue()+7-first)%7;
                    int[] cells={R.id.d0,R.id.d1,R.id.d2,R.id.d3,R.id.d4,R.id.d5,R.id.d6};
                    for(int row=-1;row*7<day.lengthOfMonth()+offset;row++){
                        RemoteViews r=new RemoteViews(c.getPackageName(),R.layout.calendar);
                        for(int j=0;j<7;j++){
                            int n=7*row+j-offset+1;boolean inside=n>=1&&n<=day.lengthOfMonth();int cell=cells[j];
                            r.setTextViewText(cell,row<0?"日一二三四五六".substring((j+first)%7,(j+first)%7+1):inside?String.valueOf(n):"");
                            r.setTextViewTextSize(cell,2,Math.max(9,Math.min(14,(height-55)/9)));
                            if(!inside){r.setTextColor(cell,accent);continue;}
                            String date=day.withDayOfMonth(n).toString();
                            r.setTextColor(cell,d.equals(date)?Color.WHITE:colors.containsKey(date)?colors.get(date):text);
                            if(d.equals(date))r.setInt(cell,"setBackgroundColor",0xff6554e8);
                            r.setOnClickPendingIntent(cell,open(c,date));
                        }root.addView(R.id.lines,r);
                    }
                }else{
                    int qty=next?1:Math.max(1,Math.min(9,(height-54)/34));
                    for(int j=0;j<Math.min(qty,Math.max(1,list.size()));j++){
                        RemoteViews row=new RemoteViews(c.getPackageName(),R.layout.row);
                        row.setTextColor(R.id.item,text);
                        if(list.isEmpty()){row.setTextViewText(R.id.item,"暂无安排");row.setViewVisibility(R.id.check,View.GONE);}
                        else{
                            JSONObject t=list.get(j);String start=t.optString("start");
                            row.setTextViewText(R.id.item,start.substring(start.startsWith(d)?11:5).replace('T',' ')+"   "+t.optString("title"));
                            row.setOnClickPendingIntent(R.id.item,open(c,start.substring(0,10)));
                            row.setTextViewText(R.id.check,t.optBoolean("done")?"✓":"○");
                            row.setTextColor(R.id.check,Color.parseColor(t.optString("color")));
                            row.setOnClickPendingIntent(R.id.check,PendingIntent.getBroadcast(c,0,Alarms.intent(c,Alarms.class,"toggle",t.getString("id")),Alarms.FLAGS));
                            if(next){
                                long delta=Alarms.millis(LocalDateTime.parse(start))-System.currentTimeMillis();
                                root.setViewVisibility(R.id.timer,View.VISIBLE);root.setChronometerCountDown(R.id.timer,true);root.setChronometer(R.id.timer,SystemClock.elapsedRealtime()+delta,"还有 %s",true);
                                PendingIntent refresh=PendingIntent.getBroadcast(c,9,new Intent(c,Widget.class).setAction("update"),Alarms.FLAGS);
                                c.getSystemService(AlarmManager.class).set(AlarmManager.RTC,System.currentTimeMillis()+delta+500,refresh);
                            }
                        }
                        root.addView(R.id.lines,row);
                    }
                }
                if(id==0)floating.render(root,dark,p.optInt("opacity",95));
                else am.updateAppWidget(id,root);
            }
        }catch(Exception e){android.util.Log.e("JiaoChrono","Widget "+e.getClass().getSimpleName());}
    }
}
