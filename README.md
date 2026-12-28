<p align="center">
  <img src="./media/icon.png" width="88" height="88" alt="饺子时间的饺子时钟图标">
</p>
<h1 align="center">饺子时间 · JiaoChrono</h1>
<p align="center"><strong>把固定日程放进日历，让弹性待办找到合适的空档。</strong></p>
<p align="center">
  <a href="https://github.com/Plus-2026/JiaoChrono/releases/download/android-v2.0.3/JiaoChrono-2.0.3-Android.apk"><img src="./media/android.svg" width="208" alt="下载 Android 2.0.3 APK"></a>
  &nbsp;
  <a href="https://github.com/Plus-2026/JiaoChrono/releases/download/windows-v2.0.1/JiaoChrono-2.0.1-Setup-x64.exe"><img src="./media/windows.svg" width="208" alt="下载 Windows 2.0.1 EXE"></a>
</p>
<p align="center">
  <a href="./Android/README.md">安卓使用指南</a>　·　<a href="./Windows/README.md">Windows 使用指南</a>　·　<a href="#安装与迁移">安装与迁移</a>　·　<a href="https://github.com/Plus-2026/JiaoChrono/releases">发行记录</a>　·　<a href="./source/README.md">源码与构建</a>
</p>

![饺子时间双端界面。左侧为 Windows 当日清单，右侧为 Android 月历，均展示 4 月 14 日的展览筹备安排。](./media/cover.png)

## 从一场展览开始

周三早上九点开筹备会，画册要在周五前校对完，周末还想留一天去旅行。饺子时间可以把这三件事放在同一份计划里。

| 要安排的事 | 在饺子时间里怎么做 |
| :--- | :--- |
| **09:00 开会** | 新建固定任务，提前 10 分钟提醒。重新规划时，会议时间保持不变。 |
| **周五前校对画册** | 在弹性收件箱填好预计时长和截止日，点「自动规划」，让日历寻找连续的空闲时段。 |
| **周六去旅行** | 把当天标成「旅行」。默认排程会避开这一天，手动安排的车次和住宿仍会显示。 |

## Android · 随手记，随时查

在日视图勾选完成的任务，切到周视图查看班次和出行安排。到了周末，打开「复盘」查看完成数、已排时长和待办。

[![安卓日视图、带夜班和旅行状态的周视图，以及深色模式下的每周复盘](./media/mobile.png)](./media/mobile.png)

[查看任务编辑和助手界面](./Android/README.md#任务编辑与助手)　·　[设置提醒和后台运行](./Android/README.md#提醒与后台运行)

## Windows · 看清一周的空档

在周时间轴上拖动任务块调整时间，拖动下沿改变时长。工作时按 **Ctrl + Alt + J** 就能记下新任务，无需切回主窗口。

| 深色周时间轴 | 饺子助手 |
| :---: | :---: |
| [![Windows 深色周时间轴，以彩色任务块呈现每天的空闲时段](./media/windows-timeline.png)](./media/windows-timeline.png) | [![Windows 右侧的饺子助手对话框，左侧仍可查看当日安排](./media/windows-assistant.png)](./media/windows-assistant.png) |

[浏览月历与项目进度](./Windows/README.md#月历与项目进度)　·　[查看桌面快捷键](./Windows/README.md#快捷键)

## 用一句话安排日程

> 明天上午 9 点开筹备会，提前 10 分钟提醒我，把周六标成旅行。

在「设置 → 模型」连接兼容 Chat Completions 的服务后，从右下角打开饺子助手。助手会直接应用通过校验的变更，理解有误时可撤销。

**AI 可选。** 日历、提醒和本地规划可离线使用。调用模型时，相关指令、近期对话、偏好和日程摘要会发送给你选择的服务商，可能产生费用。

## 安装与迁移

| 平台 | 下载安装包 | 运行要求 | 说明与校验值 |
| :--- | :--- | :--- | :--- |
| Android | [2.0.3 · APK](https://github.com/Plus-2026/JiaoChrono/releases/download/android-v2.0.3/JiaoChrono-2.0.3-Android.apk) | Android 8.0 及以上 | [安装与升级](./Android/README.md#安装与升级) |
| Windows | [2.0.1 · EXE](https://github.com/Plus-2026/JiaoChrono/releases/download/windows-v2.0.1/JiaoChrono-2.0.1-Setup-x64.exe) | Windows 10 / 11 x64、.NET Framework 4.8、WebView2 | [下载与校验](./Windows/README.md#下载与校验) |

两个平台独立编号。下载按钮直达 GitHub Releases 附件。查看 [Android 2.0.3 发行说明](https://github.com/Plus-2026/JiaoChrono/releases/tag/android-v2.0.3) 或 [Windows 2.0.1 发行说明](https://github.com/Plus-2026/JiaoChrono/releases/tag/windows-v2.0.1)。Windows 安装程序未附 Authenticode 数字签名，两个平台的使用指南均提供 SHA-256 校验值。

**换设备时**，在原设备导出「完整日程 · JSON」，到新设备预览后合并。两端数据分别保存在本地，不会自动同步。密钥和个人偏好需要分别设置。

---

本仓库提供安装包、使用指南和[两端共用及各自的源码](./source/)。自有代码暂未指定开源许可证，第三方组件保留各自声明。以上界面使用示例日程，点击图片可查看大图。[反馈问题](https://github.com/Plus-2026/JiaoChrono/issues)时，请注明平台、版本和复现步骤，并遮挡截图中的私人信息。
