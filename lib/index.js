/**
 * NetShell — DSH 远程终端插件(Loader 静态包 · 宿主半区)
 *
 * 由 scripts/build.mjs 从 src/nsh-host.js 生成,请勿手改;
 * 改 dev/ 源码后运行 `pnpm build` 重新生成。
 *
 * 静态模式与动态沙箱的差异全部收敛在本文件的 shim 里:
 *   - harness.handle(method, fn)   → 内存 handler 表 + 一个 POST <RPC 路由> 分发
 *   - harness.defineTool(def)      → @deepseek-ai/dsh-tools 的 defineTool(归一化参数 schema)
 *   - harness.registerTool(ctx, t) → ctx.tools.register(t)
 * 业务逻辑(SSH 会话、Guard、凭据)与动态模式完全同一份源码。
 *
 * DSH profiles use a hoisted node_modules layout. Installing dsh-tools as a
 * plugin dependency can shadow the runtime's compatible copy and disable the
 * required tools service. Resolve it from the DSH host entry first instead.
 */
import { createRequire as createHostRequire } from 'node:module'
import { pathToFileURL as hostFileUrl } from 'node:url'

async function loadHostDshTools() {
  const hostEntry = process.argv[1]
  if (!hostEntry) throw new Error('netshell: cannot resolve @deepseek-ai/dsh-tools without the DSH host entry')
  try {
    const resolved = createHostRequire(hostEntry).resolve('@deepseek-ai/dsh-tools')
    return await import(hostFileUrl(resolved).href)
  } catch (error) {
    throw new Error('netshell: @deepseek-ai/dsh-tools was not found from the DSH host entry; install the plugin in a compatible DSH profile.', { cause: error })
  }
}

const hostDshTools = await loadHostDshTools()
const defineTool = hostDshTools.defineTool

const name = 'netshell'

/** 静态 loader 需要的服务:动态注入的三项 + 工具注册表 + Web 路由表 + 连接认证。 */
const inject = ['subprocess', 'credentials', 'timer', 'tools', 'webServer', 'connection']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ enabled?: boolean, routePath?: string }} [config]
 */
