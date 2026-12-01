---
name: verify-neon-snake
description: "Drive the Neon Snake web game (贪吃蛇) in a real browser and prove user-facing behavior with captured evidence. Use before declaring any game.js/index.html/style.css change done, or when a run claims a feature works."
---

# verify-neon-snake

驱动真实浏览器验证贪吃蛇游戏的用户可见行为。产出物面向下一个冷启动的 agent：不需要了解本项目历史即可执行。

## 表面与隔离

- 唯一用户表面是浏览器 canvas 游戏（[index.html](../../../index.html) + [game.js](../../../game.js) + [style.css](../../../style.css)）。无构建、无依赖、无环境变量、无 auth。
- 每次验证运行由 helper 自行 spawn 一个独立端口的静态服务。**不要**驱动用户手动开着的实例；**不要**复用固定端口（localStorage 按源隔离，固定端口会把上一次运行的皮肤/最高分带进来）。

## Launch

```bash
node .agents/skills/verify-neon-snake/verify.mjs <journey>
```

journey 取值：`doctor` | `start-move` | `eat-score` | `pause` | `persist` | `volume`。helper 自动完成：挑空闲端口 → spawn `python3 -m http.server --directory <项目根>` → 轮询 HTTP 200 即就绪 → 跑完自动 teardown。无需手动起服务。

## Doctor

```bash
node .agents/skills/verify-neon-snake/verify.mjs doctor
```

只读检查，回答"这个实例值得驱动吗"：服务进程存活、`/index.html` 返回 200、页面含「贪吃蛇」标题。任何异常先跑 doctor 再排查。

## Drive

Playwright（本机全局模块 `/home/liu/.npm-global/lib/node_modules/playwright`，浏览器缓存 `~/.cache/ms-playwright/`）。稳定句柄，禁止坐标点击：

- 按钮：`#primary-btn`（开始/再来一局）、`#quick-restart-btn`、`#pause-btn`
- 状态浮层：`#overlay`（`.visible` 类）、`#overlay-title`、`#overlay-stats`
- HUD：`#score`、`#high-score`、`#length`
- 设置：`label.toggle`（穿墙开关，input 视觉隐藏）、`[data-skin="cyber-cyan"]` 等配色块、`#skin-name`、`#volume-slider`（音量滑块，用 `page.mouse` 真实拖动）
- 键盘走真实输入路径：`page.keyboard.press('p')`，不要 `dispatchEvent` 合成事件（两者时序与可信度不同）

游戏内部状态在 IIFE 里不可访问。观测一律用可观测代理：

- 蛇位置 = canvas 中绿色主导像素（`g > r+30 && g > b+20 && g > 60`）的包围盒
- 普通食物 = 红主导像素质心（`r > g+40 && r > b+40 && r > 180`）
- 限时金果 = 黄色像素（`r>200 && g>170 && b<90`）计数
- 注意：切到烈焰玫红皮肤后蛇身是红主导，红/绿探针都会失效，先确认 `[data-skin="neon-green"]` 处于选中态

## Evidence

每次运行写入 `.agents/skills/verify-neon-snake/artifacts/<时间戳>-<journey>/`：`evidence.json`（逐条断言 pass/fail 与实测数值）+ `*.png` 截图。证明标准：

- 走真实用户路径（真实点击、真实按键），不碰内部 setter
- 同时捕获动作与结果状态，不只截最终画面
- 循环是否更新这类"看不见"的行为用像素包围盒随时间的变化证明
- helper 的 exit code：0 全过，非 0 有失败；evidence.json 是唯一事实来源

## Cleanup

helper 在 finally 中 `browser.close()` 并 SIGTERM 自己 spawn 的服务进程（按 pid 杀，不按进程名）。artifacts/ 下的证据在 teardown 后保留，cleanup 从不删除证据。

## Features

功能地图见 [features/README.md](features/README.md)。改了某功能就跑对应 journey；地图里列出的路径都要能被驱动，只验证顺手入口不算完整证明。

## Gotchas

- 临时端口每次不同 → 每次运行都是全新存档（这是特性）
- 蛇开局即向右移动，经典难度约 1.4 秒撞墙；不开穿墙的 journey 要在开局 1 秒内完成断言或先开穿墙
- 空格键兼做"开始游戏"和"暂停"，断言暂停行为时区分 idle 与 running 两种状态下的语义
- 方向键一律归游戏：`#volume-slider` 有焦点时按方向键不会调音量（idle 直接开局，运行中转向），驱动滑块只用真实鼠标拖动
