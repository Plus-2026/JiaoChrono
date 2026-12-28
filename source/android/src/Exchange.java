package com.jiaochrono.calendar;
import android.content.*;
import android.database.Cursor;
import android.graphics.*;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Xml;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.*;
import java.util.zip.*;
import org.json.*;
import org.xmlpull.v1.XmlPullParser;

final class Exchange {
    static Intent intent(JSONObject m){
        String cmd=m.optString("cmd"),k=m.optString("kind");
        if(cmd.equals("fileSave")){
            String mime=k.equals("xlsx")?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":k.equals("ics")?"text/calendar":k.equals("csv")?"text/csv":k.equals("json")?"application/json":k.equals("png")?"image/png":"application/pdf";
            return new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,"饺子时间-"+LocalDate.now()+"."+k);
        }
        return new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(cmd.equals("choose")?"audio/*":"*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
    }
    static Object handle(Context c,JSONObject m,Uri uri,Bitmap bmp)throws Exception{
        ContentResolver cr=c.getContentResolver();String cmd=m.getString("cmd");
        if(cmd.equals("choose")){
            cr.takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
            return uri.toString();
        }
        if(cmd.equals("fileRead")){
            String name="";
            try(Cursor cur=cr.query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(cur!=null&&cur.moveToFirst())name=cur.getString(0);}
            String k=name.substring(name.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
            if(!Arrays.asList("json","xlsx","ics","csv").contains(k))throw new IOException();
            byte[] data=Store.bytes(cr.openInputStream(uri),12*1024*1024);
            JSONObject r=new JSONObject().put("kind",k);
            if(k.equals("xlsx"))return r.put("rows",readSheet(data));
            return r.put("text",new String(data,StandardCharsets.UTF_8).replaceFirst("^\uFEFF",""));
        }
        String k=m.getString("kind");
        try(OutputStream out=cr.openOutputStream(uri,"wt")){
            if(out==null)throw new IOException();
            if(k.equals("xlsx"))excel(out,m.getJSONArray("rows"));
            else if(k.equals("png")){if(!bmp.compress(Bitmap.CompressFormat.PNG,100,out))throw new IOException();}
            else if(k.equals("pdf")){
                PdfDocument doc=new PdfDocument();try{
                    int h=bmp.getHeight()*595/bmp.getWidth();
                    PdfDocument.Page p=doc.startPage(new PdfDocument.PageInfo.Builder(595,h,1).create());
                    p.getCanvas().drawBitmap(bmp,null,new Rect(0,0,595,h),new Paint(Paint.FILTER_BITMAP_FLAG));
                    doc.finishPage(p);doc.writeTo(out);}finally{doc.close();
                }
            }else out.write(((k.equals("csv")?"\uFEFF":"")+m.getString("text")).getBytes(StandardCharsets.UTF_8));
        }
        return true;
    }
    static final String REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    static final String SHEET="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    static void part(ZipOutputStream z,String path,String text)throws IOException{
        z.putNextEntry(new ZipEntry(path));z.write(text.getBytes(StandardCharsets.UTF_8));z.closeEntry();
    }
    static String link(String kind,String path){return "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\""+REL+"/"+kind+"\" Target=\""+path+"\"/></Relationships>";}
    static void excel(OutputStream out,JSONArray rows)throws Exception{
        ZipOutputStream z=new ZipOutputStream(out);
        part(z,"[Content_Types].xml","<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/></Types>");
        part(z,"_rels/.rels",link("officeDocument","xl/workbook.xml"));
        part(z,"xl/workbook.xml","<workbook xmlns=\""+SHEET+"\" xmlns:r=\""+REL+"\"><sheets><sheet name=\"饺子时间\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>");
        part(z,"xl/_rels/workbook.xml.rels",link("worksheet","worksheets/sheet1.xml"));
        z.putNextEntry(new ZipEntry("xl/worksheets/sheet1.xml"));
        Writer w=new BufferedWriter(new OutputStreamWriter(z,StandardCharsets.UTF_8));
        w.write("<worksheet xmlns=\""+SHEET+"\"><cols><col min=\"1\" max=\"15\" width=\"21\" customWidth=\"1\"/></cols><sheetData>");
        for(int i=0;i<rows.length();i++){
            JSONArray row=rows.getJSONArray(i);w.write("<row r=\""+(i+1)+"\">");
            for(int j=0;j<row.length();j++){
                String val=row.optString(j).replace("&","&amp;").replace("<","&lt;").replace(">","&gt;");
                w.write("<c r=\""+(char)('A'+j)+(i+1)+"\" t=\"inlineStr\"><is><t xml:space=\"preserve\">"+val+"</t></is></c>");
            }w.write("</row>");
        }
        w.write("</sheetData></worksheet>");w.flush();z.closeEntry();z.finish();
    }
    static XmlPullParser parser(byte[] bytes)throws Exception{
        XmlPullParser x=Xml.newPullParser();x.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL,false);
        x.setInput(new ByteArrayInputStream(bytes),"UTF-8");return x;
    }
    static JSONArray readSheet(byte[] bytes)throws Exception{
        byte[] shared=null,sheet=null;
        try(ZipInputStream z=new ZipInputStream(new ByteArrayInputStream(bytes))){
            int left=48*1024*1024,count=0;ZipEntry e;byte[] buf=new byte[8192];
            while((e=z.getNextEntry())!=null){
                if(++count>1200)throw new IOException();
                String name=e.getName();boolean strings=name.equals("xl/sharedStrings.xml"),cells=name.equals("xl/worksheets/sheet1.xml");
                ByteArrayOutputStream b=new ByteArrayOutputStream();
                for(int n;(n=z.read(buf))!=-1;){if((left-=n)<0)throw new IOException();if(strings||cells)b.write(buf,0,n);}
                if(strings)shared=b.toByteArray();if(cells)sheet=b.toByteArray();
            }
        }
        if(sheet==null)throw new IOException();
        List<String> table=new ArrayList<>();StringBuilder text=new StringBuilder();
        if(shared!=null){
            XmlPullParser x=parser(shared);
            for(int ev;(ev=x.next())!=XmlPullParser.END_DOCUMENT;){
                if(ev==2&&"t".equals(x.getName()))text.append(x.nextText());
                if(ev==3&&"si".equals(x.getName())){if(table.size()>320000)throw new IOException();table.add(text.toString());text.setLength(0);}
            }
        }
        JSONArray rows=new JSONArray(),row=null;XmlPullParser x=parser(sheet);int index=0;boolean ref=false;
        for(int ev;(ev=x.next())!=XmlPullParser.END_DOCUMENT;){
            String name=x.getName();
            if(ev==2&&"row".equals(name)){row=new JSONArray();index=0;if(rows.length()>20000)throw new IOException();}
            if(row==null)continue;
            if(ev==2&&"c".equals(name)){
                ref="s".equals(x.getAttributeValue(null,"t"));text.setLength(0);String cell=x.getAttributeValue(null,"r");
                if(cell!=null&&cell.length()>0){index=cell.charAt(0)-'A';if(cell.length()>1&&Character.isLetter(cell.charAt(1)))index=99;}
            }else if(ev==2&&("v".equals(name)||"t".equals(name)))text.append(x.nextText());
            else if(ev==3&&"c".equals(name)){
                if(index>=0&&index<15){while(row.length()<index)row.put("");String val=text.toString();row.put(index,ref?table.get(Integer.parseInt(val)):val);}
                index++;
            }else if(ev==3&&"row".equals(name)){rows.put(row);row=null;}
        }
        return rows;
    }
}
