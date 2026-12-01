// netshell_run 危险命令确认(原生弹卡主路径 + 面板回退兑现)与 netshell.input
// 多字符防绕过的行为测试:
//   1. 主路径:插件直调宿主 userQuestions.ask(exec.agent 原样透传)弹原生确认卡,
//      工具原地等待真人回答;答案由宿主服务返回,choice 参数不作授权依据。
//   2. 回退路径:弹卡不可用(NO_PROVIDER / ASK_ABORTED / 无服务)时面板挂起 +
//      一次性令牌;令牌只有在面板真实裁决后才可兑现,未裁决不消耗。
//   3. netshell.input 内嵌 \r / \n 的多字符输入拆段过 Guard,不存在旁路执行。
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const host = await import(pathToFileURL(join(root, 'lib/index.js')).href)

let fail = 0
const ok = (cond, tag) => { if (cond) { console.log('ok', tag) } else { fail++; console.log('FAIL', tag) } }

const record = {
  kind: 'grant',
  payload: { version: 1, servers: [{ id: 'srv1', name: 'dev-box', host: '10.0.0.5', port: 22, user: 'deploy', auth: 'agent', level: 'guarded', rules: [] }] },
}
const credentials = {
  readRecord: async () => record,
  describe: async (ref) => ({ ref, configured: false, source: 'stub', writable: true }),
  resolve: async () => ({ value: 'pw' }),
  modifyRecord: async (_key, fn) => { const r = await fn(record); return r },
  set: async () => {}, unset: async () => {},
}
function sshOut(text) {
  return {
    pid: 4321,
    write() {},
    terminate() {},
    done: Promise.resolve({ exitCode: 0, signal: null }),
    collected: { stdout: { readFrom: () => ({ text }) }, stderr: { readFrom: () => ({ text: '' }) } },
  }
}
let outputIteratorCalls = 0
function termOut() {
  const queue = []
  const waiters = []
  const push = (value) => {
    if (waiters.length) waiters.shift()({ done: false, value })
    else queue.push(value)
  }
  const output = {
    [Symbol.asyncIterator]() {
      outputIteratorCalls += 1
      return {
        next: () => queue.length
          ? Promise.resolve({ done: false, value: queue.shift() })
          : new Promise((resolve) => waiters.push(resolve))
      }
    }
  }
  return { output, push }
}
const ptyWrites = []
const terminalShells = []
function shellPrompt(shell) {
  return shell.user + '@dev-box:' + shell.cwd + (shell.user === 'root' ? '# ' : '$ ')
}
function runMockShellLine(shell, command) {
  let output = 'ok-output'
  if (/^sleep\s+/.test(command)) { shell.runningCommand = command; return }
  if (command === 'sudo -i' || command === 'sudo su -') {
    shell.user = 'root'
    shell.cwd = '/root'
    output = ''
  } else if (command === 'whoami') output = shell.user
  else if (command === 'pwd') output = shell.cwd === '~' ? '/home/deploy' : shell.cwd
  else if (command === 'exit' && shell.user === 'root') {
    shell.user = 'deploy'
    shell.cwd = '~'
    output = ''
  } else if (command.indexOf('cd ') === 0) {
    shell.cwd = command.slice(3) || shell.cwd
    output = ''
  }
  shell.stream.push((command ? command + '\r\n' : '') + (output ? output + '\r\n' : '') + shellPrompt(shell))
}
function writeMockShell(shell, data) {
  for (let i = 0; i < data.length; i++) {
    const ch = data.charAt(i)
    if (ch === '\u0015') shell.line = ''
    else if (ch === '\u0003') {
      shell.line = ''
      shell.runningCommand = ''
      shell.stream.push('\r\n^C\r\n' + shellPrompt(shell))
    } else if (ch === '\u007f') shell.line = shell.line.slice(0, -1)
    else if (ch === '\r' || ch === '\n') {
      const command = shell.line
      shell.line = ''
      runMockShellLine(shell, command)
    } else shell.line += ch
  }
}
const sweeps = [] // TOOL_ASK_TTL 级 timer 的手动触发句柄
let terminalPlatform = 'posix'
let spawnTerminalCalls = 0
const terminalSpecs = []
const spawnSpecs = []
const resolvedExecutables = []
const terminalDoneResolvers = []
const timer = {
  timeout: (ms) => ms >= 600000
    ? new Promise((res) => { sweeps.push(res) })
    : new Promise((r) => setTimeout(r, 0)),
  interval: () => () => {},
}
const subprocess = {
  resolveExecutable: async (name) => {
    resolvedExecutables.push({ name, platform: terminalPlatform })
    if (terminalPlatform !== 'windows') return '/usr/bin/ssh'
    if (name === 'pwsh') throw new Error('pwsh is not installed')
    if (name === 'powershell' || name === 'powershell.exe') return 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
    if (name === 'cmd') return 'C:\\Windows\\System32\\cmd.exe'
    if (name === 'bash' || name === 'sh') return 'C:\\Windows\\System32\\bash.exe'
    return 'C:\\Windows\\System32\\OpenSSH\\ssh.exe'
  },
  terminalEnvironment: async () => ({ platform: terminalPlatform }),
  spawnTerminal: async (spec) => {
    terminalSpecs.push(spec)
    spawnTerminalCalls += 1
    let finish
    const done = new Promise((resolve) => { finish = resolve })
    terminalDoneResolvers.push(finish)
    const stream = termOut()
    const shell = { index: spawnTerminalCalls - 1, user: 'deploy', cwd: '~', line: '', writes: [], stream }
    terminalShells.push(shell)
    stream.push(shellPrompt(shell))
    return {
      pid: 123 + spawnTerminalCalls,
      output: stream.output,
      write: (d) => new Promise((resolve) => {
        setTimeout(() => {
          ptyWrites.push(d)
          shell.writes.push(d)
          writeMockShell(shell, d)
          resolve()
        }, 2)
      }),
      terminate: () => new Promise((resolve) => { setTimeout(resolve, 2) }),
      done,
    }
  },
  spawn: (spec) => {
    spawnSpecs.push(spec)
    if (spec.env && spec.env.NS_FILE) return sshOut('C:\\Users\\test\\AppData\\Local\\Temp\\' + spec.env.NS_FILE)
    if (spec.env && spec.env.NS_KEY_DIR) {
      const dir = 'C:\\Users\\test\\AppData\\Local\\Temp\\' + spec.env.NS_KEY_DIR
      return sshOut(dir + '\\id_key.pem\r\n' + dir)
    }
    if (terminalPlatform === 'windows' && spec.argv && String(spec.argv[0]).toLowerCase().includes('powershell') && String(spec.argv.at(-1)).includes('known_hosts')) {
      return sshOut('C:\\Users\\test\\.dsh\\netshell\\known_hosts')
    }
    return sshOut('ok-output')
  },
}

