# Neon Snake 功能地图

这是本仓库维护中的验证事实来源。每个文件回答：功能是什么、用户怎么到达、如何用 Playwright 驱动、什么可观测终态证明它工作。改动了某功能，就跑对应 journey 并按需更新地图。

## 索引

| 功能 | 文件 | journey |
|---|---|---|
| 开局与移动控制（含撞墙结束） | [start-and-move.md](start-and-move.md) | `start-move` |
| 吃食物计分、加速与最高分 | [eat-and-score.md](eat-and-score.md) | `eat-score` |
| 暂停与恢复（P 键 / 空格 / 按钮 / 切后台自动暂停） | [pause-and-resume.md](pause-and-resume.md) | `pause` |
| 限时金果（+30 分） | [bonus-food.md](bonus-food.md) | 组合 `eat-score` |
| 设置与持久化（皮肤 / 难度 / 穿墙 / 音效） | [settings-persistence.md](settings-persistence.md) | `persist` |
| 音量滑块（0-100，步进 5，持久化） | [volume.md](volume.md) | `volume` |

## 运行方式

```bash
node .agents/skills/verify-neon-snake/verify.mjs <journey>
```

每次运行独立临时端口（localStorage 按源隔离），证据写入 `artifacts/`。
