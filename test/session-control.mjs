#!/usr/bin/env node
// Client 会话 gate 纯函数与关键 UI / 数据流源码断言。
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'src/nsh-client.js'), 'utf8')

const gateStart = source.indexOf('function gateStateOf(')
const busyStart = source.indexOf('function aiBusyServers(')
const afterBusy = busyStart < 0 ? -1 : source.indexOf('\nfunction ', busyStart + 1)
if (gateStart < 0 || busyStart < 0 || afterBusy < 0 || busyStart <= gateStart) {
  throw new Error('gateStateOf / aiBusyServers source boundary not found')
}
const helpers = new Function(
  source.slice(gateStart, busyStart) + '\n' + source.slice(busyStart, afterBusy) +
  '\nreturn { gateStateOf: gateStateOf, aiBusyServers: aiBusyServers };',
)()

let fail = 0
let passed = 0
const ok = (condition, label) => {
  if (condition) { passed++; console.log('ok', label) }
  else { fail++; console.log('FAIL', label) }
}

// gateStateOf 仅将显式 allow / deny 视为已设置状态。
ok(helpers.gateStateOf({}, 'srv1') === 'unset', '缺省 gate 返回 unset')
ok(helpers.gateStateOf(null, 'srv1') === 'unset', '空 gates 返回 unset')
ok(helpers.gateStateOf({ srv1: 'allow' }, 'srv1') === 'allow', 'allow gate 原样返回')
ok(helpers.gateStateOf({ srv1: 'deny' }, 'srv1') === 'deny', 'deny gate 原样返回')
ok(helpers.gateStateOf({ srv1: 'unset', srv2: true }, 'srv1') === 'unset'
  && helpers.gateStateOf({ srv1: 'unset', srv2: true }, 'srv2') === 'unset', '未知或 unset 值归一为 unset')

const screens = new Map([
  ['session-z1', { serverId: 'srv-z', serverName: 'Zulu', agentBusy: true }],
  ['session-a1', { serverId: 'srv-a', serverName: 'Alpha', agentBusy: true }],
  ['session-a2', { serverId: 'srv-a2', serverName: 'Alpha', agentBusy: true }],
  ['session-z2', { serverId: 'srv-z', serverName: 'Zulu', agentBusy: true }],
  ['local-session', { serverId: 'local', serverName: 'Local', agentBusy: true }],
  ['no-server-id', { serverId: null, serverName: 'No ID', agentBusy: true }],
  ['idle-session', { serverId: 'srv-idle', serverName: 'Idle', agentBusy: false }],
])
const busy = helpers.aiBusyServers(screens)
ok(!!busy && busy.ids['srv-z'] === true && busy.ids['srv-a'] === true && busy.ids['srv-a2'] === true,
  'AI 忙碌的远程 serverId 被收集')
ok(!busy.ids.local && !busy.ids['srv-idle'] && Object.keys(busy.ids).length === 3,
  '忽略本地会话、无 serverId 会话和空闲会话')
ok(Array.isArray(busy.names) && busy.names.join('|') === 'Alpha|Zulu',
  'AI 忙碌服务器名称去重并排序')

// 关键客户端功能和会话 slot 数据流应由源码直接提供。
ok(source.includes('.nsh-srow-ai'), '服务器行 / 会话行包含 AI 忙碌样式')
ok(source.includes('@keyframes nsh-row-flash'), '源码定义 nsh-row-flash keyframes')
ok(source.includes('nsh-gate-btn'), '服务器行包含 gate 按钮样式')
ok(source.includes('aiUsing'), '终端数量提示文案包含 aiUsing i18n key')
ok(source.includes('props.sessionId') && /function\s*\(props\)\s*\{\s*return\s+NetshellView\(props\)/.test(source),
  'conversation.view slot 转发 props 并读取 props.sessionId')
ok(source.includes('netshell.gates.set'), '客户端通过 netshell.gates.set 更新 gate')
ok(source.includes('nsh-paste-sink') && source.includes('armNativePaste') && source.includes('onPaste: onPaste'), '终端支持系统 paste 事件回退')

console.log(fail === 0 ? `SESSION-CONTROL-OK (${passed} assertions)` : `SESSION-CONTROL-FAILED (${fail} failures, ${passed} passed)`)
if (fail > 0) process.exitCode = 1
