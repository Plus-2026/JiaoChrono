param([switch]$Wizard,[switch]$Upgrade)
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$install=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\JiaoChronoTest'
$shortcuts=@('DesktopDirectory','Programs') | ForEach-Object {Join-Path ([Environment]::GetFolderPath($_)) '饺子时间 JiaoChronoTest.lnk'}
$id='{465D13B5-7716-4032-A762-AC521CAAAE47}'
$arp="HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$id"
$start=Join-Path ([Environment]::GetFolderPath('Startup')) 'JiaoChronoTest-Tray.lnk'
$wi=New-Object -ComObject WindowsInstaller.Installer
function Get-ProbeState { $wi.GetType().InvokeMember('ProductState','GetProperty',$null,$wi,@($id)) }
if((Get-ProbeState) -ne -1){throw 'Test product already installed'}
foreach($p in @($install,$arp,$start,'HKCU:\Software\JiaoChronoTest\Setup')+$shortcuts){if(Test-Path -LiteralPath $p){throw "Test path exists: $p"}}
function Invoke-TestMsi([string]$options){
    $p=Start-Process -FilePath "$env:windir\system32\msiexec.exe" -ArgumentList "$options /qn /norestart" -WindowStyle Hidden -PassThru -Wait
    if($p.ExitCode -ne 0){throw "Windows Installer exit $($p.ExitCode)"}
}
$ok=$false
$previous='{37E85044-3942-426E-A4DC-DF7AAC367630}'
$oldInstalled=$false
function Get-PreviousState { $wi.GetType().InvokeMember('ProductState','GetProperty',$null,$wi,@($previous)) }
try{
    if($Upgrade){
        if(!$Wizard -or (Get-PreviousState) -ne -1){throw 'Upgrade requires -Wizard and no previous test install'}
        Invoke-TestMsi '/i "build\diagnosis\previous\build\msiTest\JiaoChronoTest.msi" ADDLOCAL=Core,Desktop /L*v "build\previous.log"'
        $oldInstalled=$true
        if((Get-PreviousState) -ne 5){throw 'Previous test install failed'}
    }
    if($Wizard){
        $p=Start-Process -FilePath '.\JiaoChrono-2.0.1-Setup-x64Test.exe' -ArgumentList '--probe' -WindowStyle Hidden -PassThru -Wait
        if($p.ExitCode -ne 0){throw "Setup exit $($p.ExitCode)"}
    }else{
        Invoke-TestMsi '/i "build\msiTest\JiaoChronoTest.msi" ADDLOCAL=Core,Desktop /L*v "build\probe.log"'
    }
    $ok=$true
    if((Get-ProbeState) -ne 5){throw 'Product not registered'}
    if($Upgrade -and (Get-PreviousState) -ne -1){throw 'Previous product still installed'}
    $name=$wi.GetType().InvokeMember('ProductInfo','GetProperty',$null,$wi,@($id,'InstalledProductName'))
    $version=$wi.GetType().InvokeMember('ProductInfo','GetProperty',$null,$wi,@($id,'VersionString'))
    Write-Output "Windows Installer: $name $version"
    if($name -ne '饺子时间 JiaoChronoTest' -or $version -ne '2.0.1'){throw 'Unexpected product'}
    $packed='5B31D564617723047A26CA25C1AAEA74'
    $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    Get-ItemProperty -LiteralPath $arp,"HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Installer\UserData\$sid\Products\$packed\InstallProperties" -ErrorAction SilentlyContinue | Select-Object DisplayName,UninstallString
    foreach($file in (Get-ChildItem -LiteralPath '.\build\release' -File)){
        if((Get-FileHash -LiteralPath $file.FullName).Hash -ne (Get-FileHash -LiteralPath (Join-Path $install $file.Name)).Hash){throw "Mismatch $file"}
    }
    Write-Output 'Files OK'
    $shell=New-Object -ComObject WScript.Shell
    foreach($p in $shortcuts){
        $link=$shell.CreateShortcut($p)
        if($link.TargetPath -ne (Join-Path $install JiaoChrono.exe)){throw "Unexpected shortcut $p -> $($link.TargetPath)"}
    }
    Write-Output 'Shortcuts OK'
    if($Wizard){
        $p=Start-Process -FilePath '.\JiaoChrono-2.0.1-Setup-x64Test.exe' -ArgumentList '--probe' -WindowStyle Hidden -PassThru -Wait
        if($p.ExitCode -ne 0){throw "Repair exit $($p.ExitCode)"}
        if(!(Test-Path -LiteralPath "$install\JiaoChrono.exe")){throw 'Repair incomplete'}
        Write-Output 'Repair OK'
        Invoke-TestMsi "/x $id /L*v build\probe-uninstall.log"
        $ok=$false
        if(Test-Path -LiteralPath $shortcuts[0]){throw 'Desktop link not removed'}
        Invoke-TestMsi '/i "build\msiTest\JiaoChronoTest.msi" ADDLOCAL=Core /L*v "build\probe-core.log"'
        $ok=$true
        if((Test-Path -LiteralPath $shortcuts[0]) -or !(Test-Path -LiteralPath $shortcuts[1])){throw 'Optional shortcut failed'}
        Write-Output 'Start Menu only OK'
    }
}finally{
    if($ok -or (Test-Path -LiteralPath $arp)){Invoke-TestMsi "/x $id /L*v build\probe-uninstall.log"}
    if($oldInstalled -and (Get-PreviousState) -eq 5){Invoke-TestMsi "/x $previous /L*v build\previous-uninstall.log"}
}
foreach($p in @($install,$arp,$start)+$shortcuts){if(Test-Path -LiteralPath $p){throw "Failed cleanup: $p"}}
if((Get-ProbeState) -ne -1){throw 'Test product still registered'}
Write-Output 'Uninstall OK'
