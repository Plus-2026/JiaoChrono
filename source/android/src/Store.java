package com.jiaochrono.calendar;

import android.content.*;
import android.security.keystore.*;
import android.util.AtomicFile;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.net.*;
import java.util.concurrent.*;
import org.json.*;

final class Store {
    static final ExecutorService worker=Executors.newSingleThreadExecutor();
    static final ExecutorService network=Executors.newFixedThreadPool(3);
    static final String ALIAS="jc-model-v1";
    static JSONObject state;
    static long revision;
    static AtomicFile file(Context c){return new AtomicFile(new File(c.getFilesDir(),"calendar-v2.json"));}
    // All mutable calendar access runs on the same serial executor as alarms and widgets.
    static JSONObject read(Context c) throws Exception {
        if(state==null){
            AtomicFile f=file(c);
            if(!f.getBaseFile().exists()&&!new File(f.getBaseFile()+".bak").exists())state=new JSONObject();
            else state=new JSONObject(new String(f.readFully(),StandardCharsets.UTF_8));
        }
        return state;
    }
    static void write(Context c,JSONObject s) throws Exception {
        AtomicFile f=file(c);
        byte[] bytes=s.toString().getBytes(StandardCharsets.UTF_8);
        FileOutputStream out=f.startWrite();
        try{out.write(bytes);f.finishWrite(out);state=s;}catch(Exception e){f.failWrite(out);state=null;throw e;}
    }
    static JSONObject prefs(JSONObject s){
        JSONObject db=s.optJSONObject("db");return db!=null&&db.has("prefs")?db.optJSONObject("prefs"):new JSONObject();
    }
    static JSONArray tasks(JSONObject s){
        JSONObject db=s.optJSONObject("db");return db!=null&&db.has("tasks")?db.optJSONArray("tasks"):new JSONArray();
    }
    static JSONObject section(JSONObject s,String name) throws Exception {
        if(!s.has(name))s.put(name,new JSONObject());return s.getJSONObject(name);
    }
    static JSONObject response(JSONObject s,boolean load) throws Exception {
        JSONObject r=new JSONObject().put("alerts",section(s,"alerts")).put("revision",revision).put("hasKey",!s.optString("secret").isEmpty());
        if(load)r.put("db",s.opt("db"));
        return r;
    }
    static JSONObject save(Context c,JSONObject m) throws Exception {
        JSONObject s=read(c),db=m.getJSONObject("db");
        if(m.optLong("revision",revision)!=revision)throw new IOException("桌面日程已变更，请重试");
        String url=db.getJSONObject("prefs").optString("url"),key=m.optString("key").trim(),secret="";
        if(!key.isEmpty())secret=crypt(true,key,url);
        else if(!m.optBoolean("clear")&&url.equals(prefs(s).optString("url")))secret=s.optString("secret");
        JSONObject next=new JSONObject().put("db",db).put("secret",secret)
            .put("alerts",section(s,"alerts")).put("active",section(s,"active")).put("repeat",section(s,"repeat"));
        JSONArray silent=m.optJSONArray("silent");
        if(silent!=null)for(int i=0;i<silent.length();i++)section(next,"alerts").put(silent.getString(i),"ok");
        write(c,next);revision++;
        Alarms.schedule(c,next);
        Widget.updateAll(c,next);
        return response(next,false);
    }
    static String crypt(boolean enc,String input,String url) throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(enc&&!ks.containsAlias(ALIAS)){
            KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
            gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
            gen.generateKey();
        }
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        if(enc){
            cipher.init(Cipher.ENCRYPT_MODE,ks.getKey(ALIAS,null));
            cipher.updateAAD(url.getBytes(StandardCharsets.UTF_8));
            return Base64.encodeToString(cipher.getIV(),2)+"."+Base64.encodeToString(cipher.doFinal(input.getBytes(StandardCharsets.UTF_8)),2);
        }
        String[] pair=input.split("\\.");
        cipher.init(Cipher.DECRYPT_MODE,ks.getKey(ALIAS,null),new GCMParameterSpec(128,Base64.decode(pair[0],2)));
        cipher.updateAAD(url.getBytes(StandardCharsets.UTF_8));
        return new String(cipher.doFinal(Base64.decode(pair[1],2)),StandardCharsets.UTF_8);
    }
    static byte[] bytes(InputStream in,int max) throws IOException {
        try(InputStream input=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){
            int n;byte[] b=new byte[8192];
            while((n=input.read(b))!=-1){if(out.size()+n>max)throw new IOException("文件或响应过大");out.write(b,0,n);}
            return out.toByteArray();
        }
    }
    static void model(Main main,JSONObject m) throws Exception {
        JSONObject s=read(main);
        boolean test=m.getString("cmd").equals("test");
        JSONObject p=test?m.getJSONObject("prefs"):prefs(s);
        String url=p.optString("url"),model=p.optString("model").trim(),key=m.optString("key").trim();
        URI u;
        try{u=new URI(url);}catch(Exception e){throw new IOException("API 地址格式无效");}
        boolean loop="localhost".equals(u.getHost())||"127.0.0.1".equals(u.getHost());
        if(u.getHost()==null||u.getUserInfo()!=null||u.getQuery()!=null||u.getFragment()!=null||!("https".equals(u.getScheme())||loop&&"http".equals(u.getScheme())))throw new IOException("请使用 HTTPS 或本机 HTTP 地址");
        if(key.isEmpty()&&!m.optBoolean("clear")&&url.equals(prefs(s).optString("url"))&&!s.optString("secret").isEmpty()){
            try{key=crypt(false,s.getString("secret"),url);}catch(Exception e){throw new IOException("请重新输入 API Key");}
        }
        if(!loop&&key.isEmpty())throw new IOException("请输入 API Key");
        if(!key.matches("[!-~]*"))throw new IOException("API Key 格式有误");
        if(model.isEmpty())throw new IOException("请填写模型名称");
        JSONArray messages=test?new JSONArray().put(new JSONObject().put("role","user").put("content","Reply only OK.")):m.getJSONArray("messages");
        byte[] body=new JSONObject().put("model",model).put("messages",messages).put("stream",false).toString().getBytes(StandardCharsets.UTF_8);
        URL endpoint=new URL(url.endsWith("/chat/completions")?url:url+"/chat/completions");
        final String token=key;
        network.execute(()->{
            HttpURLConnection h=null;
            try {
                h=(HttpURLConnection)endpoint.openConnection();h.setInstanceFollowRedirects(false);
                h.setConnectTimeout(16000);h.setReadTimeout(95000);h.setUseCaches(false);h.setDoOutput(true);h.setRequestMethod("POST");
                h.setRequestProperty("Content-Type","application/json; charset=utf-8");
                if(!token.isEmpty())h.setRequestProperty("Authorization","Bearer "+token);
                h.setFixedLengthStreamingMode(body.length);
                try(OutputStream os=h.getOutputStream()){os.write(body);}
                int n=h.getResponseCode();
                if(n<200||n>=300){main.reply(m,null,"HTTP "+n+" · "+(n==401||n==403?"请检查密钥或权限":n==402?"可用余额不足":n==429?"请求受限":n==400||n==404||n==422?"请检查地址和模型名称":"服务请求失败"));return;}
                JSONObject result=new JSONObject(new String(bytes(h.getInputStream(),2097152),StandardCharsets.UTF_8));
                String text=result.getJSONArray("choices").getJSONObject(0).getJSONObject("message").optString("content","");
                if(text.trim().isEmpty()||text.equals("null"))throw new JSONException("empty");
                main.reply(m,text,null);
            }catch(Exception e){
                main.reply(m,null,e instanceof UnknownHostException?"无法解析服务域名":e instanceof SocketTimeoutException?"连接超时":e instanceof javax.net.ssl.SSLException?"TLS 或证书验证失败":e instanceof JSONException?"模型未返回有效文本，请检查接口兼容性":"无法连接，请检查服务地址及网络");
            }finally{if(h!=null)h.disconnect();}
        });
    }
}
