#!/usr/bin/env node
// 会话级 AI 服务器门禁的 Host/RPC 行为测试。
// 使用生成后的 lib/index.js 装配 Host,并通过真实 HTTP RPC 验证状态同步。
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const host = await import(pathToFileURL(join(root, 'lib/index.js')).href)

let fail = 0
let passed = 0
const ok = (condition, label) => {
  if (condition) { passed++; console.log('ok', label) }
  else { fail++; console.log('FAIL', label) }
}

const record = {
  kind: 'grant',
  payload: {
    version: 1,
    servers: [{
      id: 'srv1', name: 'dev-box', host: '10.0.0.5', port: 22,
      user: 'deploy', auth: 'agent', level: 'guarded', rules: [],
    }],
  },
}
const credentials = {
  readRecord: async () => record,
  describe: async (ref) => ({ ref, configured: false, source: 'stub', writable: true }),
  resolve: async () => ({ value: 'pw' }),
  modifyRecord: async (_key, fn) => fn(record),
  set: async () => {},
  unset: async () => {},
}

const terminalDone = new Promise(() => {})
let terminalSpawns = 0
const terminalSpecs = []
function terminalOutput() {
  const queue = []
  const waiters = []
  let line = ''
  let running = false
  const push = (value) => {
    if (waiters.length) waiters.shift()({ done: false, value })
    else queue.push(value)
  }
  const output = {
    [Symbol.asyncIterator]() {
      return {
        next: () => queue.length
          ? Promise.resolve({ done: false, value: queue.shift() })
          : new Promise((resolve) => waiters.push(resolve)),
      }
    },
  }
  const prompt = () => 'deploy@dev-box:~$ '
  const write = (data) => {
    for (let i = 0; i < data.length; i++) {
      const ch = data.charAt(i)
      if (ch === '\u0003') { line = ''; running = false; push('\r\n^C\r\n' + prompt()) }
      else if (ch === '\u0015') line = ''
      else if (ch === '\r' || ch === '\n') {
        const command = line
        line = ''
        if (holdCommand === command) { holdCommand = null; running = true; heldCommandStarted = true }
        else push(command + '\r\nok-output\r\n' + prompt())
      } else line += ch
    }
  }
  push(prompt())
  return { output, write }
}
function processHandle(text, done) {
  return {
    pid: 4321,
    write() {},
    terminate() {},
    done: done || Promise.resolve({ exitCode: 0, signal: null }),
    collected: {
      stdout: { readFrom: () => ({ text: text || '' }) },
      stderr: { readFrom: () => ({ text: '' }) },
    },
  }
}

let holdCommand = null
let heldCommandStarted = false
const sshSpecs = []
const subprocess = {
  resolveExecutable: async () => '/usr/bin/ssh',
  terminalEnvironment: async () => ({ platform: 'posix' }),
  spawnTerminal: async (spec) => {
    terminalSpecs.push(spec)
    terminalSpawns++
    const tty = terminalOutput()
    return {
      pid: 2000 + terminalSpawns,
      output: tty.output,
      write: async (data) => { tty.write(data) },
      terminate: async () => {},
      done: terminalDone,
    }
  },
  spawn: (spec) => {
    sshSpecs.push(spec)
    return processHandle('ok-output')
  },
}
const timer = {
  timeout: (ms) => new Promise((resolve) => setTimeout(resolve, ms >= 600000 ? 0 : 0)),
  interval: () => () => {},
}

const AGENT = { id: 'session-a', name: 'agent-a' }
const AGENT2 = { id: 'session-b', name: 'agent-b' }
const fakeUQ = {
  askCalls: 0,
  requests: [],
  connectionAnswer: '允许本次连接',
  ask(request) {
    this.askCalls++
    this.requests.push(request)
    const question = request.questions[0]
    const selected = question.id === 'netshell-connect' ? this.connectionAnswer : '执行一次'
    return Promise.resolve({ answers: [{ id: question.id, selected: [selected] }] })
  },
}

const registeredTools = {}
let rpcHandler = null
const hostCtx = {
  subprocess,
  credentials,
  timer,
  connection: { admit: () => ({ peer: {} }) },
  tools: { register: (tool) => { registeredTools[tool.name] = tool; return () => {} } },
  webServer: { register: (route) => { rpcHandler = route.handler; return () => {} } },
  effect(fn) { fn(); return () => {} },
  get(name) { return name === 'userQuestions' ? fakeUQ : undefined },
}
host.apply(hostCtx, { enabled: true, routePath: '/netshell/rpc' })

