# 导出与验收记录（本机 Mac）

- Godot：`4.8.stable.official.6b1d9928d`
- 物理测试：`scenes/tests/physics.tscn` → `TEST_OK`
- 冒烟截图（压缩版）：`docs/screenshots/`
- macOS 导出：本机生成 `export/macos/花园王国.app`（universal Mach-O，约 142MB 可执行文件）
- Windows 导出：本机交叉生成 `export/windows/花园王国.exe`（约 175MB，嵌入 pck）
- 二进制默认不进 Git（见 `.gitignore`），需要时在本机按 `README.md` 再导出
- **未验收**：真实 Windows 安装、运行、手柄（当前环境是 macOS）
- Electron／React 树仍在仓库根目录，未删除
