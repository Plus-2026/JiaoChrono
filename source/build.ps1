param([switch]$Test)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
Add-Type -AssemblyName System.Drawing
$dest = if ($Test) {'build\smoke'} else {'build\release'}
New-Item -ItemType Directory -Path 'build',$dest -Force | Out-Null
Copy-Item vendor\*.dll $dest -Force
Get-Content vendor\LICENSE.txt,vendor\NOTICE.txt,assets\lucide-license.txt -Encoding UTF8 | Set-Content "$dest\ThirdPartyNotices.txt" -Encoding UTF8
function Get-ScaledPng([string]$file,[int]$width,[int]$height){
    $img=[Drawing.Image]::FromFile((Resolve-Path $file).Path)
    $bmp=[Drawing.Bitmap]::new($width,$height)
    $gr=[Drawing.Graphics]::FromImage($bmp)
    $gr.InterpolationMode='HighQualityBicubic'
    $gr.PixelOffsetMode='HighQuality'
    $gr.DrawImage($img,0,0,$width,$height)
    $ms=[IO.MemoryStream]::new()
    $bmp.Save($ms,[Drawing.Imaging.ImageFormat]::Png)
    $gr.Dispose();$bmp.Dispose();$img.Dispose()
    $bytes=$ms.ToArray();$ms.Dispose()
    return ,$bytes
}
$sizes=16,24,32,48,64,128,256
$writer=[IO.BinaryWriter]::new([IO.File]::Create("$PSScriptRoot\assets\JiaoChrono.ico"))
$writer.Write([int16]0);$writer.Write([int16]1);$writer.Write([int16]$sizes.Count)
$offset=6+16*$sizes.Count
$images=foreach($size in $sizes){
    $png=Get-ScaledPng 'assets\icon.png' $size $size
    $writer.Write([byte]($size%256));$writer.Write([byte]($size%256));$writer.Write([int16]0)
    $writer.Write([int16]1);$writer.Write([int16]32);$writer.Write([int]$png.Length);$writer.Write([int]$offset)
    $offset+=$png.Length
    ,$png
}
foreach($png in $images){$writer.Write([byte[]]$png)}
$writer.Close()
$logo=[Convert]::ToBase64String($images[5])
$helper=[Convert]::ToBase64String((Get-ScaledPng 'assets\assistant.png' 360 360))
$art=[Convert]::ToBase64String((Get-ScaledPng 'assets\empty.png' 660 440))
function Read-Source($file){Get-Content $file -Raw -Encoding UTF8}
$lib="const mascot='data:image/png;base64,$helper',brand='data:image/png;base64,$logo',emptyArt='data:image/png;base64,$art',glyphs="+(Read-Source 'assets\glyphs.json')+";"
$sources='app','panels','workspace','exchange','events'
$scripts=($sources | ForEach-Object {Read-Source "src\$_.js"}) -join "`n"
$html=(Read-Source 'src\index.html').Replace('/*LIB*/',$lib).Replace('/*STYLE*/',((Read-Source 'src\style.css')+(Read-Source 'src\new.css'))).Replace('/*CORE*/',(Read-Source 'src\core.js')).Replace('/*APP*/',$scripts)
Set-Content 'build\app.html' -Value $html -Encoding UTF8
$fx="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$refs=@('System.dll','System.Core.dll','System.Security.dll','System.Net.Http.dll','System.Web.Extensions.dll','System.Drawing.dll','System.Windows.Forms.dll','System.Xaml.dll','System.Xml.dll','System.Xml.Linq.dll','System.IO.Compression.dll','System.IO.Compression.FileSystem.dll',"$fx\WPF\WindowsBase.dll","$fx\WPF\PresentationCore.dll","$fx\WPF\PresentationFramework.dll",'vendor\Microsoft.Web.WebView2.Core.dll','vendor\Microsoft.Web.WebView2.Wpf.dll')
$arguments=@('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/win32icon:assets\JiaoChrono.ico','/resource:build\app.html,app.html',"/out:$dest\JiaoChrono.exe")
foreach($ref in $refs){$arguments+="/reference:$ref"}
if($Test){$arguments+='/define:TEST';$arguments+='tests\Smoke.cs'}else{$arguments+='/define:INSTALLED';$arguments+='/reference:Microsoft.CSharp.dll'}
& "$fx\csc.exe" @arguments src\App.cs src\Alarm.cs src\Desktop.cs src\Files.cs
if($LASTEXITCODE -ne 0){throw 'Compilation failed'}
if(!$Test){
    if(Test-Path '使用说明.md'){Copy-Item '使用说明.md' $dest}
    & "$PSScriptRoot\installer\package.ps1"
}
Get-Item "$dest\JiaoChrono.exe" | Select-Object FullName,Length