const server = createServer((req, res) => rpcHandler(req, res))
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const rpc = async (method, args) => {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/netshell/rpc`, {
    method: 'POST',
    body: JSON.stringify({ method, args }),
  })
  return { status: response.status, json: await response.json().catch(() => null) }
}
const runAs = (agent, args) => registeredTools.netshell_run.execute({ server: 'srv1', ...args }, { agent, signal: undefined })
const gatesFor = async (sessionId) => (await rpc('netshell.sessions.list', { sessionId })).json.gates || []
const gateStateFor = async (sessionId) => {
  const gate = (await gatesFor(sessionId)).find((item) => item.serverId === 'srv1')
  return gate ? gate.state : 'unset'
}
const setGate = (sessionId, state, serverId = 'srv1') => rpc('netshell.gates.set', { sessionId, serverId, state })
const waitFor = async (predicate, label) => {
  const until = Date.now() + 2000
  while (Date.now() < until) {
    if (predicate()) return true
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
  ok(false, label)
  return false
}

// 1. 默认 unset; allow / deny / unset 通过 RPC 更新,非法输入拒绝。
let gates = await gatesFor(AGENT.id)
ok(Array.isArray(gates) && gates.length === 0, '初始 sessions.list gates 为空')
let response = await setGate(AGENT.id, 'allow')
ok(response.status === 200 && response.json.ok === true && response.json.state === 'allow', 'gates.set allow 成功')
ok(await gateStateFor(AGENT.id) === 'allow', 'allow 状态出现在对应会话的 sessions.list')
response = await setGate(AGENT.id, 'deny')
ok(response.status === 200 && response.json.state === 'deny' && await gateStateFor(AGENT.id) === 'deny', 'gates.set deny 生效')
response = await setGate(AGENT.id, 'unset')
ok(response.status === 200 && response.json.state === 'unset' && await gateStateFor(AGENT.id) === 'unset', 'gates.set unset 删除状态')
response = await setGate(AGENT.id, 'unknown')
ok(response.status >= 400, '非法 gate state 被拒绝')
response = await rpc('netshell.gates.set', { serverId: 'srv1', state: 'allow' })
ok(response.status >= 400, '缺少 sessionId 的 gates.set 被拒绝')
response = await rpc('netshell.gates.set', { sessionId: AGENT.id, state: 'allow' })
ok(response.status >= 400, '缺少 serverId 的 gates.set 被拒绝')

// 2. 手动 deny 不弹确认卡、不启动终端或 SSH。
response = await setGate(AGENT.id, 'deny')
const askBeforeManualDeny = fakeUQ.askCalls
const terminalBeforeManualDeny = terminalSpawns
const sshBeforeManualDeny = sshSpecs.length
let result = await runAs(AGENT, { command: 'echo blocked-by-gate' })
ok(result.blocked === true && result.action === 'session-disabled', '手动 deny 返回 session-disabled blocked')
ok(fakeUQ.askCalls === askBeforeManualDeny, '手动 deny 不调用 userQuestions')
ok(terminalSpawns === terminalBeforeManualDeny && sshSpecs.length === sshBeforeManualDeny, '手动 deny 不启动 terminal 或 SSH')

// 3. 手动 allow 后直接执行,不弹连接确认卡。
await setGate(AGENT.id, 'allow')
const askBeforeManualAllow = fakeUQ.askCalls
result = await runAs(AGENT, { command: 'echo allowed-by-gate' })
ok(result.ok === true && result.blocked === false && String(result.output).includes('ok-output'), '手动 allow 直接执行命令')
ok(fakeUQ.askCalls === askBeforeManualAllow, '手动 allow 不弹连接确认卡')
ok(await gateStateFor(AGENT.id) === 'allow', '执行后仍保留 allow gate')

// 4. 确认卡明确拒绝会同步为 deny,后续调用直接 blocked。
await setGate(AGENT.id, 'unset')
fakeUQ.connectionAnswer = '拒绝'
const askBeforePromptDeny = fakeUQ.askCalls
result = await runAs(AGENT, { command: 'echo first-connect-denied' })
ok(fakeUQ.askCalls === askBeforePromptDeny + 1, '未设置 gate 时连接前弹确认卡')
ok(await gateStateFor(AGENT.id) === 'deny', '确认卡回答拒绝同步为 deny gate')
const askBeforeRetryDeny = fakeUQ.askCalls
const terminalBeforeRetryDeny = terminalSpawns
result = await runAs(AGENT, { command: 'echo retry-denied' })
ok(result.blocked === true && result.action === 'session-disabled', '确认卡拒绝后再次调用直接 blocked')
ok(fakeUQ.askCalls === askBeforeRetryDeny && terminalSpawns === terminalBeforeRetryDeny, '拒绝后再次调用不弹卡且不建 terminal')

// 5. 确认卡回答允许会同步为 allow。
await setGate(AGENT.id, 'unset')
fakeUQ.connectionAnswer = '允许本次连接'
result = await runAs(AGENT, { command: 'echo first-connect-allowed' })
ok(result.ok === true && result.blocked === false, '确认卡允许后命令执行成功')
ok(await gateStateFor(AGENT.id) === 'allow', '确认卡回答允许同步为 allow gate')

// 6. 手动 unset 恢复连接前询问。
await setGate(AGENT.id, 'unset')
const askBeforeUnsetRun = fakeUQ.askCalls
result = await runAs(AGENT, { command: 'echo ask-after-unset' })
ok(result.ok === true && fakeUQ.askCalls === askBeforeUnsetRun + 1, '手动 unset 后恢复连接前询问')
ok(await gateStateFor(AGENT.id) === 'allow', 'unset 后确认允许重新写入 allow')

// 7. 会话隔离:AGENT 的 deny 不影响 AGENT2。
await setGate(AGENT.id, 'deny')
const askBeforeSecondAgent = fakeUQ.askCalls
result = await runAs(AGENT2, { command: 'echo second-agent' })
ok(result.ok === true && fakeUQ.askCalls === askBeforeSecondAgent + 1, '另一会话首次使用仍独立询问')
ok(await gateStateFor(AGENT.id) === 'deny' && await gateStateFor(AGENT2.id) === 'allow', '两个 Agent 的 gate 状态彼此隔离')

// 8. sessions.list 报告 AI 忙碌;共享 PTY 执行期间拒绝普通输入并允许 Ctrl+C。
const listed = await rpc('netshell.sessions.list', { sessionId: AGENT2.id })
const remoteSession = listed.json.sessions.find((item) => item.serverId === 'srv1')
ok(!!remoteSession && remoteSession.serverName === 'dev-box', 'sessions.list 条目包含 serverId 和 serverName')
const heldCommand = 'echo busy-window'
holdCommand = heldCommand
heldCommandStarted = false
const busyRun = runAs(AGENT2, { command: heldCommand })
const captured = await waitFor(() => heldCommandStarted, '命令已写入共享 PTY')
if (captured) {
  const busyList = await rpc('netshell.sessions.list', { sessionId: AGENT2.id })
  const busySession = busyList.json.sessions.find((item) => item.id === remoteSession.id)
  ok(!!busySession && busySession.agentBusy === true && busySession.aiCommandActive === true, '工具执行期间 sessions.list 报告 AI 正在占用 PTY')
  response = await rpc('netshell.input', { id: remoteSession.id, data: 'echo interleaved\r' })
  ok(response.status >= 400 && String(response.json.error).includes('AI 正在当前终端执行命令'), 'AI 执行期间拒绝普通终端输入')
  response = await rpc('netshell.input', { id: remoteSession.id, data: '\u0003' })
  result = await busyRun
  ok(response.status === 200 && result.action === 'interrupted', 'Ctrl+C 中断 AI 命令并恢复共享 shell')
} else {
  await busyRun.catch(() => {})
}

// 9. 用户主动断开清除该服务器在所有会话的 gate,之后恢复询问。
await setGate(AGENT.id, 'deny')
await setGate(AGENT2.id, 'allow')
const beforeDisconnect = await rpc('netshell.sessions.list', {})
const liveSession = beforeDisconnect.json.sessions.find((item) => item.serverId === 'srv1' && item.status !== 'closed')
ok(!!liveSession, '断开前存在可断开的远程会话')
if (liveSession) {
  response = await rpc('netshell.disconnect', { id: liveSession.id })
  ok(response.status === 200 && response.json.ok === true, 'netshell.disconnect 成功')
  ok(await gateStateFor(AGENT.id) === 'unset' && await gateStateFor(AGENT2.id) === 'unset', 'disconnect 清除该服务器所有会话的 gate')
  const askBeforeReconnect = fakeUQ.askCalls
  fakeUQ.connectionAnswer = '允许本次连接'
  result = await runAs(AGENT, { command: 'echo reconnect-after-disconnect' })
  ok(result.ok === true && fakeUQ.askCalls === askBeforeReconnect + 1, 'disconnect 后下次调用恢复连接前询问')
  ok(await gateStateFor(AGENT.id) === 'allow', '重新确认后 gate 回到 allow')
}

// 关闭 RPC 服务;终端的 done promise 故意常驻,不阻止 Node 退出。
await new Promise((resolve) => server.close(resolve))
console.log(fail === 0 ? `GATE-FLOW-OK (${passed} assertions)` : `GATE-FLOW-FAILED (${fail} failures, ${passed} passed)`)
if (fail > 0) process.exitCode = 1
