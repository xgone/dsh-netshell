#!/usr/bin/env node
/**
 * 静态包(lib/)冒烟测试:不依赖真实 DSH 运行时,用桩服务驱动生成的两个半区,
 * 验证「宿主 harness shim → HTTP RPC 分发 → 客户端工厂装配」整条链路。
 *
 *   node test/smoke.mjs   (或 pnpm test)
 */
import { createServer } from 'node:http'
import { mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// ── @deepseek-ai/dsh-tools 桩(冒烟只需恒等 defineTool;真实安装用真包) ──
const toolsStubDir = join(root, 'node_modules/@deepseek-ai/dsh-tools')
if (!existsSync(join(toolsStubDir, 'package.json'))) {
  mkdirSync(toolsStubDir, { recursive: true })
  writeFileSync(join(toolsStubDir, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh-tools', version: '0.0.0-smoke', type: 'module', main: 'index.js' }))
  writeFileSync(join(toolsStubDir, 'index.js'), 'export function defineTool(definition) { return definition }\n')
  console.log('smoke: 已写入 dsh-tools 桩(node_modules,不入库)')
}

let passed = 0
function ok(condition, label) {
  if (!condition) { console.error('FAIL: ' + label); process.exitCode = 1 } else { passed++; console.log('ok: ' + label) }
}

const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
ok(!manifest.dependencies?.['@deepseek-ai/dsh-tools'], 'dsh-tools 不作为 profile runtime dependency 安装')
ok(manifest.peerDependencies?.['@deepseek-ai/dsh-tools'] && manifest.peerDependenciesMeta?.['@deepseek-ai/dsh-tools']?.optional === true, 'dsh-tools 声明为 optional peer')

// 依赖注入随宿版本变化:DSH 0.3 的 connection.admit 需要消费者注入
// connection.authentication;0.4 起关联服务键改用冒号、timer 迁到 std:timer;
// 0.2 没有认证子服务。用假宿主包模拟各版本。
function computeInjectForVersion(version) {
  const dir = join(tmpdir(), 'netshell-inject-' + version.replace(/[^a-z0-9]/gi, '-') + '-' + process.pid)
  const pkgRoot = join(dir, 'node_modules/@deepseek-ai/dsh')
  const toolsRoot = join(dir, 'node_modules/@deepseek-ai/dsh-tools')
  mkdirSync(pkgRoot, { recursive: true })
  mkdirSync(toolsRoot, { recursive: true })
  writeFileSync(join(pkgRoot, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version, type: 'module', main: 'index.js' }))
  writeFileSync(join(pkgRoot, 'index.js'), 'export default {}\n')
  writeFileSync(join(toolsRoot, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh-tools', version, type: 'module', main: 'index.js' }))
  writeFileSync(join(toolsRoot, 'index.js'), 'export function defineTool(definition) { return definition }\n')
  const entry = join(dir, 'entry.js')
  writeFileSync(entry, 'const m = await import(' + JSON.stringify(pathToFileURL(join(root, 'lib/index.js')).href) + '); console.log(JSON.stringify(m.inject))\n')
  try {
    const out = execFileSync(process.execPath, [entry], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] })
    return JSON.parse(String(out).trim())
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const inject02 = computeInjectForVersion('0.2.2-rc.1')
const inject03 = computeInjectForVersion('0.3.0-rc.1')
const inject04 = computeInjectForVersion('0.4.0-rc.1')
ok(!inject02.includes('connection.authentication'), '0.2 宿主不注入 connection.authentication')
ok(inject03.includes('connection.authentication') && inject03.includes('timer'), '0.3 宿主注入 connection.authentication 与 timer')
ok(inject04.includes('connection:authentication') && !inject04.includes('connection.authentication'), '0.4 宿主使用冒号形式的 connection:authentication')
ok(inject04.includes('std:timer') && !inject04.includes('timer'), '0.4 宿主注入 std:timer 而不是 timer')
ok(inject04.includes('connection') && inject04.includes('webServer'), '0.4 注入列表仍包含基础服务')

// ── 宿主半区:装配 + RPC 路由挂到真实 http server ─────────────────────────
const host = await import(pathToFileURL(join(root, 'lib/index.js')).href)
ok(host.name === 'netshell', '宿主导出 name=netshell')
ok(Array.isArray(host.inject) && ['subprocess', 'credentials', 'tools', 'webServer', 'connection'].every(s => host.inject.includes(s)) && (host.inject.includes('timer') || host.inject.includes('std:timer')), '宿主 inject 覆盖所需服务')

const fakeCredentials = {
  readRecord: async () => ({ kind: 'grant', payload: { version: 1, servers: [{ id: 'srv1', name: 'dev-box', host: '10.0.0.5', port: 22, user: 'deploy', auth: 'agent', level: 'guarded' }] } }),
}
const registeredTools = {}
let rpcHandler = null
let admitted = true
const indexListeners = []
const connection = { admit: () => admitted ? { peer: {} } : { rejection: 401 } }
const hostCtx = {
  subprocess: {}, credentials: fakeCredentials, timer: {}, connection,
  tools: { register: (tool) => { registeredTools[tool.name] = tool; return () => {} } },
  webServer: { register: (route) => { rpcHandler = route.handler; return () => {} } },
  on(name, listener) { if (name === 'webserver/index-inject') indexListeners.push(listener); return () => {} },
  effect(fn) { const d = fn(); return () => { if (typeof d === 'function') d() } },
}
host.apply(hostCtx, { enabled: true, routePath: '/netshell/rpc' })
ok(typeof rpcHandler === 'function', 'webServer 路由已注册')
const indexRows = []
for (const listener of indexListeners) listener(indexRows)
ok(indexRows.some(row => row.name === '__DSH_NETSHELL_RPC_PATH__' && row.value === '/netshell/rpc'), '默认 RPC 路径写入 Web boot injection')
let customRoutePath = null
const customRows = []
host.apply({
  ...hostCtx,
  tools: { register: () => () => {} },
  webServer: { register: (route) => { customRoutePath = route.path; return () => {} } },
  on(name, listener) { if (name === 'webserver/index-inject') customRows.push(listener); return () => {} },
}, { enabled: true, routePath: '/custom/rpc' })
const customIndexRows = []
for (const listener of customRows) listener(customIndexRows)
ok(customRoutePath === '/custom/rpc' && customIndexRows.some(row => row.value === '/custom/rpc'), '自定义 RPC 路径同步到 Host 与 boot injection')
ok(registeredTools.netshell_servers && registeredTools.netshell_run, 'netshell_servers / netshell_run 已注册')
// 0.2.3 识别 environment,0.3.0 识别 host;当前桩只保留原定义,
// 因此检查两种声明均存在,由对应 DSH 版本归一化其认识的字段。
const hostLibSource = readFileSync(join(root, 'lib/index.js'), 'utf8')
ok(/netshell_servers:\s*'independent'/.test(hostLibSource) && /netshell_run:\s*'explicit'/.test(hostLibSource), '工具声明 servers=independent / run=explicit')
ok((hostLibSource.match(/environment:\s*TOOL_ENVIRONMENT\./g) || []).length === 2, '兼容旧版 environment 元数据')
ok((hostLibSource.match(/host:\s*TOOL_ENVIRONMENT\./g) || []).length === 2, '兼容新版 host 元数据')

// 服务器侧直连工具执行(过 defineTool 归一化后的定义)
const toolResult = await registeredTools.netshell_servers.execute({})
ok(Array.isArray(toolResult.servers) && toolResult.servers[0].id === 'srv1', 'netshell_servers.execute 经凭据桩返回档案')

// 挂真实 http server,验证 RPC 分发(含错误路径)
const server = createServer((req, res) => rpcHandler(req, res))
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port
const rpc = async (method, body, method_) => {
  const res = await fetch(`http://127.0.0.1:${port}/netshell/rpc`, { method: method_ || 'POST', ...(method_ ? {} : { body }) })
  return { status: res.status, json: await res.json().catch(() => null) }
}
const sessions = await rpc('netshell.sessions.list', JSON.stringify({ method: 'netshell.sessions.list', args: {} }))
ok(sessions.status === 200 && Array.isArray(sessions.json.sessions), 'RPC: sessions.list → 200')
admitted = false
const unauthorized = await rpc('netshell.sessions.list', JSON.stringify({ method: 'netshell.sessions.list', args: {} }))
ok(unauthorized.status === 401, 'RPC: 未认证请求 → 401')
const unauthorizedGet = await rpc(null, null, 'GET')
ok(unauthorizedGet.status === 401, 'RPC: 未认证 GET 先过认证门 → 401')
admitted = true
const missing = await rpc('nope', JSON.stringify({ method: 'nope', args: {} }))
ok(missing.status === 404, 'RPC: 未知方法 → 404')
const removedLocal = await rpc('netshell.local.connect', JSON.stringify({ method: 'netshell.local.connect', args: {} }))
ok(removedLocal.status === 404, '本地终端入口已交由官方持久终端')
const badMethod = await rpc(null, null, 'GET')
ok(badMethod.status === 405, 'RPC: GET → 405')
const broken = await rpc('x', '{oops')
ok(broken.status === 500, 'RPC: 非法 JSON → 500')

// ── 客户端半区:window/__ModuleLoader__/require/document 桩 + 装配 ─────────
const registrations = []
const insertedStyles = []
const clientFetches = []
globalThis.__DSH_NETSHELL_RPC_PATH__ = '/custom/rpc'
globalThis.fetch = async (input) => {
  clientFetches.push(String(input))
  return { ok: true, status: 200, json: async () => ({ servers: [], sessions: [] }) }
}
globalThis.window = { __ModuleLoader__: { load(definition) { globalThis.__clientDef = definition } } }
globalThis.document = {
  createElement: () => ({ setAttribute() {}, textContent: '', remove() {} }),
  head: { appendChild(el) { insertedStyles.push(el) } },
}
const reactStub = { createElement: (type, props, ...children) => ({ type, props, children }) }
const requireStub = (id) => { if (id === 'react') return reactStub; throw new Error('unexpected require: ' + id) }

await import(pathToFileURL(join(root, 'lib/client.js')).href)
const clientDef = globalThis.__clientDef
ok(clientDef && clientDef.id === '@xgone/dsh-netshell', '客户端经 __ModuleLoader__.load 注册')
const clientPlugin = clientDef.factory(requireStub)

const clientEffects = []
const slotsFacade = {
  inject: (slotName, factory) => { const reg = factory(); registrations.push({ slotName, reg }) },
  register: (meta) => meta,
}
const clientCtx = {
  get(name) { return name === 'slots' ? slotsFacade : undefined },
  effect(fn) { const d = fn(); clientEffects.push(d); return () => { if (typeof d === 'function') d() } },
}
clientPlugin.apply(clientCtx)
ok(registrations.map(r => r.slotName).join(',') === 'conversation.view,conversation.session.header.actions,settings.section', 'View、会话 Header action 和设置 slot 已注册')
const labeled = registrations.filter(r => r.reg.label !== undefined)
ok(labeled.length === 2 && labeled.every(r => typeof r.reg.label === 'function' && typeof r.reg.label() === 'string'), 'Slot label 使用字符串 thunk')
ok(registrations.some(r => r.reg.id === 'netshell-session-count' && r.reg.name === 'conversation.session.header.actions' && r.reg.order === 100), '活跃终端数注册在会话标题行右侧')
ok(!registrations.some(r => r.slotName === 'conversation.session.header.utilities'), '右上角 header utility 不再显示活跃终端数')
ok(insertedStyles.length === 1 && insertedStyles[0].textContent.includes('.nsh-root'), '样式已注入')
const clientLibSource = readFileSync(join(root, 'lib/client.js'), 'utf8')
ok(clientLibSource.includes('margin-block:1px calc(-1 * var(--dsh-composer-height, 152px))') && !clientLibSource.includes('data-conversation-composer-overlay'), 'View 根使用 0.4 composer overlay 布局且不再依赖已移除的属性')
ok(clientFetches.includes('custom/rpc'), 'Client 使用 boot injection 的自定义 document-relative RPC 路径')
ok(readFileSync(join(root, 'lib/client.js'), 'utf8').includes('if (!res.ok)'), 'Client 检查 RPC HTTP 错误状态')

// 清理:客户端 150ms 轮询 interval 的 disposer 生效(进程可退出)
for (const dispose of clientEffects) dispose()
server.close()
ok(passed > 0, `全部 ${passed} 项断言通过`)
