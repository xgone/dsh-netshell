# DSH-NetShell

<p align="center">
  <a href="https://www.npmjs.com/package/@xgone/dsh-netshell"><img src="https://img.shields.io/npm/v/%40xgone%2Fdsh-netshell?logo=npm&label=npm" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/@xgone/dsh-netshell"><img src="https://img.shields.io/npm/dm/%40xgone%2Fdsh-netshell?logo=npm&label=downloads" alt="npm monthly downloads" /></a>
  <a href="https://github.com/xgone/dsh-netshell/actions/workflows/ci.yml"><img src="https://github.com/xgone/dsh-netshell/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xgone/dsh-netshell?label=license" alt="MIT license" /></a>
</p>

<p align="center"><strong>中文</strong> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a> · <a href="README.ru.md">Русский</a> · <a href="README.pt.md">Português</a></p>

<p align="center">
  <img src="assets/social-preview.png" alt="DSH-NetShell — 受保护的本地与远程 SSH 终端" width="720" />
</p>

<p align="center"><strong>面向 DeepSeek Harness 的受保护本地与远程 SSH 终端</strong></p>

DSH-NetShell 让你在 DSH 中管理服务器、使用实时终端，并在危险命令执行前保留一个清晰的人工确认点。人工输入和 AI 操作共用同一套命令护栏。界面文案跟随 DSH 的界面语言:中文、英语、日语、西班牙语、法语、德语、俄语或葡萄牙语。

## 核心能力

| 能力 | 你得到什么 |
| --- | --- |
| 本地终端 | 直接启动当前设备的 `bash`、`sh`、PowerShell 或 `cmd`，无需 SSH 配置；Windows 优先 PowerShell/pwsh/cmd |
| 远程 SSH | 管理主机、端口、用户和认证方式，多个会话并行运行；支持 Windows OpenSSH Client |
| 命令护栏 | `allow` 直接执行、`ask` 等待确认、`deny` 直接拦截 |
| 会话级服务器权限 | 每台远程服务器可单独 **启用 / 禁用** 当前对话会话的 AI 访问，状态与 AI 连接确认卡的选择保持一致 |
| 可见执行 | 人工输入和 AI 执行都实时显示在同一个终端面板 |
| 凭据隔离 | SSH 密码只进入 DSH 加密凭据库，不进入 AI 消息、工具结果或日志 |
| 命令历史 | 查看执行、拦截、放行计数和每条命令的裁决记录 |
| 界面语言 | 中文、英语、日语、西班牙语、法语、德语、俄语或葡萄牙语,跟随 DSH 的界面语言设置 |

## 安装

已发布包：

```bash
dsh plugin --profile web add @xgone/dsh-netshell
```

从本地源码安装：

```bash
dsh plugin --profile web add link:/path/to/dsh-netshell
```

Windows 远程连接需要启用 Windows OpenSSH Client(`ssh -V` 可检查);密码自动注入需要支持 `SSH_ASKPASS_REQUIRE=force` 的版本(建议 8.7+)。安装后重启 DSH Web，然后打开 **设置 → 终端**。

## 快速开始

### 本地终端

1. 打开主区域的 **终端** Tab。
2. 在左侧 **本地终端** 行点击 **新建**。
3. 输入命令并观察实时输出。

本地终端不会读取远程服务器档案或 SSH 密码。

### 远程服务器

1. 打开 **设置 → 终端 → 新增**。
2. 填写名称、主机、端口和用户名。
3. 选择密码、私钥或 `ssh-agent` 认证。
4. 选择权限等级，第一次使用建议保持 `guarded`。
5. 回到 **终端** Tab，在服务器行点击 **连接**。

密码保存后只显示“已设置”，不会再次回显。Windows 私钥认证会在当前用户 ACL 保护的临时目录创建副本供 OpenSSH 使用，连接结束后清理；原 OneDrive/私钥文件及其 ACL 不会修改。

### 危险命令

命令在回车提交时检查：

| 等级 | 行为 |
| --- | --- |
| `open` | 日常使用；除硬拦截规则外直接执行 |
| `guarded`（默认） | 高风险命令暂停并等待确认 |
| `locked` | 只有明确允许的命令可以直接执行 |

遇到 `ask` 命令时，选择 **执行一次**、**永久放行该命令** 或 **拒绝**。永久放行只对当前服务器和当前命令文本生效。

## 界面预览

![终端与危险命令确认（中文）](assets/terminal-zh.png)

终端底栏会显示执行、拦截和放行次数；点击 **历史** 可查看本会话的命令记录。切换到其他 DSH Tab 不会主动断开后台会话。

终端输出支持鼠标拖选，工具栏提供 **复制、粘贴、全选**。也可用 `Ctrl/Cmd+V` 粘贴、`Cmd+A` 或 `Ctrl+Shift+A` 全选；选中文本后使用 `Ctrl/Cmd+C` 复制，未选中时 `Ctrl+C` 仍会发送终端中断信号。多行粘贴中的每条命令仍会经过危险命令检查。

