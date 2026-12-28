param([switch]$Test, [string]$JdkHome=$env:JAVA_HOME, [string]$SdkHome=$env:ANDROID_HOME,
      [string]$BuildToolsVersion='36.0.0')
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$sdk="build\android-sdk"
$jdk=$JdkHome
if(!$jdk -and (Test-Path $sdk)){
    $jdk=(Get-ChildItem $sdk -Directory -Filter 'jdk-17*'|Select-Object -First 1).FullName
}
if($SdkHome){
    $bt=Join-Path $SdkHome "build-tools\$BuildToolsVersion"
    $lib=Join-Path $SdkHome 'platforms\android-36\android.jar'
}else{
    $bt="$sdk\build-tools_r36_windows\android-16"
    $lib="$sdk\platform-36_r02\android-36\android.jar"
}
if(!$jdk -or !(Test-Path -LiteralPath "$jdk\bin\javac.exe")){throw 'Set JAVA_HOME or -JdkHome to a JDK 17 installation.'}
if(!(Test-Path -LiteralPath "$bt\aapt2.exe") -or !(Test-Path -LiteralPath $lib)){throw 'Set ANDROID_HOME or -SdkHome and install platform 36 and the specified Android build tools.'}
$dest="build\android"
$apk="$PWD\JiaoChrono-2.0.3-Android.apk"
if($Test){
    $dest="build\android-tests"
    $apk="$PWD\$dest\Smoke.apk"
}
function Invoke-AndroidTool($exe){ & $exe @args; if($LASTEXITCODE -ne 0){throw "Failed $exe $LASTEXITCODE"} }
foreach($folder in 'classes','gen','dex','images','assets','res\drawable-nodpi','res\raw'){New-Item -ItemType Directory -Force "$dest\$folder" | Out-Null}
if($Test){
    Invoke-AndroidTool "$bt\aapt2.exe" link -I $lib -o "$dest\base.apk" --manifest android\tests\AndroidManifest.xml
    $src=@("android\tests\Smoke.java")
}else{
Add-Type -AssemblyName System.Drawing
foreach($name in 'icon','assistant','empty'){
    $image=[Drawing.Image]::FromFile("$PWD\assets\$name.png")
    $width=@{icon=432;assistant=360;empty=660}[$name]
    $bmp=[Drawing.Bitmap]::new($width,([int]($width*$image.Height/$image.Width)))
    $g=[Drawing.Graphics]::FromImage($bmp);$g.InterpolationMode='HighQualityBicubic';$g.DrawImage($image,0,0,$width,$bmp.Height)
    $bmp.Save("$PWD\$dest\images\$name.png",[Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose();$bmp.Dispose();$image.Dispose()
}
Copy-Item "$dest\images\icon.png" "$dest\res\drawable-nodpi\brand.png" -Force
Copy-Item assets\lucide-license.txt "$dest\assets" -Force
Invoke-AndroidTool node android\bundle.js
Invoke-AndroidTool "$bt\aapt2.exe" compile --dir android\res -o "$dest\ui.zip"
Invoke-AndroidTool "$bt\aapt2.exe" compile --dir "$dest\res" -o "$dest\media.zip"
Invoke-AndroidTool "$bt\aapt2.exe" link -I $lib -o "$dest\base.apk" --manifest android\AndroidManifest.xml --java "$dest\gen" -A "$dest\assets" "$dest\ui.zip" "$dest\media.zip"
$src=Get-ChildItem android\src,"$dest\gen" -Filter '*.java' -File -Recurse | ForEach-Object {$_.FullName}
}
Invoke-AndroidTool "$jdk\bin\javac.exe" -encoding UTF-8 -source 8 -target 8 '-J-Duser.language=en' -bootclasspath "$lib;$bt\core-lambda-stubs.jar" -d "$dest\classes" @src
Invoke-AndroidTool "$jdk\bin\jar.exe" cf "$dest\java.jar" -C "$dest\classes" .
Invoke-AndroidTool "$jdk\bin\java.exe" -cp "$bt\lib\d8.jar" 'com.android.tools.r8.D8' --release --min-api 26 --lib $lib --output "$dest\dex" "$dest\java.jar"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z=[IO.Compression.ZipFile]::Open("$PWD\$dest\base.apk",'Update')
try{[void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z,"$PWD\$dest\dex\classes.dex",'classes.dex')}finally{$z.Dispose()}
Invoke-AndroidTool "$bt\zipalign.exe" -f -P 16 4 "$dest\base.apk" "$dest\aligned.apk"
$key="$PWD\android\.signing"
New-Item -ItemType Directory -Force $key | Out-Null
$store="$key\release.p12"
$pass="$key\pass.dpapi"
if(!(Test-Path $pass)){
    if(Test-Path $store){throw 'Missing signing password'}
    $secure=ConvertTo-SecureString -String ([Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(36))) -AsPlainText -Force
    ConvertFrom-SecureString $secure | Set-Content -LiteralPath $pass
}
$secret=ConvertTo-SecureString (Get-Content $pass -Raw).Trim()
try{
    $env:JC_STORE_PASS=[Net.NetworkCredential]::new('',$secret).Password
    if(!(Test-Path $store)){Invoke-AndroidTool "$jdk\bin\keytool.exe" -genkeypair -alias jiaochrono -keyalg RSA -keysize 3072 -validity 10950 -storetype PKCS12 -keystore $store '-storepass:env' JC_STORE_PASS -dname 'CN=JiaoChrono Android, O=JiaoChrono'}
    Invoke-AndroidTool "$jdk\bin\java.exe" -jar "$bt\lib\apksigner.jar" sign --ks $store --ks-key-alias jiaochrono --ks-pass env:JC_STORE_PASS --v4-signing-enabled false --out $apk "$dest\aligned.apk"
}finally{$env:JC_STORE_PASS=$null}
Invoke-AndroidTool "$jdk\bin\java.exe" -jar "$bt\lib\apksigner.jar" verify --verbose --print-certs $apk
Get-FileHash $apk | Format-List