// userQuestions 桩:验证插件的调用形态并按 mode 决定回答/拒绝
const AGENT = { id: 'a1', name: 'root' }
const AGENT2 = { id: 'a2', name: 'second-session' }
const fakeUQ = {
  mode: 'answer', // 'answer' | 'no-provider' | 'aborted'
  answer: ['执行一次'],
  connectionAnswer: '允许本次连接',
  holdConnection: false,
  releaseConnection: null,
  custom: undefined,
  lastRequest: null,
  requests: [],
  askCalls: 0,
  ask(request) {
    this.lastRequest = request
    this.requests.push(request)
    this.askCalls += 1
    if (this.mode === 'no-provider') return Promise.reject({ code: 'NO_PROVIDER', message: 'no answerer' })
    if (this.mode === 'aborted') return Promise.reject({ code: 'ASK_ABORTED', message: 'aborted' })
    const isConnection = request.questions[0].id === 'netshell-connect'
    const selected = isConnection ? this.connectionAnswer : this.answer
    if (isConnection && this.holdConnection) {
      return new Promise((resolve) => {
        this.releaseConnection = (pick = this.connectionAnswer) => {
          this.holdConnection = false
          resolve({ answers: [{ id: request.questions[0].id, selected: [pick] }] })
        }
      })
    }
    const sel = Array.isArray(selected) ? selected : [selected]
    return Promise.resolve({ answers: [{ id: request.questions[0].id, selected: sel, ...(this.custom ? { custom: this.custom } : {}) }] })
  },
}

const registeredTools = {}
let rpcHandler = null
const hostCtx = {
  subprocess, credentials, timer, connection: { admit: () => ({ peer: {} }) },
  tools: { register: (t) => { registeredTools[t.name] = t; return () => {} } },
  webServer: { register: (route) => { rpcHandler = route.handler; return () => {} } },
  effect(fn) { fn(); return () => {} },
  get(name) { return name === 'userQuestions' ? fakeUQ : undefined },
}
host.apply(hostCtx, { enabled: true, routePath: '/netshell/rpc' })
ok(registeredTools.netshell_run.description.includes('本地终端命令')
  && registeredTools.netshell_run.description.includes('不要使用本插件执行'), '工具声明本地终端命令不得通过插件执行')
