# 花园王国

根据一位 6～8 岁小画家的 11 幅作品制作的亲子游戏。同一套彩笔人物、纸张纹理和霞鹜文楷手写字体贯穿全部玩法，离线可用，字体许可见 `public/fonts/OFL.txt`。

首页直达跳台冒险。六个世界各有一张手绘地图，保留画展、跳台画册、成绩本和选项。

四款怀旧游戏（《中国战机》《小雪人姐妹》《冒险岛》《滚滚弹珠城》）已移出本仓库，独立放在 [itjun-famicom（红白机乐园）](https://github.com/itjun/itjun-famicom)。

[下载安装最新版](https://github.com/itjun/itjun-fairy-tale/releases/latest) · [问题反馈](https://github.com/itjun/itjun-fairy-tale/issues) · [MIT 许可证](LICENSE)

## macOS / Windows 桌面版

Electron 桌面版默认全屏启动，安装后无需 Node 或浏览器，游戏可离线运行；联网时可检查更新。macOS 提供 Apple Silicon / Intel 的 DMG 和 ZIP；Windows 提供 x64 / ARM64 的安装程序。打包产物在 `release/`，不包含家庭 SQLite 数据和测试存档。

- 在「选项 → 窗口」选择窗口、最大化或全屏，游戏会记住显示模式。Windows 用 F11 切换全屏，macOS 用 Control + Command + F。Esc 暂停游戏。
- 关闭窗口、Command + Q 或 Alt + F4 都先保存本局再退出；保存失败会提示留在游戏重试。重复打开只唤起原窗口。
- 成绩存在系统用户数据目录下的 `花园王国/saves/garden.sqlite`：macOS 通常位于 `~/Library/Application Support/`，Windows 通常位于 `%APPDATA%/`。更新应用不覆盖成绩。
- 原生菜单“成绩本”提供备份、导入旧版 SQLite 和打开存档目录。Windows 全屏时按 Alt 可显示菜单，也可先切换窗口。
- 原花园的小成就、贴纸仍保存在应用的本地存储。旧浏览器进度不会自动继承：在网页首页底部“家长工具”导出 JSON，再到桌面版导入；已有成就会合并保留。SQLite 备份仅包含跳台成绩。
- macOS 安装包当前采用本地 ad-hoc 签名，未做 Apple Developer ID 签名和公证；Windows 包未做发布者签名。首次下载时系统可能要求确认开发者来源。Mac 安装后请将应用移到可写的“应用程序”目录，不要在 DMG 中运行；自动更新不会绕过系统首次安装确认。

## 开发与打包

开发环境以 `.nvmrc` 中的 Node **26.13.1** 为最低版本，26.x 中更高版本可以构建。Electron **45.2.3 stable** 自带 Node **24.22.2 LTS**，无需终端用户安装 Node。Electron 没有 LTS 分支，按官方最近三个稳定主版本的支持政策更新。界面用 React **19.3.1** 与 Vite **8.3.5**，画面用 Three.js **0.187.0**，成绩曲线用 Chart.js **4.6.1**，图标用 Phosphor **2.1.10**，版本锁在 lockfile。游戏画面用 Three.js 绘制。

```sh
npm ci
npm start              # 构建并打开 Electron 桌面版
npm run build
npm test               # 并行跑功能检查，再单独跑性能检查，避免计时受其他测试抢占 CPU 影响
npm run test:performance # 满配战斗性能检查，保留单步 P95 < 4ms 的门槛
npm run desktop:test   # 独立临时存档：全屏、真实跳跃、关闭保存、重启检查
npm run pack:mac       # macOS Apple Silicon + Intel
npm run pack:win       # Windows 安装包
```

推荐在对应系统打包。跨平台打包成功不等于目标系统真机验收。GitHub Actions 的发布流程与校验见下文。

应用图标源图为 `build/icon-source.png`，由内置 Image Gen 按彩笔城堡风格生成；`npm run icons` 可重建 ICNS / ICO / PNG 及网页图标，完整提示词见 `docs/asset-prompts-desktop.md`。

## 保留的网页版本

```sh
npm run dev            # 网页开发服务
npm run build
npm run play -- --open # 本机浏览器版本
```

网页版默认只监听 `127.0.0.1:4173`，SQLite 仍位于项目 `data/garden.sqlite`；开发模式首次打开 Electron 时会快照复制此数据库到桌面存档目录，原文件不修改。打包版从“成绩本 → 导入成绩本”导入旧库。

桌面版使用固定 `garden://app` 地址，直接在应用内处理 `/api/`，无需监听 HTTP 端口。渲染进程使用隔离上下文和沙箱，外部网络默认禁用。保留的 Sites worker 不提供 SQLite 接口；原 Sites 文件结构保持完整。

## 首页与世界地图

从世界地图选一个地方，再选一位家人就能出发。首页可以继续上次的冒险。暂停时可以换世界，每张地图单独保存进度。地图设计和游玩图见[六个手绘世界](docs/design/six-worlds/README.md)。

| 世界 | 怎么玩 |
| --- | --- |
| 梦幻森林 | 跳向藤梢的黄绳结，抓住后等藤向前荡高，再跳到对岸 |
| 地下洞穴 | 顺暗河钻入金沙，冲出沙坡碰到亮星时再按跳跃，借光登上高台 |
| 蘑菇王国 | 看准黄色斑点，踩伞边斜弹，踩伞心直上，连跳时记得换边 |
| 冰雪山脉 | 顺雪坡加速，在坡尖跳起，按住跳跃滑翔，松开落到彩旗绳上 |
| 天空岛屿 | 下落时按住跳跃展开滑翔翼，接连借两股风升高，松开落到小岛上 |
| 水晶城堡 | 踩鼓弹起顶响金钟，等琴键翻出来，再沿着亮键跳上楼 |

## 跳台冒险

| 操作 | 键盘 | Xbox 手柄 |
| --- | --- | --- |
| 移动 | A / D 或 ← / → | 左摇杆或十字键 |
| 跳，空中再跳一次 | 空格、W 或 ↑ | A |
| 从单向平台往下跳 | 按住 S 或 ↓ 再按跳 | 摇杆往下再按 A |
| 攻击，按住连发 | J | X |
| 暂停 | Esc 或 P | Menu |

四人的武器都会追踪。爸爸的雪花追血量最多的小怪，妈妈的火球先追高处的小怪，姐姐的飞来骨追前方的小怪，飞到屏幕边再回手，妹妹的小月亮追最近的小怪。四人都能用本世界的动作。攻击碰到小怪或首领的弹丸，两边各消失一发。

每张图有 36 只沿途怪，冰雪山脉有 42 只，其中各有 4 只精英。沿途可以踩、打，也可以跳过去。最后一面小红旗后是[六种首领战](docs/design/six-worlds/combat-rewards.md#六场最终首领战)。换层躲树根、借光躲蟹钳、踩大菇弹翻大王、滑索追雪人、乘风换岛、跟拍顶双钟。看到爱心就能反击，打赢再走到大旗就能过关。

每张图有 8 块主路画片、3 块藏路画片。集齐六张地图的 66 块画片能点亮 11 幅原画。漏掉画片也能到大旗通关。

开局 5 条命。掉坑回到坑边，血条空了扣一条命，从最近的小红旗继续。地图和续关存在本地存储。SQLite 成绩备份不包含这份续关状态。

## 移出去的怀旧游戏

《滚滚弹珠城》《中国战机》《小雪人姐妹》《冒险岛》都已移到独立仓库 [itjun-famicom（红白机乐园）](https://github.com/itjun/itjun-famicom)，那里有各自的说明书、存档、桌面外壳和 GitHub Release。成绩本顶部的「游玩时长」现在只统计跳台冒险的累计。

## 成绩本与 SQLite

首页和应用菜单可以打开“我的成绩本”。每次点击出发进入一关，创建一条记录；暂停、继续、保存重试不会增加次数。中途结束和 0 分游玩也会记录。

- 汇总包含累计分数、次数、最高分、平均分、通关数与游玩时长。
- 支持今天、近 7 天、近 30 天、全部和自定义日期，也可按关卡筛选。
- 曲线按真实游玩开始时间排列，不同颜色代表不同关卡；可切换每日平均。没玩的日期不补零。
- 每日平均按当前电脑时区、各关卡分别计算；超过 1,000 次记录自动用每日平均，明细每页 20 条。
- 汇总与曲线包含进行中、暂停和已结束的记录。未正常退出的记录超过一分钟未更新显示“中途离开”，已经保存的分数仍保留。

收集宝物、击败小怪和经过区域旗子时立即保存，并每 3 秒保存一次时长；暂停、通关、结束和离开时再次保存。只有服务确认写库，界面才显示“积分已保存到这台电脑”。服务断开时会暂存到当前浏览器，保留页面可重试，重新打开游戏也会补存。异常断电仍可能丢失尚未写入或尚未暂存的最后几秒；清理浏览器数据会删除尚未补存的队列。

网页版默认数据库是项目下的 **`data/garden.sqlite`**，首次启动自动创建。SQLite 使用 WAL，运行时可能有 `garden.sqlite-wal` 和 `garden.sqlite-shm`。**备份前先关闭游戏服务，然后复制整个 `data/` 目录。** 升级程序时保留此目录；换电脑时也一起迁移。旧版本没有记录积分，过去的游玩无法追溯。安装包不附带测试成绩。

## 开发与验证

```sh
npm ci
npm run dev -- --port 4173
npm test
npm run build
```

- `src/game/`：跳台的 Three.js 场景、碰撞、战斗、攀爬和存档。
- `shared/courses/` 中的目录、路线和地图构建由游戏与成绩服务共用。
- `src/scores/`：本地待保存队列、成绩查询、Chart.js 曲线和冒险累计游玩时长。
- `server/`：Node HTTP 服务与内置 `node:sqlite`，无需额外数据库安装。
- `data/`：正式成绩；可用环境变量 `GARDEN_DB_PATH` 指定隔离测试库。
- `public/assets/`：彩笔 PNG；`public/artworks/`：原画浏览副本，原始附件未修改。
- `tests/`：关卡可达性、跳台各系统、SQLite、保存队列和 Sites runtime。

原有 `.openai/hosting.json`、`worker/` 和构建脚本保留。`npm run build` 输出 `dist/client` 及 Sites 兼容文件；家庭电脑实际使用 `server/index.mjs` 提供页面和 SQLite API。所有运行资源随包交付，无远程 CDN。

已在本机浏览器验证真实通关、积分写入、关卡切换、统计筛选、断开服务后补存。Windows 真机、长时间运行和手机实体多点触控尚未实测。详细证据见 `design-qa.md`。

## 一键本机构建与启动

安装 `.nvmrc` 指定的 Node LTS 和 Python 3 后，在仓库根目录执行：

```sh
python build.py
# macOS 如果命令名是 python3：
python3 build.py
# 只构建安装，不启动：
python3 build.py --no-launch
# 打包前先跑测试：
python3 build.py --test
```

脚本先认出本机系统和芯片：macOS 在 Rosetta 下仍按 Apple 芯片打包，Windows 即使用 x64 版 Python 也会认到 ARM 芯片。配置里虽然写了两种芯片，这里只打当前这一份。接着让本游戏旧进程保存退出，等待 15 秒后仅强制结束仍存活的项目进程，再执行 `npm ci`、构建、打包并安装。默认不跑测试；加上 `--test` 才会在打包前执行 `npm test`。macOS 生成当前芯片的 DMG 和 ZIP，安装到可写的 `/Applications`，否则使用 `~/Applications`；Windows 生成当前芯片的安装程序，静默装到 `%LOCALAPPDATA%/Programs/GardenKingdom`。成功后按当前显示模式启动游戏。macOS 安装后把构建副本和旧程序移到废纸篓并取消其应用登记，只保留正式安装入口；DMG 和 ZIP 留在 `release/`。用户数据目录不会被覆盖。Node 版本不匹配时会提前停止，不修改全局 Node。

## 发布新版与自动更新

维护者修改 `package.json` / lockfile 的版本号和 `docs/release-notes.md` 后，提交并推送对应标签：

```sh
npm version patch
git push origin main --follow-tags
```

`.github/workflows/desktop.yml` 为 macOS / Windows 的 ARM64、x64 分别构建。全部成功后生成 `garden-update.json`（架构、文件大小、SHA-512）和 `SHA256SUMS.txt`，先上传到草稿 Release，资产齐全后公开为最新版。普通分支 push 不发布；手动运行只上传构建产物。版本标签必须与 package 版本一致，失败的任务不会发布不完整的新版。

应用启动 12 秒后及每 4 小时检查 GitHub 最新正式版本，也可以点“检查更新”。新版自动下载；进入首页或暂停/结算界面后等待 5 秒，自动保存当前成绩、安装并按当前显示模式重启。正在跳跃时不会自动重启；暂停局会结束并保存，更新后重新选关。断网、校验失败或保存失败均保留现有应用和存档，可以稍后重试。

如果使用过 0.1.0 / 0.1.1 早期预览包，请手动安装 0.1.2 或更新版本一次，修复 macOS 中文 ZIP 校验问题；个人存档保留。后续正式版本使用上述自动更新流程。

更新器只接受本仓库的稳定版本，拒绝降级、错误架构与哈希不匹配的包。Windows 使用当前用户 NSIS 静默安装；Mac 校验应用标识、版本、架构及 ad-hoc 签名后，在原应用目录暂存、退出后原子替换并保留 `.previous` 回退副本。当前不使用需要 Developer ID 的 Squirrel.Mac；SHA-512 校验依赖 GitHub 发布账户和 HTTPS 的可信性，不能替代发布者签名。Mac 原位置不可写或位于磁盘映像时会提示迁移目录。更新失败信息在界面显示；存档独立于安装位置。

代码及本仓库自有素材按 MIT 开源。原画署名为“花园王国小画家”；霞鹜文楷使用 SIL OFL，详见 [素材与第三方说明](THIRD_PARTY_NOTICES.md)。不包含用户的真实成绩、存档或测试截图。
