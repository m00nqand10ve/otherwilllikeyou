## 青禾 · 桌面版 v0.2.0

Windows 桌面版安装包。用一个很小的 WebView2 外壳运行仓库里的同一套静态页面，
没有 Electron，也没有另写一份游戏。

### 安装

下载 `OurStory-0.2.0-win64-setup.exe`，双击安装。安装到当前用户目录，不需要管理员权限。
安装包未签名，若 SmartScreen 提示，请选择「更多信息 → 仍要运行」。

### 内容

- **故事模式**：第一幕到第四幕的完整 2D 像素故事。
- **小镇**：3D 青禾镇第一人称试玩（和臣视角），可见双手。`WASD` 移动、鼠标看向四周
  （点击锁定，`Esc` 松开）、`C` 靠近凳椅坐下、`E` 交谈、`M` 全镇总览。
- 右侧按钮可随时切换到第三人称。
- 菜单栏可随时在「返回菜单 / 故事模式 / 小镇 · 3D」之间切换。

### 环境

- Windows 10 / 11（64 位）
- Microsoft Edge WebView2 Runtime（Windows 11 自带，Windows 10 一般已随 Edge 安装）
- 全程离线；存档保存在 `%LOCALAPPDATA%\OurStory\WebView2`

### 源码

游戏本体在仓库根目录，3D 小镇在 `game/qinghe-3d/`，桌面外壳在 `desktop/`。
完整说明见 README。
