package com.jiaochrono.calendar;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.hardware.display.DisplayManager;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.lang.ref.WeakReference;
import org.json.*;

public final class Alert extends Activity {
    static WeakReference<Alert> current=new WeakReference<>(null);
    String key;
    final ArrayList<Presentation> extra=new ArrayList<>();
    @Override public void onCreate(Bundle b){
        super.onCreate(b);current=new WeakReference<>(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        open(getIntent());
    }
    @Override public void onNewIntent(Intent i){super.onNewIntent(i);open(i);}
    void closeDisplays(){for(Presentation p:extra)p.dismiss();extra.clear();}
    @Override public void onDestroy(){closeDisplays();if(current.get()==this)current.clear();super.onDestroy();}
    static void dismiss(String k){
        Alert a=current.get();if(a!=null)a.runOnUiThread(()->{if(k.equals(a.key))a.finish();});
    }
    void open(Intent i){
        closeDisplays();String k=key=i.getData().getLastPathSegment();
        Store.worker.execute(()->{
            try{
                JSONObject s=Store.read(this),p=Store.prefs(s);JSONArray ts=Store.tasks(s);
                for(int j=0;j<ts.length();j++){
                    JSONObject t=ts.getJSONObject(j);
                    if(k.equals(Alarms.key(t))&&!t.optBoolean("done")&&(Store.section(s,"active").has(k)||Store.section(s,"repeat").has(k))){
                        JSONObject copy=new JSONObject(t.toString());
                        runOnUiThread(()->{if(k.equals(key)&&!isFinishing())showTask(copy,p.optString("screen"));});return;
                    }
                }
            }catch(Exception ignored){}
            runOnUiThread(()->{if(k.equals(key))finish();});
        });
    }
    void showTask(JSONObject t,String screen){
        View body=content(this,t);
        setContentView(body);Main.insets(this,body,false);
        if(t.optBoolean("strong")&&!"主屏幕".equals(screen)){
            for(Display d:getSystemService(DisplayManager.class).getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)){
                if(!"所有显示器".equals(screen)&&!screen.equals(d.getName()))continue;
                try{Presentation p=new Presentation(this,d);p.setContentView(content(p.getContext(),t));p.show();extra.add(p);}catch(Exception ignored){}
            }
        }
    }
    static int dp(Context c,int x){return Math.round(c.getResources().getDisplayMetrics().density*x);}
    static TextView label(Context c,String value,int size,int color){
        TextView t=new TextView(c);t.setText(value);t.setTextColor(color);t.setTextSize(size);t.setGravity(Gravity.CENTER);t.setPadding(4,dp(c,7),4,dp(c,7));return t;
    }
    void accept(int n){
        sendBroadcast(Alarms.intent(this,Alarms.class,"decision",key).putExtra("delay",n));finish();
    }
    View content(Context c,JSONObject t){
        boolean strong=t.optBoolean("strong");
        ScrollView sc=new ScrollView(c);sc.setFillViewport(true);
        sc.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{0xff242450,strong?0xff6449c9:0xff343666}));
        LinearLayout l=new LinearLayout(c);sc.addView(l);l.setGravity(Gravity.CENTER);l.setOrientation(LinearLayout.VERTICAL);
        int g=dp(c,22);l.setPadding(g,g,g,g);
        ImageView img=new ImageView(c);img.setImageResource(R.drawable.brand);l.addView(img,g*3,g*3);
        l.addView(label(c,"饺子时间    ·    "+(strong?"醒目提醒":"日程提醒"),16,0xffdad8ff));
        TextView title=label(c,t.optString("title"),strong?34:26,Color.WHITE);title.setTypeface(null,Typeface.BOLD);l.addView(title);
        l.addView(label(c,t.optString("start").replace('T',' ')+(t.optString("end").isEmpty()?"":"  —  "+t.optString("end").replace('T',' ')),17,Color.WHITE));
        TextView notes=label(c,t.optString("notes"),16,0xffedeaff);notes.setMaxLines(5);l.addView(notes);
        LinearLayout row=new LinearLayout(c);
        LinearLayout.LayoutParams wrap=new LinearLayout.LayoutParams(-1,dp(c,54));
        wrap.topMargin=dp(c,25);l.addView(row,wrap);
        TextView confirm=label(c,"确认",17,0xff503bba);confirm.setTypeface(null,Typeface.BOLD);
        confirm.setBackground(pill(c,Color.WHITE));confirm.setOnClickListener(v->accept(0));
        row.addView(confirm,new LinearLayout.LayoutParams(0,-1,4));
        LinearLayout group=new LinearLayout(c);group.setGravity(Gravity.CENTER_VERTICAL);group.setBackground(pill(c,0x2effffff));
        LinearLayout.LayoutParams slot=new LinearLayout.LayoutParams(0,-1,6);slot.leftMargin=dp(c,12);row.addView(group,slot);
        TextView snooze=label(c,"推迟 5 分钟",16,Color.WHITE);snooze.setOnClickListener(v->accept(5));
        group.addView(snooze,new LinearLayout.LayoutParams(0,-1,1));
        View rule=new View(c);rule.setBackgroundColor(0x55ffffff);group.addView(rule,dp(c,1),dp(c,23));
        ImageButton arrow=new ImageButton(c);arrow.setImageResource(R.drawable.chevron);arrow.setBackgroundColor(Color.TRANSPARENT);
        arrow.setContentDescription("选择其他推迟时间");group.addView(arrow,dp(c,48),-1);
        arrow.setOnClickListener(v->showChoices(v));
        return sc;
    }
    GradientDrawable pill(Context c,int color){
        GradientDrawable bg=new GradientDrawable();bg.setColor(color);bg.setCornerRadius(dp(c,16));return bg;
    }
    void showChoices(View anchor){
        final String target=key;
        PopupMenu menu=new PopupMenu(anchor.getContext(),anchor,Gravity.END);
        String[] labels={"10 分钟","15 分钟","30 分钟","60 分钟","明早 9 点","每 5 分钟再次提醒","自定义时间…"};
        int[] values={10,15,30,60,-1,-5,0};
        for(int j=0;j<labels.length;j++)menu.getMenu().add(0,j,j,labels[j]);
        menu.setOnMenuItemClickListener(item->{
            if(!target.equals(key))return true;
            int delay=values[item.getItemId()];
            if(delay!=0)accept(delay);else custom(target);
            return true;
        });menu.show();
    }
    void custom(String target){
        EditText minutes=new EditText(this);minutes.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        minutes.setHint("1–43200 分钟");minutes.setSingleLine();
        FrameLayout holder=new FrameLayout(this);holder.setPadding(dp(this,22),dp(this,8),dp(this,22),0);holder.addView(minutes);
        AlertDialog d=new AlertDialog.Builder(this).setTitle("自定义推迟时间").setView(holder)
          .setNegativeButton("取消",null).setPositiveButton("推迟",null).create();
        d.setOnShowListener(x->d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
            if(!target.equals(key)){d.dismiss();return;}
            try{int n=Integer.parseInt(minutes.getText().toString());if(n>=1&&n<=43200){d.dismiss();accept(n);return;}}catch(NumberFormatException ignored){}
            minutes.setError("请输入 1 至 43200 分钟");
        }));
        d.show();minutes.requestFocus();
        d.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
    }
}
