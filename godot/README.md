# 花园王国 · Godot 4.8（2.5D 跳台）

用 **Godot 4.8 stable** 重写的跳台冒险主流程。目标是 Mac 开发、导出 macOS / Windows，最终发行物不再依赖 Electron / React。

## 和仓库里 Electron 版的关系

- 仓库根目录的 Electron + React + Three.js 实现**仍保留**，可继续对照玩法与素材。
- 本目录 `godot/` 是新的主实现路径：逻辑、渲染、音频、输入、存档、桌面导出都由 Godot 负责。
- **尚未删除** Electron 相关代码与打包脚本。等本工程覆盖完整跳台主流程并经用户确认后，再收掉双重架构。
- 当前分支不要合并进 `main` 前，请先审阅本 PR。

## 已覆盖的玩法

- 首页 → 世界地图（9 地标）→ 选角色（爸爸／妈妈／姐姐／妹妹）→ 出发
- 横版移动、跳跃、土狼时间、跳跃缓冲、全员二段跳（妹妹更高）
- 物理常量对齐 `src/game/physics.js`：`speed 6 / gravity 23 / jump 12.6 / coyote 0.14 / buffer 0.16`，120 Hz
- 命数 + 血条（默认 5 命 × 100 血）；掉坑回最后站稳处；死亡弹窗「从这里继续／重来」
- 三把基础武器：近战光刀、圆月弯刀、回旋星镖；`J` 攻击，`Q` 切换
- 小怪巡逻、拾取物、通关旗；暂停／存档（`user://garden_kingdom_run.json`）
- 爸爸护盾、角色彩笔立绘与霞鹜文楷 UI

## 2.5D 表现

- 正交相机略抬高俯视，平台有厚度与岩层条纹
- 前景雾底、中景树与装饰岛、远景山与女儿原画轮播底图
- 方向光 + 补光、雾与轻微 bloom、环境粒子
- 视觉纵深参考用户提供的 2.5D 分层图（Fantazmo 作品仅作空间参考，**不使用其素材，也不声称是本项目原画**）

## 音效版权

- 战斗音效为工程内合成 WAV，**不包含** FC《忍者龙剑传》／Tecmo 1991 素材。
- 字体：霞鹜文楷，见 `assets/fonts/OFL.txt`。

## 本机打开（macOS）

1. 安装 Godot **4.8.stable**（本机可放在 `~/Tools/Godot/Godot.app`）。
2. 打开编辑器，**导入**本目录：`/Users/itjun/iLearn/itjun-fairy-tale/godot`。
3. 或命令行：

```sh
GODOT="$HOME/Tools/Godot/Godot.app/Contents/MacOS/Godot"
"$GODOT" --path /Users/itjun/iLearn/itjun-fairy-tale/godot
```

## 测试与冒烟

```sh
GODOT="$HOME/Tools/Godot/Godot.app/Contents/MacOS/Godot"
cd /Users/itjun/iLearn/itjun-fairy-tale/godot
"$GODOT" --headless --path . --scene res://scenes/tests/physics.tscn
# 带窗口截图（headless 没有真像素）
"$GODOT" --path . -- --smoke
```

截图写到 `export/screenshots/`。

## 导出

导出模板需为 **4.8.stable**。预设见 `export_presets.cfg`：

```sh
mkdir -p export/macos export/windows
"$GODOT" --headless --path . --export-release "macOS" export/macos/花园王国.app
"$GODOT" --headless --path . --export-release "Windows Desktop" export/windows/花园王国.exe
```

## 验收边界

| 项 | 状态 |
| --- | --- |
| Godot 4.8 可玩主流程 | 本 PR 覆盖 |
| macOS 导出 | 在本机 Mac 构建 |
| Windows 导出包 | 在本机 Mac 交叉导出 |
| 真实 Windows 安装／运行／手柄 | **未验收**（当前环境是 Mac） |
| 完整房间肉鸽／首领／小店／全部机关 | 尚未从 Electron 全量搬完；关卡为按主题生成的分层 2.5D 长关 |
| Electron 代码删除 | **未删**，见上文 |
