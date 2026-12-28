using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Linq;
using System.Xml;
using System.Xml.Linq;
using System.Collections;
using System.Collections.Generic;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Map=System.Collections.Generic.Dictionary<string,object>;

partial class Chrono{
    static XNamespace ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    static string Col(int n){return ((char)('A'+n)).ToString();}
    static void Entry(ZipArchive z,string path,string text){
        using(var w=new StreamWriter(z.CreateEntry(path).Open(),new UTF8Encoding(false)))w.Write(text);
    }
    static void ExcelWrite(string path,IEnumerable rows){
        using(var z=ZipFile.Open(path,ZipArchiveMode.Create)){
            Entry(z,"[Content_Types].xml","<Types xmlns='http://schemas.openxmlformats.org/package/2006/content-types'><Default Extension='rels' ContentType='application/vnd.openxmlformats-package.relationships+xml'/><Default Extension='xml' ContentType='application/xml'/><Override PartName='/xl/workbook.xml' ContentType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'/><Override PartName='/xl/worksheets/sheet1.xml' ContentType='application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml'/></Types>");
            Entry(z,"_rels/.rels","<Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument' Target='xl/workbook.xml'/></Relationships>");
            Entry(z,"xl/workbook.xml","<workbook xmlns='"+ns+"' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships'><sheets><sheet name='饺子时间' sheetId='1' r:id='rId1'/></sheets></workbook>");
            Entry(z,"xl/_rels/workbook.xml.rels","<Relationships xmlns='http://schemas.openxmlformats.org/package/2006/relationships'><Relationship Id='rId1' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet' Target='worksheets/sheet1.xml'/></Relationships>");
            var data=new XElement(ns+"sheetData");int i=0;
            foreach(IEnumerable row in rows){
                var line=new XElement(ns+"row",new XAttribute("r",++i));int j=0;
                foreach(object cell in row)line.Add(new XElement(ns+"c",new XAttribute("r",Col(j++)+i),new XAttribute("t","inlineStr"),new XElement(ns+"is",new XElement(ns+"t",Convert.ToString(cell)))));
                data.Add(line);
            }
            var sheet=new XElement(ns+"worksheet",new XElement(ns+"cols",new XElement(ns+"col",new XAttribute("min",1),new XAttribute("max",18),new XAttribute("width",24),new XAttribute("customWidth",1))),data);
            Entry(z,"xl/worksheets/sheet1.xml",sheet.ToString(SaveOptions.DisableFormatting));
        }
    }
    static XElement ReadXml(ZipArchiveEntry entry){
        if(entry==null||entry.Length>16000000)throw new InvalidDataException("找不到工作表或文件过大");
        using(var f=entry.Open())using(var reader=XmlReader.Create(f,new XmlReaderSettings{XmlResolver=null,DtdProcessing=DtdProcessing.Prohibit,MaxCharactersInDocument=16000000}))return XElement.Load(reader);
    }
    static List<string[]> ExcelRead(string path){
        using(var z=ZipFile.OpenRead(path)){
            var strings=z.GetEntry("xl/sharedStrings.xml");
            var table=strings==null?new string[0]:ReadXml(strings).Elements(ns+"si").Select(x=>x.Value).ToArray();
            var sheet=ReadXml(z.GetEntry("xl/worksheets/sheet1.xml"));
            var rows=new List<string[]>();
            foreach(var line in sheet.Descendants(ns+"row").Take(20002)){
                var row=new string[18];int j=0;
                foreach(var c in line.Elements(ns+"c")){
                    string address=(string)c.Attribute("r");
                    if(!String.IsNullOrEmpty(address))j=address[0]-'A';
                    if(j<0||j>=18)continue;
                    string value=(string)c.Element(ns+"v")??"",kind=(string)c.Attribute("t");
                    row[j++]=kind=="s"?table[Int32.Parse(value)]:kind=="inlineStr"?c.Value:value;
                }
                rows.Add(row);
            }
            return rows;
        }
    }
    object ReadCalendar(){
        var dlg=new Microsoft.Win32.OpenFileDialog{Filter="日历与工作表|*.ics;*.json;*.csv;*.xlsx"};
        if(dlg.ShowDialog(this)!=true)return null;
        string path=dlg.FileName,kind=Path.GetExtension(path).Substring(1).ToLowerInvariant();
        if(new FileInfo(path).Length>12000000)throw new Exception("导入文件不能超过 12 MB");
        if(kind=="xlsx")return new{kind=kind,rows=ExcelRead(path)};
        return new{kind=kind,text=File.ReadAllText(path)};
    }
    async Task<bool> WriteCalendar(Map m){
        string kind=Get(m,"kind");
        if(!new[]{"csv","xlsx","json","ics","png","pdf"}.Contains(kind))throw new Exception("格式无效");
        var dlg=new Microsoft.Win32.SaveFileDialog{FileName="饺子时间-"+DateTime.Now.ToString("yyyyMMdd")+"."+kind,Filter=kind+"|*."+kind};
        if(dlg.ShowDialog(this)!=true)return false;
        var path=dlg.FileName;var temp=path+"."+Guid.NewGuid().ToString("N")+"."+kind;
        if(kind=="xlsx")ExcelWrite(temp,(IEnumerable)m["rows"]);
        else if(kind=="pdf"){
            var options=web.CoreWebView2.Environment.CreatePrintSettings();
            options.Orientation=CoreWebView2PrintOrientation.Landscape;options.ShouldPrintBackgrounds=true;
            if(!await web.CoreWebView2.PrintToPdfAsync(temp,options))throw new Exception("PDF 导出失败");
        }else if(kind=="png"){
            using(var stream=File.Create(temp))await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,stream);
        }else File.WriteAllText(temp,Get(m,"text"),new UTF8Encoding(kind=="csv"));
        if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);return true;
    }
}
