# 项目环境约定

- **代码位置**：本项目位于 WSL（`Ubuntu-22.04`）的 `/home/liu/project/antigravity`（Windows 侧映射为 `\\wsl.localhost\Ubuntu-22.04\home\liu\project\antigravity`）。
- **Linux 工具链与 WSL CLI**：当需要在原生 Linux 环境中执行命令，或由 Windows 端 Antigravity App 委派任务给 WSL 内的 `agy` CLI 时，优先通过 `wsl -d Ubuntu-22.04 --cd /home/liu/project/antigravity` 执行，具体调用流程见 `.agents/skills/wsl-agy/SKILL.md`。
- **并发编辑保护**：委派 WSL 内的 `agy` 修改文件时，不要在 App 侧并发编辑同一文件。