function apply(ctx, config) {
  if (config && config.enabled === false) return
  const routePath = (config && config.routePath) || '/netshell/rpc'

  /** @type {Map<string, (args: any) => any>} harness.handle 注册的 RPC 方法表 */
  const handlers = new Map()

  const harness = {
    handle(method, fn) {
      handlers.set(String(method), fn)
      return () => { if (handlers.get(String(method)) === fn) handlers.delete(String(method)) }
    },
    defineTool,
    registerTool: (c, tool) => c.tools.register(tool),
  }

  /** 读整个请求体(上限 2 MB,防呆)。 */
  function readBody(req) {
    return new Promise((resolveBody, rejectBody) => {
      const chunks = []
      let size = 0
      req.on('data', (chunk) => {
        size += chunk.length
        if (size > 2 * 1024 * 1024) { rejectBody(new Error('body too large')); req.destroy(); return }
        chunks.push(chunk)
      })
      req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')))
      req.on('error', rejectBody)
    })
  }

  /** 单一 RPC 端点:POST { method, args } → handler(args) 的 JSON 结果。 */
  const disposeRoute = ctx.webServer.register({
    kind: 'exact',
    path: routePath,
    handler: async (req, res) => {
      const json = (code, value) => {
        res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(value))
      }
      try {
        const admission = ctx.connection.admit({ headers: req.headers })
        if ('rejection' in admission) {
          return json(admission.rejection, { error: admission.rejection === 401 ? 'unauthorized' : 'forbidden' })
        }
        if (req.method !== 'POST') return json(405, { error: 'method not allowed' })
        const parsed = JSON.parse((await readBody(req)) || '{}')
        const handler = handlers.get(String(parsed.method))
        if (handler === undefined) return json(404, { error: 'unknown method: ' + String(parsed.method) })
        return json(200, await handler(parsed.args || {}))
      } catch (error) {
        return json(500, { error: String((error && error.message) || error) })
      }
    },
  })
  ctx.effect(() => disposeRoute, 'netshell: rpc route')
  if (typeof ctx.on === 'function') {
    ctx.on('webserver/index-inject', (table) => {
      table.push({ kind: 'global', name: '__DSH_NETSHELL_RPC_PATH__', value: routePath })
    })
  }

  // 内联动态源码(函数体):var …; return { inject, apply }
  const plugin = (function (harness) {
var OUT_CAP = 160000, OUT_KEEP = 120000, EV_CAP = 500, HIST_CAP = 100
var COLS = 120, ROWS = 32
var PKEY = 'netshell/profiles'
// 工具 ask 挂起(面板裁决)与 confirmToken 的共同有效期:到期自动撤销挂起并作废令牌。
var TOOL_ASK_TTL = 600000

var BUILTIN_RULES = [
  { pattern: 'rm -rf /*', action: 'deny', note: '递归强删根路径' },
  { pattern: 'rm -fr /*', action: 'deny', note: '递归强删根路径' },
  { pattern: 'rm -rf /', action: 'deny', note: '递归强删根路径' },
  { pattern: 'mkfs*', action: 'deny', note: '格式化文件系统' },
  { pattern: 'dd if=* of=/dev/*', action: 'deny', note: 'dd 直写设备' },
  { pattern: 'dd of=/dev/*', action: 'deny', note: 'dd 直写设备' },
  { pattern: '*>/dev/sd*', action: 'deny', note: '覆写磁盘设备' },
  { pattern: ':(){ :|:& };:', action: 'deny', note: 'fork 炸弹' },
  { pattern: 'chmod -R 777 /*', action: 'deny', note: '根路径全开放权限' },
  { pattern: 'rm -rf *', action: 'ask', note: '递归强删' },
  { pattern: 'rm -fr *', action: 'ask', note: '递归强删' },
  { pattern: 'rm -r *', action: 'ask', note: '递归删除' },
  { pattern: 'rm *', action: 'ask', note: '删除文件/目录' },
  { pattern: 'shutdown*', action: 'ask', note: '关机' },
  { pattern: 'reboot*', action: 'ask', note: '重启' },
  { pattern: 'halt*', action: 'ask', note: '停机' },
  { pattern: 'poweroff*', action: 'ask', note: '关机' },
  { pattern: 'init 0', action: 'ask', note: '关机' },
  { pattern: 'init 6', action: 'ask', note: '重启' },
  { pattern: 'drop database *', action: 'ask', note: '删除数据库' },
  { pattern: 'drop table *', action: 'ask', note: '删除数据表' },
  { pattern: 'truncate table *', action: 'ask', note: '清空数据表' },
  { pattern: 'git push --force*', action: 'ask', note: '强推覆盖远端' },
  { pattern: 'git push -f*', action: 'ask', note: '强推覆盖远端' },
  { pattern: 'git reset --hard*', action: 'ask', note: '硬重置丢弃改动' },
  { pattern: 'iptables -F*', action: 'ask', note: '清空防火墙规则' },
  { pattern: 'nft flush*', action: 'ask', note: '清空防火墙规则' },
  { pattern: 'crontab -r*', action: 'ask', note: '删除全部定时任务' },
  { pattern: 'docker system prune*', action: 'ask', note: '清理 docker 资源' },
  { pattern: 'docker volume rm*', action: 'ask', note: '删除数据卷' },
  { pattern: 'kubectl delete *', action: 'ask', note: '删除 k8s 资源' },
  { pattern: 'chmod -R 777 *', action: 'ask', note: '递归全开放权限' },
  { pattern: 'apt remove*', action: 'ask', note: '卸载系统包' },
  { pattern: 'apt-get remove*', action: 'ask', note: '卸载系统包' },
  { pattern: 'apt purge*', action: 'ask', note: '卸载系统包' },
  { pattern: 'yum remove*', action: 'ask', note: '卸载系统包' },
  { pattern: 'yum erase*', action: 'ask', note: '卸载系统包' },
  { pattern: 'dd*', action: 'ask', note: '低级磁盘写入' },
  { pattern: 'history -c', action: 'ask', note: '清除 shell 历史' }
]

// 跨 realm 要点:本插件代码运行在 node:vm 沙箱 realm,沙箱里new的对象字面量
// 的 Object.prototype 是沙箱的,credentials-local(宿主 realm)的 assertJsonValue
// 用宿主的 Object.prototype 做全等比较,必然不等。因此所有要写进 GrantRecord
// payload 的对象,必须以宿主 realm 出身的对象为基础改造:
//  · credentials.describe() 返回的 CredentialInfo(宿主 realm)→ delete 字段后当空白对象
//  · readRecord 返回的 rec.payload.servers(宿主 realm YAML 解析)→ 原地改
//  · RPC args 里的 server/rules(宿主 realm JSON 解析)→ 原地改
// 数组走 Array.isArray(跨 realm 安全),原始值无 realm 概念,均不受限。

var globCache = new Map()
function globToRe(p) {
  var re = globCache.get(p)
  if (re) return re
  var src = ''
  for (var i = 0; i < p.length; i++) {
    var ch = p[i]
    if (ch === '*') src += '[\\s\\S]*'
    else if (ch === '?') src += '.'
    else src += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }
  re = new RegExp('^' + src + '$', 'i')
  globCache.set(p, re)
  return re
}

function variants(cmd) {
  var out = [cmd]
  var cur = cmd
  for (var i = 0; i < 3; i++) {
    var n = cur.replace(/^(sudo|doas|nice|nohup|env)\s+/, '').replace(/\s+$/, '')
    if (n === cur) break
    out.push(n); cur = n
  }
  return out
}

function matchRule(rules, cmd) {
  var vs = variants(cmd)
  for (var i = 0; i < rules.length; i++) {
    var r = rules[i]
    if (!r || !r.pattern) continue
    var re = globToRe(r.pattern)
    for (var j = 0; j < vs.length; j++) {
      if (re.test(vs[j])) return r
    }
  }
  return null
}

function evaluateFor(server, cmd) {
  var custom = (server && Array.isArray(server.rules)) ? server.rules : []
  var deny = matchRule(custom.filter(function (r) { return r.action === 'deny' }), cmd)
  if (deny) return { action: 'deny', rule: deny }
  var hit = matchRule(custom.filter(function (r) { return r.action !== 'deny' }), cmd)
  if (hit) return { action: hit.action, rule: hit }
  var bdeny = matchRule(BUILTIN_RULES.filter(function (r) { return r.action === 'deny' }), cmd)
  if (bdeny) return { action: 'deny', rule: bdeny }
  var bhit = matchRule(BUILTIN_RULES.filter(function (r) { return r.action === 'ask' }), cmd)
  if (bhit) return { action: 'ask', rule: bhit }
  var level = server && server.level ? server.level : 'guarded'
  if (level === 'locked') return { action: 'ask', rule: { pattern: '*', note: 'locked 模式:白名单外一律确认' } }
  return { action: 'allow', rule: null }
}

function refFor(id) {
  return 'NETSHELL_PW_' + String(id).replace(/[^A-Za-z0-9]/g, '').toUpperCase()
}

var nsToken = Math.random().toString(36).slice(2, 8)

return {
  inject: ['subprocess', 'credentials', 'timer', 'connection'],
  apply: function (ctx) {
    var subprocess = ctx.subprocess
    var credentials = ctx.credentials
    var timer = ctx.timer
    var connection = ctx.connection
    var NL = String.fromCharCode(10)
    var sessions = new Map()
    var nonce = 0
    // 危险命令的工具挂起记录(askTokens):首选路径是插件直调宿主 userQuestions.ask
    // 在对话窗口弹原生确认卡、原地等待真人回答(机制性绑定,无令牌);仅当弹卡不可用
    // (无 answerer / 子代理上下文 / 动态加载无服务)时回退「面板挂起 + 一次性令牌」——
    // 令牌只有在面板真实裁决(allow/always/deny)后才可兑现,choice 参数不作授权依据。
    var askTokens = new Map()
    // 模型建连确认的在途请求:同一 Agent + 服务器同时只允许一条确认/建连流程,
    // 避免并发工具调用在用户回答前各自启动 SSH;底层 SSH 会话仍由所有 Agent 共享。
    var modelConnectJobs = new Map()
    // 会话级服务器门禁:会话 id(= Agent id,也就是 DSH 对话会话 id)→ 服务器 id →
    // 'allow' | 'deny'。没有记录等价于 unset:AI 首次使用先弹连接确认卡。
    // 只存在内存里,插件停止/DSH 重启即清空;网关只约束 AI,netshell_run 之外的人工
    // 连接不受影响。显式 deny 不再重复弹卡,直到用户在终端面板左侧重新启用。
    var sessionGates = new Map()
    var activeSessionByAgent = new Map()

    function modelAgentId(agent) {
      return agent && agent.id != null ? String(agent.id) : null
    }

    function gateState(sessionId, serverId) {
      if (sessionId == null || serverId == null) return null
      var gates = sessionGates.get(String(sessionId))
      if (!gates) return null
      var value = gates.get(String(serverId))
      return value === 'allow' || value === 'deny' ? value : null
    }

    function setGateState(sessionId, serverId, state) {
      if (sessionId == null || serverId == null) return
      if (state !== 'allow' && state !== 'deny') return
      var key = String(sessionId)
      var gates = sessionGates.get(key)
      if (!gates) { gates = new Map(); sessionGates.set(key, gates) }
      gates.set(String(serverId), state)
    }

    function clearGate(sessionId, serverId) {
      if (sessionId == null || serverId == null) return
      var key = String(sessionId)
      var gates = sessionGates.get(key)
      if (!gates) return
      gates.delete(String(serverId))
      if (gates.size === 0) sessionGates.delete(key)
    }

    // 用户主动断开或删除服务器档案时,清除该服务器在所有会话里的门禁记录
    // (与旧版“主动断开即撤销服务器级授权”的语义保持一致)。
    function clearServerGates(serverId) {
      if (serverId == null) return
      var target = String(serverId)
      sessionGates.forEach(function (gates, sessionId) {
        gates.delete(target)
        if (gates.size === 0) sessionGates.delete(sessionId)
      })
    }

    function sessionGateBlockedResult(server, cmd) {
      var name = (server && (server.name || server.host)) || '目标服务器'
      return {
        ok: false, blocked: true, action: 'session-disabled', rule: null, output: '', command: cmd,
        message: '当前会话已被用户禁用「' + name + '」服务器,如需使用请在「远程终端」面板左侧点击「启用」。'
      }
    }

    // 宿主 realm 空白对象工厂:describe 返回的 CredentialInfo 是宿主 realm
    // 出身,delete 掉字段后就是干净的宿主 plain object。
    function hostBlank(ref) {
      return credentials.describe(ref).then(function (info) {
        try { delete info.configured } catch (e) {}
        try { delete info.source } catch (e) {}
        try { delete info.writable } catch (e) {}
        return info
      })
    }

    function pushEvent(s, ev) {
      s.evSeq += 1
      ev.seq = s.evSeq
      ev.at = Date.now()
      s.events.push(ev)
      if (s.events.length > EV_CAP) s.events.splice(0, 100)
    }

    function onOutput(s, chunk) {
      s.outAll += chunk
      if (s.outAll.length > OUT_CAP) {
        var cut = s.outAll.length - OUT_KEEP
        s.outAll = s.outAll.slice(cut)
        s.outBase += cut
        s.dropped += cut
      }
      s.tail = (s.tail + chunk).slice(-60)
      if (/permission denied/i.test(chunk)) s.hint = '认证失败:密码错误或被服务器拒绝'
      else if (/connection refused/i.test(chunk)) s.hint = '连接被拒绝:目标端口未开放'
      else if (/connection timed out|operation timed out/i.test(chunk)) s.hint = '连接超时'
      else if (/could not resolve hostname/i.test(chunk)) s.hint = '主机名无法解析'
      else if (/host key verification failed|remote host identification has changed/i.test(chunk)) s.hint = '主机密钥校验失败:服务器指纹与已记录不一致(可能重装系统或被劫持);确认是重装后,清除 ~/.dsh/netshell/known_hosts 中该主机条目再试'
      if (s.status === 'connecting') s.status = 'live'
      if (/password\s*:\s*$/i.test(s.tail) || /password for .*:/i.test(s.tail)) s.atPwPrompt = true
    }

    function onExit(s, outcome) {
      if (s.status === 'closed') return
      s.status = 'closed'
      s.pending = null
      s.aiCommandActive = false
      s.aiInterrupted = false
      s.agentBusy = false
      s.closedReason = s.hint || ('远程会话结束 (exit=' + (outcome && outcome.exitCode != null ? outcome.exitCode : 'signal') + ')')
      pushEvent(s, { type: 'closed', reason: s.closedReason })
      cleanupAskpass(s)
    }

    function cleanupAskpass(s) {
      if (!s) return
      var askpassPath = s.askpassPath
      var keyCopyPath = s.keyCopyPath
      s.askpassPath = null
      s.keyCopyPath = null
      if (s.platform === 'windows') {
        if (askpassPath) ignoreAsync(runWindowsPowerShell('Remove-Item -LiteralPath $env:NS_FILE -Force -ErrorAction SilentlyContinue', { NS_FILE: askpassPath }))
        if (s.keyCopyDir) ignoreAsync(runWindowsPowerShell('Remove-Item -LiteralPath $env:NS_DIR -Recurse -Force -ErrorAction SilentlyContinue', { NS_DIR: s.keyCopyDir }))
        else if (keyCopyPath) ignoreAsync(runWindowsPowerShell('Remove-Item -LiteralPath $env:NS_FILE -Force -ErrorAction SilentlyContinue', { NS_FILE: keyCopyPath }))
        return
      }
      var paths = []
      if (askpassPath) paths.push(askpassPath)
      if (keyCopyPath) paths.push(keyCopyPath)
      if (paths.length === 0) return
      try {
        var cleanup = subprocess.spawn({
          argv: ['/bin/sh', '-c', 'rm -f -- "$1"', 'sh', paths[0]],
          cwd: '/tmp',
          stdio: { stdin: 'ignore', stdout: { maxBytes: 1024 }, stderr: { maxBytes: 1024 } },
          graceMs: 3000
        })
        ignoreAsync(cleanup && cleanup.done)
      } catch (e) {}
    }

    function ignoreAsync(value) {
      try {
        if (value && typeof value.catch === 'function') value.catch(function () {})
      } catch (e) {}
    }

    function write(s, data) {
      if (!s || !s.handle) return Promise.resolve()
      var previous = s.writeQueue || Promise.resolve()
      var job = previous.catch(function () {}).then(function () { return s.handle.write(data) })
      s.writeQueue = job
      // Callers that do not need to await the write still must not create an
      // unhandled rejection when an SSH PTY disappears concurrently.
      job.catch(function () {})
      return job
    }

    function waitWrites(s) {
      return s && s.writeQueue ? s.writeQueue : Promise.resolve()
    }

    function terminateHandle(s) {
      if (!s || !s.handle) return Promise.resolve()
      try {
        var job = Promise.resolve(s.handle.terminate())
        job.catch(function () {})
        return job
      } catch (e) {
        return Promise.reject(e)
      }
    }

    function submitEnter(s) {
      if (s.pending) return
      var cmd = s.line.replace(/^\s+|\s+$/g, '')
      s.line = ''
      if (s.atPwPrompt || cmd === '') {
        s.atPwPrompt = false
        write(s, '\r')
        return
      }
      var v = evaluateFor(s.server, cmd)
      if (v.action === 'allow') {
        write(s, '\r')
        s.hist.push(cmd)
        if (s.hist.length > HIST_CAP) s.hist.shift()
        pushEvent(s, { type: 'exec', command: cmd })
      } else if (v.action === 'deny') {
        write(s, '\u0015')
        pushEvent(s, { type: 'deny', command: cmd, rule: v.rule.note || v.rule.pattern })
      } else {
        nonce += 1
        // from: 'line' = 人工在终端敲的行(裁决放行后向 PTY 写 \r 执行);
        // from: 'tool' = netshell_run 面板回退挂起(命令尚未写入 PTY,重试后走同一 shell)。
        s.pending = { id: 'pd' + nonce, command: cmd, rule: v.rule && (v.rule.note || v.rule.pattern), from: 'line' }
        pushEvent(s, { type: 'ask', command: cmd, rule: v.rule && (v.rule.note || v.rule.pattern) })
      }
    }

    function recallSet(s, text) {
      write(s, '\u0015')
      s.line = text
      if (text) write(s, text)
    }

    function recallHistory(s, dir) {
      if (s.hist.length === 0) return
      if (dir === 'up') {
        if (s.histIdx === undefined) s.histIdx = s.hist.length - 1
        else if (s.histIdx > 0) s.histIdx -= 1
        else return
      } else {
        if (s.histIdx === undefined) return
        if (s.histIdx < s.hist.length - 1) s.histIdx += 1
        else { s.histIdx = undefined; recallSet(s, ''); return }
      }
      recallSet(s, s.hist[s.histIdx])
    }

    function onInput(s, data) {
      if (s.status === 'closed') return
      if (s.pending) return
      if (data === '\r') { submitEnter(s); return }
      if (data === '\u007f') { s.line = s.line.slice(0, -1); write(s, data); return }
      if (data === '\u0015' || data === '\u0003' || data === '\u000c') { s.line = ''; write(s, data); return }
      if (data === '\u001b[A') { recallHistory(s, 'up'); return }
      if (data === '\u001b[B') { recallHistory(s, 'down'); return }
      if (data.indexOf('\u001b[') === 0) { write(s, data); return }
      if (data === '\t') { write(s, data); return }
      s.line += data
      write(s, data)
    }

    // 防绕过:netshell.input 的 data 若内嵌 \r / \n,必须拆段送入——每一段回车都
    // 走 onInput('\r') → submitEnter → evaluateFor,保证不存在「绕过 Guard 直达
    // PTY」的输入形态(0.6.0 及之前,一条多字符 data 可整体旁路 Guard 直接执行)。
    // 合法浏览器客户端只发单键(回车是单独一条 '\r'),含换行的多字符只可能来自
    // 粘贴等批量输入,拆段语义与逐键等价。
    function feedMultiline(s, data) {
      var segs = data.replace(/\r\n/g, '\r').split(/[\r\n]/)
      for (var i = 0; i < segs.length; i++) {
        var seg = segs[i]
        for (var j = 0; j < seg.length; j++) onInput(s, seg.charAt(j))
        if (i < segs.length - 1) onInput(s, '\r')
      }
    }

    function addServerAllowRule(server, cmd) {
      return credentials.modifyRecord(PKEY, function (cur) {
        if (!cur || cur.kind !== 'grant' || !cur.payload || !Array.isArray(cur.payload.servers)) return cur
        var arr = cur.payload.servers
        for (var i = 0; i < arr.length; i++) {
          if (arr[i] && arr[i].id === server.id) {
            var rules = Array.isArray(arr[i].rules) ? arr[i].rules : []
            for (var j = 0; j < rules.length; j++) if (rules[j] && rules[j].pattern === cmd) return cur
            return hostBlank(refFor(server.id)).then(function (rule) {
              rule.pattern = cmd
              rule.action = 'allow'
              rule.note = '用户永久放行'
              rules.push(rule)
              arr[i].rules = rules
              return cur
            })
          }
        }
        return cur
      })
    }

    // 宿主 userQuestions 服务(与内置 ask_user_question 同一实例):确认卡弹在对话
    // 窗口、工具原地等待真人回答,答案由宿主返回——模型无从代答。
    // 该服务由 base bundle 的 user-questions 行提供;为兼容静态/动态两种挂载形态,
    // 依次尝试:自身 ctx → live agent 的 ctx(agent.ctx)→ agents 注册表取 live 再取 ctx。
    // 每一步的成败写入 diag,回退时随 message 带出,便于定位「为什么没弹原生卡」。
    function resolveUserQuestions(agent) {
      var uq
      var diag = []
      try {
        uq = ctx.get('userQuestions')
        diag.push('own=' + (uq ? 'yes' : 'no'))
      } catch (e) { diag.push('own=throw:' + (e && e.message)) }
      if (uq) return { uq: uq, diag: diag.join(',') }
      if (agent) {
        diag.push('agent=' + (agent.id || 'yes'))
        if (agent.ctx) {
          try {
            uq = agent.ctx.get('userQuestions')
            diag.push('agentCtx=' + (uq ? 'yes' : 'no'))
          } catch (e) { diag.push('agentCtx=throw:' + (e && e.message)) }
        } else {
          diag.push('agentCtx=none')
        }
        if (!uq) {
          try {
            var agents = ctx.get('agents')
            diag.push('agents=' + (agents ? 'yes' : 'no'))
            if (agents) {
              var live = agents.get(agent.id)
              diag.push('live=' + (live ? 'yes' : 'no'))
              if (live && live.ctx) {
                try {
                  uq = live.ctx.get('userQuestions')
                  diag.push('liveCtx=' + (uq ? 'yes' : 'no'))
                } catch (e) { diag.push('liveCtx=throw:' + (e && e.message)) }
              } else if (live) {
                diag.push('liveCtx=none')
              }
            }
          } catch (e) { diag.push('agents=throw:' + (e && e.message)) }
        }
      } else {
        diag.push('agent=missing')
      }
      return { uq: uq, diag: diag.join(',') }
    }

    function modelConnectionResult(server, action, detail) {
      var name = (server && (server.name || server.host)) || '目标服务器'
      var suffix = detail ? ' ' + detail : ''
      return {
        ok: false,
        blocked: true,
        action: action,
        needsConfirmation: true,
        server: server && server.id,
        output: '',
        message: '未建立到「' + name + '」的远程连接。' + suffix
      }
    }

    // 模型首次使用服务器,或用户主动断开后授权已被清除时,必须先取得真人确认。
    // 确认服务不可用时 fail closed:不建立 SSH,也不把连接确认降级成模型可伪造的参数。
    function requestModelConnectionApproval(server, cmd, exec) {
      var rq = resolveUserQuestions(exec && exec.agent)
      var uq = rq.uq
      if (!uq || !exec || !exec.agent) {
        return Promise.resolve({
          approved: false,
          result: modelConnectionResult(server, 'connect-confirmation-unavailable', '当前无法弹出用户确认卡,为安全起见未自动连接。[' + rq.diag + ']')
        })
      }
      var question = {
        id: 'netshell-connect',
        header: '远程连接确认',
        question: '模型请求连接「' + (server.name || server.host) + '」并执行远程命令,是否允许?' + NL + '$ ' + String(cmd || ''),
        detail: '这是首次使用该服务器,或用户之前手动断开过该服务器。允许后当前模型会话可持续使用该服务器(可在「远程终端」面板左侧随时禁用);拒绝会在当前会话禁用该服务器。',
        options: [
          { label: '允许本次连接', description: '允许当前模型会话连接并持续使用该服务器,可在终端面板左侧随时禁用' },
          { label: '拒绝', description: '不建立远程连接,并在当前会话禁用该服务器' }
        ]
      }
      function ask(withAgent) {
        var req = { questions: [question], signal: exec.signal }
        if (withAgent) req.agent = exec.agent
        return Promise.resolve().then(function () { return uq.ask(req) })
      }
      function parseAnswer(ans) {
        var selected = ans && ans.answers && ans.answers[0] && ans.answers[0].selected
        var pick = Array.isArray(selected) && selected.length > 0 ? selected[0] : ''
        if (pick === '允许本次连接') return { approved: true }
        if (pick === '拒绝') {
          // 用户明确选择拒绝:除本次阻止外,还会把该服务器在当前会话标记为
          // deny,之后同一会话的模型调用不再重复弹卡(可在终端面板左侧重新启用)。
          return {
            approved: false,
            denied: true,
            result: modelConnectionResult(server, 'connect-deny', '用户拒绝了本次连接确认,已在当前会话禁用该服务器。')
          }
        }
        // 空答案/自定义答案不是明确的拒绝选择,本次按安全默认阻止,但不改变门禁。
        return {
          approved: false,
          result: modelConnectionResult(server, 'connect-deny', '连接确认没有收到有效选择。')
        }
      }
      function failed(e, diag) {
        var code = (e && e.code) || '?'
        if (code === 'ASK_ABORTED') {
          return { approved: false, result: modelConnectionResult(server, 'aborted', '用户中止了连接确认。') }
        }
        return {
          approved: false,
          result: modelConnectionResult(server, 'connect-confirmation-unavailable', '当前无法完成用户确认,为安全起见未自动连接。[' + diag + ' code=' + code + ']')
        }
      }
      return ask(true).then(parseAnswer, function (e) {
        // 与危险命令确认一致:带 agent 的作用域没有 answerer 时,
        // 退一次全局 waterfall,但授权仍然只来自真人答案。
        if (e && e.code === 'NO_PROVIDER') {
          return ask(false).then(parseAnswer, function (e2) { return failed(e2, rq.diag + ',global') })
        }
        return failed(e, rq.diag)
      })
    }

    // 查找「面板已裁决、尚未被兑现」的工具令牌:(服务器, 命令) 精确匹配。
    function findDecided(serverId, cmd) {
      var found = null
      askTokens.forEach(function (entry, key) {
        if (!found && entry.decision && entry.serverId === serverId && entry.cmd === cmd) {
          found = { key: key, entry: entry }
        }
      })
      return found
    }

    // 弹卡不可用时的回退:在共享会话挂起(面板横幅可见)+ 签发一次性令牌。
    // 令牌只有在面板真实点击(allow/always/deny)后才可兑现,模型无法自行放行。
    // diag 是「为什么没弹原生卡」的诊断串,随 message 带出并打日志。
    function panelAskFallback(disp, server, cmd, askRule, diag) {
      try { console.error('[netshell] 原生弹卡不可用,面板兜底 diag=' + (diag || 'none')) } catch (e) {}
      if (disp.pending) {
        return Promise.resolve({
          ok: false, blocked: true, action: 'ask', rule: askRule, command: cmd, output: '',
          message: '该会话已有一条待确认命令(' + disp.pending.command + '),请先提醒用户在「远程终端」面板完成裁决。[' + (diag || '') + ']'
        })
      }
      nonce += 1
      var tkey = 'ct' + nonce
      nonce += 1
      var pid = 'pd' + nonce
      askTokens.set(tkey, { serverId: server.id, cmd: cmd, at: Date.now(), pendingId: pid, decision: null })
      disp.pending = { id: pid, command: cmd, rule: askRule, from: 'tool', token: tkey }
      pushEvent(disp, { type: 'ask', command: cmd, rule: askRule })
      // 与令牌同窗自动过期:防止模型弃走后挂起永久阻塞该会话输入。
      timer.timeout(TOOL_ASK_TTL).then(function () {
        var entry = askTokens.get(tkey)
        if (entry && entry.pendingId === pid) {
          askTokens.delete(tkey)
          if (disp.pending && disp.pending.id === pid) cancelPending(disp, cmd)
        }
      }, function () {})
      return Promise.resolve({
        ok: false, blocked: true, action: 'ask', needsConfirmation: true,
        confirmToken: tkey, rule: askRule, command: cmd, output: '',
        message: '命令命中危险规则「' + askRule + '」,已挂起等待用户裁决(10 分钟内有效)。请调用 ask_user_question 提醒用户打开「远程终端」面板,点击「执行一次 / 永久放行该命令 / 拒绝」;面板裁决是唯一授权凭证,再用返回的 confirmToken 重新调用本工具。[未弹原生卡:' + (diag || '未知') + ']'
      })
    }

    function decide(s, pendingId, action) {
      if (!s.pending || s.pending.id !== pendingId) return Promise.reject(new Error('没有匹配的待确认请求'))
      var cmd = s.pending.command
      var from = s.pending.from || 'line'
      var token = s.pending.token || null
      s.pending = null
      var canWrite = !!s.handle
      var hasHist = Array.isArray(s.hist)
      // 工具挂起(from 'tool')的裁决记到 askTokens 令牌上,作为 netshell_run 兑现的
      // 唯一授权凭证;命令尚未写入 PTY,模型重试后才进入当前交互 shell 执行。
      // 人工挂起(from 'line')保持原行为:\r 执行 / \u0015 复位远端行。
      if (token) {
        var entry = askTokens.get(token)
        if (entry) entry.decision = action
      }
      if (action === 'deny') {
        var denyWrite = canWrite && from === 'line' ? write(s, '\u0015') : Promise.resolve()
        return denyWrite.then(function () {
          pushEvent(s, { type: 'deny', command: cmd, rule: '用户拒绝' })
          return { ok: true }
        })
      }
      var after = function () {
        var allowWrite = canWrite && from === 'line' ? write(s, '\r') : Promise.resolve()
        return allowWrite.then(function () {
          if (hasHist && from === 'line') s.hist.push(cmd)
          pushEvent(s, { type: 'ask-allow', command: cmd })
          return { ok: true }
        })
      }
      if (action === 'always') {
        return addServerAllowRule(s.server, cmd).then(after)
      }
      return after()
    }

function runWindowsPowerShell(command, env) {
      return subprocess.resolveExecutable('powershell.exe').then(function (powershellPath) {
        var h = subprocess.spawn({
          argv: [powershellPath, '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); ' + command],
          cwd: '.',
          env: env || {},
          stdio: { stdin: 'ignore', stdout: { maxBytes: 4096 }, stderr: { maxBytes: 4096 } },
          graceMs: 5000
        })
        return h.done.then(function (out) {
          var stdout = h.collected && h.collected.stdout ? h.collected.stdout.readFrom(0).text : ''
          var stderr = h.collected && h.collected.stderr ? h.collected.stderr.readFrom(0).text : ''
          if (!out || out.exitCode !== 0) {
            throw new Error('Windows PowerShell 操作失败 (exit=' + (out && out.exitCode) + ')' + (stderr ? ': ' + stderr.trim() : ''))
          }
          return stdout.replace(/^\s+|\s+$/g, '')
        })
      })
    }

    function preparePrivateKey(s, sourcePath) {
      if (!sourcePath) return Promise.reject(new Error('私钥认证需要填写私钥路径'))
      if (s.platform !== 'windows') return Promise.resolve(sourcePath)
      nonce += 1
      var directoryName = 'netshell-key-' + nsToken + '-' + nonce
      var command = "$ErrorActionPreference = 'Stop'; $source = $env:NS_KEY_SOURCE; $directory = Join-Path $env:TEMP $env:NS_KEY_DIR; try { " +
        "if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw 'Private key file not found' }; " +
        "$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User; " +
        "$directoryAcl = [System.Security.AccessControl.DirectorySecurity]::new(); $directoryAcl.SetAccessRuleProtection($true, $false); $directoryAcl.SetOwner($sid); " +
        "$directoryRule = [System.Security.AccessControl.FileSystemAccessRule]::new($sid, [System.Security.AccessControl.FileSystemRights]::FullControl, ([System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [System.Security.AccessControl.InheritanceFlags]::ObjectInherit), [System.Security.AccessControl.PropagationFlags]::None, [System.Security.AccessControl.AccessControlType]::Allow); [void]$directoryAcl.AddAccessRule($directoryRule); " +
        "[void][System.IO.Directory]::CreateDirectory($directory, $directoryAcl); $destination = Join-Path $directory 'id_key.pem'; " +
        "$sourceStream = [System.IO.File]::Open($source, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read); " +
        "try { $destinationStream = [System.IO.File]::Open($destination, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None); " +
        "try { $sourceStream.CopyTo($destinationStream); $destinationStream.Flush($true) } finally { $destinationStream.Dispose() } } finally { $sourceStream.Dispose() }; " +
        "$fileAcl = Get-Acl -LiteralPath $destination; $fileAcl.SetAccessRuleProtection($true, $false); foreach ($ace in @($fileAcl.Access)) { [void]$fileAcl.RemoveAccessRuleSpecific($ace) }; $fileAcl.SetOwner($sid); " +
        "$userRule = [System.Security.AccessControl.FileSystemAccessRule]::new($sid, [System.Security.AccessControl.FileSystemRights]::FullControl, [System.Security.AccessControl.AccessControlType]::Allow); [void]$fileAcl.AddAccessRule($userRule); Set-Acl -LiteralPath $destination -AclObject $fileAcl; " +
        "Write-Output $destination; Write-Output $directory } catch { Remove-Item -LiteralPath $directory -Recurse -Force -ErrorAction SilentlyContinue; throw }"
      return runWindowsPowerShell(command, { NS_KEY_SOURCE: sourcePath, NS_KEY_DIR: directoryName }).then(function (paths) {
        var parts = paths.split(/\r?\n/)
        var copyPath = parts[0]
        var copyDirectory = parts[1]
        if (!copyPath || !copyDirectory) throw new Error('无法创建权限受限的 Windows 私钥副本')
        s.keyCopyPath = copyPath
        s.keyCopyDir = copyDirectory
        return copyPath
      })
    }

    function makeAskpass(s) {
      nonce += 1
      if (s.platform === 'windows') {
        var windowsFileName = 'netshell-askpass-' + nsToken + '-' + nonce + '.cmd'
        var CRLF = String.fromCharCode(13) + String.fromCharCode(10)
        var quote = String.fromCharCode(39)
        var windowsScript = '@echo off' + CRLF +
          '"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); [Console]::WriteLine([Environment]::GetEnvironmentVariable(' + quote + 'NETSHELL_PW' + quote + '))"' + CRLF
        var writeCommand = "$ErrorActionPreference = 'Stop'; $path = Join-Path $env:TEMP $env:NS_FILE; [System.IO.File]::WriteAllText($path, $env:NS_SCRIPT); Write-Output $path"
        return runWindowsPowerShell(writeCommand, { NS_FILE: windowsFileName, NS_SCRIPT: windowsScript }).then(function (dest) {
          if (!dest) throw new Error('创建 Windows askpass 辅助脚本失败:未返回文件路径')
          s.askpassPath = dest
          return dest
        })
      }
      var dest = '/tmp/.netshell-askpass-' + nsToken + '-' + nonce + '.sh'
      var NL = String.fromCharCode(10)
      var BACK = String.fromCharCode(92)
      var script = '#!/bin/sh' + NL + 'printf "%s' + BACK + 'n" "$NETSHELL_PW"' + NL
      var cmd = 'umask 077 && printf %s "$NS_SCRIPT" > "$1" && chmod 700 "$1"'
      return subprocess.spawn({
        argv: ['/bin/sh', '-c', cmd, 'sh', dest],
        cwd: '/tmp',
        env: { NS_SCRIPT: script },
        stdio: { stdin: 'ignore', stdout: { maxBytes: 2048 }, stderr: { maxBytes: 2048 } },
        graceMs: 5000
      }).done.then(function (out) {
        if (out.exitCode !== 0) throw new Error('创建 askpass 辅助脚本失败 (exit=' + out.exitCode + ')')
        s.askpassPath = dest
        return dest
      })
    }

    // 插件私有 known_hosts:Windows 使用 DSH_HOME(或 USERPROFILE/.dsh),POSIX 保留 0700/0600 权限。
    var khFileJobs = { posix: null, windows: null }
    function knownHostsFile(platform) {
      var mode = platform === 'windows' ? 'windows' : 'posix'
      if (khFileJobs[mode]) return khFileJobs[mode]
      var job
      if (mode === 'windows') {
        var windowsCommand = "$ErrorActionPreference = 'Stop'; $root = $env:DSH_HOME; if (-not $root) { $root = Join-Path $env:USERPROFILE '.dsh' }; $directory = Join-Path $root 'netshell'; New-Item -ItemType Directory -Force -Path $directory | Out-Null; $file = Join-Path $directory 'known_hosts'; $stream = [System.IO.File]::Open($file, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::ReadWrite); $stream.Dispose(); Write-Output $file"
        job = runWindowsPowerShell(windowsCommand).then(function (text) {
          if (!text) throw new Error('无法初始化插件私有 known_hosts 文件(DSH_HOME/netshell 或 ~/.dsh/netshell)')
          return text
        })
      } else {
        var cmd = 'D="${DSH_HOME:-$HOME/.dsh}/netshell"; F="$D/known_hosts";' +
          ' mkdir -p "$D" && chmod 700 "$D" && touch "$F" && chmod 600 "$F" && printf %s "$F"'
        var h = subprocess.spawn({
          argv: ['/bin/sh', '-c', cmd, 'sh'],
          cwd: '/tmp',
          stdio: { stdin: 'ignore', stdout: { maxBytes: 2048 }, stderr: { maxBytes: 2048 } },
          graceMs: 3000
        })
        job = h.done.then(function (out) {
          var text = h.collected && h.collected.stdout ? h.collected.stdout.readFrom(0).text : ''
          text = text.replace(/^\s+|\s+$/g, '')
          if (!out || out.exitCode !== 0 || !text) throw new Error('无法初始化插件私有 known_hosts 文件(~/.dsh/netshell/)')
          return text
        })
      }
      khFileJobs[mode] = job
      job.catch(function () { if (khFileJobs[mode] === job) khFileJobs[mode] = null })
      return job
    }

    function sanitize(server, info) {
      var out = {}
      for (var k in server) out[k] = server[k]
      out.hasPassword = !!(info && info.configured)
      return out
    }

    harness.handle('netshell.profiles.list', function () {
      return credentials.readRecord(PKEY).then(function (rec) {
        var payload = rec && rec.kind === 'grant' ? rec.payload : null
        var servers = payload && Array.isArray(payload.servers) ? payload.servers : []
        var jobs = servers.map(function (sv) {
          return credentials.describe(refFor(sv.id)).then(function (info) { return sanitize(sv, info) }).catch(function () { return sanitize(sv, null) })
        })
        return Promise.all(jobs).then(function (list) { return { servers: list } })
      })
    })

    harness.handle('netshell.profiles.save', function (args) {
      var sv = args && args.server
      if (!sv || !sv.name || !sv.host || !sv.user) return Promise.reject(new Error('名称、主机、用户名为必填项'))
      var port = parseInt(String(sv.port || '22'), 10)
      if (!(port >= 1 && port <= 65535)) return Promise.reject(new Error('端口必须是 1-65535 的整数'))
      return credentials.readRecord(PKEY).then(function (rec) {
        var old = rec && rec.kind === 'grant' && rec.payload && Array.isArray(rec.payload.servers) ? rec.payload.servers : null
        var target = null
        if (old) {
          for (var i = 0; i < old.length; i++) if (old[i] && old[i].id === sv.id) target = old[i]
        }
        var isNew = target === null
        var jobs = []
        if (isNew) {
          jobs.push(hostBlank(refFor('srvnew' + (++nonce))).then(function (blank) {
            target = blank
            if (old) old.push(target)
          }))
        }
        return Promise.all(jobs).then(function () {
          target.id = target.id || ('srv' + Math.random().toString(36).slice(2, 10))
          if (!target.createdAt) target.createdAt = Date.now()
          target.name = String(sv.name)
          target.host = String(sv.host)
          target.port = port
          target.user = String(sv.user)
          target.auth = sv.auth === 'key' || sv.auth === 'agent' ? sv.auth : 'password'
          if (target.auth === 'key') target.keyPath = String(sv.keyPath || '')
          else { try { delete target.keyPath } catch (e) {} }
          target.level = sv.level === 'open' || sv.level === 'locked' ? sv.level : 'guarded'
          target.rules = Array.isArray(sv.rules) ? sv.rules.filter(function (r) { return r && r.pattern }) : []
          try { delete target.hasPassword } catch (e) {}
          var servers = old ? old : [target]
          var pwJobs = []
          if (target.auth === 'password') {
            if (typeof args.password === 'string' && args.password.length > 0) pwJobs.push(credentials.set(refFor(target.id), args.password))
            else if (args.clearPassword) pwJobs.push(credentials.unset(refFor(target.id)))
          }
          return Promise.all(pwJobs).then(function () {
            return credentials.describe(refFor(target.id)).then(function (info) {
              var hasPassword = !!(info && info.configured)
              try { delete info.configured } catch (e) {}
              try { delete info.source } catch (e) {}
              try { delete info.writable } catch (e) {}
              info.version = 1
              info.servers = servers
              var next = { kind: 'grant', payload: info }
              return credentials.modifyRecord(PKEY, function () { return next }).then(function () {
                var out = {}
                for (var k in target) out[k] = target[k]
                out.hasPassword = hasPassword
                return { server: out }
              })
            })
          })
        })
      })
    })

    harness.handle('netshell.profiles.delete', function (args) {
      var id = args && args.id
      if (!id) return Promise.reject(new Error('缺少 id'))
      clearServerGates(id)
      var stopJobs = []
      sessions.forEach(function (s) {
        if (s.server && s.server.id === id && s.status !== 'closed') stopJobs.push(terminateHandle(s))
      })
      return Promise.all(stopJobs).then(function () { return credentials.readRecord(PKEY) }).then(function (rec) {
        if (!rec || rec.kind !== 'grant' || !rec.payload || !Array.isArray(rec.payload.servers)) return { ok: true }
        rec.payload.servers = rec.payload.servers.filter(function (x) { return x && x.id !== id })
        return credentials.modifyRecord(PKEY, function () { return rec }).then(function () {
          return credentials.unset(refFor(id)).catch(function () {})
        }).then(function () { return { ok: true } })
      })
    })

        // ---- 服务器 / 会话 辅助 ----
    function resolveServer(serverId) {
      return credentials.readRecord(PKEY).then(function (rec) {
        var payload = rec && rec.kind === 'grant' ? rec.payload : null
        var servers = payload && Array.isArray(payload.servers) ? payload.servers : []
        for (var i = 0; i < servers.length; i++) if (servers[i] && servers[i].id === serverId) return servers[i]
        return null
      })
    }

    function makeVirtualSession(server) {
      var s = {
        id: 'ns' + Date.now().toString(36) + (++nonce),
        server: server, status: 'live', outAll: '', outBase: 0, dropped: 0,
        events: [], evSeq: 0, line: '', hist: [], histIdx: undefined,
        pending: null, tail: '', atPwPrompt: false, hint: null, closedReason: null, askpassPath: null
      }
      sessions.set(s.id, s)
      return s
    }

    function remotePlatform() {
      if (typeof subprocess.terminalEnvironment !== 'function') return Promise.resolve('posix')
      return subprocess.terminalEnvironment().then(function (env) {
        return env && env.platform === 'windows' ? 'windows' : 'posix'
      })
    }

    function spawnSession(server, signal) {
      return remotePlatform().then(function (platform) {
        return subprocess.resolveExecutable('ssh').then(function (sshPath) {
          var s = {
            id: 'ns' + Date.now().toString(36) + (++nonce),
            server: server, platform: platform, status: 'connecting', createdAt: Date.now(), lastHumanInputAt: 0,
            outAll: '', outBase: 0, dropped: 0,
            events: [], evSeq: 0, line: '', hist: [], histIdx: undefined,
            pending: null, tail: '', atPwPrompt: false, hint: null, closedReason: null, askpassPath: null, keyCopyPath: null
          }
          var envJob = Promise.resolve(null)
          if (server.auth === 'password') {
            envJob = credentials.resolve(refFor(server.id)).then(function (rc) {
              if (!rc || !rc.value) return Promise.reject(new Error('该服务器未设置密码,请先在设置中保存密码'))
              return rc.value
            })
          }
          var keyJob = server.auth === 'key' ? preparePrivateKey(s, server.keyPath) : Promise.resolve(null)
          return Promise.all([envJob, knownHostsFile(platform), keyJob]).then(function (rs) {
            var pw = rs[0]
            var khFile = rs[1]
            var keyPath = rs[2]
            var askpassJob = server.auth === 'password' ? makeAskpass(s) : Promise.resolve(null)
            return askpassJob.then(function () {
              var argv = [sshPath, '-tt',
                '-o', 'StrictHostKeyChecking=accept-new',
                '-o', 'UserKnownHostsFile=' + khFile,
                '-o', 'NumberOfPasswordPrompts=1',
                '-o', 'ServerAliveInterval=15',
                '-o', 'ConnectTimeout=12']
              if (server.auth === 'agent') argv.push('-o', 'BatchMode=yes')
              if (server.auth === 'key') argv.push('-i', keyPath, '-o', 'IdentitiesOnly=yes')
              argv.push('-p', String(server.port || 22), server.user + '@' + server.host)
              var env = { TERM: 'xterm-256color', DISPLAY: 'netshell:0' }
              if (server.auth === 'password') {
                env.SSH_ASKPASS = s.askpassPath
                env.SSH_ASKPASS_REQUIRE = 'force'
                env.NETSHELL_PW = pw
              }
              return subprocess.spawnTerminal({
                argv: argv, cwd: platform === 'windows' ? '.' : '/tmp', env: env, rows: ROWS, cols: COLS,
                terminalType: 'xterm-256color', graceMs: 3000, signal: signal
              }).then(function (handle) {
                s.handle = handle
                sessions.set(s.id, s)
                var outputIterator = handle.output[Symbol.asyncIterator]()
                var consume = function () {
                  return outputIterator.next().then(function (r) {
                    if (!r.done) { onOutput(s, r.value); return consume() }
                  })
                }
                void consume().catch(function () {})
                handle.done.then(function (out) { onExit(s, out) }).catch(function () { onExit(s, { exitCode: null, signal: null }) })
                return s
              })
            })
          }).catch(function (error) {
            cleanupAskpass(s)
            throw error
          })
        })
      })
    }

    function resolveLocalShell() {
      var platformJob = typeof subprocess.terminalEnvironment === 'function'
        ? subprocess.terminalEnvironment()
        : Promise.resolve({ platform: 'posix' })
      return platformJob.then(function (env) {
        var candidates = env && env.platform === 'windows'
          ? [
            { name: 'pwsh', kind: 'powershell' },
            { name: 'powershell', kind: 'powershell' },
            { name: 'cmd', kind: 'cmd' },
            { name: 'bash', kind: 'posix' },
            { name: 'sh', kind: 'posix' }
          ]
          : [
            { name: 'bash', kind: 'posix' },
            { name: 'sh', kind: 'posix' },
            { name: 'pwsh', kind: 'powershell' },
            { name: 'powershell', kind: 'powershell' },
            { name: 'cmd', kind: 'cmd' }
          ]
        function next(i) {
          if (i >= candidates.length) return Promise.reject(new Error('找不到本地 Shell(bash/sh/pwsh/powershell/cmd)'))
          var candidate = candidates[i]
          return subprocess.resolveExecutable(candidate.name).then(function (path) {
            return { path: path, kind: candidate.kind }
          }, function () { return next(i + 1) })
        }
        return next(0)
      })
    }

    function spawnLocalSession() {
      return resolveLocalShell().then(function (shell) {
        var s = {
          id: 'ns' + Date.now().toString(36) + (++nonce),
          server: { id: 'local', name: '本地终端', local: true }, status: 'connecting', createdAt: Date.now(), lastHumanInputAt: 0,
          outAll: '', outBase: 0, dropped: 0, events: [], evSeq: 0, line: '', hist: [], histIdx: undefined,
          pending: null, tail: '', atPwPrompt: false, hint: null, closedReason: null, askpassPath: null
        }
        var argv = shell.kind === 'cmd'
          ? [shell.path]
          : shell.kind === 'powershell'
            ? [shell.path, '-NoLogo', '-NoExit']
            : [shell.path, '-i']
        return subprocess.spawnTerminal({
          argv: argv, cwd: '.', env: { TERM: 'xterm-256color' }, rows: ROWS, cols: COLS,
          terminalType: 'xterm-256color', graceMs: 3000
        }).then(function (handle) {
          s.handle = handle
          sessions.set(s.id, s)
          var outputIterator = handle.output[Symbol.asyncIterator]()
               var consume = function () {
            return outputIterator.next().then(function (r) {
              if (!r.done) { onOutput(s, r.value); return consume() }
            })
          }
          void consume().catch(function () {})
          handle.done.then(function (out) { onExit(s, out) }).catch(function () { onExit(s, { exitCode: null, signal: null }) })
          return s
        })
      })
    }

    function findOpenSession(serverId) {
      var found = null
      var foundAt = -1
      sessions.forEach(function (s) {
        if (!s.handle || !s.server || s.server.id !== serverId || s.status === 'closed') return
        var usedAt = s.lastHumanInputAt || s.createdAt || 0
        if (!found || usedAt >= foundAt) { found = s; foundAt = usedAt }
      })
      return found
    }

    function ensureSession(server, signal, preferredSessionId) {
      var preferred = preferredSessionId ? sessions.get(preferredSessionId) : null
      if (preferred && preferred.handle && preferred.status !== 'closed' && preferred.server && preferred.server.id === server.id) {
        return Promise.resolve(preferred)
      }
      var existing = findOpenSession(server.id)
      if (existing) return Promise.resolve(existing)
      return spawnSession(server, signal)
    }

    function ensureModelSession(server, cmd, exec) {
      var agent = exec && exec.agent
      var sessionId = modelAgentId(agent)
      var jobKey = sessionId == null ? String(server.id) : sessionId + '\u0000' + String(server.id)
      var active = modelConnectJobs.get(jobKey)
      if (active) return active

      var job = Promise.resolve().then(function () {
        var state = sessionId == null ? null : gateState(sessionId, server.id)
        var approval
        if (state === 'allow') approval = Promise.resolve({ approved: true })
        else if (state === 'deny') approval = Promise.resolve({ approved: false, denied: true, result: sessionGateBlockedResult(server, cmd) })
        else approval = requestModelConnectionApproval(server, cmd, exec)
        return approval.then(function (decision) {
          if (!decision.approved) {
            // 只有用户在确认卡里明确拒绝才落 deny;中止/无法弹卡等不代表用户选择,
            // 不能把服务器永久禁用。
            if (decision.denied && sessionId != null) setGateState(sessionId, server.id, 'deny')
            return decision
          }
          // 用户在确认卡等待期间可能已经在面板里手动禁用该服务器:批准后复查一次,
          // 避免“先点禁用、后点允许”的竞态把 deny 覆盖成 allow。
          if (sessionId != null) {
            if (gateState(sessionId, server.id) === 'deny') {
              return { approved: false, denied: true, result: sessionGateBlockedResult(server, cmd) }
            }
            // 真人批准后,allow 保留到插件生命周期结束或用户主动断开该服务器;
            // 门禁按会话(Agent)生效,底层 SSH 会话仍由所有 Agent 共享。
            setGateState(sessionId, server.id, 'allow')
          }
          var preferredSessionId = sessionId == null ? null : activeSessionByAgent.get(sessionId)
          return ensureSession(server, exec && exec.signal, preferredSessionId).then(function (session) {
            return { approved: true, session: session }
          }, function (e) {
            return {
              approved: false,
              result: modelConnectionResult(server, 'connect-failed', 'SSH 会话建立失败:' + String((e && e.message) || e).slice(0, 180))
            }
          })
        })
      })
      modelConnectJobs.set(jobKey, job)
      var clear = function () { if (modelConnectJobs.get(jobKey) === job) modelConnectJobs.delete(jobKey) }
      job.then(clear, clear)
      return job
    }

    function waitLive(s, timeoutMs, signal) {
      var deadline = Date.now() + (timeoutMs || 20000)
      return new Promise(function (resolve) {
        function tick() {
          if (signal && signal.aborted) return resolve(false)
          if (s.status === 'live') return resolve(true)
          if (s.status === 'closed') return resolve(false)
          if (Date.now() >= deadline) return resolve(s.status === 'live')
          timer.timeout(120).then(tick, function () { resolve(false) })
        }
        tick()
      })
    }

    function cancelPending(s, cmd) {
      if (!s.pending) return Promise.resolve()
      var from = s.pending.from || 'line'
      var rule = s.pending.rule || ''
      s.pending = null
      // 只有「人工敲入的行」才需要向远端发 \u0015 清掉已回写的命令;工具挂起从未
      // 碰过 PTY 行缓冲,清行反而会误伤用户可能正在输入的内容。
      var clear = from === 'line' && s.handle ? write(s, '\u0015') : Promise.resolve()
      pushEvent(s, { type: 'deny', command: cmd, rule: rule || '超时或已取消' })
      return clear
    }

    function shellPromptAtEnd(raw) {
      var clean = String(raw || '')
        .replace(/\u001b\][^\u0007]*(?:\u0007|\u001b\\)/g, '')
        .replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '')
        .replace(/\r/g, '')
      var line = clean.slice(clean.lastIndexOf('\n') + 1)
      return /^\s*PS\s+[A-Za-z]:\\.*>\s*$/i.test(line) ||
        /^\s*[A-Za-z]:\\[^>\r\n]*>\s*$/.test(line) ||
        /^\s*\[[^\]\r\n]+\]\s*[$#%]\s*$/.test(line) ||
        /^\s*[$#%]\s*$/.test(line) ||
        /^\s*[\w.-]+@[\w.-]+(?:[: ][^\r\n]*)?[$#%]\s*$/.test(line) ||
        /^\s*[\w.-]+[$#%]\s*$/.test(line)
    }

    function outputSince(s, fromAbs) {
      var start = fromAbs - s.outBase
      if (start < 0) start = 0
      return s.outAll.slice(start)
    }

    function shellPromptAfter(s, fromAbs) {
      var output = outputSince(s, fromAbs)
      return output.length > 0 && shellPromptAtEnd(output)
    }

    function waitForShellPrompt(s, fromAbs, timeoutMs, signal) {
      var capMs = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 30000
      var deadline = Date.now() + capMs
      return new Promise(function (resolve) {
        function tick() {
          if (signal && signal.aborted) return resolve({ outcome: 'aborted' })
          if (s.status === 'closed') return resolve({ outcome: 'closed' })
          if (shellPromptAfter(s, fromAbs)) return resolve({ outcome: 'prompt' })
          if (Date.now() >= deadline) return resolve({ outcome: 'timeout' })
          timer.timeout(100).then(tick, function () { resolve({ outcome: 'timer-failed' }) })
        }
        tick()
      })
    }

    function waitShellReady(s, timeoutMs, signal) {
      var deadline = Date.now() + (timeoutMs || 15000)
      return new Promise(function (resolve) {
        function tick() {
          if (signal && signal.aborted) return resolve(false)
          if (s.status === 'closed') return resolve(false)
          if (shellPromptAtEnd(s.outAll)) return resolve(true)
          if (Date.now() >= deadline) return resolve(false)
          timer.timeout(100).then(tick, function () { resolve(false) })
        }
        tick()
      })
    }

    function monitorShellRecovery(s, fromAbs) {
      if (s.aiPromptMonitor) return
      s.aiPromptMonitor = true
      function tick() {
        if (!s.aiCommandActive) { s.aiPromptMonitor = false; return }
        if (s.status === 'closed' || shellPromptAfter(s, fromAbs)) {
          s.aiCommandActive = false
          s.aiInterrupted = false
          s.agentBusy = false
          s.aiPromptMonitor = false
          return
        }
        timer.timeout(250).then(tick, function () { s.aiPromptMonitor = false })
      }
      timer.timeout(100).then(tick, function () { s.aiPromptMonitor = false })
    }

    function runOnSession(s, cmd, timeoutMs, signal) {
      var errorResult = function (message, action) {
        return { ok: false, blocked: false, action: action || 'error', error: message, output: '', command: cmd }
      }
      if (/[\r\n]/.test(cmd)) return Promise.resolve(errorResult('共享终端仅接受单行命令；请把多行脚本保存为文件后再运行。'))
      if (!s || !s.handle || s.status === 'closed') return Promise.resolve(errorResult('终端会话已断开，命令未执行。'))
      if (s.pending) return Promise.resolve(errorResult('终端有待确认命令，请先完成或拒绝该确认。', 'busy'))
      if (s.line) return Promise.resolve(errorResult('终端当前有未提交输入，请先执行或清空该行。', 'busy'))
      if (s.aiCommandActive) return Promise.resolve(errorResult('此终端已有 AI 命令正在执行。', 'busy'))
      return waitShellReady(s, 15000, signal).then(function (ready) {
        if (!ready) {
          var reason = signal && signal.aborted ? '命令已取消，终端未执行。' : '终端未回到可识别的 Shell 提示符，命令未执行。'
          return errorResult(reason, signal && signal.aborted ? 'aborted' : 'busy')
        }
        if (s.pending || s.line) return errorResult('终端当前正在处理其他输入，命令未执行。', 'busy')
        if (s.status === 'closed' || !s.handle) return errorResult('终端会话已断开，命令未执行。')
        var fromAbs = s.outBase + s.outAll.length
        s.aiCommandActive = true
        s.aiInterrupted = false
        s.line = ''
        s.hist.push(cmd)
        if (s.hist.length > HIST_CAP) s.hist.shift()
        pushEvent(s, { type: 'exec', command: cmd })
        return write(s, cmd + '\r').then(function () {
          var capMs = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 30000
          return waitForShellPrompt(s, fromAbs, capMs, signal)
        }).then(function (res) {
          if (res.outcome === 'prompt') {
            var interrupted = s.aiInterrupted
            s.aiCommandActive = false
            s.aiInterrupted = false
            var result = {
              ok: !interrupted, blocked: false,
              action: interrupted ? 'interrupted' : 'allow',
              output: outputSince(s, fromAbs), command: cmd
            }
            if (interrupted) result.error = '命令已由用户中断。'
            return result
          }
          if (res.outcome === 'closed') {
            s.aiCommandActive = false
            return errorResult('终端会话已断开。', 'closed')
          }
          var reason = res.outcome === 'aborted' ? '工具调用已取消' : '命令执行超时'
          return write(s, '\u0003').catch(function () {}).then(function () {
            return waitForShellPrompt(s, fromAbs, 5000, null)
          }).then(function (recovered) {
            if (recovered.outcome === 'prompt' || s.status === 'closed') {
              s.aiCommandActive = false
              s.aiInterrupted = false
            } else monitorShellRecovery(s, fromAbs)
            return {
              ok: false, blocked: false, action: res.outcome === 'aborted' ? 'aborted' : 'timeout',
              error: reason + '，已向 PTY 发送 Ctrl+C。' + (s.aiCommandActive ? '终端仍在恢复，期间只接受 Ctrl+C。' : ''),
              output: outputSince(s, fromAbs), command: cmd
            }
          })
        }, function (error) {
          s.aiCommandActive = false
          s.aiInterrupted = false
          return errorResult('向终端写入命令失败: ' + String((error && error.message) || error))
        })
      })
    }

    function toolRunExecute(args, exec) {
      var serverId = args && args.server
      var cmd = args && args.command
      var timeoutMs = args && typeof args.timeoutMs === 'number' ? args.timeoutMs : 30000
      if (!serverId) return Promise.reject(new Error('缺少 server 参数'))
      if (!cmd || typeof cmd !== 'string') return Promise.reject(new Error('缺少 command 参数'))
      if (/[\r\n]/.test(cmd)) return Promise.resolve({
        ok: false, blocked: false, action: 'error', command: cmd, output: '',
        error: '共享终端仅接受单行命令；请把多行脚本保存为文件后再运行。'
      })
      return resolveServer(serverId).then(function (server) {
        if (!server) return Promise.reject(new Error('找不到服务器档案: ' + serverId))
        // 硬拒绝命令无需建立 SSH,避免连上服务器后才发现命令本来就不允许。
        var initial = evaluateFor(server, cmd)
        if (initial.action === 'deny') {
          var initialRule = initial.rule && (initial.rule.note || initial.rule.pattern)
          return {
            ok: false, blocked: true, action: 'deny', rule: initialRule || '内置规则', output: '', command: cmd
          }
        }
        // 会话级门禁:用户在终端面板左侧禁用了该服务器 → 直接拒绝,不弹卡、不建 SSH。
        // 这里在 ensureModelSession 之前拦截,避免复用已有交互会话或启动半连接。
        var sessionId = modelAgentId(exec && exec.agent)
        if (sessionId != null && gateState(sessionId, server.id) === 'deny') {
          return sessionGateBlockedResult(server, cmd)
        }
        return ensureModelSession(server, cmd, exec).then(function (connection) {
          if (!connection.approved) return connection.result
          var disp = connection.session
          if (disp.agentBusy || disp.aiCommandActive) {
            return { ok: false, blocked: false, action: 'busy', error: '此终端已有 AI 操作正在处理，请稍后重试。', output: '', command: cmd }
          }
          disp.agentBusy = true
          var toolBody = function () {
          return waitLive(disp, 20000, exec && exec.signal).then(function (ready) {
            if (!ready) {
               // 连接等待超时或被取消时,销毁尚未就绪的会话,但保留会话级门禁状态;
               // 下一次模型调用可以自动重连,不复用这条半连接状态。
               if (disp.status === 'connecting') {
                 disp.hint = '连接等待超时或已取消'
                 return terminateHandle(disp).catch(function () {}).then(function () {
                   onExit(disp, { exitCode: null, signal: 'timeout' })
                   return { ok: false, blocked: false, error: '会话未就绪或已断开:' + (disp.closedReason || disp.hint || 'unknown'), output: '' }
                 })
               }
               return { ok: false, blocked: false, error: '会话未就绪或已断开:' + (disp.closedReason || disp.hint || 'unknown'), output: '' }
             }
            var v = evaluateFor(server, cmd)
            var ruleNote = v.rule && (v.rule.note || v.rule.pattern)
            if (v.action === 'deny') {
              pushEvent(disp, { type: 'deny', command: cmd, rule: ruleNote || '内置规则' })
              return Promise.resolve({ ok: false, blocked: true, action: 'deny', rule: ruleNote || '内置规则', output: '', command: cmd })
            }
            if (v.action === 'ask') {
              var askRule = ruleNote || 'locked 模式白名单外'
              pushEvent(disp, { type: 'ask', command: cmd, rule: askRule })
              // 授权统一入口:kind 为 'allow' | 'always'。授权只能来自真实的人工裁决
              // (确认卡答案 / 面板点击);模型的 choice 参数不再作为授权依据。
              var confirmedRun = function (kind) {
                var run = function () {
                  pushEvent(disp, { type: 'ask-allow', command: cmd })
                  return runOnSession(disp, cmd, timeoutMs, exec && exec.signal)
                }
                if (kind === 'always') return addServerAllowRule(server, cmd).then(run)
                return run()
              }
              var deniedResult = function (reason) {
                pushEvent(disp, { type: 'deny', command: cmd, rule: reason })
                return { ok: false, blocked: true, action: 'deny', rule: reason, output: '', command: cmd }
              }
              // 路径一:模型携 confirmToken 重跑(面板回退路径的兑现)。裁决只认面板记账,
              // 令牌一次性、限于该服务器+该命令、TOOL_ASK_TTL 内有效;未裁决不消耗令牌。
              var confirmToken = args && args.confirmToken
              if (confirmToken !== undefined) {
                var pend = askTokens.get(confirmToken)
                if (!pend || Date.now() - pend.at > TOOL_ASK_TTL) {
                  askTokens.delete(confirmToken)
                  return deniedResult('确认令牌无效或已过期')
                }
                if (pend.serverId !== server.id || pend.cmd !== cmd) {
                  askTokens.delete(confirmToken)
                  return deniedResult('确认令牌与命令不匹配')
                }
                if (!pend.decision) {
                  return {
                    ok: false, blocked: true, action: 'ask', needsConfirmation: true,
                    confirmToken: confirmToken, rule: askRule, command: cmd, output: '',
                    message: '用户尚未在「远程终端」面板裁决(执行一次 / 永久放行该命令 / 拒绝),confirmToken 仍有效。请提醒用户完成面板裁决后再重跑。'
                  }
                }
                askTokens.delete(confirmToken)
                if (pend.decision === 'deny') return deniedResult(askRule)
                return confirmedRun(pend.decision)
              }
              // 路径二:面板已裁决但模型漏带令牌重跑 —— (服务器, 命令) 精确匹配直接兑现。
              var decided = findDecided(server.id, cmd)
              if (decided) {
                askTokens.delete(decided.key)
                if (decided.entry.decision === 'deny') return deniedResult(askRule)
                return confirmedRun(decided.entry.decision)
              }
              // 同一会话同时只允许一条挂起,避免覆盖与双重确认。
              if (disp.pending) {
                return {
                  ok: false, blocked: true, action: 'ask', rule: askRule, command: cmd, output: '',
                  message: '该会话已有一条待确认命令(' + disp.pending.command + '),请先提醒用户在「远程终端」面板完成裁决。'
                }
              }
              // 路径三(首选):插件直调宿主 userQuestions.ask —— 确认卡原生弹在对话窗口,
              // 工具原地等待真人选择;答案由宿主服务返回,机制性绑定,模型无从代答。
              // 调用形态与内置 ask_user_question 一致:agent 原样透传 exec.agent(live 对象)。
              // userQuestions 由 base bundle 提供于根组合;兼容 agent 作用域挂载,用 exec.agent 桥接解析。
              var rq = resolveUserQuestions(exec && exec.agent)
              var uq = rq.uq
              if (uq && exec && exec.agent) {
                var guardAsk = function (withAgent) {
                  var req = {
                    questions: [{
                      id: 'netshell-guard',
                      header: '危险命令确认',
                      question: '在「' + (server.name || server.host) + '」执行命中危险规则的命令,是否放行?' + NL + '$ ' + cmd,
                      detail: '匹配规则:' + askRule,
                      options: [
                        { label: '执行一次', description: '本次放行,立即执行' },
                        { label: '永久放行该命令', description: '按原文写入该服务器规则表后执行' },
                        { label: '拒绝', description: '不执行' }
                      ]
                    }],
                    signal: exec.signal
                  }
                  if (withAgent) req.agent = exec.agent
                  return uq.ask(req)
                }
                var onGuardAns = function (ans) {
                  var sel = (ans && ans.answers && ans.answers[0] && ans.answers[0].selected) || []
                  var pick = sel.length > 0 ? sel[0] : ''
                  if (pick === '永久放行该命令') return confirmedRun('always')
                  if (pick === '执行一次') return confirmedRun('allow')
                  // 拒绝 / 自定义文本 / 空答案 / 未知选项一律按拒绝(安全默认)。
                  return deniedResult(askRule)
                }
                return guardAsk(true).then(onGuardAns, function (e) {
                  if (e && e.code === 'ASK_ABORTED') {
                    pushEvent(disp, { type: 'deny', command: cmd, rule: '用户中止' })
                    return { ok: false, blocked: true, action: 'aborted', rule: askRule, output: '', command: cmd }
                  }
                  var code1 = (e && e.code) || '?'
                  // 带 agent 的作用域瀑布无回答者(NO_PROVIDER)时,退一次全局瀑布(不带 agent):
                  // 回答者可能只注册在服务自身作用域;真人点卡的机制性授权不变。
                  if (code1 === 'NO_PROVIDER') {
                    return guardAsk(false).then(onGuardAns, function (e2) {
                      var code2 = (e2 && e2.code) || '?'
                      if (e2 && e2.code === 'ASK_ABORTED') {
                        pushEvent(disp, { type: 'deny', command: cmd, rule: '用户中止' })
                        return { ok: false, blocked: true, action: 'aborted', rule: askRule, output: '', command: cmd }
                      }
                      return panelAskFallback(disp, server, cmd, askRule, 'ask失败 ' + code1 + '+全局' + code2 + ': ' + String((e2 && e2.message) || e2).slice(0, 140) + ' | ' + rq.diag)
                    })
                  }
                  // 无 answerer / 子代理上下文(DELEGATED_CALLER)等 → 面板回退。
                  return panelAskFallback(disp, server, cmd, askRule, 'ask失败 ' + code1 + ': ' + String((e && e.message) || e).slice(0, 180) + ' | ' + rq.diag)
                })
              }
              // 路径四:取不到 userQuestions 服务 → 面板挂起回退(带诊断)。
              return panelAskFallback(disp, server, cmd, askRule, 'uq未解析 ' + rq.diag)
            }
            return runOnSession(disp, cmd, timeoutMs, exec && exec.signal)
          })
        }
        return toolBody().then(function (v) { disp.agentBusy = !!disp.aiCommandActive; return v }, function (e) { disp.agentBusy = !!disp.aiCommandActive; throw e })
      })
      })
    }

    harness.handle('netshell.connect', function (args) {
      var serverId = args && args.serverId
      return resolveServer(serverId).then(function (server) {
        if (!server) return Promise.reject(new Error('找不到服务器档案: ' + serverId))
        return spawnSession(server).then(function (s) { return { id: s.id, pid: s.handle.pid } })
      })
    })

    harness.handle('netshell.local.connect', function () {
      return spawnLocalSession().then(function (s) { return { id: s.id, pid: s.handle.pid } })
    })

    harness.handle('netshell.sessions.list', function (args) {
      var sessionId = args && args.sessionId != null ? String(args.sessionId) : ''
      var activeSessionId = args && args.activeSessionId != null ? String(args.activeSessionId) : ''
      if (sessionId) {
        var activeSession = activeSessionId ? sessions.get(activeSessionId) : null
        if (activeSession && activeSession.handle && activeSession.status !== 'closed') activeSessionByAgent.set(sessionId, activeSession.id)
        else activeSessionByAgent.delete(sessionId)
      }
      var gates = []
      if (sessionId) {
        var owned = sessionGates.get(sessionId)
        if (owned) owned.forEach(function (state, serverId) { gates.push({ serverId: serverId, state: state }) })
      }
      var list = []
      sessions.forEach(function (s) {
        list.push({
          id: s.id,
          serverId: s.server && s.server.id != null ? String(s.server.id) : null,
          serverName: s.server ? s.server.name : 'unknown',
          status: s.status,
          pending: s.pending ? s.pending.id : null,
          agentBusy: !!s.agentBusy,
          aiCommandActive: !!s.aiCommandActive,
          closedReason: s.closedReason || null,
          hint: s.hint || null
        })
      })
      return Promise.resolve({ sessions: list, gates: gates })
    })

    // 会话级门禁手动开关:终端面板左侧的“启用/禁用”按钮。状态与模型连接确认卡的
    // 用户选择写同一张表(unset = 恢复“首次连接先询问”)。
    harness.handle('netshell.gates.set', function (args) {
      var sessionId = args && args.sessionId != null ? String(args.sessionId) : ''
      var serverId = args && args.serverId != null ? String(args.serverId) : ''
      var state = args && args.state
      if (!sessionId) return Promise.reject(new Error('缺少 sessionId'))
      if (!serverId) return Promise.reject(new Error('缺少 serverId'))
      if (state !== 'allow' && state !== 'deny' && state !== 'unset') {
        return Promise.reject(new Error('state 必须是 allow / deny / unset'))
      }
      return resolveServer(serverId).then(function (server) {
        if (!server) return Promise.reject(new Error('找不到服务器档案: ' + serverId))
        if (state === 'unset') clearGate(sessionId, serverId)
        else setGateState(sessionId, serverId, state)
        return { ok: true, sessionId: sessionId, serverId: serverId, state: state }
      })
    })

harness.handle('netshell.input', function (args) {
      var s = sessions.get(args && args.id)
      if (!s) return Promise.reject(new Error('会话不存在'))
      var data = args && args.data
      if (s.aiCommandActive) {
        if (data === '\u0003') {
          s.aiInterrupted = true
          s.lastHumanInputAt = Date.now()
          onInput(s, data)
          return waitWrites(s).then(function () { return { ok: true } })
        }
        return Promise.reject(new Error('AI 正在当前终端执行命令；请等待完成或按 Ctrl+C 中断。'))
      }
      if (typeof data === 'string' && data.length > 0) s.lastHumanInputAt = Date.now()
      if (typeof data === 'string' && data.length > 0 && data.length <= 4096) {
        // 单键 / ESC 序列保持原路径;内嵌 \r 或 \n 的多字符一律拆段过 Guard。
        if (data.length === 1 || (data.indexOf('\r') === -1 && data.indexOf('\n') === -1)) onInput(s, data)
        else feedMultiline(s, data)
      }
      return waitWrites(s).then(function () { return { ok: true } })
    })

    harness.handle('netshell.poll', function (args) {
      var s = sessions.get(args && args.id)
      // 会话已在宿主侧消失(断开/移除)时返回良性结果而不是 reject:
      // 客户端可能仍残留该 id 一轮轮询,reject 会被网关记成 handler 失败刷屏。
      if (!s) {
        return Promise.resolve({
          status: 'closed', output: '', lossy: false, dropped: 0, nextCursor: 0,
          events: [], pending: null, hint: null, closedReason: '会话不存在', gone: true,
          atPwPrompt: false, cols: COLS, rows: ROWS
        })
      }
      var output = s.outAll
      var events = s.events.slice(-300)
      return Promise.resolve({
        status: s.status, output: output, lossy: false, dropped: s.dropped,
        nextCursor: 0,
        events: events, pending: s.pending, hint: s.hint,
        closedReason: s.closedReason, atPwPrompt: s.atPwPrompt, cols: COLS, rows: ROWS
      })
    })

    harness.handle('netshell.decide', function (args) {
      var s = sessions.get(args && args.id)
      if (!s) return Promise.reject(new Error('会话不存在'))
      return decide(s, args.pendingId, args.action)
    })

    harness.handle('netshell.disconnect', function (args) {
      var s = sessions.get(args && args.id)
      if (!s) return Promise.resolve({ ok: true })
      // 终止是异步的,尤其是 SSH-backed PTY;等待它完成后再移除会话,
      // 避免客户端看到已删除但远端进程仍存活。
      return terminateHandle(s).then(function () {
        // 退出即移除:之前只 terminate 不移除,会话残留在 sessions Map,
        // 客户端 discoverSessions 下一轮又会把它加回来,导致「点了删除却删不掉」。
        var serverId = s.server && s.server.id
        if (serverId) {
          // 只有用户主动断开才清除该服务器的会话级门禁;
          // 网络/SSH 退出走 onExit,不会触碰这张表。
          clearServerGates(serverId)
        }
        sessions.delete(args && args.id)
        return { ok: true }
      })
    })

    
    // ---- 动态模型工具 ----
    // DSH 0.2.3+ 的工具环境元数据:声明工具与会话执行环境的关系。
    // 旧版 dsh-tools 不认该字段,原样忽略;新版据此决定工具在官方远端执行环境中的路由。
    //   netshell_servers 自行读取插件档案，不跟随会话执行环境 → independent
    //   netshell_run 由自身 server 参数指定目标服务器 → explicit
    var TOOL_ENVIRONMENT = { netshell_servers: 'independent', netshell_run: 'explicit' }

    var serversTool = harness.defineTool({
      name: 'netshell_servers',
      description: '列出 NetShell 远程终端中保存的所有服务器档案,返回每个服务器的 id、名称、主机、端口、用户名和权限等级。用 netshell_servers 得到 id,再传给 netshell_run。',
      environment: TOOL_ENVIRONMENT.netshell_servers,
      parameters: {},
      output: {
        schema: { type: 'json' },
        render: function (args, value) {
          var text = value === undefined || value === null ? '' : JSON.stringify(value, null, 2)
          return [{ type: 'text', text: text }]
        }
      },
      execute: function (args) {
        return credentials.readRecord(PKEY).then(function (rec) {
          var payload = rec && rec.kind === 'grant' ? rec.payload : null
          var servers = payload && Array.isArray(payload.servers) ? payload.servers : []
          var list = servers.map(function (sv) {
            return {
              id: sv.id || '', name: sv.name || '', host: sv.host || '',
              port: typeof sv.port === 'number' ? sv.port : 22,
              user: sv.user || '', auth: sv.auth || 'password', level: sv.level || 'guarded'
            }
          })
          return { servers: list }
        })
      }
    })

    var runTool = harness.defineTool({
      name: 'netshell_run',
      description: '仅当用户明确要求在指定远程服务器上执行命令时使用。本地终端命令(当前设备上的命令)不要使用本插件执行,必须使用 DSH 内置的本地终端工具。本机问题优先使用本地工具,不要根据“网络问题”或“服务异常”等模糊描述自行选择远程服务器。在指定服务器(NetShell 终端)上执行一条 shell 命令并返回输出。优先复用当前聊天窗口选中的终端 PTY，共享其 shell 账号、工作目录和环境变量;没有打开会话时会建立终端后执行。执行中可按 Ctrl+C 中断;多行命令需先保存为文件。当前模型会话首次使用服务器时,插件会先要求用户确认远程连接,确认前不会建立 SSH;用户可在终端面板左侧按会话启用或禁用服务器,被禁用时本工具会直接拒绝,不要改用其他方式绕过。支持权限控制:命中 deny 规则(如 rm -rf /)直接拦截;命中 ask 规则(如 rm -rf *)时,本工具会直接在对话窗口弹出原生确认卡并原地等待用户选择(执行一次 / 永久放行该命令 / 拒绝),无需你再调用 ask_user_question;仅当当前环境无法弹卡(子代理上下文或无界面)时,连接确认和危险命令确认都会安全拒绝,不会自动建连。用 netshell_servers 查询服务器 id 作为 server 参数。',
      environment: TOOL_ENVIRONMENT.netshell_run,
      parameters: {
        server: { type: 'string', description: '服务器 id,来自 netshell_servers 返回的 id 字段', required: true },
        command: { type: 'string', description: '要在服务器上执行的 shell 命令', required: true },
        timeoutMs: { type: 'integer', description: '等待命令输出结束的超时毫秒,默认 30000' },
        confirmToken: { type: 'string', description: '仅弹卡不可用的回退路径使用:用户在「远程终端」面板裁决后,携此令牌重跑以兑现;正常弹卡路径无需传' },
        choice: { type: 'string', description: '已废弃:授权以确认卡/面板的真实裁决为准,本参数被忽略' }
      },
      output: {
        schema: { type: 'json' },
        render: function (args, value) {
          var text = value === undefined || value === null ? '' : JSON.stringify(value, null, 2)
          return [{ type: 'text', text: text }]
        }
      },
      execute: function (args, exec) {
        return toolRunExecute(args, exec)
      }
    })


    ctx.effect(function () {
      var d1 = harness.registerTool(ctx, serversTool)
      var d2 = harness.registerTool(ctx, runTool)
      return function () { try { d1() } catch (e) {} try { d2() } catch (e) {} }
    })

ctx.effect(function () {
      return function () {
        askTokens.clear()
        modelConnectJobs.clear()
        sessionGates.clear()
        activeSessionByAgent.clear()
        var jobs = []
        sessions.forEach(function (s) {
          if (s.handle) jobs.push(terminateHandle(s).catch(function () {}))
        })
        return Promise.all(jobs)
      }
    })
  }
}
  })(harness)

  return plugin.apply(ctx)
}

export { apply, inject, name }
