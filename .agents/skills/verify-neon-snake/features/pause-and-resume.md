# 暂停与恢复

## Sub-features

- P 键切换暂停/继续
- 空格切换（running/paused 时）；idle/gameover 时空格是开局
- 工具栏「暂停」按钮与暂停浮层「继续游戏」按钮
- 切后台（visibilitychange）自动暂停
- 恢复后状态不变：蛇位置、得分、长度、方向、步进累加器

## How to get to it (user POV)

运行中按 P（或空格/点按钮）→ 暂停浮层「游戏已暂停」出现、按钮变「继续」；再按一次回到运行。切到别的标签页再回来，游戏已自动暂停。

## Driving it with Playwright

```bash
node .agents/skills/verify-neon-snake/verify.mjs pause
```

关键步骤：开穿墙 → 开局 → 真实按键 `page.keyboard.press('p')` → 断言浮层与按钮文案 → 暂停中绿色包围盒 700ms 逐字节一致（循环停更的可观测证明）→ 再按 P → 恢复瞬间包围盒与暂停时一致 → 恢复后包围盒继续变化 → reload 后 idle 态按 P 无操作。

## Gotchas

- 暂停时食物脉冲动画仍在上屏（renderFoods 用实时 now），全画布像素 diff 不为零是正常的；只用蛇色包围盒判断冻结
- 恢复断言必须在恢复后毫秒级采样，跨工具调用的延迟会让蛇先走 1-2 步造成假失败
- 粒子（红/黄）不进绿色探针；暂停时残留粒子衰减不影响蛇冻结断言
- visibilitychange 自动暂停未内置 journey：可用 `page.evaluate` 改 `document.visibilityState` 模拟或开新标签页遮挡验证
