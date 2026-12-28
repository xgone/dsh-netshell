# Update Log

This page records user-facing feature updates. For implementation constraints and interface changes, see [TECHNICAL.md](TECHNICAL.md); for the full history, see [CHANGELOG.md](CHANGELOG.md).

## DSH Compatibility Notes

- This release supports the DSH `0.2.x`, `0.3.0-rc.1`, and `0.4.0-rc.1` Web profiles. `@deepseek-ai/dsh-tools` is provided by the DSH host and declared as an optional peer; do not install it separately as a profile runtime dependency. The static plugin loads the host version from the DSH host entry, preventing a copy in a hoisted profile from shadowing the compatible version.
- Use DSH's built-in local terminal tool for one-off local commands, and DSH's official Persistent Terminals plugin for local shells that keep state across calls; do not run local commands through `netshell_run`. NetShell's model tools are only for remote servers explicitly specified by the user.
- Remote SSH supports the OpenSSH Client on Windows 10/11; automatic Windows password injection requires an OpenSSH that supports `SSH_ASKPASS_REQUIRE=force` (8.7+ recommended).

## 0.6.12 · 2026-12-28

- **DSH 0.4.0-rc.1 compatibility**: migrated to the `std:timer` service key and the `connection:authentication` associated key, and adopted the new Conversation View composer overlay layout. DSH 0.2 and 0.3 keep working.
- **Verified in an isolated 0.4.0-rc.1 profile**: plugin load, Settings → Terminal, the header **Terminal** View, a model call to `netshell_run`, the native connection confirmation card, and the SSH failure message all work; the 0.3 profile regression also passes.

## 0.6.11 · 2026-12-14

- **DSH 0.3.0-rc.1 compatibility**: the plugin loads normally, and `netshell_servers` / `netshell_run` keep working after a session switches to an official execution host.
- **Focused on remote SSH**: local persistent terminals now come from DSH's official Persistent Terminals plugin; NetShell keeps remote SSH sessions, credential isolation, the command guard, and a terminal shared by AI and the human operator.
- **Header entry**: DSH 0.3 shows the View tab row only when a View other than Chat exists; the **Terminal** entry appears after a conversation starts, and a blank conversation shows no tab row yet.
- **Verified in an isolated 0.3.0-rc.1 profile**: the plugin loads, Settings → Terminal saves a server profile, the **Terminal** View appears in a started conversation, the model successfully calls `netshell_servers`, and an SSH attempt to local port 22 reports the expected authentication failure.

## 0.6.10 · 2026-12-07

- **Compatible with the DSH 0.2.3 execution Environment**: when a session switches to a remote host in DSH's built-in Environment, `netshell_run` still runs commands on your configured servers instead of being rejected as a local-only tool, and `netshell_servers` keeps listing your server profiles. Behavior on older DSH versions is unchanged.
- Note: the official Environment already provides remote file read/write, search, and programmatic calls; NetShell stays focused on a guarded remote terminal shared with the human operator, and the two can coexist.

## 0.6.9 · 2026-12-01

- **修复 AI 命令结果未显示**：命令已在终端执行时，DSH 现在能正常接收并显示结果。

## 0.6.8 · 2026-12-01

- **每台服务器可以单独「启用 / 禁用」**：终端 Tab 左侧每个远程服务器行新增两个小按钮，决定「当前这个对话会话里的 AI」能不能连这台服务器。默认不设置，AI 第一次使用会先问你；点「启用」之后 AI 直接连接、不再打扰；点「禁用」之后 AI 直接被拒绝，连 SSH 都不会尝试。再点一次已经点亮的按钮，就回到「先询问」。
- **和确认卡的选择保持一致**：在 AI 的连接确认卡上选「允许本次连接」等于启用，选「拒绝」等于禁用，此后同一个对话里不会反复弹同一张卡。点取消不算你的决定，状态保持不变。
- **只约束 AI，不约束你**：手动禁用之后，你自己在面板里点服务器行仍然可以正常连接。用户主动断开某台服务器会清除它的会话级状态，下次 AI 使用时重新询问。
- **看得见 AI 在哪台服务器上干活**：AI 执行命令期间，左侧对应的会话行和服务器行会闪烁并显示 `AI` 徽标；顶部「终端数量」徽标的悬停提示会写明「AI 正在使用: 服务器名」。
- **状态只在本次运行有效**：这些开关保存在内存里，插件重新加载或 DSH 重启后回到默认的「先询问」。
- **终端支持选择与剪贴板**：可用鼠标拖选文本，工具栏提供复制、粘贴、全选和 AI 命令中断；常用复制、粘贴与全选快捷键也可使用。
- **AI 与人工共用远程 shell**：`netshell_run` 会复用当前选中的远程终端 PTY，因此 AI 会继承人工切换到 root 后的权限、当前目录和 shell 环境。AI 执行时普通输入会暂时锁定，可按 `Ctrl+C` 或工具栏按钮中断。