`netshell_run` 优先复用当前聊天窗口选中的远程终端 PTY，因此 AI 与人工共用同一个 shell 的账号、工作目录和环境变量；若尚未打开该服务器的终端，会先建立会话。AI 执行命令期间会锁定普通键入和粘贴，可用工具栏 **中断** 或无选区时按 `Ctrl+C` 停止。只有检测到 shell 提示符后才恢复输入；超时会发送 `Ctrl+C`，多行命令需先保存为文件。

## AI 工具

插件提供两个模型工具：

| 工具 | 用途 |
| --- | --- |
| `netshell_servers` | 列出服务器档案，不返回密码 |
| `netshell_run` | 在指定服务器上执行一条命令 |

AI 和人工输入共用同一套 Guard。`deny` 命令不会执行，`ask` 命令必须由你在 DSH 的确认卡或终端面板中裁决；AI 看不到密码，也不能伪造确认结果。

当前模型会话首次使用某台服务器，或用户手动断开该服务器后再次使用时，`netshell_run` 会先弹出远程连接确认；确认前不会启动 SSH。确认在当前插件生命周期内按模型会话和服务器分别保留；不同模型会话即使复用同一个 SSH 会话，也必须各自确认。网络故障、SSH 异常退出或连接等待超时只会触发当前模型会话的自动重连，不会再次询问。GUI 中已有的人工连接不会替代模型确认；确认服务不可用时插件会拒绝自动建连。确认结果会同步到左侧服务器行的 **启用 / 禁用** 状态，你也可以随时手动切换。

## 会话级服务器权限

左侧每个远程服务器行右侧有一组 **启用 / 禁用** 按钮，控制「当前对话会话里的 AI 是否可以使用这台服务器」。每台服务器在每个对话会话里有三种状态：

| 状态 | 含义 | AI 执行 `netshell_run` 时 |
| --- | --- | --- |
| 未设置（默认） | 还没决定 | 先弹出远程连接确认卡 |
| 启用 | 你允许当前会话的 AI 使用该服务器 | 直接连接，不再弹卡 |
| 禁用 | 你禁止当前会话的 AI 使用该服务器 | 直接拒绝，不弹卡，也不建立 SSH |

点击已经激活的那个按钮会回到「未设置」，即恢复「连接前询问」。状态与 AI 连接确认卡的选择保持同步：在确认卡上选 **允许本次连接** 即为启用，选 **拒绝** 即为禁用（此后同一个对话会话里不再反复询问）；点取消或确认卡不可用不算你的选择，状态不变。

门禁只约束 AI。禁用某台服务器之后，你自己在服务器行上点击仍然可以正常连接。用户主动断开某台服务器会清除它的会话级状态，下次 AI 使用时重新询问；插件重新加载或 DSH 重启也会回到默认的「先询问」。

AI 正在某台服务器上执行命令时，左侧对应的会话行和服务器行会闪烁并显示 `AI` 徽标；顶部「终端数量」徽标的悬停提示会写明 `AI 正在使用: 服务器名`，多台时依次列出。

## 安全边界

这是命令操作护栏，不是完整的安全沙箱。它只保护通过本插件终端和 `netshell_run` 进入的命令；其他插件或通用 Shell 工具建立的 SSH 连接不在拦截范围内。对敏感环境建议使用 `locked`，并审查交互式程序内部执行的操作。

SSH 主机指纹保存在插件私有的 `$DSH_HOME/netshell/known_hosts`(未设置 `DSH_HOME` 时回退到 `~/.dsh/netshell`)，不会写入用户手工 SSH 使用的 `~/.ssh/known_hosts`。

## 文档

- [English README](README.en.md) · [日本語 README](README.ja.md) · [Español README](README.es.md) · [Français README](README.fr.md) · [Deutsch README](README.de.md) · [Русский README](README.ru.md) · [Português README](README.pt.md)
- [更新记录](UPDATES.zh.md) · [English](UPDATES.md)
- [技术细节](TECHNICAL.zh.md) · [English](TECHNICAL.md)
- [动态加载手册](DYNAMIC.zh.md) · [English](DYNAMIC.md)
- [设计方案与宿主契约](DESIGN.zh.md)
- [完整历史变更](CHANGELOG.md)

## 常见问题

**连接失败怎么办？** 检查主机、端口、用户名和认证方式。若提示主机指纹变化，确认服务器确已重装后，再按提示清理插件私有 `known_hosts` 记录。

**密码会被 AI 看到吗？** 不会。密码由 Host 侧从 DSH 加密凭据库读取，只用于建立 SSH 连接；列表、工具返回、日志和终端输出都不包含密码值。
