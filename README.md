# 金刻 · AURUM

一个始终置顶的透明黄金桌宠。收起时只有小金块、报价、行情状态和设置入口，占用 **222 × 56** 个逻辑像素，没有整块面板背景。默认看 **XAU/USD 现货、美元/金衡盎司**；币种（美元 / 人民币）与重量（盎司 / 克）可独立设置。无账号、无 API 密钥、无后台服务器。

## 直接使用

- **macOS 12+（Apple 芯片 / Intel）**：在 `dist` 双击 `金刻.app`；需要长期使用可拖入“应用程序”。这是本地 ad-hoc 签名构建，并未做 Apple 公证。菜单栏也可找回或退出悬浮窗。
- **Windows 10/11 x64**：完整解压 `dist/Aurum-Windows-x64.zip`，运行 `Aurum.exe`。保留旁边的 `web`、`runtimes` 和 DLL 文件。需要 .NET Framework 4.8 与 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)；程序未做 Authenticode 签名。
- **Android 8+**：安装 `dist/金刻-Android.apk`（测试签名），使用支持现代 JavaScript 的 Android System WebView。在应用内点“前往授权”，允许“显示在其他应用的上层”后返回。如果系统展示的是应用列表，先选“金刻”。从通知或设置可停止前台服务；不默认开机启动。

## 操作

拖动小金块移动桌宠。点价格右侧的调节图标选择币种、重量单位和刷新间隔，设置立即生效并保存在本机。旧版本升级后沿用原币种与间隔，单位默认为金衡盎司。点返回箭头收起详情，回到展开前的桌宠位置。

桌面端右键报价（Mac 也可按 Control 点按），安卓长按报价，也可以直接点价格。切换 **分时 / 日 K / 周 K / 月 K**。分时是最近一个交易时段的分钟价格折线：点选、滑动或按左右方向键查看北京时间和对应金价。切到 K 线后，鼠标移过或手指点选蜡烛，查看日期、开盘、最高、最低、收盘及本柱涨跌。绿涨红跌。图表固定用美元，跟随所选重量单位换算纵轴与开高低收，不会用今天的汇率改写过往历史。

## 行情口径

- **现货金价**：[Gold API](https://gold-api.com/llms.txt) 的 `GET /price/XAU`。默认每 30 秒查询一次，也可设 60 或 120 秒。显示数据源 `updatedAt` 对应的本地时间，不以设备请求时间冒充成交时间。
- **重量单位**：采用金衡盎司（不是常衡盎司）。1 金衡盎司 = 31.1034768 克；人民币/克 = 美元/金衡盎司 × USD/CNY ÷ 31.1034768。缓存始终保存源单位，显示时才舍入。
- **盘中汇率**：[中国银行外汇牌价](https://www.boc.cn/sourcedb/whpj/) 每 60 秒查询一次，使用在岸美元现汇买入价与卖出价的平均数（非“中行折算价”，非离岸 CNH）。因牌价以每 100 美元为单位，**USD/CNY = (现汇买入价 + 现汇卖出价) / 200**。人民币/盎司 = 美元/盎司 × USD/CNY。设置显示汇率及其独立发布时间。它是银行公布的盘中参考报价，不是逐笔外汇成交价或个人可执行换汇价。
- **分时走势**：[新浪财经伦敦金现货（XAU）](https://finance.sina.com.cn/futures/quotes/XAU.shtml) 的分钟报价，按源交易时段展示，不在北京时间零点截断。打开分时页后每分钟查询，关闭后停止；已有的分钟点首次打开即可加载，无需一直运行桌宠。显示所选报价、相对首个分钟点的涨跌、所有分钟报价的最高和最低（不是逐笔极值）。缺失的分钟不补点；最新源时间超过 5 分钟提示延迟或休市。断网显示缓存日期，首次失败可重试。与 K 线一样固定用美元、跟随盎司/克，不与不同来源的即时价拼接。
- **历史 K 线**：[Forex Software Historical Data](https://data.forexsb.com/) 提供的 Dukascopy XAUUSD 半小时 OHLC。按 **UTC** 聚合为日、周（周一开始）、自然月，使用首开、最高、最低、末收；不填造休市蜡烛。每个周期最近 36 根。历史数据与即时金价来自不同供应商；历史图不具有逐笔实时性。首次打开 K 线需下载历史文件（约 3 MB），之后复用日线缓存一小时。图底部列出最后一根源 M30 的起始时间，最新周期可能未收盘。
- **断网与休市**：保留本机最后一次成功的数据；失败标为缓存，金价超过 5 分钟或人民币模式下汇率超过 30 分钟标为延迟。没有数据时显示不可用，首次没取到汇率时不显示虚构的人民币价格。无模拟行情。

## 源码与构建

`web` 保存共用界面、解析、聚合与状态逻辑。`native` 是三个原生置顶窗口宿主。宿主仅对固定的中行和新浪分时地址代取数据；没有通用网络代理。应用只在本机保存设置和缓存。

- macOS：安装 Xcode Command Line Tools 后执行 `./scripts/build-mac.sh`。
- Windows：安装 .NET SDK 后在 PowerShell 中执行 `./scripts/build-windows.ps1`。工程面向 .NET Framework 4.8，首次构建经 NuGet 还原微软官方依赖。
- Android：使用 JDK 17 或 21、Gradle 8.14.4、Android SDK Platform 36 和 Build Tools 35.0.0。设置 `ANDROID_HOME`（或 `native/android/local.properties` 的 `sdk.dir`），运行 `./scripts/build-android.sh`。也可用 Android Studio 打开 `native/android`，选择 `:app:assembleDebug`。如用于正式发布，请另行配置并保存自己的发布签名。
- 浏览器开发预览（不是悬浮窗）：Node.js 20+ 执行 `node scripts/preview.mjs` 后访问 `http://127.0.0.1:8787`，并把预览窗口缩窄。仅开发时用到此回环服务，三个安装包均不依赖它。

## 验证

`node --test tests/*.test.cjs` 检查行情校验、汇率单位/时区、缺失值、跨周跨月聚合以及二进制历史格式。`./scripts/test-mac.sh` 会启动独立应用标识的临时测试窗，使用真实网络检查四种计价组合、单位偏好、分时价格与选点、三种 K 线的单位及布局，保存截图后退出。构建输出位于 `dist`，测试输出位于 `build`。

本次已验证 macOS 原生运行、Windows x64 编译及 Android APK 构建；Windows、Android 还需目标设备上的交互验收。
