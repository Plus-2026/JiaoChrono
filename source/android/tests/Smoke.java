package com.jiaochrono.tests;
import android.app.*;
import android.os.*;
import android.content.*;
import android.webkit.WebView;
import android.view.*;
import android.graphics.*;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public class Smoke extends Instrumentation {
    WebView web;
    StringBuilder report=new StringBuilder();
    @Override public void onCreate(Bundle args){super.onCreate(args);start();}
    WebView webview(View v){
        if(v instanceof WebView)return (WebView)v;
        if(v instanceof ViewGroup){ViewGroup g=(ViewGroup)v;for(int j=0;j<g.getChildCount();j++){WebView found=webview(g.getChildAt(j));if(found!=null)return found;}}
        return null;
    }
    String js(String script)throws Exception{
        ArrayBlockingQueue<String> answer=new ArrayBlockingQueue<>(1);
        runOnMainSync(()->web.evaluateJavascript("(()=>{try{"+script+"}catch(e){return 'ERROR '+e.stack}})()",s->answer.add(String.valueOf(s))));
        String v=answer.poll(6,TimeUnit.SECONDS);
        if(v==null||v.startsWith("\"ERROR"))throw new Exception(script+" -> "+v);
        return v;
    }
    void waitFor(String expression,String label)throws Exception{
        for(int i=0;i<70;i++){
            Thread.sleep(140);
            if(js("return !!("+expression+")").equals("true")){report.append("\nPASS "+label);return;}
        }
        throw new Exception(label+" timeout "+js("return document.body.innerText.slice(-310)"));
    }
    void shot(String label)throws Exception{
        Thread.sleep(1400);
        Bitmap pic=getUiAutomation().takeScreenshot();
        try(FileOutputStream f=new FileOutputStream(new File(getTargetContext().getExternalFilesDir(null),label+".png"))){pic.compress(Bitmap.CompressFormat.PNG,100,f);}
        pic.recycle();
    }
    static String line(InputStream in)throws Exception{
        StringBuilder b=new StringBuilder();int ch;
        while((ch=in.read())!=-1&&ch!=10)b.append((char)ch);
        return b.toString().trim();
    }
    void simulate(ServerSocket server){
        try{
            for(int i=0;i<4;i++)try(Socket socket=server.accept()){
                socket.setSoTimeout(6000);InputStream in=socket.getInputStream();
                String path=line(in),h;int length=0;boolean auth=false;
                while(!(h=line(in)).isEmpty()){
                    if(h.toLowerCase().startsWith("content-length:"))length=Integer.parseInt(h.split(":")[1].trim());
                    if(h.contains("Bearer fixture-key"))auth=true;
                }
                byte[] b=new byte[length];int offset=0;
                while(offset<length){int n=in.read(b,offset,length-offset);if(n<0)break;offset+=n;}
                JSONObject req=new JSONObject(new String(b,StandardCharsets.UTF_8));
                if(!path.startsWith("POST /v1/chat/completions")||!"fixture-model".equals(req.optString("model"))||!auth)throw new IOException("bad request");
                String content=i==0?"OK":i==1?"{\"actions\":[{\"op\":\"create\",\"title\":\"科研组会\",\"start\":\"2031-02-04T09:00\",\"remind\":\"2031-02-04T08:55\",\"icon\":\"flask-conical\"},{\"op\":\"status\",\"name\":\"白班\",\"date\":\"2031-02-04\"}]}":i==2?"{\"order\":[]}":"测试简报";
                byte[] data=new JSONObject().put("choices",new JSONArray().put(new JSONObject().put("message",new JSONObject().put("content",content)))).toString().getBytes(StandardCharsets.UTF_8);
                OutputStream out=socket.getOutputStream();
                out.write(("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: "+data.length+"\r\n\r\n").getBytes(StandardCharsets.US_ASCII));out.write(data);out.flush();
            }
        }catch(Exception e){report.append("\nserver "+e);}
    }
    @Override public void onStart(){
        Bundle status=new Bundle();int result=0;
        try(ServerSocket server=new ServerSocket(0,4,InetAddress.getByName("127.0.0.1"))){
            if(!Build.FINGERPRINT.contains("generic")&&!Build.HARDWARE.contains("ranchu"))throw new Exception("Emulator only");
            server.setSoTimeout(45000);
            new Thread(()->simulate(server)).start();
            Activity a=startActivitySync(new Intent().setClassName("com.jiaochrono.calendar","com.jiaochrono.calendar.Main").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            runOnMainSync(()->web=webview(a.getWindow().getDecorView()));
            waitFor("document.body.dataset.loaded==='yes'","startup");
            Class<?> exchange=Class.forName("com.jiaochrono.calendar.Exchange",true,getTargetContext().getClassLoader());
            java.lang.reflect.Method write=exchange.getDeclaredMethod("excel",OutputStream.class,JSONArray.class),read=exchange.getDeclaredMethod("readSheet",byte[].class);
            write.setAccessible(true);read.setAccessible(true);
            ByteArrayOutputStream xlsx=new ByteArrayOutputStream();
            JSONArray rows=new JSONArray().put(new JSONArray().put("任务名称").put("开始时间")).put(new JSONArray().put("科研 & 讨论").put("2031-01-01T09:00"));
            write.invoke(null,xlsx,rows);
            if(!rows.toString().equals(read.invoke(null,xlsx.toByteArray()).toString()))throw new Exception("Excel failed");
            report.append("\nPASS XLSX round trip");
            js("window.hit=k=>document.querySelector('[data-a=\"'+k+'\"]').click();window.spare=structuredClone(db);if(hasKey&&db.prefs.model!=='fixture-model')throw Error('Test requires an empty emulator');db=initial();render();settings('ai');$('#url').value='http://127.0.0.1:"+server.getLocalPort()+"/v1';$('#key').value='fixture-key';$('#model').value='fixture-model';hit('test')");
            waitFor("$('#testResult').className==='ok'","connection");
            js("hit('saveSettings')");
            waitFor("hasKey&&pending.size===0","key saved");
            File f=new File(getTargetContext().getFilesDir(),"calendar-v2.json");
            if(new String(java.nio.file.Files.readAllBytes(f.toPath()),StandardCharsets.UTF_8).contains("fixture-key"))throw new Exception("plaintext secret");
            report.append("\nPASS no plaintext key");
            js("hit('assistant');$('#prompt').value='安排组会';hit('send')");
            waitFor("!speaking&&db.tasks.some(t=>t.remind==='2031-02-04T08:55')&&db.days['2031-02-04']==='白班'","AI task, reminder and status");
            js("document.activeElement.blur();$('#toast').classList.remove('show')");shot("assistant");
            js("mobileBack();hit('space:inbox');hit('flexNew');$('#title').value='整理研究数据';hit('saveTask')");
            waitFor("db.tasks.length===2&&!pending.size","inbox");
            js("hit('plan:fill')");
            waitFor("page==='result'&&db.tasks[1].start","planning");
            js("closeModal();hit('space:reports');hit('insight')");
            waitFor("lastAdvice==='测试简报'","brief");
            shot("report");
            js("hit('space:projects');hit('project');$('#projectName').value='毕业论文';$('#goal').value='完成初稿';hit('saveProject')");
            waitFor("!!projectId&&!pending.size","project");
            js("hit('space:');select(today(),'day');hit('new');$('#title').value='阅读笔记';draft.icon='book-open';draft.color=colors[3];draft.start=today()+'T16:00';draft.end=today()+'T17:00';repeat={unit:'day',every:1,count:6,days:[]};hit('saveTask')");
            waitFor("db.tasks.length===8&&db.rules.length===1&&!pending.size","repeating");
            js("hit('view:week');document.activeElement.blur();$('#toast').classList.remove('show')");shot("week");
            js("hit('view:month')");shot("calendar");
            js("hit('view:year')");shot("year");
            js("select(today(),'day');settings('look');$('#mode').value='深色';hit('saveSettings')");
            waitFor("document.documentElement.classList.contains('dark')&&!pending.size","dark");
            js("$('#toast').classList.remove('show')");shot("dark");
            js("settings('audio');hit('play')");shot("audio");
            js("closeModal();mobileRoute('quick');$('#quickText').value='测试快捷输入';$('#useAI').checked=false;hit('capture')");
            waitFor("db.tasks.length===9&&!pending.size","quick entry");
            waitFor("mergeData(initial(),JSON.parse(exportData(db))).count===9&&parseICS(icsText(db)).tasks.length>0&&fromRows(csvRows(csvText(exportRows(db)))).tasks.length===9","JSON ICS CSV");
            js("hit('space:');select(today(),'day');$('#toast').classList.remove('show');hit('hours')");
            waitFor("document.querySelectorAll('.block').length>0","timeline");
            js("hit('hours');settings('look');$('#mode').value='浅色';hit('saveSettings')");
            waitFor("!pending.size&&!document.documentElement.classList.contains('dark')","light");
            js("$('#toast').classList.remove('show')");shot("agenda");
            js("window.restore=spare;restore.prefs.model='';restore.prefs.url='https://api.deepseek.com/v1';restore.prefs.provider='DeepSeek';restore.tasks=restore.tasks.filter(t=>!t.title.startsWith('AlarmLab'));let trial=makeTask(stamp(new Date()));trial.remind=trial.start;trial.strong=true;trial.title='AlarmLab 醒目提醒';restore.tasks.push(trial);commit(restore,'',{clear:true},false)");
            waitFor("!hasKey&&!pending.size","clear key");
            Thread.sleep(1100);shot("strong");
            result=-1;
        }catch(Throwable e){report.append("\nERROR "+android.util.Log.getStackTraceString(e));}
        status.putString("stream",report.toString());finish(result,status);
    }
}
