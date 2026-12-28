# 饺子时间 · 源码与构建

[返回项目首页](../README.md) · [Android 使用指南](../Android/README.md) · [Windows 使用指南](../Windows/README.md) · [正式安装包](https://github.com/Plus-2026/JiaoChrono/releases)

这里提供 Android 2.0.3、Windows 2.0.1 和两端共用的日历代码。两端共用日期计算、重复任务、规划、项目及模型指令逻辑，分别由 Android WebView 和 Windows WebView2 提供界面。移动端在打包时追加触控布局和原生消息接口。

| 位置 | 主要内容 |
| --- | --- |
| [src/core.js](src/core.js) | 日期、重复周期、本地排程、记忆和模型返回值校验 |
| [src/](src/) | 共用 HTML、样式、日历视图、任务编辑、复盘、格式转换及 Windows 原生代码 |
| [src/App.cs](src/App.cs) · [src/Desktop.cs](src/Desktop.cs) · [src/Alarm.cs](src/Alarm.cs) · [src/Files.cs](src/Files.cs) | Windows 程序入口、托盘与快捷键、提醒窗口、文件操作 |
| [android/src/](android/src/) · [android/res/](android/res/) | Android 本地存储、模型接口、闹钟、通知、悬浮窗和组件 |
| [android/web/](android/web/) · [android/bundle.js](android/bundle.js) | 触控操作、手机布局、消息桥和资源打包 |
| [installer/](installer/) | Windows 安装向导、MSI 打包和安装测试 |
| [assets/](assets/) · [vendor/](vendor/) | 应用图标与插画、Lucide 图标、WebView2 SDK 运行组件及声明 |
| [tests/](tests/) · [android/tests/](android/tests/) | 核心逻辑、界面布局、桌面端及 Android 测试 |

## 准备环境

以下命令使用 Windows x64 和 PowerShell 7。先进入仓库的 `source` 目录。共用逻辑测试与安卓打包需要 Node.js 22 或更新版本，无需安装 npm 包。

```powershell
Set-Location source
node --test tests/core.test.js tests/v2.test.js
```

## Windows 2.0.1

需要系统的 .NET Framework 4.8 x64 编译器、Windows Installer 和 makecab。程序运行需要 Microsoft Edge WebView2 Runtime。仓库包含构建所用的 WebView2 SDK 1.0.2903.40 中的三个 DLL。

```powershell
./build.ps1
```

输出为 `JiaoChrono-2.0.1-Setup-x64.exe`。脚本生成图标和内嵌页面，编译 WPF 客户端，再打包当前用户安装的 MSI 和安装向导。此流程不会为 EXE 添加 Authenticode 签名。

运行 `./build.ps1 -Test` 可生成独立的 `build/smoke/JiaoChrono.exe`。在交互式桌面启动该测试程序会打开测试窗口并模拟提醒，使用 `build/test-profile` 和本地模拟接口。结果写入 `build/smoke.log`。安装与卸载测试请在单独的测试环境运行。

## Android 2.0.3

使用 JDK 17 和 Android SDK，安装 SDK Platform 36、Build Tools 36.0.0。设置 `JAVA_HOME` 指向 JDK 根目录，`ANDROID_HOME` 指向 Android SDK 根目录。构建脚本直接调用 aapt2、javac、D8、zipalign 和 apksigner。

```powershell
./android/build.ps1
```

也可传入 `-JdkHome`、`-SdkHome` 和 `-BuildToolsVersion` 指定本机工具。最低运行版本为 Android 8.0（API 26）。输出为 `JiaoChrono-2.0.3-Android.apk`。

**自建包使用独立签名。** 首次构建会在 `android/.signing/` 生成本机签名库和受当前 Windows 用户保护的口令文件。不要提交或分享这个目录。正式发布密钥不在仓库中。自建包无法直接覆盖使用正式密钥签名的版本，建议使用空白模拟器测试。需要卸载原应用时，请先导出日程。

- `node tests/mobile-status.cjs` 在打包后检查日、周、月视图中的状态标签。需要 Chrome，可用 `CHROME_PATH` 指定可执行文件。测试使用本地演示数据和独立浏览器配置。
- `./android/build.ps1 -Test` 生成 `build/android-tests/Smoke.apk`。先安装同一套本地密钥签名的应用和测试包，再在空白模拟器运行 `adb -s <模拟器编号> shell am instrument -w com.jiaochrono.tests/.Smoke`。测试会修改模拟器内的日程。

## 版本与数据

公开的构建脚本增加了标准 Android SDK 路径参数。状态布局测试仅依赖本次公开的安卓界面。生成的安装包可能因签名、打包时间和工具版本而与正式附件有不同的校验值。请使用各平台使用指南中的 SHA-256 核对从 Releases 下载的文件。

源码中包含用于测试的虚构日程、回环地址和占位密钥。日历的本地管理与排程不需要 API Key。需要模型时从应用设置中配置。不要将密钥、个人日历、用户配置、签名材料或带有私人内容的日志提交到仓库。

## 第三方组件与许可

- WebView2 SDK 1.0.2903.40 随附 [Microsoft 许可](vendor/LICENSE.txt) 和 [第三方声明](vendor/NOTICE.txt)。
- [glyphs.json](assets/glyphs.json) 使用 Lucide 0.468.0 的图标，见 [Lucide 许可声明](assets/lucide-license.txt)。
- 应用图标和插画使用图像生成工具制作。

本次公开源码供查阅，项目自有代码和美术资源暂未指定开源许可证。第三方组件保留各自的许可及声明。
