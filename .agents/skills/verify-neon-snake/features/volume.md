# 音量滑块

## Sub-features

- 工具栏「音量」滑块，范围 0-100，步进 5，默认 100
- 拖动即生效。所有音效都经 `playTone`，实际增益 = 音效自带音量 × `state.volume` / 100（吃食物、金果、通关、游戏结束）
- 写入 localStorage（key `neon_snake_volume_v1`），刷新后恢复
- 存储值缺失、为空或不是数字时回落到 100；越界值夹到 0 或 100
- 与音效开关（M 键 / 按钮）并存：静音时不播放任何音效，与音量无关；音量为 0 时同样不播放
- 音效开关只在当前会话生效，音量会持久化

## How to get to it (user POV)

工具栏「音效开」按钮的下一行是「音量」滑块。向左拖动变小，拖到最左无声。刷新页面后滑块停在上次的位置。

## Driving it with Playwright

```bash
node .agents/skills/verify-neon-snake/verify.mjs volume
```

关键步骤：断言 `#volume-slider` 存在且为 range 0-100 步进 5 → 全新存档时值为 100 → 用真实鼠标（`page.mouse` 的 move、down、move、up）把滑块从右端拖到轨道 40% 处 → 滑块值 40 且 localStorage 为 `"40"` → reload 后滑块仍为 40 → 按 M 切换静音，滑块保持 40 → 截图 → 依次写入 `-5`、`150`、空串、`abc` 后各 reload 一次，滑块依次为 0、100、100、100。

## Gotchas

- headless 浏览器听不到声音。journey 只断言滑块值与持久化行为；响度代码路径（`playTone` 里乘以 `state.volume / 100`）由 verifier 审 diff 覆盖
- 夹取（clamp）在 headless 下不可观测：去掉 `Math.min` / `Math.max` 后 journey 仍全过，因为 range 输入自己会把越界值清洗到 0-100。夹取只通过 `state.volume` 影响响度，同样交 verifier 审 diff
- 方向键归游戏。滑块获得焦点后按方向键不会调音量：idle 时直接开局，运行中转向。键盘调音量用 Home（0）、End（100）、PageUp / PageDown（每次 10）
- 拖动坐标按 16px 滑块中心换算：`x = left + 8 + (width - 16) × 比例`。滑块宽 120px，一个步进约 5px，落点偏差 2.5px 以内仍是同一个值
- 不用 `locator.fill()` 驱动滑块，它写入 value 后派发合成的 `input` 事件，不是真实输入路径
- 滑块上按下鼠标后，Chromium 让滑块中心跟随指针的 x，不保留按下点相对滑块中心的偏移
