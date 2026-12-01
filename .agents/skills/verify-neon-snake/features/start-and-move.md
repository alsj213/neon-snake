# 开局与移动控制

## Sub-features

- 开始游戏（浮层主按钮 / 空格 / 方向键 / 触屏滑动 / 虚拟方向键均可开局）
- 方向控制（方向键 + WASD；方向队列最多缓存 2 次转向，禁反向）
- 游戏结束（撞墙或咬尾，浮层展示得分 / 长度 / 最高分）
- 重开（快捷键 R / 工具栏重新开始 / 结束浮层再来一局）

## How to get to it (user POV)

打开页面即见「准备开始」浮层。点「开始游戏」或按空格进入；方向键或 WASD 转向；不穿墙时撞边界即「游戏结束」。

## Driving it with Playwright

```bash
node .agents/skills/verify-neon-snake/verify.mjs start-move
```

关键步骤：点击 `#primary-btn` → 绿色包围盒随时间变化证明在移动 → `page.keyboard.press('ArrowUp')` 后包围盒质心 y 递减证明向上转向 → 不开穿墙重开一局，等待 4s 内 `#overlay-title` 变为「游戏结束」。

## Gotchas

- 经典难度约 125ms/步，开局 1.4s 撞右墙。测移动要在 1 秒内完成，或先点 `label.toggle` 开穿墙
- idle 状态按方向键会直接开局（这是设计行为），对齐状态假设时注意
- headless 下 devicePixelRatio=1，canvas 逻辑像素与画布像素一致（480×480）
