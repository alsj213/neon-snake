---
name: wsl-agy
description: >-
  当用户在 Windows 端 Antigravity App 中要求调用 WSL 里的 agy CLI 执行分析、代码修改、Linux 环境排错或续接 WSL CLI 会话时使用本 skill。
---

# 调用 WSL 中的 Antigravity CLI（`agy`）

本 skill 封装了从 Windows（PowerShell）安全调用 WSL `Ubuntu-22.04` 中 `/home/liu/.local/bin/agy` 的标准流程，自动处理 UTF-8 编码、中文与特殊字符无损传参、工作目录映射以及超时保护。

## 前置约定与已验证限制

- **目标发行版**：默认 `Ubuntu-22.04`
- **默认工作目录**：`/home/liu/project/antigravity`
- **CLI 路径**：`/home/liu/.local/bin/agy`（不依赖非登录 Shell 的 `PATH`）
- **已知模式限制**：
  - 当前账号**不支持** `--mode auto`（传入会警告并回退默认模式），请勿依赖该参数。
  - 非交互只读分析时，**直接使用默认模式**（不传 `-Mode`）最稳定；`--mode plan` 在 `-p` 模式下可能提前结束。
  - 非交互修改文件时，使用 `-Mode accept-edits`；注意该模式**仅自动放行文件编辑，会自动拒绝 Bash 命令调用**（`denied_actions: Bash`），因此在该模式下请要求 `agy` 只完成代码修改并文字汇报，语法/测试命令由 App 侧通过 `wsl` 单独执行（或在 WSL `~/.gemini/antigravity-cli/settings.json` 配置 `permissions.allow`）。
  - 在 Windows PowerShell 5.1 中传 `-Prompt` 时，**用单引号 `'...'` 包裹参数**，避免中文弯引号 `“` `”` 在双引号字符串中被误判为定界符。
  - 如需限制终端权限，可附加 `-Sandbox`。

## 调用步骤

优先使用配套脚本 [invoke-wsl-agy.ps1](./scripts/invoke-wsl-agy.ps1) 执行，避免手动拼接 PowerShell/WSL 引号转义。

### 1. 只读分析 / 代码调研（默认模式）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\.agents\skills\wsl-agy\scripts\invoke-wsl-agy.ps1 `
  -Prompt "分析当前项目结构并列出可优化点，不要修改任何文件。"
```

### 2. 允许非交互修改文件（`accept-edits` 模式）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\.agents\skills\wsl-agy\scripts\invoke-wsl-agy.ps1 `
  -Prompt "修复指定问题并验证结果" `
  -Mode accept-edits `
  -Timeout 180s
```

### 3. 续接已有 WSL CLI 会话

从上一次 JSON 返回的 `conversation_id` 续聊（或传 `-Continue` 续接最近一次会话）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\.agents\skills\wsl-agy\scripts\invoke-wsl-agy.ps1 `
  -ConversationId "<conversation_id>" `
  -Prompt "继续按刚才的分析实现第 1 点"
```

### 4. 常用可选参数

| 参数 | 说明 | 默认值 |
| --- | --- | --- |
| `-Prompt` | 发送给 `agy -p` 的指令（支持中文、引号、多行文本） | 必填 |
| `-Mode` | 执行模式：`default`、`accept-edits`、`plan` | `default` |
| `-OutputFormat` | 输出格式：`json`、`text` | `json` |
| `-Timeout` | 非交互超时时间（传给 `--print-timeout`） | `120s` |
| `-ConversationId` | 指定要续接的会话 ID（对应 `-r`） | 无 |
| `-Continue` | 续接最近一次会话（对应 `-c`） | `false` |
| `-Sandbox` | 启用终端沙箱限制（对应 `--sandbox`） | `false` |
| `-Model` | 临时指定模型（对应 `--model`） | 无 |
| `-Effort` | 推理深度：`low` / `medium` / `high` / `xhigh` / `max` | 无 |
| `-Distro` | WSL 发行版名称 | `Ubuntu-22.04` |
| `-WorkDir` | WSL 内的 Linux 工作目录 | `/home/liu/project/antigravity` |
| `-AgyPath` | WSL 内 `agy` 可执行文件路径 | `/home/liu/.local/bin/agy` |

## 验证与注意事项

1. **检查返回状态**：默认 `-OutputFormat json` 会输出包含 `status`、`conversation_id`、`response`、`duration_seconds` 与 `usage` 的 JSON，确认退出码为 `0` 且 `status` 为 `SUCCESS`。
2. **避免并发写冲突**：当传入 `-Mode accept-edits` 让 WSL 里的 `agy` 改文件时，App 侧不要同时编辑同一批文件。
3. **禁止去掉 `-p`**：脚本固定走非交互 `-p` 模式，避免在 App 命令工具里启动交互式 TUI 导致阻塞。