## 0.6.6 · 2026-11-02

- **See the latest command line immediately when opening a terminal**: it no longer stops at the top of history; the first screen automatically sticks to the bottom.
- **Remembers where you manually scrolled**: switching to the "Chat" tab or another terminal session and coming back returns you to the position you were just reading, instead of being reset.
- **Auto-follow when there is new output**: if the AI ran commands or the terminal produced new output while the view was not visible, returning shows the latest content directly.

## 0.6.5 · 2026-10-30

- Windows remote SSH uses Win32 OpenSSH; private keys with broad ACLs are loaded through a temporary copy protected by the current user, without modifying the original file permissions.
- The Windows local terminal selects PowerShell/pwsh/cmd by default, avoiding mistakenly starting WSL Bash.
- Shows loading and handshake status when connecting to a server; the active terminal count moves to the line with the session name and mode.

## 0.6.4 · 2026-10-30

- Fixed an issue that could cause DSH startup failure after installing through a package manager; `dsh-tools` is now provided by the DSH host.

## 0.6.3 · 2026-10-29

- **Fixed background polling amplification**: after the plugin was enabled, it kept generating a large number of RPC requests even with no hosts connected. Now it refreshes terminals at high frequency only when sessions exist, barely requests anything when idle, and stops completely when the browser tab goes to the background.

## 0.6.2 · 2026-10-24

- Adapted to the Web and Desktop profiles of DSH 0.2.1.
- Fixed RPC authentication errors, configurable routes, asynchronous SSH PTY writes, and termination waits.
- Fixed password askpass, legacy profile fields, and Client Slot compatibility.

## 0.6.1 · 2026-09-07

### Added

- **Local terminal**: the terminal panel can now directly launch `bash`, `sh`, PowerShell, or `cmd` on the current device, without configuring an SSH server.
- **Chinese and English UI**: the terminal, settings page, permission rules, and status bar follow DSH's UI language switch.
- **Bilingual user documentation**: added user-facing Chinese and English READMEs covering installation, server configuration, permission levels, and AI tools.
- **CDP feature screenshots**: added redacted Chinese and English terminal UI screenshots showing live output, command statistics, and dangerous command confirmation.
- **New repository preview image**: updated the GitHub social preview image to highlight DSH-NetShell, remote terminals, and the human confirmation flow.

### Security and UX

- The local terminal does not read remote server profiles or SSH passwords.
- Local and remote sessions continue to use a unified command Guard; `allow`, `ask`, and `deny` behave consistently.
- **Model remote connection confirmation**: the first time the current model session uses a server, or when the user manually disconnects and then uses it again, user confirmation is required first; authorization is retained separately per model session and per server within the current plugin lifecycle, and different model sessions must each confirm even if they reuse the same SSH session. Network failures, SSH exits, or connection wait timeouts only trigger automatic reconnection of already-authorized model sessions and will not ask again. If the confirmation service is unavailable, it fails safe and will not connect automatically.
- The README explicitly states the plugin's security boundary: the command guardrail is not a complete sandbox, and other SSH channels are not intercepted by this plugin.

### Fixed

- **Terminal cursor and arrow key experience**: the cursor is now a green block cursor covering the current character, no longer inserting an extra glyph or creating whitespace on the right; the view refreshes immediately after arrow key input is complete, poll snapshots are serialized, and the polling interval is adjusted to 80ms.
- **Terminal output listener leak**: only one output async iterator is created per PTY session, avoiding duplicate registration of `PassThrough`'s `end`, `finish`, `error`, and `close` listeners and eliminating `MaxListenersExceededWarning`.
