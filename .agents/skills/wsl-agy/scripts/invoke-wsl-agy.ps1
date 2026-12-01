<#
.SYNOPSIS
    从 Windows PowerShell 安全调用 WSL 中的 Antigravity CLI (agy)。
.DESCRIPTION
    通过 UTF-8 Base64 透传 Prompt，彻底避免 Windows/WSL 之间的中文编码、引号与换行符转义问题。
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$Prompt,

    [ValidateSet("default", "accept-edits", "plan")]
    [string]$Mode = "default",

    [ValidateSet("json", "text")]
    [string]$OutputFormat = "json",

    [string]$Timeout = "120s",

    [string]$ConversationId,

    [switch]$Continue,

    [switch]$Sandbox,

    [string]$Model,

    [ValidateSet("", "low", "medium", "high", "xhigh", "max")]
    [string]$Effort = "",

    [string]$Distro = "Ubuntu-22.04",

    [string]$WorkDir = "/home/liu/project/antigravity",

    [string]$AgyPath = "/home/liu/.local/bin/agy"
)

$ErrorActionPreference = "Stop"

# 强制 PowerShell 使用无 BOM UTF-8，避免中文乱码以及向 WSL 管道注入 BOM
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding = $utf8NoBom
[Console]::OutputEncoding = $utf8NoBom
$OutputEncoding = $utf8NoBom

if ($ConversationId -and $Continue) {
    throw "参数冲突：-ConversationId 与 -Continue 不能同时指定。"
}

# 将 Prompt 编码为 UTF-8 Base64，避免跨 Windows/WSL 的引号、反斜杠与换行转义问题
$promptBase64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($Prompt))

# 组装传递给 agy 的附加参数
$agyArgs = New-Object System.Collections.Generic.List[string]
$agyArgs.Add("--output-format")
$agyArgs.Add($OutputFormat)

if ($Timeout) {
    $agyArgs.Add("--print-timeout")
    $agyArgs.Add($Timeout)
}

if ($Mode -ne "default") {
    $agyArgs.Add("--mode")
    $agyArgs.Add($Mode)
}

if ($ConversationId) {
    $agyArgs.Add("-r")
    $agyArgs.Add($ConversationId)
} elseif ($Continue) {
    $agyArgs.Add("-c")
}

if ($Sandbox) {
    $agyArgs.Add("--sandbox")
}

if ($Model) {
    $agyArgs.Add("--model")
    $agyArgs.Add($Model)
}

if ($Effort) {
    $agyArgs.Add("--effort")
    $agyArgs.Add($Effort)
}

# 通过 stdin 传单行纯 ASCII 脚本给 bash -s；末尾 # 吸收 PowerShell 管道附加的 CR，并重定向 stdin 到 /dev/null
$bashScript = 'AGY_BIN="$1"; PROMPT_B64="$2"; shift 2; PROMPT="$(printf "%s" "$PROMPT_B64" | base64 -d)"; exec "$AGY_BIN" -p "$PROMPT" "$@" </dev/null #'

$wslArgs = @(
    "-d", $Distro,
    "--cd", $WorkDir,
    "--",
    "bash", "-s", "--", $AgyPath, $promptBase64
) + $agyArgs.ToArray()

$bashScript | & wsl.exe @wslArgs
exit $LASTEXITCODE