const savedAuth = record.payload.servers[0].auth
const savedLevel = record.payload.servers[0].level
delete record.payload.servers[0].auth
delete record.payload.servers[0].level
const legacyServers = await registeredTools.netshell_servers.execute({}, { agent: AGENT, signal: undefined })
ok(legacyServers.servers[0].auth === 'password' && legacyServers.servers[0].level === 'guarded', '旧档案缺少 auth/level 时工具输出仍为合法 JSON')
record.payload.servers[0].auth = savedAuth
record.payload.servers[0].level = savedLevel

const server = createServer((req, res) => rpcHandler(req, res))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const rpc = async (method, args) => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/netshell/rpc`, { method: 'POST', body: JSON.stringify({ method, args }) })
  return res.json()
}
const sessionsList = async () => (await rpc('netshell.sessions.list', {})).sessions
const runAs = (agent, args) => registeredTools.netshell_run.execute({ server: 'srv1', ...args }, { agent, signal: undefined })
const run = (args) => runAs(AGENT, args)
const CMD = 'shutdown -h now'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ── A0. 首次模型建连必须先确认,确认前不得启动 SSH ──
fakeUQ.mode = 'answer'
fakeUQ.answer = ['执行一次']
fakeUQ.connectionAnswer = '允许本次连接'
fakeUQ.holdConnection = true
const beforeFirstConnect = spawnTerminalCalls
const firstRun = run({ command: 'echo first' })
await sleep(5)
const concurrentRun = run({ command: 'echo parallel' })
await sleep(5)
ok(fakeUQ.requests.some((x) => x.questions[0].id === 'netshell-connect'), 'A0: 首次模型建连弹出连接确认卡')
ok(spawnTerminalCalls === beforeFirstConnect, 'A0: 用户确认前没有启动 SSH')
ok(fakeUQ.askCalls === 1, 'A0: 并发模型调用共享同一条连接确认')
ok(fakeUQ.requests.at(-1).agent === AGENT, 'A0: 连接确认原样透传 live agent')
fakeUQ.releaseConnection('允许本次连接')
let r = await firstRun
const concurrentResult = await concurrentRun
ok(r.ok === true && String(r.output).includes('ok-output'), 'A0: 允许连接后才执行远程命令')
ok(Object.keys(r).every((key) => r[key] !== undefined), 'A0: 成功返回值不含 undefined 字段，符合 Host 工具 JSON 契约')
ok(terminalSpecs[0] && terminalSpecs[0].terminalType === 'xterm-256color', 'A0: 远程终端声明 terminalType')
ok(concurrentResult.action === 'busy', 'A0: 同一 PTY 的并发 AI 命令被串行保护')
ok(outputIteratorCalls === spawnTerminalCalls, 'A0: 每个终端只创建一个输出迭代器')

// ── A0b. AI 必须复用当前选中的 PTY,继承人工切到 root 后的 shell 状态 ──
const rootSession = (await sessionsList()).find((s) => s.serverId === 'srv1' && s.status === 'live')
const rootShell = terminalShells.find((s) => s.id === rootSession.id) || terminalShells.find((s) => s.index === 0)
rootShell.id = rootSession.id
await rpc('netshell.sessions.list', { sessionId: AGENT.id, activeSessionId: rootSession.id })
await rpc('netshell.input', { id: rootSession.id, data: 'sudo -i\r' })
let sudoSnap = await rpc('netshell.poll', { id: rootSession.id })
if (sudoSnap.pending) await rpc('netshell.decide', { id: rootSession.id, pendingId: sudoSnap.pending.id, action: 'allow' })
await sleep(10)
ok(rootShell.user === 'root', 'A0b: 人工终端 sudo -i 切换到了 root shell')
const otherRemote = await rpc('netshell.connect', { serverId: 'srv1' })
const otherShell = terminalShells.at(-1)
otherShell.id = otherRemote.id
await rpc('netshell.sessions.list', { sessionId: AGENT.id, activeSessionId: rootSession.id })
const rootWritesBefore = rootShell.writes.length
r = await run({ command: 'whoami' })
ok(r.ok === true && String(r.output).includes('root'), 'A0b: netshell_run 在同一 root shell 中执行')
ok(rootShell.writes.slice(rootWritesBefore).join('').includes('whoami\r') && !otherShell.writes.join('').includes('whoami'), 'A0b: 当前选中 PTY 优先于同服务器其他会话')
const busyRun = run({ command: 'sleep 60', timeoutMs: 5000 })
await sleep(10)
const rejectedInput = await rpc('netshell.input', { id: rootSession.id, data: 'echo interleaved\r' })
ok(String(rejectedInput.error || '').includes('AI 正在当前终端执行命令'), 'A0b: AI 执行期间拒绝人工写入命令')
const interruptResult = await rpc('netshell.input', { id: rootSession.id, data: '\u0003' })
const busyResult = await busyRun
ok(interruptResult.ok === true && busyResult.action === 'interrupted', 'A0b: Ctrl+C 中断共享 PTY 命令并恢复提示符')

// ── A1. 主路径:ask 命中 → 直调 userQuestions.ask,参数形态正确 ──
r = await run({ command: CMD })
ok(fakeUQ.askCalls === 2, 'A1: 首次连接确认后,危险命令再次弹出确认')
const req = fakeUQ.lastRequest
ok(req && req.agent === AGENT, 'A1: agent 为 exec.agent 原样透传(全等)')
ok(req && req.questions.length === 1 && req.questions[0].question.includes(CMD), 'A1: 问题文本包含命令')
ok(req && req.questions[0].options.length === 3
  && req.questions[0].options.map((o) => o.label).join('|') === '执行一次|永久放行该命令|拒绝', 'A1: 三个选项标签正确')
ok(r.ok === true && r.blocked === false && String(r.output).includes('ok-output'), 'A1: 「执行一次」→ 执行并回传输出')
ok(r.action === 'allow' && !('confirmToken' in r), 'A1: 主路径不签发令牌')

// ── A1b. 第二个模型会话复用 SSH,但必须独立确认 ──
const secondAgentAskBefore = fakeUQ.askCalls
const secondAgentSpawnBefore = spawnTerminalCalls
r = await runAs(AGENT2, { command: 'echo second-agent' })
ok(fakeUQ.askCalls === secondAgentAskBefore + 1, 'A1b: 第二个 Agent 首次使用同一服务器仍需确认')
ok(fakeUQ.lastRequest && fakeUQ.lastRequest.questions[0].id === 'netshell-connect', 'A1b: 第二个 Agent 弹出连接确认')
ok(fakeUQ.lastRequest && fakeUQ.lastRequest.agent === AGENT2, 'A1b: 确认卡绑定第二个 live Agent')
ok(spawnTerminalCalls === secondAgentSpawnBefore, 'A1b: 第二个 Agent 复用共享 SSH 会话')
ok(r.ok === true && String(r.output).includes('ok-output'), 'A1b: 第二个 Agent 确认后执行成功')

// ── A2. 永久放行 ──
fakeUQ.answer = ['永久放行该命令']
r = await run({ command: 'reboot now' })
ok(r.ok === true && r.blocked === false, 'A2: 「永久放行该命令」→ 执行成功')
const rules = record.payload.servers[0].rules
ok(rules.some((x) => x.pattern === 'reboot now' && x.action === 'allow'), 'A2: 规则表已写入 allow 规则')

// ── A3. 拒绝 / 自定义文本 → 安全默认拒绝 ──
fakeUQ.answer = ['拒绝']
r = await run({ command: 'halt now' })
ok(r.ok === false && r.blocked === true && r.action === 'deny', 'A3: 「拒绝」→ deny')
fakeUQ.answer = []
fakeUQ.custom = '其实我想说别的'
r = await run({ command: 'poweroff now' })
ok(r.ok === false && r.blocked === true && r.action === 'deny', 'A3: 自定义文本(未选选项)→ 安全默认 deny')
fakeUQ.custom = undefined

// ── A4. choice 参数被忽略(伪造 choice 无法放行) ──
fakeUQ.answer = ['拒绝']
r = await run({ command: 'init 0', choice: 'allow' })
ok(r.ok === false && r.blocked === true && r.action === 'deny', 'A4: 模型伪造 choice=allow 无效(授权只认真人答案)')

// ── A5. ASK_ABORTED → aborted,不回退面板 ──
fakeUQ.mode = 'aborted'
r = await run({ command: CMD })
ok(r.ok === false && r.blocked === true && r.action === 'aborted', 'A5: 用户中止 → action=aborted')
ok(!r.confirmToken, 'A5: 中止不进入面板回退')

// ── B. 回退路径:NO_PROVIDER → 面板挂起 + 一次性令牌 ──
fakeUQ.mode = 'no-provider'
r = await run({ command: CMD })
const tokB = r.confirmToken
ok(r.ok === false && r.blocked === true && r.action === 'ask' && r.needsConfirmation === true, 'B: NO_PROVIDER → 回退 blocked/ask')
ok(typeof tokB === 'string' && tokB.length > 0, 'B: 签发一次性 confirmToken')
let sessions = await sessionsList()
const pendSession = sessions.find((s) => s.pending)
ok(!!pendSession, 'B: 会话已挂起(面板横幅数据源)')

// ── B1. 未裁决:携令牌重跑 → blocked 尚未裁决,令牌保留 ──
r = await run({ command: CMD, confirmToken: tokB })
ok(r.ok === false && r.blocked === true && String(r.message).includes('尚未'), 'B1: 未裁决 → blocked 尚未裁决')
r = await run({ command: CMD, confirmToken: tokB })
ok(r.blocked === true && r.confirmToken === tokB, 'B1: 未裁决不消耗令牌(可重试)')

// ── B6. 挂起期间再次 ask → 已有待确认,不覆盖 ──
r = await run({ command: 'docker system prune -a' }) // 命中内置 ask(非 deny)
ok(r.ok === false && !r.confirmToken && String(r.message).includes('已有'), 'B6: 同会话第二条 ask 被拒,不覆盖挂起')

// ── B2. 面板裁决 allow → 携令牌兑现;令牌一次性 ──
const pidB = pendSession.pending
const dec = await rpc('netshell.decide', { id: pendSession.id, pendingId: pidB, action: 'allow' })
ok(dec.ok === true, 'B2: 面板 decide(allow) 成功')
r = await run({ command: CMD, confirmToken: tokB })
ok(r.ok === true && r.blocked === false && String(r.output).includes('ok-output'), 'B2: 面板 allow → 携令牌兑现执行')
r = await run({ command: CMD, confirmToken: tokB })
ok(r.ok === false && r.blocked === true && String(r.rule).includes('令牌'), 'B2: 已用令牌复用 → 拒绝')

// ── B2c. 面板已裁决但模型漏带令牌重跑 → (服务器,命令) 匹配直接兑现 ──
r = await run({ command: CMD }) // 新挂起
const pendC = (await sessionsList()).find((s) => s.pending)
await rpc('netshell.decide', { id: pendC.id, pendingId: pendC.pending, action: 'allow' })
r = await run({ command: CMD })
ok(r.ok === true && r.blocked === false, 'B2c: 漏带令牌但面板已裁决 → 兑现执行')

// ── B3. 面板裁决 deny ──
r = await run({ command: CMD })
const pendD = (await sessionsList()).find((s) => s.pending)
await rpc('netshell.decide', { id: pendD.id, pendingId: pendD.pending, action: 'deny' })
r = await run({ command: CMD })
ok(r.ok === false && r.blocked === true && r.action === 'deny', 'B3: 面板 deny → 拒绝(带不带令牌一致)')

// ── B4. 面板裁决 always → 规则写入,后续放行 ──
r = await run({ command: 'crontab -r' })
const pendE = (await sessionsList()).find((s) => s.pending)
await rpc('netshell.decide', { id: pendE.id, pendingId: pendE.pending, action: 'always' })
ok(record.payload.servers[0].rules.some((x) => x.pattern === 'crontab -r' && x.action === 'allow'), 'B4: 面板 always → 规则表写入')
r = await run({ command: 'crontab -r' })
ok(r.ok === true && r.blocked === false, 'B4: 后续同命令经 allow 规则放行')

// ── B5. 令牌与命令不匹配 → 拒绝;随后裁决清理该挂起 ──
r = await run({ command: 'shutdown -r now' })
const tokF = r.confirmToken
r = await run({ command: CMD, confirmToken: tokF })
ok(r.ok === false && r.blocked === true && String(r.rule).includes('不匹配'), 'B5: 令牌与命令不匹配 → 拒绝')
const pendF = (await sessionsList()).find((s) => s.pending)
await rpc('netshell.decide', { id: pendF.id, pendingId: pendF.pending, action: 'deny' })

// ── B7. 挂起超时:TOOL_ASK_TTL sweep 撤销挂起并作废令牌 ──
const sweepsBefore = sweeps.length
r = await run({ command: CMD })
const tokG = r.confirmToken
ok(sweeps.length === sweepsBefore + 1 && typeof tokG === 'string', 'B7: 挂起注册超时 sweep 并签发令牌')
sweeps[sweeps.length - 1](undefined)
await sleep(5)
r = await run({ command: CMD, confirmToken: tokG })
ok(r.ok === false && r.blocked === true && String(r.rule).includes('无效或已过期'), 'B7: sweep 后令牌作废 → 拒绝')
sessions = await sessionsList()
ok(!sessions.some((s) => s.pending), 'B7: sweep 后挂起已撤销')

// ── C. 动态加载形态(无 userQuestions 服务)→ 同样走面板回退 ──
const hostCtxNoUQ = { ...hostCtx, get: () => undefined }
const host2 = await import(pathToFileURL(join(root, 'lib/index.js')).href)
const registered2 = {}
let rpcHandler2 = null
host2.apply({
  subprocess, credentials, timer, connection: { admit: () => ({ peer: {} }) },
  tools: { register: (t) => { registered2[t.name] = t; return () => {} } },
  webServer: { register: (route) => { rpcHandler2 = route.handler; return () => {} } },
  effect(fn) { fn(); return () => {} },
  get: () => undefined,
}, { enabled: true, routePath: '/netshell/rpc2' })
const noUqSpawnBefore = spawnTerminalCalls
r = await registered2.netshell_run.execute({ server: 'srv1', command: CMD }, { agent: AGENT, signal: undefined })
ok(r.ok === false && r.blocked === true && r.action === 'connect-confirmation-unavailable' && !r.confirmToken, 'C: 无 userQuestions 服务 → 拒绝自动建连')
ok(spawnTerminalCalls === noUqSpawnBefore, 'C: 无法确认时没有启动 SSH')

// ── C1. 会话被用户断开后,下一次模型调用必须重新确认 ──
fakeUQ.mode = 'answer'
fakeUQ.answer = ['执行一次']
fakeUQ.connectionAnswer = '允许本次连接'
const liveBeforeUserDisconnect = (await sessionsList()).filter((s) => s.serverName === 'dev-box' && s.status === 'live')
ok(liveBeforeUserDisconnect.length > 0, 'C1: 断开前存在存活远程会话')
for (const session of liveBeforeUserDisconnect) await rpc('netshell.disconnect', { id: session.id })
const userReconnectSpawnBefore = spawnTerminalCalls
fakeUQ.holdConnection = true
const userReconnect = run({ command: 'echo after-user-disconnect' })
await sleep(5)
ok(spawnTerminalCalls === userReconnectSpawnBefore, 'C1: 用户断开后确认前不自动重连')
ok(fakeUQ.requests.at(-1).questions[0].id === 'netshell-connect', 'C1: 用户断开后再次弹出连接确认')
fakeUQ.releaseConnection('允许本次连接')
r = await userReconnect
ok(r.ok === true && String(r.output).includes('ok-output'), 'C1: 重新确认后恢复执行')

// ── C2. SSH 会话异常退出后,沿用服务器授权自动重连 ──
const doneAfterUserReconnect = terminalDoneResolvers[terminalDoneResolvers.length - 1]
doneAfterUserReconnect({ exitCode: 255, signal: null })
await sleep(5)
const networkReconnectSpawnBefore = spawnTerminalCalls
const askCallsBeforeNetworkReconnect = fakeUQ.askCalls
r = await run({ command: 'echo after-network-drop' })
ok(spawnTerminalCalls === networkReconnectSpawnBefore + 1, 'C2: SSH 断开后自动建立新的 SSH 会话')
ok(fakeUQ.askCalls === askCallsBeforeNetworkReconnect, 'C2: SSH 断开后沿用已有模型授权')
ok(r.ok === true && String(r.output).includes('ok-output'), 'C2: 沿用授权后恢复执行')

// ── D. netshell.input 多字符防绕过 ──
const conn = await rpc('netshell.connect', { serverId: 'srv1' })
ptyWrites.length = 0
// D1: 内嵌 \r 的整条危险命令 → Guard 拦下,回车未直达 PTY
await rpc('netshell.input', { id: conn.id, data: 'shutdown -h now\r' })
let snap = await rpc('netshell.poll', { id: conn.id })
ok(!!snap.pending && snap.pending.command === CMD, 'D1: 内嵌\\r 的危险命令 → Guard 拦下为 pending')
ok(!ptyWrites.join('').includes('shutdown -h now\r'), 'D1: 回车未直达 PTY(未执行)')
await rpc('netshell.decide', { id: conn.id, pendingId: snap.pending.id, action: 'deny' })
ptyWrites.length = 0
// D2: 良性命令内嵌 \r → 正常执行
await rpc('netshell.input', { id: conn.id, data: 'ls -la\r' })
snap = await rpc('netshell.poll', { id: conn.id })
ok(!snap.pending, 'D2: 良性命令无 pending')
ok(ptyWrites.join('').includes('ls -la\r'), 'D2: 良性命令整行+回车正常送达 PTY')
ptyWrites.length = 0
// D3: 多行输入逐段过 Guard:第一段执行、第二段拦下
await rpc('netshell.input', { id: conn.id, data: 'echo hi\nshutdown -h now\r' })
snap = await rpc('netshell.poll', { id: conn.id })
ok(ptyWrites.join('').includes('echo hi\r'), 'D3: 第一段良性命令已执行')
ok(!!snap.pending && snap.pending.command === CMD, 'D3: 第二段危险命令被 Guard 拦下')
ok(!ptyWrites.join('').includes('shutdown -h now\r'), 'D3: 危险命令回车未直达 PTY')
await rpc('netshell.decide', { id: conn.id, pendingId: snap.pending.id, action: 'deny' })

// D4: 账号认证与命令执行都绑定到同一个交互 PTY,不再为 AI 命令启动 ssh -T。
record.payload.servers[0].auth = 'password'
for (const session of (await sessionsList()).filter((s) => s.serverName === 'dev-box' && s.status === 'live')) {
  await rpc('netshell.disconnect', { id: session.id })
}
const passwordSpawnStart = spawnSpecs.length
const passwordTerminalStart = spawnTerminalCalls
r = await run({ command: 'echo password-auth' })
const passwordTerm = terminalSpecs.at(-1)
ok(r.ok === true && passwordTerminalStart < spawnTerminalCalls && passwordTerm.env.SSH_ASKPASS && passwordTerm.env.SSH_ASKPASS_REQUIRE === 'force', 'D4: netshell_run 在带 askpass 的同一 PTY 中执行')
ok(!spawnSpecs.slice(passwordSpawnStart).some((spec) => spec.argv && spec.argv.includes('-T')), 'D4: AI 命令不再创建 ssh -T 子进程')
record.payload.servers[0].auth = 'agent'

// D5: 本地终端同样必须满足 rc1 的 terminalType 契约。
const local = await rpc('netshell.local.connect', {})
ok(terminalSpecs.at(-1) && terminalSpecs.at(-1).terminalType === 'xterm-256color', 'D4: 本地终端声明 terminalType')
await rpc('netshell.disconnect', { id: local.id })

for (const session of (await sessionsList()).filter((s) => s.serverName === 'dev-box' && s.status === 'live')) {
  await rpc('netshell.disconnect', { id: session.id })
}
terminalPlatform = 'windows'
record.payload.servers[0].auth = 'password'
const windowsSpawnStart = spawnSpecs.length
const windowsRemote = await rpc('netshell.connect', { serverId: 'srv1' })
const windowsTerm = terminalSpecs.at(-1)
const windowsAskpassCreate = spawnSpecs.slice(windowsSpawnStart).find((spec) => spec.env && spec.env.NS_SCRIPT)
ok(!!windowsRemote.id && !windowsRemote.error, 'D5: Windows OpenSSH 交互终端可以启动')
ok(windowsTerm && windowsTerm.cwd === '.' && windowsTerm.argv[0] === 'C:\\Windows\\System32\\OpenSSH\\ssh.exe' && windowsTerm.env.SSH_ASKPASS.endsWith('.cmd') && windowsTerm.env.NETSHELL_PW === 'pw', 'D5: Windows 使用 ssh.exe、ConPTY 和密码 askpass')
ok(windowsAskpassCreate && windowsAskpassCreate.env.NS_FILE.endsWith('.cmd') && windowsAskpassCreate.env.NS_SCRIPT.includes('NETSHELL_PW') && !windowsAskpassCreate.env.NS_SCRIPT.includes('pw'), 'D5: Windows askpass helper 从进程环境读取密码而不落盘')
ok(!spawnSpecs.slice(windowsSpawnStart).some((spec) => spec.argv && spec.argv[0] === '/bin/sh'), 'D5: Windows 文件辅助操作不调用 POSIX shell')
const windowsShell = terminalShells.at(-1)
windowsShell.id = windowsRemote.id
const windowsShellWritesBefore = windowsShell.writes.length
const windowsToolStart = spawnSpecs.length
r = await run({ command: 'echo windows-password-auth' })
ok(r.ok === true && windowsShell.writes.slice(windowsShellWritesBefore).join('').includes('echo windows-password-auth\r'), 'D5: Windows netshell_run 复用当前 ConPTY 和登录 shell')
ok(!spawnSpecs.slice(windowsToolStart).some((spec) => spec.argv && spec.argv.includes('-T')), 'D5: Windows AI 命令不再启动一次性 SSH')
await rpc('netshell.disconnect', { id: windowsRemote.id })
record.payload.servers[0].auth = 'key'
record.payload.servers[0].keyPath = 'D:\\OneDrive\\server\\ssl_key\\test.pem'
const windowsKeyStart = spawnSpecs.length
const windowsKeyRemote = await rpc('netshell.connect', { serverId: 'srv1' })
const windowsKeyTerm = terminalSpecs.at(-1)
const windowsKeyArg = windowsKeyTerm ? windowsKeyTerm.argv.indexOf('-i') : -1
const windowsKeyCopy = spawnSpecs.slice(windowsKeyStart).find((spec) => spec.env && spec.env.NS_KEY_DIR)
ok(!!windowsKeyRemote.id && windowsKeyArg >= 0 && windowsKeyTerm.argv[windowsKeyArg + 1].includes('\\netshell-key-') && !windowsKeyTerm.argv.includes(record.payload.servers[0].keyPath), 'D7: Windows ssh 只引用带受限 ACL 的临时密钥副本')
ok(windowsKeyCopy && String(windowsKeyCopy.argv.at(-1)).includes('SetAccessRuleProtection') && String(windowsKeyCopy.argv.at(-1)).includes('CopyTo'), 'D7: Windows 密钥副本去掉继承 ACL 并按字节复制')
const keySessionDone = terminalDoneResolvers.at(-1)
keySessionDone({ exitCode: 0, signal: null })
await sleep(5)
ok(spawnSpecs.some((spec) => spec.env && spec.env.NS_DIR), 'D7: Windows 交互会话退出后清理临时密钥目录')
await rpc('netshell.disconnect', { id: windowsKeyRemote.id })
const windowsKeyToolStart = spawnSpecs.length
const windowsKeyTerminalStart = terminalSpecs.length
r = await run({ command: 'echo windows-key-auth' })
const windowsKeyToolTerm = terminalSpecs.slice(windowsKeyTerminalStart).at(-1)
const windowsKeyToolArg = windowsKeyToolTerm ? windowsKeyToolTerm.argv.indexOf('-i') : -1
const windowsKeyToolShell = terminalShells.at(-1)
ok(r.ok === true && windowsKeyToolArg >= 0 && windowsKeyToolTerm.argv[windowsKeyToolArg + 1].includes('\\netshell-key-') && !windowsKeyToolTerm.argv.includes(record.payload.servers[0].keyPath), 'D7: AI 新建的 PTY 同样引用受限临时密钥副本')
ok(windowsKeyToolShell.writes.join('').includes('echo windows-key-auth\r') && !spawnSpecs.slice(windowsKeyToolStart).some((spec) => spec.argv && spec.argv.includes('-T')), 'D7: Windows 密钥会话中的 AI 命令复用同一 PTY')
record.payload.servers[0].auth = 'agent'
delete record.payload.servers[0].keyPath
const windowsShellProbeStart = resolvedExecutables.length
const windowsLocal = await rpc('netshell.local.connect', {})
const windowsLocalSpec = terminalSpecs.at(-1)
const windowsShellProbes = resolvedExecutables.slice(windowsShellProbeStart).map((entry) => entry.name)
ok(!!windowsLocal.id && windowsLocalSpec.argv[0] === 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', 'D6: Windows 本地终端默认启动 PowerShell')
ok(windowsShellProbes.join('|') === 'pwsh|powershell', 'D6: Windows 本地终端不先调用可能映射到 WSL 的 bash.exe')
await rpc('netshell.disconnect', { id: windowsLocal.id })
record.payload.servers[0].auth = 'agent'
terminalPlatform = 'posix'

console.log(fail === 0 ? 'ASK-FLOW-OK' : `ASK-FLOW-FAILED (${fail} failures)`)
if (fail > 0) process.exitCode = 1
server.close()
