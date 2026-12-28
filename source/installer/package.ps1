param([switch]$Probe)
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$root=$PWD.Path
$suffix=if($Probe){'Test'}else{''}
$dir="JiaoChrono$suffix"
$stage=Join-Path $root "build\msi$suffix"
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$version='2.0.1'
$appName="饺子时间 JiaoChrono$suffix"
$upgrade=if($Probe){'{60405562-8965-4001-8840-B18702D4F301}'}else{'{3E3D6B19-E928-4413-8648-36871026B625}'}
$product=if($Probe){'{465D13B5-7716-4032-A762-AC521CAAAE47}'}else{'{866D4DAA-7819-4556-B0FE-113CF82ABBAB}'}
$msi=Join-Path $stage "$dir.msi"
$release="$root\JiaoChrono-$version-Setup-x64$suffix.exe"
$engine=New-Object -ComObject WindowsInstaller.Installer
function Invoke-InstallerApi($target,[string]$name,[object[]]$arguments=@(),[string]$mode='InvokeMethod'){
    for($j=0;$j -lt $arguments.Length;$j++){$arguments[$j]=$arguments[$j].PSObject.BaseObject}
    try { $target.GetType().InvokeMember($name,$mode,$null,$target,$arguments) }
    catch { Write-Warning "$name $mode $_"
        $r=$engine.GetType().InvokeMember('LastErrorRecord','GetProperty',$null,$engine,$null)
        if($r){Write-Warning ($r.GetType().InvokeMember('FormatText','InvokeMethod',$null,$r,$null))}
        throw
    }
}
$db=Invoke-InstallerApi $engine 'OpenDatabase' @($msi,3)
$encoding=[Text.Encoding]::GetEncoding(936)
function Add-InstallerTable([string]$table,[string]$fields,[string]$types,[string]$pk,[string[]]$rows){
    $content=($fields,$types,"$table|$pk")+$rows
    $text=($content -join "@NL@").Replace('|',"`t").Replace('~','|').Replace('@NL@',"`r`n")+"`r`n"
    [IO.File]::WriteAllText("$stage\$table.idt",$text,$encoding)
    Invoke-InstallerApi $db 'Import' @($stage,"$table.idt")
}
function Add-InstallerStream($table,$field,$key,$path){
    $view=Invoke-InstallerApi $db 'OpenView' @("INSERT INTO ``$table`` (``Name``, ``$field``) VALUES (?, ?)")
    $record=Invoke-InstallerApi $engine 'CreateRecord' @(2)
    Invoke-InstallerApi $record 'StringData' @(1,$key) 'SetProperty'
    Invoke-InstallerApi $record 'SetStream' @(2,$path)
    Invoke-InstallerApi $view 'Execute' @($record)
    Invoke-InstallerApi $view 'Close'
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($view)
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($record)
}
[IO.File]::WriteAllText("$stage\code.idt","`r`n`r`n936`t_ForceCodepage`r`n",[Text.Encoding]::ASCII)
Invoke-InstallerApi $db 'Import' @($stage,'code.idt')
$meta=Invoke-InstallerApi $db 'SummaryInformation' @(20) 'GetProperty'
$properties=@{1=936;2='Installation Database';3=$appName;4='JiaoChrono';5='Installer';7='x64;2052';9=([guid]::NewGuid().ToString('B').ToUpperInvariant());14=500;15=10;18='JiaoChrono Setup';19=2}
foreach($k in $properties.Keys){Invoke-InstallerApi $meta 'Property' @([int]$k,$properties[$k]) 'SetProperty'}
Invoke-InstallerApi $meta 'Persist'
Add-InstallerTable Property 'Property|Value' 's72|l0' Property @(
    "ProductName|$appName","ProductCode|$product","ProductVersion|$version","UpgradeCode|$upgrade",'ProductLanguage|2052',
    'Manufacturer|JiaoChrono','INSTALLLEVEL|1','ARPPRODUCTICON|app.ico','ARPNOMODIFY|1','ARPNOREPAIR|1',
    'SecureCustomProperties|PREVIOUS;NEWER','MSIRESTARTMANAGERCONTROL|Disable'
)
Add-InstallerTable Directory 'Directory|Directory_Parent|DefaultDir' 's72|S72|l255' Directory @(
    'TARGETDIR||SourceDir','LocalAppDataFolder|TARGETDIR|.','ProgramMenuFolder|TARGETDIR|.','DesktopFolder|TARGETDIR|.',
    'StartupFolder|TARGETDIR|.','Programs|LocalAppDataFolder|Programs',"INSTALLDIR|Programs|JIAOAPP~$dir"
)
Add-InstallerTable Feature 'Feature|Feature_Parent|Title|Description|Display|Level|Directory_|Attributes' 's38|S38|L64|L255|I2|i2|S72|i2' Feature @(
    'Core||饺子时间||1|1|INSTALLDIR|0','Desktop||桌面快捷方式||2|2||0'
)
$guidPart=if($Probe){'BD02'}else{'BE03'}
$files=@('JiaoChrono.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll','ThirdPartyNotices.txt','使用说明.md')
$fileRows=@();$compRows=@();$featureRows=@()
$ddf=@('.OPTION EXPLICIT','.Set CabinetNameTemplate=app.cab','.Set DiskDirectoryTemplate=.','.Set Cabinet=ON','.Set Compress=ON','.Set CompressionType=MSZIP','.Set MaxDiskSize=0')
for($i=0;$i -lt $files.Count;$i++){
    $f=Get-Item -LiteralPath "$root\build\release\$($files[$i])"
    $ext=$f.Extension
    $name="JC$i$ext~"+$f.Name
    $id="F$i"
    $compRows+="C$i|{5EBC2A75-3DB4-4C22-$guidPart-5AAC97B0700$i}|INSTALLDIR|256||$id"
    $featureRows+="Core|C$i"
    $v=if($ext -eq '.exe' -or $ext -eq '.dll'){Invoke-InstallerApi $engine 'FileVersion' @($f.FullName,$false)}else{''}
    $fileRows+="$id|C$i|$name|$($f.Length)|$v||512|$($i+1)"
    Copy-Item -LiteralPath $f.FullName -Destination "$stage\part$i$ext" -Force
    $ddf+="part$i$ext $id"
}
$compRows+="Menu|{7F696E61-0591-4267-$guidPart-B036C531CD08}|ProgramMenuFolder|260||MenuReg"
$compRows+="Desk|{7F696E61-0591-4267-$guidPart-B036C531CD09}|DesktopFolder|260||DeskReg"
$featureRows+='Core|Menu';$featureRows+='Desktop|Desk'
Add-InstallerTable Component 'Component|ComponentId|Directory_|Attributes|Condition|KeyPath' 's72|S38|s72|i2|S255|S72' Component $compRows
Add-InstallerTable FeatureComponents 'Feature_|Component_' 's38|s72' 'Feature_|Component_' $featureRows
Add-InstallerTable File 'File|Component_|FileName|FileSize|Version|Language|Attributes|Sequence' 's72|s72|l255|i4|S72|S20|I2|i2' File $fileRows
Add-InstallerTable Registry 'Registry|Root|Key|Name|Value|Component_' 's72|i2|l255|L255|L0|s72' Registry @(
    "MenuReg|1|Software\$dir\Setup|InstallPath|[INSTALLDIR]|Menu","DeskReg|1|Software\$dir\Setup|Desktop|#1|Desk"
)
Add-InstallerTable Shortcut 'Shortcut|Directory_|Name|Component_|Target|Arguments|Description|Hotkey|Icon_|IconIndex|ShowCmd|WkDir' 's72|s72|l128|s72|s72|S255|L255|I2|S72|I2|I2|S72' Shortcut @(
    "MenuLink|ProgramMenuFolder|JIAO$suffix~$appName|Menu|[#F0]||$appName||app.ico|0|1|INSTALLDIR",
    "DeskLink|DesktopFolder|JIAO$suffix~$appName|Desk|[#F0]||$appName||app.ico|0|1|INSTALLDIR"
)
Add-InstallerTable RemoveFile 'FileKey|Component_|FileName|DirProperty|InstallMode' 's72|s72|L255|s72|i2' FileKey @("StartupLink|Menu|JIAORUN~$dir-Tray.lnk|StartupFolder|2")
Add-InstallerTable Icon 'Name|Data' 's72|v0' Name @()
Add-InstallerStream Icon Data app.ico "$root\assets\JiaoChrono.ico"
Add-InstallerTable Upgrade 'UpgradeCode|VersionMin|VersionMax|Language|Attributes|Remove|ActionProperty' 's38|S20|S20|S255|i4|S255|s72' 'UpgradeCode|VersionMin|VersionMax|Language|Attributes' @(
    "$upgrade|0.0.0|$version||257||PREVIOUS","$upgrade|$version|||2||NEWER"
)
Add-InstallerTable LaunchCondition 'Condition|Description' 's255|l255' Condition @('NOT NEWER|当前系统已安装更新的版本。','VersionNT64 >= 603|请使用 64 位 Windows 10 或更高版本。')
Add-InstallerTable Media 'DiskId|LastSequence|DiskPrompt|Cabinet|VolumeLabel|Source' 'i2|i4|L64|S255|S32|S72' DiskId @('1|6||#app.cab||')
Add-InstallerTable InstallExecuteSequence 'Action|Condition|Sequence' 's72|S255|I2' Action @(
    'FindRelatedProducts||25','LaunchConditions||100','CostInitialize||800','FileCost||900','CostFinalize||1000','MigrateFeatureStates||1200',
    'InstallValidate||1400','InstallInitialize||1500','RemoveExistingProducts||1520','ProcessComponents||1600','UnpublishFeatures||1800',
    'RemoveRegistryValues||2600','RemoveShortcuts||3200','RemoveFiles||3500','InstallFiles||4000','CreateShortcuts||4500',
    'WriteRegistryValues||5000','RegisterUser||6000','RegisterProduct||6100','PublishFeatures||6300','PublishProduct||6400','InstallFinalize||6600'
)
Push-Location $stage
try{
    Set-Content -LiteralPath app.ddf -Value $ddf -Encoding ascii
    & "$env:WINDIR\System32\makecab.exe" /F app.ddf | Out-Null
    if($LASTEXITCODE -ne 0){throw 'Cabinet build failed'}
}finally{Pop-Location}
Add-InstallerStream _Streams Data app.cab "$stage\app.cab"
Invoke-InstallerApi $db 'Commit'
[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($meta)
[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($db)
Get-Item $msi | Select-Object Name,Length
$fx="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$params=@('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/win32icon:assets\JiaoChrono.ico',"/resource:$msi,payload","/resource:assets\icon.png,logo","/resource:assets\assistant.png,assistant","/out:$release")
if($Probe){$params+='/define:PROBE'}
foreach($dll in 'WindowsBase','PresentationCore','PresentationFramework'){$params+="/reference:$fx\WPF\$dll.dll"}
& "$fx\csc.exe" @params /reference:System.Xaml.dll installer\Setup.cs
if($LASTEXITCODE -ne 0){throw 'Setup build failed'}
Get-Item $release | Select-Object Name,Length


