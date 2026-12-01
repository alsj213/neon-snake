# 设置与持久化

## Sub-features

- 皮肤选择（5 色），写入 localStorage（key `neon_snake_skin_v1`），刷新恢复
- 难度三档（悠闲/经典/极速），仅当前会话生效
- 穿墙模式开关，仅当前会话生效
- 音效开关（M 键/按钮），仅当前会话生效
- 音量滑块，写入 localStorage（key `neon_snake_volume_v1`），刷新恢复，见 [volume.md](volume.md)

## How to get to it (user POV)

工具栏点色块换皮肤、点三档切速度、开「穿墙模式」、点按钮静音、拖动「音量」滑块。刷新页面后皮肤、音量（和最高分）保留。

## Driving it with Playwright

```bash
node .agents/skills/verify-neon-snake/verify.mjs persist
```

关键步骤：点击 `[data-skin="cyber-cyan"]` → `#skin-name` 变「赛博青蓝」→ reload 后仍为「赛博青蓝」（localStorage 恢复）；点 `label.toggle` 开穿墙 → reload 后复位为关（设计如此，非 bug）。

## Gotchas

- 皮肤换到烈焰玫红会让蛇身变红主导，之后任何用红/绿像素探针的 journey 都会误判；驱动顺序上把换肤 journey 放最后或每次用新端口
- `label.toggle` 的 input 视觉隐藏（opacity 0），要用 label 点击而非 input 点击
- 难度切换改变 `state.stepInterval`，无 localStorage 持久化；若未来实现持久化，C4 类断言要同步修订
