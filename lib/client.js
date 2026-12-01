/**
 * NetShell — DSH 远程终端插件(Loader 静态包 · 浏览器半区)
 *
 * 由 scripts/build.mjs 从 src/nsh-client.js 生成,请勿手改;
 * 改 dev/ 源码后运行 `pnpm build` 重新生成。
 *
 * 形状与官方 dsh.client 包一致:window.__ModuleLoader__.load({
 * id, factory(require) }) 工厂模块。动态沙箱 builtin 的 shim:
 *   - host.call(method, args) → POST <RPC 路由>(同宿主半区的分发端点)
 *   - styles.insert(css)      → <style> 注入 document.head
 *   - ctx.timer               → setInterval/setTimeout 增广(客户端无 timer 服务)
 */
window.__ModuleLoader__.load({
  id: '@xgone/dsh-netshell',
  factory: function (require) {
    var React = require('react')

    var __host = {
      call: function (method, args) {
        var route = (globalThis.__DSH_NETSHELL_RPC_PATH__ || '/netshell/rpc').replace(/^\//, '')
        return fetch(route, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ method: method, args: args || {} }),
        }).then(function (res) {
          return res.json().catch(function () { return { error: 'HTTP ' + res.status } }).then(function (body) {
            if (!res.ok) throw new Error(String((body && body.error) || ('HTTP ' + res.status)))
            return body
          })
        })
      },
    }

    var __styles = {
      insert: function (css) {
        var el = document.createElement('style')
        el.setAttribute('data-netshell', '')
        el.setAttribute('data-plugin', '@xgone/dsh-netshell')
        el.textContent = css
        document.head.appendChild(el)
        return function () { el.remove() }
      },
    }

    var __timer = {
      interval: function (fn, ms) { var id = setInterval(fn, ms); return function () { clearInterval(id) } },
      timeout: function (fn, ms) { return setTimeout(fn, ms) },
    }

    // 内联动态源码(函数体):var …; return { inject, apply }
    var __plugin = (function (React, host, styles) {
// NetShell 浏览器半区(动态沙箱函数体形态;自由变量:React / host / styles)
// 约定:ES5 函数体、字符串拼接不用反引号、任何单行不超过 2000 字符
// (2000 是 read 工具的截断线,build.mjs 有硬校验;超长表达式一律拆多行)。
var h = React.createElement

// 终端配色预设:ANSI 16 色(标准 8 + 亮色 8)+ 背景 8 色,按索引查表。
// lineSpans 只记录颜色索引,TermView 渲染时按当前主题解析成具体色值,
// 因此切换主题后无需重新解析终端缓冲,下一次渲染立即整体换色。
var THEMES = {
  dark: {
    key: 'dark',
    cls: 'nsh-term-dark',
    fgPal: {
      30: '#586a8a', 31: '#e5534b', 32: '#3fb950', 33: '#d29922',
      34: '#4f8cff', 35: '#bc6ff0', 36: '#39c5cf', 37: '#d5dae6',
      90: '#7b8bab', 91: '#ff7b72', 92: '#56d364', 93: '#e3b341',
      94: '#79b8ff', 95: '#d2a8ff', 96: '#67e8f9', 97: '#ffffff'
    },
    bgPal: {
      40: '#1c2333', 41: '#4c1f1e', 42: '#1d3325', 43: '#3a2e12',
      44: '#1c2c4c', 45: '#31204a', 46: '#123a3f', 47: '#39415a',
      100: '#2c3852', 101: '#5c2a28', 102: '#2a4534', 103: '#4c3d1a',
      104: '#2a3d61', 105: '#452f63', 106: '#1a5057', 107: '#4d5670'
    }
  },
  light: {
    key: 'light',
    cls: 'nsh-term-light',
    fgPal: {
      30: '#24292f', 31: '#cf222e', 32: '#116329', 33: '#9a6700',
      34: '#0969da', 35: '#8250df', 36: '#1b7c83', 37: '#57606a',
      90: '#57606a', 91: '#a40e26', 92: '#1a7f37', 93: '#bf8700',
      94: '#0969da', 95: '#8250df', 96: '#1b7c83', 97: '#24292f'
    },
    bgPal: {
      40: '#d8dee4', 41: '#ffebe9', 42: '#dafbe1', 43: '#fff8c5',
      44: '#ddf4ff', 45: '#fbefff', 46: '#c5e9e5', 47: '#eaeef2',
      100: '#c9d1d9', 101: '#ffd7d5', 102: '#beffe2', 103: '#ffefc0',
      104: '#c6e6ff', 105: '#f0dbff', 106: '#a8ddd9', 107: '#d9dee8'
    }
  }
}

function curTheme() {
  return THEMES[store.st.termTheme] || THEMES.dark
}

var T = function (n) { return 'var(--dsw-' + n + ')' }
var TK = {
  lb: T('alias-label-primary'),
  ls: T('alias-label-secondary'),
  t3: T('alias-label-tertiary'),
  base: T('alias-bg-base'),
  l1: T('alias-bg-layer-1'),
  l2: T('alias-bg-layer-2'),
  mod: T('alias-bg-module-platform'),
  b1: T('alias-border-l1'),
  b2: T('alias-border-l2'),
  b3: T('alias-border-l3'),
  b4: T('alias-border-l4'),
  btn: T('alias-button-primary-fill'),
  btnh: T('alias-button-primary-hover'),
  btf: T('alias-label-primary-foreground'),
  hov: T('alias-interactive-bg-hover'),
  hovd: T('alias-interactive-bg-hover-danger'),
  ok: T('alias-state-success-primary'),
  err: T('alias-state-error-primary'),
  warn: T('alias-state-warn-primary')
}

var CSS = ''
  + '.nsh-root{height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;color:' + TK.lb + ';font-family:inherit}'
  + '.nsh-split{flex:1;display:flex;flex-direction:row;min-width:0;min-height:0}'
  + '.nsh-side{flex:none;width:224px;display:flex;flex-direction:column;min-height:0;background:' + TK.l2 + ';border-right:0.5px solid ' + TK.b2 + '}'
  + '.nsh-side-scroll{flex:1;min-height:0;overflow-y:auto;padding:10px 8px 12px;display:flex;flex-direction:column;gap:14px}'
  + '.nsh-side-head{padding:0 6px 4px;font-size:11px;line-height:16px;font-weight:500;color:' + TK.t3 + '}'
  + '.nsh-srow{display:flex;align-items:center;gap:7px;padding:7px 9px;border-radius:10px;cursor:pointer;color:' + TK.ls + ';font-size:12.5px;line-height:18px;overflow:hidden}'
  + '.nsh-srow:hover,.nsh-srow-on{background:' + TK.hov + ';color:' + TK.lb + '}'
  + '.nsh-srow-connecting{cursor:wait}'
  + '.nsh-gates{flex:none;display:inline-flex;align-items:center;gap:2px}'
  + '.nsh-gate-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:18px;padding:0 5px;border:0.5px solid ' + TK.b3 + ';border-radius:5px;background:transparent;color:' + TK.ls + ';font:inherit;font-size:10px;line-height:15px;white-space:nowrap;cursor:pointer}'
  + '.nsh-gate-btn:hover{background:' + TK.hov + ';color:' + TK.lb + '}'
  + '.nsh-gate-btn:disabled{opacity:.45;cursor:wait}'
  + '.nsh-gate-allow,.nsh-gate-allow:hover{background:' + TK.ok + ';border-color:' + TK.ok + ';color:' + TK.base + '}'
  + '.nsh-gate-deny,.nsh-gate-deny:hover{background:' + TK.err + ';border-color:' + TK.err + ';color:' + TK.base + '}'
  + '.nsh-srow-ai{animation:nsh-row-flash 1s ease-in-out infinite;box-shadow:inset 3px 0 0 ' + TK.warn + '}'
  + '@keyframes nsh-row-flash{0%,100%{background:transparent}50%{background:var(--dsw-alias-interactive-bg-hover)}}'
  + '@media (prefers-reduced-motion: reduce){.nsh-srow-ai{animation:none;background:var(--dsw-alias-interactive-bg-hover);box-shadow:inset 3px 0 0 ' + TK.warn + '}}'
  + '.nsh-ai-badge{flex:none;padding:0 4px;border-radius:4px;background:' + TK.warn + ';color:' + TK.base + ';font-size:9px;line-height:14px;font-weight:600}'
  + '.nsh-connecting{display:inline-flex;align-items:center;gap:5px;flex:none;color:' + TK.t3 + ';font-size:11px;white-space:nowrap}'
  + '.nsh-spinner{display:inline-block;box-sizing:border-box;width:12px;height:12px;border:2px solid ' + TK.b3 + ';border-top-color:' + TK.warn + ';border-radius:50%;animation:nsh-spin .75s linear infinite}'
  + '@keyframes nsh-spin{to{transform:rotate(360deg)}}'
  + '@media (prefers-reduced-motion: reduce){.nsh-spinner{animation:none}}'
  + '.nsh-srow-main{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}'
  + '.nsh-srow-actions{flex:none;display:none;align-items:center;gap:2px}'
  + '.nsh-srow:hover .nsh-srow-actions,.nsh-srow-on .nsh-srow-actions{display:inline-flex}'
  + '.nsh-mini-x{flex:none;height:18px;width:18px;padding:0;border:none;border-radius:5px;background:transparent;color:' + TK.t3 + ';font-size:11px;line-height:16px;cursor:pointer}'
  + '.nsh-mini-x:hover{background:' + TK.hov + ';color:' + TK.lb + '}'
  + '.nsh-srow-drop{box-shadow:inset 0 2px 0 var(--dsw-alias-brand-primary)}'
  + '.nsh-sedit{flex:1;min-width:0;height:20px;padding:0 4px;border:0.5px solid ' + TK.b3 + ';border-radius:6px;background:' + TK.base + ';color:' + TK.lb + ';font:inherit;font-size:12.5px;line-height:18px;outline:none}'
  + '.nsh-session-count{display:inline-flex;align-items:center;gap:7px}'
  + '.nsh-session-count-dot{display:inline-flex;align-items:center;justify-content:center;min-width:15px;height:15px;padding:0 4px;border-radius:8px;color:#fff;font-size:10px;line-height:15px;font-weight:600;box-sizing:border-box}'
  + '.nsh-session-count-busy{animation:nsh-session-count-pulse 1s ease-in-out infinite}'
  + '@keyframes nsh-session-count-pulse{0%,100%{opacity:1}50%{opacity:.4}}'
  + '@media (prefers-reduced-motion: reduce){.nsh-session-count-busy{animation:none}}'
  + '.nsh-side-foot{flex:none;padding:8px 12px;border-top:0.5px solid ' + TK.b2 + ';font-size:11px;line-height:16px;color:' + TK.t3 + '}'
  + '.nsh-main{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;box-sizing:border-box;background:' + TK.base + ';padding-bottom:calc(var(--dsh-composer-height, 152px) + 8px)}'
  + '.nsh-session{flex:1;min-height:0;display:flex;flex-direction:column}'
  + '.nsh-empty{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;overflow:auto}'
  + '.nsh-hintline{flex:none;padding:6px 14px 0;color:' + TK.warn + ';font-size:12px;line-height:18px}'
  + '.nsh-closedline{flex:none;display:flex;align-items:center;gap:8px;padding:6px 14px;color:' + TK.err + ';font-size:12px;line-height:18px}'
  + '.nsh-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none;box-sizing:border-box}'
  + '.nsh-term-wrap{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}'
  + '.nsh-term-actions{flex:none;display:flex;align-items:center;gap:5px;min-height:30px;padding:3px 12px;box-sizing:border-box;border-bottom:0.5px solid ' + TK.b2 + ';background:' + TK.l2 + '}'
  + '.nsh-term-action{box-sizing:border-box;height:22px;padding:0 8px;border:0.5px solid ' + TK.b3 + ';border-radius:6px;background:transparent;color:' + TK.ls + ';font:inherit;font-size:11px;line-height:18px;cursor:pointer}'
  + '.nsh-term-action:hover{background:' + TK.hov + ';color:' + TK.lb + '}'
  + '.nsh-term-notice{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;color:' + TK.t3 + '}'
  + '.nsh-paste-sink{position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;pointer-events:none}'
  + '.nsh-term{flex:1;min-height:0;overflow:auto;padding:10px 12px;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre;outline:none;cursor:text;background:var(--nsh-term-bg);color:var(--nsh-term-fg);user-select:text;-webkit-user-select:text}'
  + '.nsh-term-dark{--nsh-term-bg:#0d1117;--nsh-term-fg:#c9d1d9;--nsh-cursor:#3fb950}'
  + '.nsh-term-light{--nsh-term-bg:#ffffff;--nsh-term-fg:#24292f;--nsh-cursor:#116329}'
  + '.nsh-cursor{display:inline-block;box-sizing:border-box;width:1ch;height:1.15em;overflow:hidden;vertical-align:-0.15em;color:transparent;background:var(--nsh-cursor);animation:nsh-blink 1.1s step-end infinite}'
  + '@keyframes nsh-blink{0%,49%{opacity:1}50%,100%{opacity:0}}'
  + '@media (prefers-reduced-motion: reduce){.nsh-cursor{animation:none}}'
  + '.nsh-line{min-height:20px}'
  + '.nsh-banner{flex:none;margin:8px 14px 8px;padding:10px 12px;background:' + TK.l2 + ';border:0.5px solid ' + TK.warn + ';border-radius:10px;font-size:12.5px}'
  + '.nsh-statuswrap{position:relative;flex:none}'
  + '.nsh-statusbar{display:flex;align-items:center;gap:6px;height:28px;padding:0 14px;border-bottom:0.5px solid ' + TK.b2 + ';font-size:11.5px;color:' + TK.t3 + ';background:' + TK.l2 + '}'
  + '.nsh-latest{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,Menlo,Consolas,monospace;color:' + TK.ls + '}'
  + '.nsh-mini{flex:none;height:20px;padding:0 8px;border:0.5px solid ' + TK.b3 + ';border-radius:10px;background:transparent;color:' + TK.ls + ';font:inherit;font-size:11px;line-height:16px;cursor:pointer}'
  + '.nsh-mini:hover,.nsh-mini-on{background:' + TK.hov + ';color:' + TK.lb + '}'
  + '.nsh-histpanel{position:absolute;left:0;right:0;top:100%;bottom:auto;max-height:230px;overflow-y:auto;background:' + TK.l1 + ';border-bottom:0.5px solid ' + TK.b2 + ';box-shadow:0 8px 24px rgba(0,0,0,.25);z-index:6;padding:6px 0}'
  + '.nsh-histrow{display:flex;align-items:center;gap:8px;padding:3px 14px;font-size:11.5px;line-height:18px;font-family:ui-monospace,Menlo,Consolas,monospace;white-space:nowrap;color:' + TK.lb + '}'
  + '.nsh-histrow:hover{background:' + TK.hov + '}'
  + '.nsh-time{flex:none;color:' + TK.t3 + ';font-size:10.5px}'
  + '.nsh-badge{flex:none;padding:0 6px;border-radius:4px;font-size:10.5px;line-height:16px}'
  + '.nsh-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:36px;padding:0 14px;border:0.5px solid ' + TK.b3 + ';border-radius:18px;background:transparent;color:' + TK.lb + ';font:inherit;font-size:14px;line-height:22px;cursor:pointer}'
  + '.nsh-btn:hover{background:' + TK.hov + '}'
  + '.nsh-btn-pri{background:' + TK.btn + ';border:none;color:' + TK.btf + '}'
  + '.nsh-btn-pri:hover{background:' + TK.btnh + '}'
  + '.nsh-btn-danger{background:transparent;border:none;color:' + TK.err + '}'
  + '.nsh-btn-danger:hover{background:' + TK.hovd + '}'
  + '.nsh-btn-ok{background:' + TK.btn + ';border:none;color:' + TK.btf + '}'
  + '.nsh-btn-ok:hover{background:' + TK.btnh + '}'
  + '.nsh-btn-sm{height:28px;padding:0 10px;border-radius:14px;font-size:12px;line-height:18px}'
  + '[class*="footerActions"]{flex-direction:column;align-items:stretch}'
  + '.nsh-section{display:flex;flex-direction:column;gap:12px;max-width:720px}'
  + '.nsh-title2{margin:0;font-size:16px;line-height:24px;font-weight:500;color:' + TK.lb + '}'
  + '.nsh-rows{list-style:none;display:flex;flex-direction:column;gap:8px;margin:4px 0 0;padding:0}'
  + '.nsh-row{border:0.5px solid ' + TK.b4 + ';border-radius:16px;padding:12px 14px;display:flex;align-items:center;gap:10px;color:' + TK.lb + '}'
  + '.nsh-identity{display:inline-flex;align-items:center;gap:6px;min-width:0}'
  + '.nsh-name{font-size:14px;line-height:22px;font-weight:500;color:' + TK.lb + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  + '.nsh-meta{font-size:12px;color:' + TK.t3 + ';font-family:ui-monospace,Menlo,Consolas,monospace}'
  + '.nsh-actions{display:inline-flex;align-items:center;gap:4px;margin-left:auto}'
  + '.nsh-pill{flex:none;padding:1px 6px;border:0.5px solid ' + TK.b3 + ';border-radius:4px;font-size:11px;line-height:16px;color:' + TK.ls + '}'
  + '.nsh-editor{border-radius:12px;background:' + TK.mod + ';padding:14px 16px;display:flex;flex-direction:column;gap:14px}'
  + '.nsh-grid{display:flex;flex-wrap:wrap;gap:10px}'
  + '.nsh-field{display:flex;flex-direction:column;gap:6px;min-width:150px}'
  + '.nsh-field-grow{flex:1}'
  + '.nsh-lb{font-size:12px;line-height:18px;font-weight:500;color:' + TK.ls + '}'
  + '.nsh-in{box-sizing:border-box;width:100%;height:32px;padding:0 10px;border:0.5px solid ' + TK.b4 + ';border-radius:8px;font:inherit;font-size:14px;line-height:22px;background:' + TK.l1 + ';color:' + TK.lb + ';outline:none}'
  + '.nsh-in:focus{border-color:var(--dsw-alias-brand-primary)}'
  + 'select.nsh-in{max-width:240px;cursor:pointer}'
  + '.nsh-in::placeholder{color:' + TK.t3 + '}'
  + '.nsh-cap{margin:0;font-size:12px;line-height:18px;color:' + TK.t3 + '}'
  + '.nsh-err{margin:0;font-size:12px;line-height:18px;color:' + TK.err + '}'
  + '.nsh-muted{color:' + TK.t3 + '}'
  + '.nsh-rules{display:flex;flex-direction:column;gap:8px}'
  + '.nsh-rrow{display:flex;align-items:center;gap:8px;min-width:0}'
  + '.nsh-ridx{flex:none;min-width:16px;text-align:right;font-size:11px;line-height:16px;color:' + TK.t3 + ';font-family:ui-monospace,Menlo,Consolas,monospace}'
  + '.nsh-rx{flex:none;width:26px;height:32px;padding:0;border:0.5px solid transparent;border-radius:8px;background:transparent;color:' + TK.t3 + ';font:inherit;font-size:12px;line-height:16px;cursor:pointer}'
  + '.nsh-rx:hover{color:' + TK.err + ';background:' + TK.hovd + '}'
  + '.nsh-rempty{border:1px dashed ' + TK.b3 + ';border-radius:10px;padding:12px 14px;text-align:center;color:' + TK.t3 + ';font-size:12px;line-height:19px}'
  + '.nsh-chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px}'
  + '.nsh-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border:0.5px solid ' + TK.b3 + ';border-radius:9px;background:transparent;color:' + TK.lb + ';font:inherit;font-size:11.5px;line-height:17px;cursor:pointer;text-align:left}'
  + '.nsh-chip:hover{background:' + TK.hov + ';border-color:' + TK.b4 + '}'
  + '.nsh-chip-pat{font-family:ui-monospace,Menlo,Consolas,monospace}'
  + '.nsh-chip-act{flex:none;font-size:10.5px;line-height:16px;padding:0 5px;border-radius:4px;color:' + TK.base + '}'
  + '.nsh-nav{display:inline-flex;align-items:center;gap:6px}'
  + 'button:has(.nsh-nav) > :first-child{display:none!important}'

function keyToData(e) {
  if (e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1) {
    var c = e.key.toLowerCase().charCodeAt(0)
    if (c >= 97 && c <= 122) return String.fromCharCode(c - 96)
    return null
  }
  if (e.metaKey) return null
  switch (e.key) {
    case 'Enter': return '\r'
    case 'Backspace': return '\u007f'
    case 'Tab': return e.shiftKey ? '\u001b[Z' : '\t'
    case 'Escape': return '\u001b'
    case 'ArrowUp': return '\u001b[A'
    case 'ArrowDown': return '\u001b[B'
    case 'ArrowRight': return '\u001b[C'
    case 'ArrowLeft': return '\u001b[D'
    case 'Delete': return '\u001b[3~'
    case 'Home': return '\u001b[H'
    case 'End': return '\u001b[F'
    case 'PageUp': return '\u001b[5~'
    case 'PageDown': return '\u001b[6~'
  }
  if (e.key.length === 1) return e.key
  return null
}

function applySgr(st, code) {
  var parts = code === '' ? ['0'] : code.split(';')
  for (var i = 0; i < parts.length; i++) {
    var n = parseInt(parts[i] || '0', 10)
    if (n === 0) { st.fg = null; st.bg = null; st.bold = false; st.dim = false; st.under = false; st.it = false; st.strike = false }
    else if (n === 1) st.bold = true
    else if (n === 2) { st.bold = false; st.dim = true }
    else if (n === 3) st.it = true
    else if (n === 4) st.under = true
    else if (n === 9) st.strike = true
    else if (n === 22) { st.bold = false; st.dim = false }
    else if (n === 23) st.it = false
    else if (n === 24) st.under = false
    else if (n === 29) st.strike = false
    else if (n === 39) st.fg = null
    else if (n === 49) st.bg = null
    else if ((n >= 30 && n <= 37) || (n >= 90 && n <= 97)) st.fg = n
    else if ((n >= 40 && n <= 47) || (n >= 100 && n <= 107)) st.bg = n
  }
}

function styleEq(a, b) { return a.fg === b.fg && a.bg === b.bg && a.bold === b.bold && a.dim === b.dim && a.under === b.under && a.it === b.it && a.strike === b.strike }

function lineSpans(raw) {
  var cells = []
  var col = 0
  var savedCol = null
  var st = { fg: null, bg: null, bold: false, dim: false, under: false, it: false, strike: false }
  function blankCell() { return { t: ' ', s: { fg: st.fg, bg: st.bg, bold: st.bold, dim: st.dim, under: st.under, it: st.it, strike: st.strike } } }
  function put(txt) { cells[col] = { t: txt, s: { fg: st.fg, bg: st.bg, bold: st.bold, dim: st.dim, under: st.under, it: st.it, strike: st.strike } }; col++ }
  var i = 0
  var n = raw.length
  while (i < n) {
    var c = raw.charCodeAt(i)
    if (c === 0x1b) {
      if (raw.charAt(i + 1) === '[') {
        var j = i + 2
        while (j < n && raw.charCodeAt(j) >= 0x30 && raw.charCodeAt(j) <= 0x3f) j++
        while (j < n && raw.charCodeAt(j) >= 0x20 && raw.charCodeAt(j) <= 0x2f) j++
        if (j >= n) { i = n; continue }
        var fin = raw.charAt(j)
        var params = raw.slice(i + 2, j)
        if (fin === 'm') { applySgr(st, params) }
        else if (fin === 'K' || fin === 'J') {
          var kn = parseInt(params || '0', 10) || 0
          if (kn === 0) { if (col < cells.length) cells.length = col }
          else if (kn === 1) {
            for (var a1 = 0; a1 < col && a1 < cells.length; a1++) {
              cells[a1] = { t: ' ', s: { fg: null, bg: null, bold: false, dim: false, under: false, it: false, strike: false } }
            }
          }
          else { cells.length = 0 }
        }
        else if (fin === 'P') {
          var deleteCount = Math.max(1, parseInt(params || '1', 10) || 1)
          while (cells.length < col) cells.push(blankCell())
          var deleteLength = cells.length
          for (var di = col; di < deleteLength; di++) cells[di] = di + deleteCount < deleteLength ? cells[di + deleteCount] : blankCell()
        }
        else if (fin === '@') {
          var insertCount = Math.max(1, parseInt(params || '1', 10) || 1)
          while (cells.length < col) cells.push(blankCell())
          var insertLength = cells.length
          cells.length = insertLength + insertCount
          for (var ii = insertLength - 1; ii >= col; ii--) cells[ii + insertCount] = cells[ii]
          for (var ib = 0; ib < insertCount; ib++) cells[col + ib] = blankCell()
        }
        else if (fin === 'X') {
          var eraseCount = Math.max(1, parseInt(params || '1', 10) || 1)
          for (var ei = col; ei < Math.min(cells.length, col + eraseCount); ei++) cells[ei] = blankCell()
        }
        else if (fin === 'D') { col = Math.max(0, col - (parseInt(params || '1', 10) || 1)) }
        else if (fin === 'C') { col = col + (parseInt(params || '1', 10) || 1) }
        else if (fin === 'G') { col = Math.max(0, (parseInt(params || '1', 10) || 1) - 1) }
        else if (fin === 'H' || fin === 'f') {
          var cursorParams = params.split(';')
          var targetColumn = parseInt(cursorParams.length > 1 ? cursorParams[cursorParams.length - 1] : '1', 10)
          col = Math.max(0, (targetColumn || 1) - 1)
        }
        else if (fin === 's') { savedCol = col }
        else if (fin === 'u' && savedCol !== null) { col = savedCol }
        i = j + 1
        continue
      }
      if (raw.charAt(i + 1) === ']') {
        var k2 = i + 2
        while (k2 < n && raw.charCodeAt(k2) !== 7 && !(raw.charCodeAt(k2) === 0x1b && raw.charAt(k2 + 1) === '\\')) k2++
        i = raw.charCodeAt(k2) === 0x1b ? k2 + 2 : k2 + 1
        if (i > n) i = n
        continue
      }
      if (raw.charAt(i + 1) === '7') { savedCol = col; i += 2; continue }
      if (raw.charAt(i + 1) === '8') { if (savedCol !== null) col = savedCol; i += 2; continue }
      i += 2
      continue
    }
    if (c === 8) { if (col > 0) col--; i++; continue }
    if (c === 13) { col = 0; i++; continue }
    if (c === 9) { var sp = 8 - (col % 8); for (var q = 0; q < sp; q++) put(' '); i++; continue }
    if (c === 7) { i++; continue }
    if (c < 32 || c === 127) { i++; continue }
    var txt = raw.charAt(i)
    if (c >= 0xD800 && c <= 0xDBFF && i + 1 < n) { txt += raw.charAt(i + 1) }
    put(txt)
    i += txt.length
  }
  var spans = []
  var buf = ''
  var curS = null
  var blankS = { fg: null, bg: null, bold: false, dim: false, under: false, it: false, strike: false }
  // CSI 光标移动可以在已有内容后留下未写入的列。空洞必须保留为真实空格,
  // 否则渲染器只按文本长度计算,光标会被错误压到行尾。
  var end = Math.max(cells.length, col)
  for (var m = 0; m < end; m++) {
    var cell = cells[m] || { t: ' ', s: blankS }
    if (curS && styleEq(curS, cell.s)) { buf += cell.t }
    else { if (buf) spans.push({ t: buf, s: curS }); buf = cell.t; curS = cell.s }
  }
  if (buf) spans.push({ t: buf, s: curS })
  if (spans.length === 0) spans.push({ t: '', s: {} })
  return { spans: spans, col: col }
}

// 终端「贴底」判据:距滚动区底部不足 TERM_STICK_PX 像素即视为停在最新命令行附近。
// 独立成纯函数便于测试,也避免把阈值散落在 effect/onScroll 两处。
var TERM_STICK_PX = 60
function stuckToBottom(node) {
  if (!node) return true
  return node.scrollHeight - node.scrollTop - node.clientHeight < TERM_STICK_PX
}

// 每个终端会话的滚动记忆:跨「对话 / 终端」标签切换、以及会话之间来回切换时,
// 恢复用户自己滚到的位置,而不是每次都重置。
//   stick=true  跟随最新输出(通常停在底部);
//   stick=false 用户主动向上翻阅,top 是其停留的 scrollTop;
//   rev         记录时的输出总量,用于判断不可见期间是否有过新输出。
// DSH 的 conversation.view 只渲染当前激活的 view(其余会被卸载),组件内 state
// 无法跨标签存活,所以记忆放在模块级 Map 里,以终端会话 id 为键。
var termScroll = new Map()
function readTermScroll(id) {
  return termScroll.get(id) || { stick: true, top: 0, rev: 0 }
}
function saveTermScroll(id, stick, top, rev) {
  termScroll.set(id, { stick: stick, top: top, rev: rev || 0 })
}
function dropTermScroll(id) {
  termScroll.delete(id)
}

// 返回终端时的滚动决策(纯函数,便于测试):
//   'bottom'  不可见期间有新输出(contentRev 增长)→ 必须跳到最新输出;
//   'restore' 没有新输出且已拿到挂载后的首轮快照 → 恢复用户停下的位置;
//   'wait'    还没有新快照,先停在原位等待;
//   'none'    没有待恢复意图。
function decideTermRestore(pending, contentRev, pollCount) {
  if (!pending) return 'none'
  if ((contentRev || 0) > pending.rev) return 'bottom'
  if ((pollCount || 0) > pending.poll) return 'restore'
  return 'wait'
}

function gateStateOf(gates, serverId) {
  var v = gates && gates[serverId]
  return v === 'allow' || v === 'deny' ? v : 'unset'
}

function aiBusyServers(screenMap) {
  var ids = {}
  var names = []
  if (screenMap && typeof screenMap.forEach === 'function') {
    screenMap.forEach(function (sc) {
      if (!sc || !sc.agentBusy || !sc.serverId || sc.serverId === 'local') return
      ids[String(sc.serverId)] = true
      var name = String(sc.serverName || '')
      if (name && names.indexOf(name) < 0) names.push(name)
    })
  }
  names.sort()
  return { ids: ids, names: names }
}

function copyGateMap(gates) {
  var next = {}
  var source = gates || {}
  for (var k in source) if (Object.prototype.hasOwnProperty.call(source, k)) {
    var state = gateStateOf(source, k)
    if (state !== 'unset') next[k] = state
  }
  return next
}

function gateMapSignature(gates) {
  var ids = Object.keys(gates || {}).sort()
  var pairs = []
  for (var i = 0; i < ids.length; i++) {
    var state = gateStateOf(gates, ids[i])
    if (state !== 'unset') pairs.push([ids[i], state])
  }
  return JSON.stringify(pairs)
}

function newScreen(serverName, serverId) {
  return {
    serverName: serverName, serverId: serverId || null, lines: [], cur: '', lastCursor: 0, lastSeq: 0,
    events: [], status: 'connecting', pending: null, closedReason: null,
    hint: null, lossy: false, dropped: 0, showHist: false, nExec: 0, nDeny: 0, nAsk: 0,
    agentBusy: false, aiCommandActive: false,
    // contentRev: 宿主输出总量(已裁剪字节 + 当前缓冲长度),单调递增,
    // 用来判断「视图不可见期间」是否有过新输出;pollCount: 成功轮询次数。
    contentRev: 0, pollCount: 0,
    pollInFlight: false, pollAgain: false, pollPromise: null
  }
}

function pushLine(sc, raw) {
  sc.lines.push(lineSpans(raw).spans)
  if (sc.lines.length > 1200) { sc.lines.splice(0, 400); sc.dropped += 400 }
}

function feed(sc, text) {
  var buf = sc.cur + text
  var lines = buf.split('\n')
  sc.cur = lines.pop()
  for (var i = 0; i < lines.length; i++) pushLine(sc, lines[i])
}

var store = {
  st: { servers: [], activeId: null, editing: null, tick: 0, connectError: null, connectingServers: {}, termTheme: 'dark', sessionId: null, gates: {}, gateBusy: {} },
  subs: new Set(),
  set: function (patch) {
    var next = {}
    for (var k in this.st) next[k] = this.st[k]
    for (var p in patch) next[p] = patch[p]
    this.st = next
    this.subs.forEach(function (f) { f() })
  }
}

var localeService = null
// Copy language follows the DSH UI locale prefix: zh* → Chinese, ru* → Russian,
// ja*/de*/fr*/es*/pt* → that language, everything else → English.
var COPY_LANGS = ['zh', 'ru', 'ja', 'de', 'fr', 'es', 'pt']
function copyLang() {
  var loc = localeService && typeof localeService.getLocale === 'function' ? localeService.getLocale() : null
  var active = loc && loc.active
  if (typeof active !== 'string') return 'en'
  // Normalize BCP-47 tags (zh-CN, zh_CN, RU-ru) and match the full language subtag only.
  var base = active.trim().toLowerCase().replace(/_/g, '-').split('-')[0]
  for (var i = 0; i < COPY_LANGS.length; i += 1) {
    if (base === COPY_LANGS[i]) return COPY_LANGS[i]
  }
  return 'en'
}
var COPY = {
  zh: {
    terminal: '终端', localTerminal: '本地终端', currentDevice: '当前设备', newSession: '新建',
    omitted: '… 已省略较早的 ', lines: ' 行输出', dangerPending: '⚠ 危险命令待确认', matchedRule: '匹配规则:', lockedRule: 'locked 模式白名单外', blockedWaiting: ' · 已拦截,等待你的决定',
    once: '执行一次', always: '永久放行该命令', deny: '拒绝', exec: '执行', blocked: '拦截', allowed: '放行', closed: '退出',
    termTheme: '终端配色:深色 / 浅色', dark: '深色', light: '浅色', historyEmpty: '本会话还没有命令记录', noCommand: '暂无命令', collapseHistory: '收起历史', history: '历史',
    termActions: '终端文本操作', copySelection: '复制', pasteClipboard: '粘贴', selectAll: '全选', copied: '已复制所选文本', noSelection: '先选中要复制的文本', clipboardReadFailed: '读取剪贴板失败；请在终端中按 Ctrl+V 粘贴', clipboardWriteFailed: '复制失败，请使用系统复制快捷键', pasteFailed: '粘贴失败，请重试', termInUse: 'AI 正在使用此终端，等待完成或中断命令', interruptCommand: '中断',
    connect: '连接', connecting: '连接中…', sessions: '会话', terminalCount: '终端', servers: '服务器', noSessions: '暂无会话', noProfiles: '暂无档案', archivePath: '档案管理:设置 → ',
    connectFailed: '连接失败:', selectServer: '从左侧选择一个服务器开始远程会话', noProfile: '还没有服务器档案 — 在「设置 → ', closeRemove: '关闭并移除',
    rename: '重命名', remove: '移除', disconnectRemove: '断开并移除', pending: '待确认',
    ruleExamples: '示例:', serverRules: '服务器规则', ruleHint: '按顺序匹配 · 优先于内置规则库 · 只约束 AI 执行的命令',
    ruleHelp1: '匹配完整命令行:支持 * (任意字符) 与 ? (单字符) 通配,不区分大小写,自动剥除 sudo / nohup 等前缀。',
    ruleHelp2: '从上到下先命中先生效:deny 直接拦截;ask 执行前弹确认;allow 直接放行(locked 模式下即白名单)。',
    noCustomRules: '暂无自定义规则 — 未命中的命令按内置规则库 + 权限等级处理。可从下方示例一键添加。', addRule: '+ 添加规则',
    editServer: '编辑服务器:', newServer: '新增服务器', name: '名称', host: '主机', port: '端口', user: '用户名', auth: '认证方式', password: '密码', key: '私钥', agent: 'ssh-agent', keyPath: '私钥路径', level: '权限等级',
    open: 'open 宽松', guarded: 'guarded 默认', locked: 'locked 严格', passwordKeep: '已设置 — 留空保持不变', passwordHint: '输入密码(存入加密凭据库,不经 AI 会话)', clearPassword: '清除已存密码', save: '保存', cancel: '取消', edit: '编辑', delete: '删除',
    noServers: '还没有服务器档案。新增一个,密码会存入 DSH 加密凭据库,连接时由插件直接注入,完全不经过 AI 会话。', levels: '权限等级说明', openHelp: '[open] 宽松:所有命令直接放行,仅内置 deny 规则(如 rm -rf /)硬拦截。', guardedHelp: '[guarded] 默认:命中 ask 规则的危险命令会被拦下,弹出确认后由你决定是否执行。', lockedHelp: '[locked] 严格:只有规则表中 allow 的命令直接执行,其余一律先询问。', requiredFields: '名称、主机、用户名为必填项', invalidPort: '端口必须是 1-65535 的整数', emptyRule: '第 {n} 条规则的命令模式为空,请填写或删除该行', rulePatternPlaceholder: '命令通配,如 rm -rf /var/log/*', ruleActionTitle: 'deny 直接拦截 / ask 执行前确认 / allow 直接放行', denyAction: 'deny 拦截', askAction: 'ask 确认', allowAction: 'allow 放行',
    exampleAllowTip: '放行日志清理', exampleDenyTip: '本服务器永久禁止强推', exampleAskSystemTip: '管理 systemd 服务前先确认', exampleAskDockerTip: '删除容器前先确认', newNamePlaceholder: '生产-web-01', hostPlaceholder: '10.0.0.5 或 host.example.com', closeSession: '会话已结束:', unknown: '未知原因',
    passwordConfigured: '密码已存入凭据库', passwordNotConfigured: '未设置密码', connection: '连接',
    enable: '启用', disable: '禁用',
    gateEnableTitle: '允许当前会话的 AI 连接该服务器;再次点击恢复为「连接前询问」。你仍可手动连接。',
    gateDisableTitle: '禁止当前会话的 AI 连接该服务器;再次点击恢复为「连接前询问」。你仍可手动连接。',
    gateUnsetTitle: '当前会话尚未授权:AI 首次连接时会先询问',
    aiUsing: 'AI 正在使用:', aiBusy: 'AI 正在使用该服务器', aiBadge: 'AI',
    clickToConnect: '点击连接',
  },
  en: {
    terminal: 'Terminal', localTerminal: 'Local terminal', currentDevice: 'This device', newSession: 'New',
    omitted: '… Earlier ', lines: ' lines omitted', dangerPending: '⚠ Dangerous command pending', matchedRule: 'Matched rule:', lockedRule: 'locked mode: command is not allowlisted', blockedWaiting: ' · blocked, waiting for your decision',
    once: 'Run once', always: 'Always allow this command', deny: 'Deny', exec: 'Run', blocked: 'Blocked', allowed: 'Allowed', closed: 'Exit',
    termTheme: 'Terminal theme: dark / light', dark: 'Dark', light: 'Light', historyEmpty: 'No command history in this session', noCommand: 'No command', collapseHistory: 'Hide history', history: 'History',
    termActions: 'Terminal text actions', copySelection: 'Copy', pasteClipboard: 'Paste', selectAll: 'Select all', copied: 'Selected text copied', noSelection: 'Select text to copy first', clipboardReadFailed: 'Could not read clipboard; press Ctrl/Cmd+V in the terminal', clipboardWriteFailed: 'Copy failed; use the system copy shortcut', pasteFailed: 'Paste failed; try again', termInUse: 'AI is using this terminal; wait or interrupt the command', interruptCommand: 'Interrupt',
    connect: 'Connect', connecting: 'Connecting…', sessions: 'Sessions', terminalCount: 'Terminals', servers: 'Servers', noSessions: 'No sessions', noProfiles: 'No profiles', archivePath: 'Profiles: Settings → ',
    connectFailed: 'Connection failed:', selectServer: 'Select a server from the left to start a remote session', noProfile: 'No server profile yet — add one in Settings → ', closeRemove: 'Close and remove',
    rename: 'Rename', remove: 'Remove', disconnectRemove: 'Disconnect and remove', pending: 'Pending',
    ruleExamples: 'Examples:', serverRules: 'Server rules', ruleHint: 'Matched in order · takes priority over built-ins · applies only to AI commands',
    ruleHelp1: 'Matches the full command line with * (any text) and ? (one character), case-insensitive, stripping sudo / nohup prefixes.',
    ruleHelp2: 'First match wins: deny blocks, ask confirms, allow runs directly (allow rules are the whitelist in locked mode).',
    noCustomRules: 'No custom rules — unmatched commands use built-in rules and the permission level. Add one from the examples below.', addRule: '+ Add rule',
    editServer: 'Edit server:', newServer: 'New server', name: 'Name', host: 'Host', port: 'Port', user: 'Username', auth: 'Authentication', password: 'Password', key: 'Private key', agent: 'ssh-agent', keyPath: 'Private key path', level: 'Permission level',
    open: 'open permissive', guarded: 'guarded default', locked: 'locked strict', passwordKeep: 'Configured — leave blank to keep', passwordHint: 'Enter password (stored in encrypted credentials, never in AI sessions)', clearPassword: 'Clear saved password', save: 'Save', cancel: 'Cancel', edit: 'Edit', delete: 'Delete',
    noServers: 'No server profiles yet. Add one; passwords are stored in DSH encrypted credentials and injected by the plugin, never sent through the AI session.', levels: 'Permission levels', openHelp: '[open] Permissive: commands run directly except built-in deny rules such as rm -rf /.', guardedHelp: '[guarded] Default: dangerous ask rules pause for your confirmation.', lockedHelp: '[locked] Strict: only allow rules run directly; all other commands require confirmation.', requiredFields: 'Name, host, and username are required', invalidPort: 'Port must be an integer from 1 to 65535', emptyRule: 'Rule {n} has an empty command pattern; fill it in or remove it', rulePatternPlaceholder: 'Command pattern, e.g. rm -rf /var/log/*', ruleActionTitle: 'deny blocks / ask confirms / allow runs directly', denyAction: 'deny block', askAction: 'ask confirm', allowAction: 'allow run',
    exampleAllowTip: 'Allow log cleanup', exampleDenyTip: 'Permanently block force pushes on this server', exampleAskSystemTip: 'Confirm before managing systemd services', exampleAskDockerTip: 'Confirm before deleting containers', newNamePlaceholder: 'production-web-01', hostPlaceholder: '10.0.0.5 or host.example.com', closeSession: 'Session ended:', unknown: 'Unknown reason',
    passwordConfigured: 'Password stored in credentials', passwordNotConfigured: 'Password not set', connection: 'Connect',
    enable: 'Enable', disable: 'Block',
    gateEnableTitle: 'Allow AI in this session to connect; click again to restore the ask-first default. You can still connect manually.',
    gateDisableTitle: 'Block AI in this session from this server; click again to restore the ask-first default. You can still connect manually.',
    gateUnsetTitle: 'Not decided yet: AI asks before the first connection',
    aiUsing: 'AI using:', aiBusy: 'AI is using this server', aiBadge: 'AI',
    clickToConnect: 'Click to connect',
  },
  ru: {
    terminal: 'Терминал', localTerminal: 'Локальный терминал', currentDevice: 'Это устройство', newSession: 'Создать',
    omitted: '… ранее скрыто ', lines: ' строк вывода', dangerPending: '⚠ Опасная команда ждёт решения', matchedRule: 'Правило:', lockedRule: 'режим locked: команда не в белом списке', blockedWaiting: ' · заблокировано, ждёт вашего решения',
    once: 'Выполнить один раз', always: 'Всегда разрешать эту команду', deny: 'Отклонить', exec: 'Выполнить', blocked: 'Заблокировано', allowed: 'Разрешено', closed: 'Выход',
    termTheme: 'Тема терминала: тёмная / светлая', dark: 'Тёмная', light: 'Светлая', historyEmpty: 'В этой сессии ещё нет команд', noCommand: 'Нет команд', collapseHistory: 'Скрыть историю', history: 'История',
    connect: 'Подключиться', connecting: 'Подключение…', sessions: 'Сессии', terminalCount: 'Терминалы', servers: 'Серверы', noSessions: 'Нет сессий', noProfiles: 'Нет профилей', archivePath: 'Профили: Настройки → ',
    connectFailed: 'Ошибка подключения:', selectServer: 'Выберите сервер слева, чтобы начать удалённую сессию', noProfile: 'Профилей серверов пока нет — добавьте в Настройки → ', closeRemove: 'Закрыть и удалить',
    rename: 'Переименовать', remove: 'Удалить', disconnectRemove: 'Отключить и удалить', pending: 'Ожидает',
    ruleExamples: 'Примеры:', serverRules: 'Правила сервера', ruleHint: 'Сопоставление по порядку · приоритет над встроенными · только для команд ИИ',
    ruleHelp1: 'Сопоставляется полная команда: * (любой текст) и ? (один символ), регистр не важен, префиксы sudo / nohup отбрасываются.',
    ruleHelp2: 'Срабатывает первое совпадение: deny блокирует, ask спрашивает, allow выполняет сразу (в режиме locked allow-правила — это белый список).',
    noCustomRules: 'Своих правил нет — команды без совпадений обрабатываются встроенными правилами и уровнем доступа. Добавьте правило из примеров ниже.', addRule: '+ Добавить правило',
    editServer: 'Изменить сервер:', newServer: 'Новый сервер', name: 'Название', host: 'Хост', port: 'Порт', user: 'Пользователь', auth: 'Аутентификация', password: 'Пароль', key: 'Ключ', agent: 'ssh-agent', keyPath: 'Путь к ключу', level: 'Уровень доступа',
    open: 'open свободный', guarded: 'guarded по умолчанию', locked: 'locked строгий', passwordKeep: 'Задан — оставьте пустым, чтобы не менять', passwordHint: 'Введите пароль (хранится в зашифрованных учётных данных, не проходит через ИИ-сессию)', clearPassword: 'Очистить сохранённый пароль', save: 'Сохранить', cancel: 'Отмена', edit: 'Изменить', delete: 'Удалить',
    noServers: 'Профилей серверов пока нет. Добавьте сервер — пароль сохраняется в зашифрованных учётных данных DSH и подставляется плагином, не проходя через ИИ-сессию.', levels: 'Уровни доступа', openHelp: '[open] Свободный: команды выполняются напрямую, кроме встроенных deny-правил (например, rm -rf /).', guardedHelp: '[guarded] По умолчанию: опасные команды с ask-правилом останавливаются и ждут вашего подтверждения.', lockedHelp: '[locked] Строгий: напрямую выполняются только команды с allow, остальные требуют подтверждения.', requiredFields: 'Название, хост и пользователь обязательны', invalidPort: 'Порт должен быть целым числом от 1 до 65535', emptyRule: 'У правила {n} пустой шаблон команды — заполните или удалите строку', rulePatternPlaceholder: 'Шаблон команды, например rm -rf /var/log/*', ruleActionTitle: 'deny блокирует / ask спрашивает / allow выполняет', denyAction: 'deny блокировать', askAction: 'ask подтверждать', allowAction: 'allow разрешать',
    exampleAllowTip: 'Разрешить очистку логов', exampleDenyTip: 'Навсегда запретить force-push на этом сервере', exampleAskSystemTip: 'Подтверждать управление службами systemd', exampleAskDockerTip: 'Подтверждать удаление контейнеров', newNamePlaceholder: 'prod-web-01', hostPlaceholder: '10.0.0.5 или host.example.com', closeSession: 'Сессия завершена:', unknown: 'Неизвестная причина',
    passwordConfigured: 'Пароль сохранён в учётных данных', passwordNotConfigured: 'Пароль не задан', connection: 'Подключиться',
    termActions: 'Действия с текстом терминала', copySelection: 'Копировать', pasteClipboard: 'Вставить', selectAll: 'Выбрать всё',
    copied: 'Выбранный текст скопирован', noSelection: 'Сначала выделите текст для копирования', clipboardReadFailed: 'Не удалось прочитать буфер обмена; используйте меню вставки браузера',
    clipboardWriteFailed: 'Не удалось скопировать; используйте системное сочетание клавиш', pasteFailed: 'Не удалось вставить; попробуйте ещё раз',
    termInUse: 'ИИ использует этот терминал; дождитесь завершения или прервите команду', interruptCommand: 'Прервать',
    enable: 'Разрешить', disable: 'Блокировать', gateEnableTitle: 'Разрешить ИИ в этой сессии подключаться; повторное нажатие вернёт режим с подтверждением.',
    gateDisableTitle: 'Запретить ИИ в этой сессии подключаться; повторное нажатие вернёт режим с подтверждением.',
    gateUnsetTitle: 'Решение не принято: перед первым подключением ИИ спросит.', aiUsing: 'ИИ использует:', aiBusy: 'ИИ использует этот сервер', aiBadge: 'ИИ', clickToConnect: 'Нажмите, чтобы подключиться',
  },
  ja: {
    terminal: 'ターミナル', localTerminal: 'ローカルターミナル', currentDevice: 'このデバイス', newSession: '新規', omitted: '… 以前の ', lines: ' 行を省略', dangerPending: '⚠ 危険なコマンドが保留中', matchedRule: '一致したルール:', lockedRule: 'locked モード: コマンドが allowlist に含まれていません', blockedWaiting: ' · ブロック中、判断を待っています', once: '1 回だけ実行', always: 'このコマンドを常に許可', deny: '拒否', exec: '実行', blocked: 'ブロック済み', allowed: '許可済み', closed: '終了', termTheme: 'ターミナルのテーマ: ダーク / ライト', dark: 'ダーク', light: 'ライト', historyEmpty: 'このセッションにはコマンド履歴がありません', noCommand: 'コマンドなし', collapseHistory: '履歴を隠す', history: '履歴', connect: '接続', connecting: '接続中…', sessions: 'セッション', terminalCount: 'ターミナル', servers: 'サーバー', noSessions: 'セッションがありません', noProfiles: 'プロファイルがありません', archivePath: 'プロファイル: 設定 → ', connectFailed: '接続に失敗しました:', selectServer: '左の一覧からサーバーを選択するとリモートセッションを開始できます', noProfile: 'サーバープロファイルがまだありません — 追加するには 設定 → ', closeRemove: '閉じて削除', rename: '名前を変更', remove: '削除', disconnectRemove: '切断して削除', pending: '保留中', ruleExamples: '例:', serverRules: 'サーバーごとのルール', ruleHint: '上から順に照合 · 組み込みルールより優先 · AI のコマンドにのみ適用', ruleHelp1: '*（任意の文字列）と ?（1 文字）でコマンドライン全体を照合します。大文字と小文字は区別せず、sudo / nohup のプレフィックスは取り除かれます。', ruleHelp2: '最初に一致したものが優先されます: deny はブロック、ask は確認、allow は直接実行します（locked モードでは allow ルールが許可リストになります）。', noCustomRules: 'カスタムルールはありません — 一致しないコマンドには組み込みルールと権限レベルが適用されます。下の例から追加できます。', addRule: '+ ルールを追加', editServer: 'サーバーを編集:', newServer: '新しいサーバー',
    name: '名前', host: 'ホスト', port: 'ポート', user: 'ユーザー名', auth: '認証', password: 'パスワード', key: '秘密鍵', agent: 'ssh-agent', keyPath: '秘密鍵のパス', level: '権限レベル', open: 'open（制限なし）', guarded: 'guarded（既定）', locked: 'locked（厳格）', passwordKeep: '設定済み — 変更しない場合は空欄のままにしてください', passwordHint: 'パスワードを入力（暗号化された認証情報に保存され、AI セッションには渡りません）', clearPassword: '保存済みのパスワードを消去', save: '保存', cancel: 'キャンセル', edit: '編集', delete: '削除', noServers: 'サーバープロファイルがまだありません。追加してください。パスワードは DSH の暗号化認証情報に保存され、プラグインが注入するため、AI セッションを通ることはありません。', levels: '権限レベル', openHelp: '[open] 制限なし: 組み込みの deny ルール（rm -rf / など）を除き、コマンドは直接実行されます。', guardedHelp: '[guarded] 既定: 危険な ask ルールでは、確認のため一時停止します。', lockedHelp: '[locked] 厳格: allow ルールに一致するコマンドだけが直接実行され、それ以外はすべて確認が必要です。', requiredFields: '名前、ホスト、ユーザー名は必須です', invalidPort: 'ポートは 1〜65535 の整数で指定してください', emptyRule: 'ルール {n} のコマンドパターンが空です。入力するか削除してください', rulePatternPlaceholder: 'コマンドパターン（例: rm -rf /var/log/*）', ruleActionTitle: 'deny はブロック / ask は確認 / allow は直接実行', denyAction: 'deny ブロック', askAction: 'ask 確認', allowAction: 'allow 実行', exampleAllowTip: 'ログのクリーンアップを許可', exampleDenyTip: 'このサーバーでの強制プッシュを恒久的にブロック', exampleAskSystemTip: 'systemd サービスの管理前に確認', exampleAskDockerTip: 'コンテナの削除前に確認', newNamePlaceholder: 'production-web-01', hostPlaceholder: '10.0.0.5 または host.example.com', closeSession: 'セッションが終了しました:', unknown: '不明な理由', passwordConfigured: 'パスワードは認証情報に保存済み',
    passwordNotConfigured: 'パスワード未設定', connection: '接続',
    termActions: 'ターミナルのテキスト操作', copySelection: 'コピー', pasteClipboard: '貼り付け', selectAll: 'すべて選択',
    copied: '選択したテキストをコピーしました', noSelection: 'コピーするテキストを選択してください', clipboardReadFailed: 'クリップボードを読み取れません。ブラウザーの貼り付けメニューを使ってください',
    clipboardWriteFailed: 'コピーできません。システムのコピーショートカットを使ってください', pasteFailed: '貼り付けに失敗しました。もう一度お試しください',
    termInUse: 'AI がこのターミナルを使用中です。完了を待つかコマンドを中断してください', interruptCommand: '中断',
    enable: '許可', disable: 'ブロック', gateEnableTitle: 'このセッションの AI に接続を許可します。もう一度押すと確認を求める設定に戻ります。',
    gateDisableTitle: 'このセッションの AI に接続を禁止します。もう一度押すと確認を求める設定に戻ります。',
    gateUnsetTitle: '未設定です。AI は初回接続時に確認します。', aiUsing: 'AI が使用中:', aiBusy: 'AI がこのサーバーを使用中', aiBadge: 'AI', clickToConnect: 'クリックして接続',
  },
  de: {
    terminal: 'Terminal', localTerminal: 'Lokales Terminal', currentDevice: 'Dieses Gerät', newSession: 'Neu', omitted: '… Zuvor ', lines: ' Zeilen ausgelassen', dangerPending: '⚠ Gefährlicher Befehl ausstehend', matchedRule: 'Passende Regel:', lockedRule: 'locked-Modus: Befehl steht nicht auf der Allowlist', blockedWaiting: ' · blockiert, wartet auf Ihre Entscheidung', once: 'Einmal ausführen', always: 'Diesen Befehl immer erlauben', deny: 'Ablehnen', exec: 'Ausführen', blocked: 'Blockiert', allowed: 'Erlaubt', closed: 'Beenden', termTheme: 'Terminal-Design: dunkel / hell', dark: 'Dunkel', light: 'Hell', historyEmpty: 'Kein Befehlsverlauf in dieser Sitzung', noCommand: 'Kein Befehl', collapseHistory: 'Verlauf ausblenden', history: 'Verlauf', connect: 'Verbinden', connecting: 'Verbinde…', sessions: 'Sitzungen', terminalCount: 'Terminals', servers: 'Server', noSessions: 'Keine Sitzungen', noProfiles: 'Keine Profile', archivePath: 'Profile: Einstellungen → ', connectFailed: 'Verbindung fehlgeschlagen:', selectServer: 'Wählen Sie links einen Server aus, um eine Remote-Sitzung zu starten', noProfile: 'Noch kein Serverprofil — fügen Sie eines hinzu: Einstellungen → ', closeRemove: 'Schließen und entfernen', rename: 'Umbenennen', remove: 'Entfernen', disconnectRemove: 'Trennen und entfernen', pending: 'Ausstehend', ruleExamples: 'Beispiele:', serverRules: 'Serverregeln',
    ruleHint: 'In Reihenfolge abgeglichen · hat Vorrang vor eingebauten Regeln · gilt nur für KI-Befehle', ruleHelp1: 'Vergleicht die gesamte Befehlszeile mit * (beliebiger Text) und ? (ein Zeichen), ohne Beachtung der Groß-/Kleinschreibung, und entfernt sudo-/nohup-Präfixe.', ruleHelp2: 'Der erste Treffer entscheidet: deny blockiert, ask fragt nach, allow führt direkt aus (allow-Regeln sind die Whitelist im locked-Modus).', noCustomRules: 'Keine eigenen Regeln — nicht passende Befehle verwenden die eingebauten Regeln und die Berechtigungsstufe. Fügen Sie eine Regel aus den Beispielen unten hinzu.', addRule: '+ Regel hinzufügen', editServer: 'Server bearbeiten:', newServer: 'Neuer Server', name: 'Name', host: 'Host', port: 'Port', user: 'Benutzername', auth: 'Authentifizierung', password: 'Passwort', key: 'Privater Schlüssel', agent: 'ssh-agent', keyPath: 'Pfad zum privaten Schlüssel', level: 'Berechtigungsstufe', open: 'open (freizügig)', guarded: 'guarded (Standard)', locked: 'locked (streng)', passwordKeep: 'Konfiguriert — leer lassen, um beizubehalten', passwordHint: 'Passwort eingeben (in verschlüsselten Anmeldedaten gespeichert, nie in KI-Sitzungen)', clearPassword: 'Gespeichertes Passwort löschen', save: 'Speichern', cancel: 'Abbrechen', edit: 'Bearbeiten', delete: 'Löschen',
    noServers: 'Noch keine Serverprofile. Fügen Sie eines hinzu; Passwörter werden in den verschlüsselten DSH-Anmeldedaten gespeichert und vom Plugin eingesetzt, nie über die KI-Sitzung übertragen.', levels: 'Berechtigungsstufen', openHelp: '[open] Freizügig: Befehle werden direkt ausgeführt, außer bei eingebauten deny-Regeln wie rm -rf /.', guardedHelp: '[guarded] Standard: gefährliche ask-Regeln halten für Ihre Bestätigung an.', lockedHelp: '[locked] Streng: nur allow-Regeln werden direkt ausgeführt; alle anderen Befehle erfordern eine Bestätigung.', requiredFields: 'Name, Host und Benutzername sind erforderlich', invalidPort: 'Port muss eine ganze Zahl von 1 bis 65535 sein', emptyRule: 'Regel {n} hat ein leeres Befehlsmuster; füllen Sie es aus oder entfernen Sie die Regel', rulePatternPlaceholder: 'Befehlsmuster, z. B. rm -rf /var/log/*', ruleActionTitle: 'deny blockiert / ask bestätigt / allow führt direkt aus', denyAction: 'deny — blockieren', askAction: 'ask — bestätigen', allowAction: 'allow — ausführen', exampleAllowTip: 'Log-Bereinigung erlauben', exampleDenyTip: 'Force-Pushes auf diesem Server dauerhaft blockieren', exampleAskSystemTip: 'Vor der Verwaltung von systemd-Diensten bestätigen', exampleAskDockerTip: 'Vor dem Löschen von Containern bestätigen', newNamePlaceholder: 'production-web-01', hostPlaceholder: '10.0.0.5 oder host.example.com',
    closeSession: 'Sitzung beendet:', unknown: 'Unbekannter Grund', passwordConfigured: 'Passwort in den Anmeldedaten gespeichert', passwordNotConfigured: 'Passwort nicht gesetzt', connection: 'Verbinden',
    termActions: 'Terminal-Textaktionen', copySelection: 'Kopieren', pasteClipboard: 'Einfügen', selectAll: 'Alles auswählen',
    copied: 'Ausgewählter Text kopiert', noSelection: 'Wählen Sie zuerst Text zum Kopieren aus', clipboardReadFailed: 'Zwischenablage konnte nicht gelesen werden; verwenden Sie das Browser-Menü zum Einfügen',
    clipboardWriteFailed: 'Kopieren fehlgeschlagen; verwenden Sie die System-Tastenkombination', pasteFailed: 'Einfügen fehlgeschlagen; versuchen Sie es erneut',
    termInUse: 'Die KI verwendet dieses Terminal; warten Sie oder unterbrechen Sie den Befehl', interruptCommand: 'Unterbrechen',
    enable: 'Erlauben', disable: 'Sperren', gateEnableTitle: 'Der KI in dieser Sitzung die Verbindung erlauben; erneut klicken, um zur Bestätigungsabfrage zurückzukehren.',
    gateDisableTitle: 'Der KI in dieser Sitzung die Verbindung sperren; erneut klicken, um zur Bestätigungsabfrage zurückzukehren.',
    gateUnsetTitle: 'Noch nicht entschieden: Die KI fragt vor der ersten Verbindung.', aiUsing: 'KI verwendet:', aiBusy: 'KI verwendet diesen Server', aiBadge: 'KI', clickToConnect: 'Zum Verbinden klicken',
  },
  fr: {
    terminal: 'Terminal', localTerminal: 'Terminal local', currentDevice: 'Cet appareil', newSession: 'Nouveau', omitted: '… ', lines: ' lignes omises', dangerPending: '⚠ Commande dangereuse en attente', matchedRule: 'Règle correspondante :', lockedRule: 'mode locked : la commande ne figure pas dans la liste autorisée', blockedWaiting: ' · bloquée, en attente de votre décision', once: 'Exécuter une fois', always: 'Toujours autoriser cette commande', deny: 'Refuser', exec: 'Exécuter', blocked: 'Bloquée', allowed: 'Autorisée', closed: 'Quitter', termTheme: 'Thème du terminal : sombre / clair', dark: 'Sombre', light: 'Clair', historyEmpty: 'Aucun historique de commandes dans cette session', noCommand: 'Aucune commande', collapseHistory: 'Masquer l\'historique', history: 'Historique', connect: 'Connecter', connecting: 'Connexion…', sessions: 'Sessions', terminalCount: 'Terminaux', servers: 'Serveurs', noSessions: 'Aucune session', noProfiles: 'Aucun profil', archivePath: 'Profils : Réglages → ', connectFailed: 'Échec de la connexion :', selectServer: 'Sélectionnez un serveur à gauche pour démarrer une session distante', noProfile: 'Aucun profil de serveur pour l\'instant — ajoutez-en un dans Réglages → ', closeRemove: 'Fermer et supprimer', rename: 'Renommer', remove: 'Supprimer', disconnectRemove: 'Déconnecter et supprimer', pending: 'En attente', ruleExamples: 'Exemples :',
    serverRules: 'Règles du serveur', ruleHint: 'Évaluées dans l\'ordre · prioritaires sur les règles intégrées · applicables aux seules commandes de l\'IA', ruleHelp1: 'Correspond à la ligne de commande complète avec * (texte quelconque) et ? (un caractère), sans tenir compte de la casse, après suppression des préfixes sudo / nohup.', ruleHelp2: 'La première correspondance l\'emporte : deny bloque, ask demande confirmation, allow exécute directement (en mode locked, les règles allow forment la liste autorisée).', noCustomRules: 'Aucune règle personnalisée — les commandes sans correspondance utilisent les règles intégrées et le niveau d\'autorisation. Ajoutez-en une à partir des exemples ci-dessous.', addRule: '+ Ajouter une règle', editServer: 'Modifier le serveur :', newServer: 'Nouveau serveur', name: 'Nom', host: 'Hôte', port: 'Port', user: 'Nom d\'utilisateur', auth: 'Authentification', password: 'Mot de passe', key: 'Clé privée', agent: 'ssh-agent', keyPath: 'Chemin de la clé privée', level: 'Niveau d\'autorisation', open: 'open permissif', guarded: 'guarded par défaut', locked: 'locked strict', passwordKeep: 'Défini — laissez vide pour conserver', passwordHint: 'Saisissez le mot de passe (stocké dans les identifiants chiffrés, jamais transmis aux sessions de l\'IA)', clearPassword: 'Effacer le mot de passe enregistré', save: 'Enregistrer', cancel: 'Annuler',
    edit: 'Modifier', delete: 'Supprimer', noServers: 'Aucun profil de serveur pour l\'instant. Ajoutez-en un ; les mots de passe sont stockés dans les identifiants chiffrés de DSH et injectés par le plugin, jamais transmis via la session de l\'IA.', levels: 'Niveaux d\'autorisation', openHelp: '[open] Permissif : les commandes s\'exécutent directement, hormis les règles de refus intégrées comme rm -rf /.', guardedHelp: '[guarded] Par défaut : les règles ask dangereuses s\'interrompent pour demander votre confirmation.', lockedHelp: '[locked] Strict : seules les règles allow s\'exécutent directement ; toutes les autres commandes exigent une confirmation.', requiredFields: 'Le nom, l\'hôte et le nom d\'utilisateur sont obligatoires', invalidPort: 'Le port doit être un entier de 1 à 65535', emptyRule: 'La règle {n} a un motif de commande vide ; complétez-le ou supprimez la règle', rulePatternPlaceholder: 'Motif de commande, par ex. rm -rf /var/log/*', ruleActionTitle: 'deny bloque / ask demande confirmation / allow exécute directement', denyAction: 'deny bloquer', askAction: 'ask confirmer', allowAction: 'allow exécuter', exampleAllowTip: 'Autoriser le nettoyage des journaux', exampleDenyTip: 'Bloquer définitivement les force push sur ce serveur', exampleAskSystemTip: 'Confirmer avant de gérer les services systemd',
    exampleAskDockerTip: 'Confirmer avant de supprimer des conteneurs', newNamePlaceholder: 'production-web-01', hostPlaceholder: '10.0.0.5 ou host.example.com', closeSession: 'Session terminée :', unknown: 'Raison inconnue', passwordConfigured: 'Mot de passe stocké dans les identifiants', passwordNotConfigured: 'Mot de passe non défini', connection: 'Connexion',
    termActions: 'Actions sur le texte du terminal', copySelection: 'Copier', pasteClipboard: 'Coller', selectAll: 'Tout sélectionner',
    copied: 'Texte sélectionné copié', noSelection: 'Sélectionnez d’abord le texte à copier', clipboardReadFailed: 'Impossible de lire le presse-papiers ; utilisez le menu de collage du navigateur',
    clipboardWriteFailed: 'Échec de la copie ; utilisez le raccourci système', pasteFailed: 'Échec du collage ; réessayez',
    termInUse: 'L’IA utilise ce terminal ; attendez ou interrompez la commande', interruptCommand: 'Interrompre',
    enable: 'Autoriser', disable: 'Bloquer', gateEnableTitle: 'Autoriser l’IA de cette session à se connecter ; cliquez à nouveau pour rétablir la demande de confirmation.',
    gateDisableTitle: 'Bloquer l’IA de cette session ; cliquez à nouveau pour rétablir la demande de confirmation.',
    gateUnsetTitle: 'Aucune décision : l’IA demandera confirmation avant la première connexion.', aiUsing: 'IA en cours d’utilisation :', aiBusy: 'L’IA utilise ce serveur', aiBadge: 'IA', clickToConnect: 'Cliquez pour connecter',
  },
  es: {
    terminal: 'Terminal', localTerminal: 'Terminal local', currentDevice: 'Este dispositivo', newSession: 'Nuevo', omitted: '… Anterior ', lines: ' líneas omitidas', dangerPending: '⚠ Comando peligroso pendiente', matchedRule: 'Regla coincidente:', lockedRule: 'modo locked: el comando no está en la lista de permitidos', blockedWaiting: ' · bloqueado, esperando tu decisión', once: 'Ejecutar una vez', always: 'Permitir siempre este comando', deny: 'Denegar', exec: 'Ejecutar', blocked: 'Bloqueado', allowed: 'Permitido', closed: 'Salir', termTheme: 'Tema del terminal: oscuro / claro', dark: 'Oscuro', light: 'Claro', historyEmpty: 'No hay historial de comandos en esta sesión', noCommand: 'Sin comando', collapseHistory: 'Ocultar historial', history: 'Historial', connect: 'Conectar', connecting: 'Conectando…', sessions: 'Sesiones', terminalCount: 'Terminales', servers: 'Servidores', noSessions: 'No hay sesiones', noProfiles: 'No hay perfiles', archivePath: 'Perfiles: Configuración → ', connectFailed: 'Error de conexión:', selectServer: 'Selecciona un servidor a la izquierda para iniciar una sesión remota', noProfile: 'Aún no hay perfil de servidor — añade uno en Configuración → ', closeRemove: 'Cerrar y eliminar', rename: 'Cambiar nombre', remove: 'Eliminar', disconnectRemove: 'Desconectar y eliminar', pending: 'Pendiente', ruleExamples: 'Ejemplos:',
    serverRules: 'Reglas del servidor', ruleHint: 'Se evalúan en orden · tienen prioridad sobre las integradas · solo se aplican a comandos de la IA', ruleHelp1: 'Coincide con la línea de comandos completa mediante * (cualquier texto) y ? (un carácter), sin distinguir mayúsculas y minúsculas, y omitiendo los prefijos sudo / nohup.', ruleHelp2: 'Gana la primera coincidencia: deny bloquea, ask confirma y allow ejecuta directamente (en modo locked, las reglas allow son la lista de permitidos).', noCustomRules: 'No hay reglas personalizadas — los comandos sin coincidencia usan las reglas integradas y el nivel de permisos. Añade una con los ejemplos de abajo.', addRule: '+ Añadir regla', editServer: 'Editar servidor:', newServer: 'Nuevo servidor', name: 'Nombre', host: 'Host', port: 'Puerto', user: 'Usuario', auth: 'Autenticación', password: 'Contraseña', key: 'Clave privada', agent: 'ssh-agent', keyPath: 'Ruta de la clave privada', level: 'Nivel de permisos', open: 'open permisivo', guarded: 'guarded predeterminado', locked: 'locked estricto', passwordKeep: 'Ya configurada — déjala en blanco para mantenerla', passwordHint: 'Introduce la contraseña (se guarda en credenciales cifradas, nunca en las sesiones de IA)', clearPassword: 'Borrar la contraseña guardada', save: 'Guardar', cancel: 'Cancelar', edit: 'Editar', delete: 'Eliminar',
    noServers: 'Aún no hay perfiles de servidor. Añade uno; las contraseñas se guardan en las credenciales cifradas de DSH y las inyecta el plugin, nunca pasan por la sesión de IA.', levels: 'Niveles de permisos', openHelp: '[open] Permisivo: los comandos se ejecutan directamente salvo las reglas de denegación integradas, como rm -rf /.', guardedHelp: '[guarded] Predeterminado: las reglas ask de riesgo se detienen para que confirmes.', lockedHelp: '[locked] Estricto: solo las reglas allow se ejecutan directamente; el resto de comandos requieren confirmación.', requiredFields: 'Nombre, host y usuario son obligatorios', invalidPort: 'El puerto debe ser un número entero entre 1 y 65535', emptyRule: 'La regla {n} tiene un patrón de comando vacío; complétalo o elimínala', rulePatternPlaceholder: 'Patrón de comando, p. ej. rm -rf /var/log/*', ruleActionTitle: 'deny bloquea / ask confirma / allow ejecuta directamente', denyAction: 'deny bloquea', askAction: 'ask confirma', allowAction: 'allow ejecuta', exampleAllowTip: 'Permitir la limpieza de registros', exampleDenyTip: 'Bloquear permanentemente los force push en este servidor', exampleAskSystemTip: 'Confirmar antes de gestionar servicios systemd', exampleAskDockerTip: 'Confirmar antes de eliminar contenedores', newNamePlaceholder: 'production-web-01', hostPlaceholder: '10.0.0.5 o host.example.com',
    closeSession: 'Sesión finalizada:', unknown: 'Motivo desconocido', passwordConfigured: 'Contraseña guardada en las credenciales', passwordNotConfigured: 'Contraseña no configurada', connection: 'Conectar',
    termActions: 'Acciones de texto del terminal', copySelection: 'Copiar', pasteClipboard: 'Pegar', selectAll: 'Seleccionar todo',
    copied: 'Texto seleccionado copiado', noSelection: 'Selecciona primero el texto que quieres copiar', clipboardReadFailed: 'No se pudo leer el portapapeles; usa el menú de pegar del navegador',
    clipboardWriteFailed: 'No se pudo copiar; usa el atajo del sistema', pasteFailed: 'No se pudo pegar; inténtalo de nuevo',
    termInUse: 'La IA está usando este terminal; espera o interrumpe el comando', interruptCommand: 'Interrumpir',
    enable: 'Permitir', disable: 'Bloquear', gateEnableTitle: 'Permitir que la IA de esta sesión se conecte; vuelve a pulsar para pedir confirmación.',
    gateDisableTitle: 'Bloquear la conexión de la IA de esta sesión; vuelve a pulsar para pedir confirmación.',
    gateUnsetTitle: 'Sin decidir: la IA preguntará antes de la primera conexión.', aiUsing: 'IA usando:', aiBusy: 'La IA está usando este servidor', aiBadge: 'IA', clickToConnect: 'Haz clic para conectar',
  },
  pt: {
    terminal: 'Terminal', localTerminal: 'Terminal local', currentDevice: 'Este dispositivo', newSession: 'Novo', omitted: '… Anterior ', lines: ' linhas omitidas', dangerPending: '⚠ Comando perigoso pendente', matchedRule: 'Regra correspondente:', lockedRule: 'modo locked: comando fora da lista de permissões', blockedWaiting: ' · bloqueado, aguardando sua decisão', once: 'Executar uma vez', always: 'Sempre permitir este comando', deny: 'Negar', exec: 'Executar', blocked: 'Bloqueado', allowed: 'Permitido', closed: 'Sair', termTheme: 'Tema do terminal: escuro / claro', dark: 'Escuro', light: 'Claro', historyEmpty: 'Nenhum histórico de comandos nesta sessão', noCommand: 'Nenhum comando', collapseHistory: 'Ocultar histórico', history: 'Histórico', connect: 'Conectar', connecting: 'Conectando…', sessions: 'Sessões', terminalCount: 'Terminais', servers: 'Servidores', noSessions: 'Nenhuma sessão', noProfiles: 'Nenhum perfil', archivePath: 'Perfis: Configurações → ', connectFailed: 'Falha na conexão:', selectServer: 'Selecione um servidor à esquerda para iniciar uma sessão remota', noProfile: 'Ainda não há perfil de servidor — adicione um em Configurações → ', closeRemove: 'Fechar e remover', rename: 'Renomear', remove: 'Remover', disconnectRemove: 'Desconectar e remover', pending: 'Pendente', ruleExamples: 'Exemplos:', serverRules: 'Regras do servidor',
    ruleHint: 'Avaliadas em ordem · têm prioridade sobre as regras embutidas · aplicam-se apenas a comandos da IA', ruleHelp1: 'Casa a linha de comando completa com * (qualquer texto) e ? (um caractere), sem diferenciar maiúsculas de minúsculas, removendo prefixos sudo / nohup.', ruleHelp2: 'A primeira correspondência vence: deny bloqueia, ask pede confirmação, allow executa direto (no modo locked, as regras allow formam a lista de permissões).', noCustomRules: 'Nenhuma regra personalizada — comandos sem correspondência usam as regras embutidas e o nível de permissão. Adicione uma a partir dos exemplos abaixo.', addRule: '+ Adicionar regra', editServer: 'Editar servidor:', newServer: 'Novo servidor', name: 'Nome', host: 'Host', port: 'Porta', user: 'Usuário', auth: 'Autenticação', password: 'Senha', key: 'Chave privada', agent: 'ssh-agent', keyPath: 'Caminho da chave privada', level: 'Nível de permissão', open: 'open permissivo', guarded: 'guarded padrão', locked: 'locked estrito', passwordKeep: 'Definida — deixe em branco para manter', passwordHint: 'Digite a senha (armazenada nas credenciais criptografadas, nunca em sessões de IA)', clearPassword: 'Limpar senha salva', save: 'Salvar', cancel: 'Cancelar', edit: 'Editar', delete: 'Excluir',
    noServers: 'Ainda não há perfis de servidor. Adicione um; as senhas ficam nas credenciais criptografadas do DSH e são injetadas pelo plugin, nunca passam pela sessão de IA.', levels: 'Níveis de permissão', openHelp: '[open] Permissivo: os comandos executam direto, exceto pelas regras deny embutidas como rm -rf /.', guardedHelp: '[guarded] Padrão: regras ask perigosas pausam para sua confirmação.', lockedHelp: '[locked] Estrito: apenas regras allow executam direto; todos os outros comandos exigem confirmação.', requiredFields: 'Nome, host e usuário são obrigatórios', invalidPort: 'A porta deve ser um inteiro de 1 a 65535', emptyRule: 'A regra {n} tem um padrão de comando vazio; preencha ou remova a regra', rulePatternPlaceholder: 'Padrão de comando, ex. rm -rf /var/log/*', ruleActionTitle: 'deny bloqueia / ask confirma / allow executa direto', denyAction: 'deny bloquear', askAction: 'ask confirmar', allowAction: 'allow executar', exampleAllowTip: 'Permitir limpeza de logs', exampleDenyTip: 'Bloquear permanentemente force push neste servidor', exampleAskSystemTip: 'Confirmar antes de gerenciar serviços systemd', exampleAskDockerTip: 'Confirmar antes de excluir contêineres', newNamePlaceholder: 'production-web-01', hostPlaceholder: '10.0.0.5 ou host.example.com', closeSession: 'Sessão encerrada:', unknown: 'Motivo desconhecido',
    passwordConfigured: 'Senha armazenada nas credenciais', passwordNotConfigured: 'Senha não definida', connection: 'Conectar',
    termActions: 'Ações de texto do terminal', copySelection: 'Copiar', pasteClipboard: 'Colar', selectAll: 'Selecionar tudo',
    copied: 'Texto selecionado copiado', noSelection: 'Selecione primeiro o texto para copiar', clipboardReadFailed: 'Não foi possível ler a área de transferência; use o menu colar do navegador',
    clipboardWriteFailed: 'Falha ao copiar; use o atalho do sistema', pasteFailed: 'Falha ao colar; tente novamente',
    termInUse: 'A IA está usando este terminal; aguarde ou interrompa o comando', interruptCommand: 'Interromper',
    enable: 'Permitir', disable: 'Bloquear', gateEnableTitle: 'Permitir que a IA desta sessão se conecte; clique novamente para voltar a pedir confirmação.',
    gateDisableTitle: 'Bloquear a conexão da IA desta sessão; clique novamente para voltar a pedir confirmação.',
    gateUnsetTitle: 'Ainda não decidido: a IA perguntará antes da primeira conexão.', aiUsing: 'IA usando:', aiBusy: 'A IA está usando este servidor', aiBadge: 'IA', clickToConnect: 'Clique para conectar',
  }
}
function text(key) {
  var dict = COPY[copyLang()] || COPY.en
  return dict[key] || (COPY.en && COPY.en[key]) || key
}
function termLabel() { return text('terminal') }
function localTerminalLabel() { return text('localTerminal') }
function currentDeviceLabel() { return text('currentDevice') }
function newSessionLabel() { return text('newSession') }

var screens = new Map()

// 会话侧栏的显示顺序与拖拽状态。sessOrder 是唯一的渲染顺序来源:
// discoverSessions / doConnect 追加,removeSession 移除,拖放时重排。
// 重命名(sc.label)与顺序都是页面内状态,会话本身随宿主进程结束而消失。
var sessOrder = []
var dragId = null
var dragOverId = null
var sessSig = ''
// 已删除会话 id 的永久黑名单:会话 id 每个连接唯一、绝不重用,所以一旦删除,
// 在本页面生命周期内一律不重新加回。这样任意在途的旧 discoverSessions 列表
// 也永远不会把它加回来(否则「删除成功 → 闪现 → 再消失」)。不自动清除。
// 仅在 disconnect 失败(会话实际仍存在)时撤下标记。
var removedIds = new Set()

// ── 轮询节奏(ms)──────────────────────────────────────────────────────
// 旧实现:插件 apply 时无条件起一个 80ms interval,每次 tick 都发
// netshell.sessions.list。即使没连任何主机、没有任何会话,也会持续
// 12.5 次/秒的 RPC(≈750 次/分钟)——这是「启用后大量请求」的根因。
// 现在改为「按需驱动」:
//   有会话:80ms 拉当前会话快照(终端刷新)+ 约 1s 刷新会话列表;
//   无会话且终端视图关闭:5s 低频探测;视图打开:约 1s 探测;
//   页面隐藏:一个 RPC 都不发;打开终端视图时立即补拉一次。
var TICK_MS = 80
var POLL_ACTIVE_MS = 80
var DISCOVER_ACTIVE_MS = 1040
var DISCOVER_IDLE_MS = 5000
var DISCOVER_VIEW_IDLE_MS = 1000
// 列表请求的在途时间戳(0 = 无在途)。用时间戳而非布尔量:
// 万一某次请求永不返回,超过 DISCOVER_STALE_MS 也允许重新发起,避免把发现逻辑永久卡死。
var DISCOVER_STALE_MS = 8000
var discoverInFlightAt = 0
var discoverRequestSessionId = null
var discoverRequestSerial = 0
var discoverActiveSerial = 0
var discoverAgain = false
var netshellViewMounts = 0
var gatesSig = '[]'

// 浏览器标签页不可见(切走 / 最小化)时暂停全部轮询,后台不产生 RPC。
function isHidden() {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden'
}

// DSH 0.2 的 Slot label 只接受字符串或返回字符串的 thunk。
// 动态状态徽标与自绘 SVG 不能再作为 label 返回,否则宿主导航投影会把 ReactElement
// 当作文本子节点而崩溃;状态仍由终端视图和会话列表呈现。
function tabLabelEl() {
  return termLabel()
}

function settingsNavLabel() {
  return termLabel()
}

function removeSession(id) {
  var s = screens.get(id)
  removedIds.add(id)
  if (s && s.status !== 'closed') {
    // disconnect 失败(会话实际仍存在)时撤下黑名单标记,让会话重新显示。
    host.call('netshell.disconnect', { id: id }).catch(function () {
      removedIds.delete(id)
      store.set({ tick: store.st.tick + 1 })
    })
  }
  screens.delete(id)
  dropTermScroll(id)
  var ix = sessOrder.indexOf(id)
  if (ix >= 0) sessOrder.splice(ix, 1)
  if (store.st.activeId === id) {
    var nextId = sessOrder.length ? sessOrder[Math.min(ix, sessOrder.length - 1)] : null
    store.set({ activeId: nextId })
  } else {
    store.set({ tick: store.st.tick + 1 })
  }
}

function useStore() {
  var force = React.useState(0)[1]
  React.useEffect(function () {
    var f = function () { force(function (x) { return x + 1 }) }
    store.subs.add(f)
    return function () { store.subs.delete(f) }
  }, [])
  return store.st
}

function SessionCount() {
  useStore()
  var liveN = 0
  var busyN = 0
  screens.forEach(function (s) {
    if (s.status === 'live') liveN++
    if (s.agentBusy) busyN++
  })
  var label = text('terminalCount') + ': ' + String(liveN)
  var busyServers = aiBusyServers(screens)
  if (busyServers.names.length) label += ' · ' + text('aiUsing') + ' ' + busyServers.names.join(', ')
  return h('span', {
    className: 'nsh-session-count' + (busyN ? ' nsh-session-count-busy' : ''),
    title: label,
    'aria-label': label
  }, h('span', {
    className: 'nsh-session-count-dot',
    style: { background: liveN ? TK.ok : TK.t3 }
  }, String(liveN)))
}

function refreshServers() {
  return host.call('netshell.profiles.list', {})
    .then(function (r) { store.set({ servers: (r && r.servers) || [] }) })
    .catch(function () {})
}

function pollOne(id) {
  var sc = screens.get(id)
  if (!sc) return Promise.resolve()
  if (sc.pollInFlight) {
    sc.pollAgain = true
    return sc.pollPromise || Promise.resolve()
  }
  sc.pollInFlight = true
  var request = host.call('netshell.poll', { id: id }).then(function (r) {
    if (r && r.gone) {
      // 宿主已无此会话(断开/移除),清理本地并停止轮询;一并拉黑,避免在途列表加回。
      removedIds.add(id)
      screens.delete(id)
      dropTermScroll(id)
      var ix0 = sessOrder.indexOf(id)
      if (ix0 >= 0) sessOrder.splice(ix0, 1)
      if (store.st.activeId === id) store.set({ activeId: null })
      store.set({ tick: store.st.tick + 1 })
      return
    }
    sc.status = r.status
    sc.closedReason = r.closedReason || null
    sc.hint = r.hint || null
    sc.pending = r.pending || null
    // 输出总量单调递增:宿主裁剪旧缓冲时计入 dropped,二者相加即为累计字节数。
    sc.contentRev = (r.dropped || 0) + (r.output ? r.output.length : 0)
    sc.pollCount = (sc.pollCount || 0) + 1
    sc.lines = []
    sc.cur = ''
    if (r.output) feed(sc, r.output)
    sc.events = []
    sc.nExec = 0
    sc.nDeny = 0
    sc.nAsk = 0
    if (r.events && r.events.length) {
      for (var i = 0; i < r.events.length; i++) {
        var ev = r.events[i]
        sc.events.push(ev)
        if (ev.type === 'exec') sc.nExec++
        else if (ev.type === 'deny') sc.nDeny++
        else if (ev.type === 'ask-allow') sc.nAsk++
      }
    }
    store.set({ tick: store.st.tick + 1 })
  }).catch(function () {}).then(function () {
    sc.pollInFlight = false
    sc.pollPromise = null
    if (sc.pollAgain && screens.has(id)) {
      sc.pollAgain = false
      return pollOne(id)
    }
    sc.pollAgain = false
  })
  sc.pollPromise = request
  return request
}

function discoverSessions() {
  // 串行化列表请求;sessionId 切换期间排队一次当前会话的补拉。
  var now = Date.now()
  var requestSessionId = store.st.sessionId
  if (discoverInFlightAt && now - discoverInFlightAt < DISCOVER_STALE_MS) {
    if (discoverRequestSessionId !== requestSessionId) discoverAgain = true
    return Promise.resolve()
  }
  discoverInFlightAt = now
  discoverRequestSessionId = requestSessionId
  discoverAgain = false
  var serial = ++discoverRequestSerial
  discoverActiveSerial = serial
  return host.call('netshell.sessions.list', {
    sessionId: requestSessionId || undefined,
    activeSessionId: store.st.activeId || undefined
  }).then(function (r) {
    var list = (r && r.sessions) || []
    // 先清理宿主已不存在的会话,避免残留 id 被持续轮询。
    var present = {}
    for (var p = 0; p < list.length; p++) if (list[p] && list[p].id) present[list[p].id] = true
    var toRemove = []
    screens.forEach(function (_sc, id) { if (!present[id]) toRemove.push(id) })
    if (toRemove.length) {
      for (var k = 0; k < toRemove.length; k++) {
        screens.delete(toRemove[k])
        dropTermScroll(toRemove[k])
        var ixr = sessOrder.indexOf(toRemove[k])
        if (ixr >= 0) sessOrder.splice(ixr, 1)
        if (store.st.activeId === toRemove[k]) store.set({ activeId: null })
      }
      store.set({ tick: store.st.tick + 1 })
    }
    for (var i = 0; i < list.length; i++) {
      var si = list[i]
      if (si && si.id && removedIds.has(si.id)) continue
      if (si && si.id && !screens.has(si.id)) {
        var sc = newScreen(si.serverName || termLabel(), si.serverId || null)
        sc.status = si.status || 'connecting'
        screens.set(si.id, sc)
        if (sessOrder.indexOf(si.id) < 0) sessOrder.push(si.id)
      }
      if (si && si.id) {
        var cur = screens.get(si.id)
        if (cur) {
          cur.status = si.status || cur.status
          cur.pending = si.pending || null
          cur.closedReason = si.closedReason || null
          cur.hint = si.hint || null
          cur.agentBusy = !!si.agentBusy
          cur.aiCommandActive = !!si.aiCommandActive
          cur.serverId = si.serverId || cur.serverId
          if (si.serverName) cur.serverName = si.serverName
        }
      }
    }
    var liveN = 0
    var busyN = 0
    var busyIds = []
    var activeCommandIds = []
    screens.forEach(function (s, id) {
      if (s.status === 'live') liveN++
      if (s.agentBusy) { busyN++; busyIds.push(String(id)) }
      if (s.aiCommandActive) activeCommandIds.push(String(id))
    })
    busyIds.sort()
    activeCommandIds.sort()
    var busyServers = aiBusyServers(screens)
    var sig = liveN + ':' + busyN + ':' + busyServers.names.join(',') + ':' + busyIds.join(',') + ':' + activeCommandIds.join(',')
    if (sig !== sessSig) {
      sessSig = sig
      store.set({ tick: store.st.tick + 1 })
    }
    if (requestSessionId === store.st.sessionId) {
      var nextGates = {}
      var receivedGates = (r && r.gates) || []
      for (var gi = 0; gi < receivedGates.length; gi++) {
        var entry = receivedGates[gi]
        if (!entry || !entry.serverId) continue
        if (entry.state === 'allow' || entry.state === 'deny') nextGates[String(entry.serverId)] = entry.state
      }
      var pendingIds = Object.keys(store.st.gateBusy || {})
      for (var pi = 0; pi < pendingIds.length; pi++) {
        var pendingServerId = pendingIds[pi]
        if (!store.st.gateBusy[pendingServerId]) continue
        var pendingState = gateStateOf(store.st.gates, pendingServerId)
        if (pendingState === 'unset') delete nextGates[pendingServerId]
        else nextGates[pendingServerId] = pendingState
      }
      var nextGatesSig = gateMapSignature(nextGates)
      if (nextGatesSig !== gatesSig) {
        gatesSig = nextGatesSig
        store.set({ gates: nextGates })
      }
    }
  }).catch(function () {}).then(function () {
    if (discoverActiveSerial !== serial) return
    discoverInFlightAt = 0
    discoverRequestSessionId = null
    discoverActiveSerial = 0
    if (discoverAgain) {
      discoverAgain = false
      void discoverSessions()
    }
  })
}

function setServerConnecting(serverId, connecting, patch) {
  var current = store.st.connectingServers || {}
  var next = {}
  var ids = Object.keys(current)
  for (var i = 0; i < ids.length; i++) if (current[ids[i]] && ids[i] !== serverId) next[ids[i]] = true
  if (connecting) next[serverId] = true
  var update = {}
  if (patch) for (var key in patch) update[key] = patch[key]
  update.connectingServers = next
  store.set(update)
}

function setServerGate(serverId, state) {
  var sessionId = store.st.sessionId
  if (!sessionId || !serverId) return Promise.resolve()
  var existingBusy = store.st.gateBusy || {}
  if (existingBusy[serverId]) return Promise.resolve()
  var oldState = gateStateOf(store.st.gates, serverId)
  var nextBusy = {}
  var busyIds = Object.keys(existingBusy)
  for (var i = 0; i < busyIds.length; i++) if (existingBusy[busyIds[i]]) nextBusy[busyIds[i]] = true
  nextBusy[serverId] = true
  var optimisticGates = copyGateMap(store.st.gates)
  if (state === 'allow' || state === 'deny') optimisticGates[serverId] = state
  else delete optimisticGates[serverId]
  gatesSig = gateMapSignature(optimisticGates)
  store.set({ gates: optimisticGates, gateBusy: nextBusy })
  return host.call('netshell.gates.set', { sessionId: sessionId, serverId: serverId, state: state })
    .then(function (r) {
      if (store.st.sessionId !== sessionId) return
      var finalState = r && (r.state === 'allow' || r.state === 'deny' || r.state === 'unset') ? r.state : state
      var finalGates = copyGateMap(store.st.gates)
      if (finalState === 'allow' || finalState === 'deny') finalGates[serverId] = finalState
      else delete finalGates[serverId]
      var finalBusy = {}
      var currentBusyIds = Object.keys(store.st.gateBusy || {})
      for (var j = 0; j < currentBusyIds.length; j++) if (store.st.gateBusy[currentBusyIds[j]] && currentBusyIds[j] !== serverId) finalBusy[currentBusyIds[j]] = true
      gatesSig = gateMapSignature(finalGates)
      store.set({ gates: finalGates, gateBusy: finalBusy })
    })
    .catch(function () {
      if (store.st.sessionId !== sessionId) return
      var restoredGates = copyGateMap(store.st.gates)
      if (oldState === 'unset') delete restoredGates[serverId]
      else restoredGates[serverId] = oldState
      var restoredBusy = {}
      var currentIds = Object.keys(store.st.gateBusy || {})
      for (var k = 0; k < currentIds.length; k++) if (store.st.gateBusy[currentIds[k]] && currentIds[k] !== serverId) restoredBusy[currentIds[k]] = true
      gatesSig = gateMapSignature(restoredGates)
      store.set({ gates: restoredGates, gateBusy: restoredBusy })
    })
}

function connectionLoading() {
  return h('span', { className: 'nsh-connecting', role: 'status', 'aria-live': 'polite' },
    h('span', { className: 'nsh-spinner', 'aria-hidden': true }), text('connecting'))
}

function doConnect(server) {
  if (!server || !server.id) return Promise.resolve()
  var connecting = store.st.connectingServers || {}
  if (connecting[server.id]) return Promise.resolve()
  setServerConnecting(server.id, true, { connectError: null })
  return host.call('netshell.connect', { serverId: server.id }).then(function (r) {
    screens.set(r.id, newScreen(server.name, server.id))
    if (sessOrder.indexOf(r.id) < 0) sessOrder.push(r.id)
    setServerConnecting(server.id, false, { activeId: r.id })
    pollOne(r.id)
    return r
  }, function (e) {
    setServerConnecting(server.id, false, { connectError: String((e && e.message) || e) })
    return null
  })
}

function doLocalConnect() {
  store.set({ connectError: null })
  host.call('netshell.local.connect', {}).then(function (r) {
    screens.set(r.id, newScreen(localTerminalLabel(), 'local'))
    if (sessOrder.indexOf(r.id) < 0) sessOrder.push(r.id)
    store.set({ activeId: r.id })
    pollOne(r.id)
  }).catch(function (e) {
    store.set({ connectError: String((e && e.message) || e) })
  })
}

function decide(id, pendingId, action) {
  return host.call('netshell.decide', { id: id, pendingId: pendingId, action: action })
    .then(function () { return pollOne(id) })
    .catch(function () {})
}

function statusColor(status) {
  if (status === 'live') return TK.ok
  if (status === 'connecting') return TK.warn
  if (status === 'closed') return TK.err
  return TK.t3
}

// 把解析后的单元格样式(颜色索引 + 属性)解析成当前主题下的具体 CSS。
// 粗体 + 标准 8 色按终端惯例映射到亮色变体(fg+60)。
function spanStyle(s) {
  var th = curTheme()
  var out = {}
  if (s.fg !== null && s.fg !== undefined) {
    var fgn = s.fg
    if (s.bold && fgn >= 30 && fgn <= 37) fgn += 60
    var c = th.fgPal[fgn]
    if (c) out.color = c
  }
  if (s.bg !== null && s.bg !== undefined) {
    var bc = th.bgPal[s.bg]
    if (bc) out.backgroundColor = bc
  }
  if (s.bold) out.fontWeight = 'bold'
  if (s.dim) out.opacity = '0.62'
  if (s.under) out.textDecoration = s.strike ? 'underline line-through' : 'underline'
  else if (s.strike) out.textDecoration = 'line-through'
  if (s.it) out.fontStyle = 'italic'
  return out
}

function termSelection(node) {
  if (!node || typeof window === 'undefined' || typeof window.getSelection !== 'function') return ''
  var selection = window.getSelection()
  if (!selection || selection.isCollapsed || selection.rangeCount < 1) return ''
  var range = selection.getRangeAt(0)
  if (range.commonAncestorContainer !== node && !node.contains(range.commonAncestorContainer)) return ''
  return selection.toString()
}

function selectTermContents(node) {
  if (!node || typeof window === 'undefined' || typeof document === 'undefined') return
  var selection = window.getSelection()
  if (!selection) return
  var range = document.createRange()
  range.selectNodeContents(node)
  selection.removeAllRanges()
  selection.addRange(range)
  if (typeof node.focus === 'function') node.focus()
}

function sendTermInput(id, data) {
  if (typeof data !== 'string' || data.length === 0) return Promise.resolve()
  var chain = Promise.resolve()
  var offset = 0
  while (offset < data.length) {
    var end = Math.min(offset + 4096, data.length)
    if (end < data.length) {
      var last = data.charCodeAt(end - 1)
      var next = data.charCodeAt(end)
      if (last >= 0xd800 && last <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) end--
    }
    var chunk = data.slice(offset, end)
    chain = chain.then((function (part) {
      return function () { return host.call('netshell.input', { id: id, data: part }) }
    })(chunk))
    offset = end
  }
  return chain.then(function () { return pollOne(id) })
}

function TermView(props) {
  var sc = props.sc
  var id = props.id
  var th = curTheme()
  var nodeState = React.useState(null)
  var node = nodeState[0]
  var setNode = nodeState[1]
  var pasteNodeState = React.useState(null)
  var pasteNode = pasteNodeState[0]
  var setPasteNode = pasteNodeState[1]
  var noticeState = React.useState('')
  var clipboardNotice = noticeState[0]
  var setClipboardNotice = noticeState[1]
  // 是否跟随最新输出(贴底)。首次打开某个会话默认贴底,
  // 这样能看到最新命令行而不是历史顶部;若用户此前手动滚到过别处,
  // 则按记忆恢复(见 termScroll)。
  var remembered = readTermScroll(id)
  var stickRef = React.useRef(remembered.stick)
  // 待决的恢复意图:用户上次手动停留的位置 + 当时的输出总量 + 挂载时的轮询次数。
  // 若「不可见期间」输出增长过(AI 执行命令、进程自动输出),则改为跟随最新输出。
  // 轮询次数用于区分「已经拿到挂载后的新快照」还是「还在用旧数据」。
  var pendingRestoreRef = React.useRef(remembered.stick ? null : {
    top: remembered.top,
    rev: remembered.rev || 0,
    poll: sc.pollCount || 0,
    applied: false
  })
  React.useEffect(function () { if (node) node.focus() }, [node])
  React.useEffect(function () {
    if (!node || termSelection(node)) return
    var pending = pendingRestoreRef.current
    if (pending) {
      // 先停在用户上次的位置,避免等待首轮快照时闪到顶部。
      if (!pending.applied) {
        node.scrollTop = pending.top
        pending.applied = true
      }
      var decision = decideTermRestore(pending, sc.contentRev, sc.pollCount)
      if (decision === 'wait') return
      pendingRestoreRef.current = null
      if (decision === 'bottom') {
        stickRef.current = true
        node.scrollTop = node.scrollHeight
        saveTermScroll(id, true, node.scrollTop, sc.contentRev)
      }
      return
    }
    if (stickRef.current || stuckToBottom(node)) {
      stickRef.current = true
      node.scrollTop = node.scrollHeight
    }
  })
  var onScroll = function () {
    if (!node) return
    // 程序化贴底也会触发 scroll,此时仍在底部,继续跟随即可。
    stickRef.current = stuckToBottom(node)
    saveTermScroll(id, stickRef.current, node.scrollTop, sc.contentRev)
  }
  // 离开视图(切对话标签 / 切终端会话)时记录当前位置与当前输出总量。
  // 以离开时刻为基线,之后只有「离开期间」新增的输出才触发自动跳到底部;
  // 会话已被移除时不回写,避免刚 dropTermScroll 又被复活。
  React.useEffect(function () {
    return function () {
      if (!node || screens.get(id) !== sc) return
      saveTermScroll(id, stuckToBottom(node), node.scrollTop, sc.contentRev)
    }
  }, [node])
  var copySelected = function () {
    var selected = termSelection(node)
    if (!selected) { setClipboardNotice(text('noSelection')); return }
    var finish = function (ok) { setClipboardNotice(ok ? text('copied') : text('clipboardWriteFailed')) }
    var fallback = function () {
      var ok = false
      try { ok = typeof document.execCommand === 'function' && document.execCommand('copy') } catch (_) {}
      finish(ok)
    }
    var clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : null
    if (clipboard && typeof clipboard.writeText === 'function') {
      try {
        clipboard.writeText(selected).then(function () { finish(true) }, fallback)
      } catch (_) { fallback() }
    } else fallback()
  }
  var sendPaste = function (value) {
    if (sc.aiCommandActive) { setClipboardNotice(text('termInUse')); return Promise.resolve() }
    if (!value) { setClipboardNotice(''); return Promise.resolve() }
    setClipboardNotice('')
    return sendTermInput(id, value).catch(function (e) {
      setClipboardNotice(String((e && e.message) || text('pasteFailed')))
    })
  }
  var pasteClipboard = function () {
    if (sc.aiCommandActive) { setClipboardNotice(text('termInUse')); return }
    var clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : null
    if (!clipboard || typeof clipboard.readText !== 'function') {
      setClipboardNotice(text('clipboardReadFailed'))
      return
    }
    try {
      clipboard.readText().then(sendPaste, function () { setClipboardNotice(text('clipboardReadFailed')) })
    } catch (_) { setClipboardNotice(text('clipboardReadFailed')) }
  }
  var armNativePaste = function () {
    if (!pasteNode) return false
    setClipboardNotice('')
    try { pasteNode.value = ''; pasteNode.focus() } catch (_) { return false }
    window.setTimeout(function () {
      if (document.activeElement === pasteNode && node) node.focus()
    }, 1000)
    return true
  }
  var onPaste = function (e) {
    var transfer = e.clipboardData
    e.preventDefault()
    if (!transfer || typeof transfer.getData !== 'function') { pasteClipboard(); return }
    var value = ''
    try { value = transfer.getData('text/plain') || '' } catch (_) {}
    void sendPaste(value).then(function () { if (node) node.focus() })
  }
  var onKeyDown = function (e) {
    var key = String(e.key || '').toLowerCase()
    var modifier = e.ctrlKey || e.metaKey
    if ((e.metaKey && key === 'a') || (e.ctrlKey && e.shiftKey && key === 'a')) {
      e.preventDefault()
      selectTermContents(node)
      setClipboardNotice('')
      return
    }
    if ((modifier && key === 'v') || (e.shiftKey && e.key === 'Insert')) {
      if (sc.aiCommandActive) {
        e.preventDefault()
        setClipboardNotice(text('termInUse'))
      } else if (!armNativePaste()) {
        e.preventDefault()
        pasteClipboard()
      }
      return
    }
    if (modifier && e.shiftKey && key === 'c') {
      e.preventDefault()
      copySelected()
      return
    }
    if (modifier && key === 'c' && termSelection(node)) return
    if (e.metaKey && key === 'c') return
    var data = keyToData(e)
    if (data !== null && data !== undefined) {
      e.preventDefault()
      if (sc.aiCommandActive && data !== '\u0003') {
        setClipboardNotice(text('termInUse'))
        return
      }
      host.call('netshell.input', { id: id, data: data })
        .then(function () { return pollOne(id) })
        .catch(function (error) { setClipboardNotice(String((error && error.message) || text('termInUse'))) })
    }
  }
  var view = sc.lines.slice(-400)
  var children = []
  if (sc.dropped > 0) {
    children.push(h('div', { key: 'drop', className: 'nsh-muted', style: { fontStyle: 'italic' } }, text('omitted') + sc.dropped + text('lines')))
  }
  for (var i = 0; i < view.length; i++) {
    var spans = view[i]
    var els = []
    for (var j = 0; j < spans.length; j++) els.push(h('span', { key: j, style: spanStyle(spans[j].s) }, spans[j].t))
    children.push(h('div', { key: 'l' + i, className: 'nsh-line' }, els))
  }
  var live = lineSpans(sc.cur)
  var liveSpans = live.spans
  var liveCol = live.col
  var liveEls = []
  var used = 0
  var placed = false
  for (var k = 0; k < liveSpans.length; k++) {
    var sp = liveSpans[k]
    if (!placed && liveCol >= used && liveCol < used + sp.t.length) {
      var off = liveCol - used
      if (off > 0) liveEls.push(h('span', { key: 'p' + k, style: spanStyle(sp) }, sp.t.slice(0, off)))
      var curStyle = spanStyle(sp)
      curStyle.backgroundColor = 'var(--nsh-cursor)'
      curStyle.color = 'var(--nsh-term-bg)'
      liveEls.push(h('span', { key: 'cur', className: 'nsh-cursor', style: curStyle }, sp.t.charAt(off)))
      if (off + 1 < sp.t.length) liveEls.push(h('span', { key: 'q' + k, style: spanStyle(sp) }, sp.t.slice(off + 1)))
      placed = true
    } else {
      liveEls.push(h('span', { key: k, style: spanStyle(sp) }, sp.t))
    }
    used += sp.t.length
  }
  if (!placed) liveEls.push(h('span', { key: 'curEnd', className: 'nsh-cursor' }, ' '))
  children.push(h('div', { key: 'live', className: 'nsh-line' }, liveEls))
  var actionButton = function (key, action) {
    var label = text(key)
    return h('button', {
      type: 'button', className: 'nsh-term-action', title: label,
      onMouseDown: function (e) { e.preventDefault() }, onClick: action
    }, label)
  }
  return h('div', { className: 'nsh-term-wrap' },
    h('textarea', {
      className: 'nsh-paste-sink', tabIndex: -1, ref: setPasteNode,
      'aria-hidden': true, 'aria-label': text('pasteClipboard'), onPaste: onPaste,
      onKeyDown: function (e) { if (e.key === 'Escape' && node) { e.preventDefault(); node.focus() } }
    }),
    h('div', { className: 'nsh-term-actions', role: 'toolbar', 'aria-label': text('termActions') },
      actionButton('copySelection', copySelected),
      actionButton('pasteClipboard', pasteClipboard),
      actionButton('selectAll', function () { selectTermContents(node); setClipboardNotice('') }),
      sc.aiCommandActive ? actionButton('interruptCommand', function () {
        host.call('netshell.input', { id: id, data: '\u0003' })
          .then(function () { return pollOne(id) })
          .catch(function (error) { setClipboardNotice(String((error && error.message) || text('termInUse'))) })
      }) : null,
      h('span', { className: 'nsh-term-notice', 'aria-live': 'polite' }, clipboardNotice)),
    h('div', {
      className: 'nsh-term ' + th.cls, tabIndex: 0, ref: setNode,
      'aria-label': termLabel(), onKeyDown: onKeyDown, onPaste: onPaste, onScroll: onScroll
    }, children))
}

function PendingBanner(props) {
  var sc = props.sc
  var id = props.id
  if (!sc.pending) return null
  var p = sc.pending
  return h('div', { className: 'nsh-banner' },
    h('div', { style: { fontWeight: 600, color: TK.warn, marginBottom: 4 } }, text('dangerPending')),
    h('div', { style: { fontFamily: 'ui-monospace,Menlo,monospace', marginBottom: 2 } }, p.command),
    h('div', { className: 'nsh-muted', style: { marginBottom: 8 } }, text('matchedRule') + ' ' + (p.rule || text('lockedRule')) + text('blockedWaiting')),
    h('div', { style: { display: 'flex', gap: 8 } },
      h('button', { className: 'nsh-btn nsh-btn-ok', onClick: function () { decide(id, p.id, 'allow') } }, text('once')),
      h('button', { className: 'nsh-btn', onClick: function () { decide(id, p.id, 'always') } }, text('always')),
      h('button', { className: 'nsh-btn nsh-btn-danger', onClick: function () { decide(id, p.id, 'deny') } }, text('deny'))))
}

function badgeColor(type) {
  if (type === 'exec') return { background: TK.ok, color: TK.base }
  if (type === 'deny') return { background: TK.err, color: TK.base }
  if (type === 'ask-allow') return { background: TK.warn, color: TK.base }
  return { background: TK.l2, color: TK.lb }
}

function badgeText(type) {
  if (type === 'exec') return text('exec')
  if (type === 'deny') return text('blocked')
  if (type === 'ask-allow') return text('allowed')
  if (type === 'closed') return text('closed')
  return type
}

function ThemeButton() {
  var st = useStore()
  var dark = st.termTheme !== 'light'
  return h('button', {
    className: 'nsh-mini',
    title: text('termTheme'),
    onClick: function () { store.set({ termTheme: dark ? 'light' : 'dark' }) }
  }, dark ? text('dark') : text('light'))
}

function HistoryBar(props) {
  var sc = props.sc
  var toggle = function () { sc.showHist = !sc.showHist; store.set({ tick: store.st.tick + 1 }) }
  var latest = ''
  if (sc.events.length) { var ev = sc.events[sc.events.length - 1]; latest = ev.command || ev.reason || '' }
  var rows = null
  if (sc.showHist) {
    var items = sc.events.slice().reverse()
    rows = h('div', { className: 'nsh-histpanel' },
      items.length === 0 ? h('div', { className: 'nsh-histrow nsh-muted' }, text('historyEmpty')) : items.map(function (ev, i) {
        var t = ev.at ? new Date(ev.at).toTimeString().slice(0, 8) : ''
        return h('div', { key: ev.seq + '-' + i, className: 'nsh-histrow' },
          h('span', { className: 'nsh-time' }, t),
          h('span', { className: 'nsh-badge', style: badgeColor(ev.type) }, badgeText(ev.type)),
          h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, ev.command || ev.reason || ''))
      }))
  }
  return h('div', { className: 'nsh-statuswrap' },
    h('div', { className: 'nsh-statusbar' },
      h('span', { className: 'nsh-badge', style: badgeColor('exec') }, text('exec') + ' ' + sc.nExec),
      h('span', { className: 'nsh-badge', style: badgeColor('deny') }, text('blocked') + ' ' + sc.nDeny),
      h('span', { className: 'nsh-badge', style: badgeColor('ask-allow') }, text('allowed') + ' ' + sc.nAsk),
      h('span', { className: 'nsh-latest' }, latest || text('noCommand')),
      h(ThemeButton, null),
      h('button', { className: 'nsh-mini' + (sc.showHist ? ' nsh-mini-on' : ''), onClick: toggle }, sc.showHist ? text('collapseHistory') : text('history'))),
    rows)
}

function ServerQuickList() {
  var st = useStore()
  var rows = [h('div', { key: 'local-terminal', className: 'nsh-row' },
    h('span', { className: 'nsh-name', style: { minWidth: 100 } }, localTerminalLabel()),
    h('span', { className: 'nsh-meta', style: { flex: 1 } }, currentDeviceLabel()),
    h('button', { className: 'nsh-btn nsh-btn-pri', onClick: doLocalConnect }, newSessionLabel()))]
  rows = rows.concat(st.servers.map(function (s) {
    var connecting = !!(st.connectingServers && st.connectingServers[s.id])
    return h('div', { key: s.id, className: 'nsh-row' },
      h('span', { className: 'nsh-name', style: { minWidth: 100 } }, s.name),
      h('span', { className: 'nsh-meta', style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' } }, s.user + '@' + s.host + ':' + s.port),
      h('button', { className: 'nsh-btn nsh-btn-pri', disabled: connecting, onClick: function () { doConnect(s) } }, connecting ? connectionLoading() : text('connect')))
  }))
  return h('div', { className: 'nsh-rows', style: { width: '100%', maxWidth: 460 } }, rows)
}

function sideSection(title, rows, emptyText) {
  return h('div', null,
    h('div', { className: 'nsh-side-head' }, title),
    rows.length ? rows : h('div', { className: 'nsh-srow', style: { cursor: 'default', color: TK.t3 } }, emptyText))
}

// 单个会话行:点击切换活动会话,悬停出现 重命名/删除,可拖拽排序。
// 重命名是行内编辑态(组件自身 useState);拖拽用原生 DnD,
// dragId/dragOverId 记在插件作用域,落点行加高亮线,松手重排 sessOrder。
function SessionRow(props) {
  var id = props.id
  var st = store.st
  var s = screens.get(id)
  var on = id === st.activeId
  var aiBusy = !!(s && s.agentBusy)
  var ed = React.useState(null)
  var editing = ed[0]
  var setEditing = ed[1]
  if (editing !== null) {
    var commit = function (v) {
      setEditing(null)
      var t = String(v === undefined || v === null ? '' : v).replace(/^\s+|\s+$/g, '')
      var cur = screens.get(id)
      if (cur) {
        if (t) cur.label = t
        else delete cur.label
      }
      store.set({ tick: store.st.tick + 1 })
    }
    return h('div', { className: 'nsh-srow nsh-srow-on' + (aiBusy ? ' nsh-srow-ai' : '') },
      h('span', { className: 'nsh-dot', style: { background: statusColor(s.status) } }),
      aiBusy ? h('span', { className: 'nsh-ai-badge', title: text('aiBusy') }, text('aiBadge')) : null,
      h('input', {
        className: 'nsh-sedit',
        autoFocus: true,
        defaultValue: s.label || s.serverName,
        onFocus: function (e) { e.target.select() },
        onBlur: function (e) { commit(e.target.value) },
        onKeyDown: function (e) {
          e.stopPropagation()
          if (e.key === 'Enter') commit(e.target.value)
          else if (e.key === 'Escape') setEditing(null)
        }
      }))
  }
  return h('div', {
    className: 'nsh-srow' + (on ? ' nsh-srow-on' : '') + (dragOverId === id ? ' nsh-srow-drop' : '') + (aiBusy ? ' nsh-srow-ai' : ''),
    draggable: true,
    title: s.label || s.serverName,
    onClick: function () { store.set({ activeId: id }) },
    onDragStart: function (e) {
      dragId = id
      if (e.dataTransfer) {
        try { e.dataTransfer.setData('text/plain', id) } catch (x) {}
        e.dataTransfer.effectAllowed = 'move'
      }
    },
    onDragOver: function (e) {
      if (dragId === null || dragId === id) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
      if (dragOverId !== id) { dragOverId = id; store.set({ tick: store.st.tick + 1 }) }
    },
    onDragLeave: function () {
      if (dragOverId === id) { dragOverId = null; store.set({ tick: store.st.tick + 1 }) }
    },
    onDrop: function (e) {
      e.preventDefault()
      var from = dragId
      dragId = null
      dragOverId = null
      if (from === null || from === id) { store.set({ tick: store.st.tick + 1 }); return }
      var fi = sessOrder.indexOf(from)
      var ti = sessOrder.indexOf(id)
      if (fi < 0 || ti < 0) { store.set({ tick: store.st.tick + 1 }); return }
      sessOrder.splice(fi, 1)
      sessOrder.splice(sessOrder.indexOf(id), 0, from)
      store.set({ tick: store.st.tick + 1 })
    },
    onDragEnd: function () {
      dragId = null
      if (dragOverId !== null) { dragOverId = null; store.set({ tick: store.st.tick + 1 }) }
    }
  },
    h('span', { className: 'nsh-dot', style: { background: statusColor(s.status) } }),
    h('span', { className: 'nsh-srow-main' }, s.label || s.serverName),
    aiBusy ? h('span', { className: 'nsh-ai-badge', title: text('aiBusy') }, text('aiBadge')) : null,
    s.status === 'connecting' ? connectionLoading() : null,
    s.pending ? h('span', { className: 'nsh-badge', style: badgeColor('ask-allow') }, text('pending')) : null,
    h('span', { className: 'nsh-srow-actions' },
      h('button', {
        className: 'nsh-mini-x', title: text('rename'),
        onClick: function (e) { e.stopPropagation(); setEditing(s.label || s.serverName) }
      }, '✎'),
      h('button', {
        className: 'nsh-mini-x',
        title: s.status === 'closed' ? text('remove') : text('disconnectRemove'),
        onClick: function (e) { e.stopPropagation(); removeSession(id) }
      }, '✕')))
}

function sideSessionRows() {
  var rows = []
  for (var i = 0; i < sessOrder.length; i++) {
    if (screens.has(sessOrder[i])) rows.push(React.createElement(SessionRow, { key: sessOrder[i], id: sessOrder[i] }))
  }
  return rows
}

function sideServerRows(st) {
  var local = h('div', { key: 'local-terminal', className: 'nsh-srow', onClick: doLocalConnect, title: newSessionLabel() + ' ' + localTerminalLabel() },
    h('span', { className: 'nsh-dot', style: { background: TK.ok } }),
    h('span', { className: 'nsh-srow-main' }, localTerminalLabel()),
    h('span', { className: 'nsh-meta' }, newSessionLabel()))
  var aiBusy = aiBusyServers(screens).ids
  var remote = st.servers.map(function (s) {
    var connecting = !!(st.connectingServers && st.connectingServers[s.id])
    var gate = gateStateOf(st.gates, s.id)
    var gateBusy = !!(st.gateBusy && st.gateBusy[s.id]) || !st.sessionId
    var rowTitle = connecting ? text('connecting') : s.user + '@' + s.host + ':' + s.port + ' · ' + text('clickToConnect')
    var gateTitle = gate === 'unset' ? text('gateUnsetTitle') : (gate === 'allow' ? text('gateEnableTitle') : text('gateDisableTitle'))
    return h('div', {
      key: s.id,
      className: 'nsh-srow' + (connecting ? ' nsh-srow-connecting' : '') + (aiBusy[s.id] ? ' nsh-srow-ai' : ''),
      onClick: connecting ? undefined : function () { doConnect(s) },
      title: rowTitle,
      'aria-busy': connecting ? 'true' : undefined
    },
      h('span', { className: 'nsh-dot', style: { background: connecting ? TK.warn : TK.t3 } }),
      h('span', { className: 'nsh-srow-main' }, s.name),
      connecting ? connectionLoading() : h('span', { className: 'nsh-meta' }, text('connection')),
      h('span', { className: 'nsh-gates', title: gateTitle },
        h('button', {
          type: 'button',
          className: 'nsh-gate-btn' + (gate === 'allow' ? ' nsh-gate-allow' : ''),
          title: text('gateEnableTitle'),
          'aria-pressed': gate === 'allow',
          disabled: gateBusy,
          onClick: function (e) {
            e.stopPropagation()
            var current = gateStateOf(store.st.gates, s.id)
            void setServerGate(s.id, current === 'allow' ? 'unset' : 'allow')
          }
        }, text('enable')),
        h('button', {
          type: 'button',
          className: 'nsh-gate-btn' + (gate === 'deny' ? ' nsh-gate-deny' : ''),
          title: text('gateDisableTitle'),
          'aria-pressed': gate === 'deny',
          disabled: gateBusy,
          onClick: function (e) {
            e.stopPropagation()
            var current = gateStateOf(store.st.gates, s.id)
            void setServerGate(s.id, current === 'deny' ? 'unset' : 'deny')
          }
        }, text('disable'))))
  })
  return [local].concat(remote)
}

function NetshellView(props) {
  var st = useStore()
  var sessionId = props && props.sessionId !== undefined && props.sessionId !== null
    ? String(props.sessionId) : null
  React.useEffect(function () {
    gatesSig = '[]'
    store.set({ sessionId: sessionId, gates: {}, gateBusy: {} })
    void discoverSessions()
  }, [sessionId])
  React.useEffect(function () {
    netshellViewMounts++
    return function () { netshellViewMounts = Math.max(0, netshellViewMounts - 1) }
  }, [])
  React.useEffect(function () {
    // 打开终端视图时刷新当前会话与服务器列表。
    var id = store.st.activeId
    if (id) void pollOne(id)
    void refreshServers()
  }, [])
  var ids = []
  for (var oi = 0; oi < sessOrder.length; oi++) {
    if (screens.has(sessOrder[oi])) ids.push(sessOrder[oi])
  }
  var activeId = st.activeId
  if (activeId && ids.indexOf(activeId) < 0) activeId = ids.length ? ids[ids.length - 1] : null
  var sc = activeId ? screens.get(activeId) : null
  var side = h('aside', { className: 'nsh-side' },
    h('div', { className: 'nsh-side-scroll' },
      sideSection(text('sessions'), sideSessionRows(), text('noSessions')),
      sideSection(text('servers'), sideServerRows(st), text('noProfiles'))),
    h('div', { className: 'nsh-side-foot' }, text('archivePath') + termLabel()))
  var main
  if (!sc) {
    main = h('div', { className: 'nsh-empty' },
      st.connectError ? h('div', { style: { color: TK.err } }, text('connectFailed') + ' ' + st.connectError) : null,
      h('div', { className: 'nsh-muted' }, st.servers.length ? text('selectServer') : (copyLang() === 'zh' ? text('noProfile') + termLabel() + '」中新增' : text('noProfile') + termLabel() + (copyLang() === 'ja' ? '。' : '.'))),
      h(ServerQuickList, null))
  } else {
    main = h('div', { className: 'nsh-session' },
      h(HistoryBar, { sc: sc }),
      sc.hint && sc.status !== 'closed' ? h('div', { className: 'nsh-hintline' }, sc.hint) : null,
      h(PendingBanner, { sc: sc, id: activeId }),
      h(TermView, { sc: sc, id: activeId, key: activeId }),
      sc.status === 'closed' ? h('div', { className: 'nsh-closedline' }, h('span', null, text('closed') + ': ' + (sc.closedReason || text('closed'))), h('button', { className: 'nsh-btn nsh-btn-sm', onClick: function () { removeSession(activeId) } }, text('closeRemove'))) : null)
  }
  return h('div', { className: 'nsh-root', 'data-conversation-composer-overlay': '' },
    h('div', { className: 'nsh-split' }, side, h('section', { className: 'nsh-main' }, main)))
}

function Field(props) {
  return h('label', { className: 'nsh-field' + (props.grow ? ' nsh-field-grow' : '') },
    h('span', { className: 'nsh-lb' }, props.label),
    props.children)
}

function ruleActionColor(action) {
  if (action === 'allow') return { background: TK.ok }
  if (action === 'deny') return { background: TK.err }
  return { background: TK.warn }
}

// 规则匹配语义(host 半区 globToRe/matchRule/evaluateFor 的 UI 呈现):
// 完整命令行通配匹配(* / ?,大小写不敏感,自动剥 sudo/nohup 等前缀),
// 从上到下先命中先生效;服务器规则整体优先于内置规则库。
var RULE_EXAMPLES = [
  { pattern: 'rm -rf /var/log/*', action: 'allow', tipKey: 'exampleAllowTip' },
  { pattern: 'git push --force*', action: 'deny', tipKey: 'exampleDenyTip' },
  { pattern: 'systemctl *', action: 'ask', tipKey: 'exampleAskSystemTip' },
  { pattern: 'docker rm *', action: 'ask', tipKey: 'exampleAskDockerTip' }
]

function ServerEditor(props) {
  var draftState = React.useState(props.draft)
  var draft = draftState[0]
  var setDraft = draftState[1]
  var pwState = React.useState('')
  var password = pwState[0]
  var setPassword = pwState[1]
  var clearPwState = React.useState(false)
  var clearPw = clearPwState[0]
  var setClearPw = clearPwState[1]
  var errState = React.useState(null)
  var err = errState[0]
  var setErr = errState[1]
  var upd = function (patch) {
    var next = {}
    for (var k in draft) next[k] = draft[k]
    for (var p in patch) next[p] = patch[p]
    setDraft(next)
  }
  var save = function () {
    if (!draft.name || !draft.host || !draft.user) { setErr(text('requiredFields')); return }
    var port = parseInt(String(draft.port || '22'), 10)
    if (!(port >= 1 && port <= 65535)) { setErr(text('invalidPort')); return }
    var rl = draft.rules || []
    for (var ri = 0; ri < rl.length; ri++) {
      if (!rl[ri] || !String(rl[ri].pattern || '').replace(/^\s+|\s+$/g, '')) { setErr(text('emptyRule').replace('{n}', String(ri + 1))); return }
    }
    var payload = { server: draft }
    if (password) payload.password = password
    if (clearPw) payload.clearPassword = true
    host.call('netshell.profiles.save', payload)
      .then(function () { return refreshServers() })
      .then(function () { props.onDone() })
      .catch(function (e) { setErr(String((e && e.message) || e)) })
  }
  var ruleRows = (draft.rules || []).map(function (r, i) {
    return h('div', { key: i, className: 'nsh-rrow' },
      h('span', { className: 'nsh-ridx' }, String(i + 1)),
      h('input', {
        className: 'nsh-in',
        style: { flex: '1 1 0', minWidth: 0, fontFamily: 'ui-monospace,Menlo,Consolas,monospace' },
        value: r.pattern,
        placeholder: text('rulePatternPlaceholder'),
        onChange: function (e) {
          var rules = draft.rules.slice()
          rules[i] = { pattern: e.target.value, action: r.action }
          upd({ rules: rules })
        }
      }),
      h('select', {
        className: 'nsh-in',
        style: { flex: 'none', width: 160 },
        value: r.action || 'ask',
        title: text('ruleActionTitle'),
        onChange: function (e) {
          var rules = draft.rules.slice()
          rules[i] = { pattern: r.pattern, action: e.target.value }
          upd({ rules: rules })
        }
      },
        h('option', { value: 'deny' }, text('denyAction')),
        h('option', { value: 'ask' }, text('askAction')),
        h('option', { value: 'allow' }, text('allowAction'))),
      h('button', {
        className: 'nsh-rx', title: text('delete'),
        onClick: function () { var rules = draft.rules.slice(); rules.splice(i, 1); upd({ rules: rules }) }
      }, '✕'))
  })
  var rulesSection = h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
    h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' } },
      h('span', { className: 'nsh-lb' }, text('serverRules')),
      h('span', { className: 'nsh-cap' }, text('ruleHint'))),
    h('p', { className: 'nsh-cap', style: { margin: 0 } },
      text('ruleHelp1'),
      ' ',
      text('ruleHelp2')),
    (draft.rules || []).length
      ? h('div', { className: 'nsh-rules' }, ruleRows)
      : h('div', { className: 'nsh-rempty' }, text('noCustomRules')),
    h('div', { className: 'nsh-chips' },
      h('span', { className: 'nsh-cap', style: { flex: 'none' } }, text('ruleExamples')),
      RULE_EXAMPLES.map(function (ex, i) {
        return h('button', {
          key: i,
          className: 'nsh-chip',
          title: text(ex.tipKey),
          onClick: function () {
            var rules = (draft.rules || []).slice()
            rules.push({ pattern: ex.pattern, action: ex.action })
            upd({ rules: rules })
          }
        },
          h('span', { className: 'nsh-chip-pat' }, ex.pattern),
          h('span', { className: 'nsh-chip-act', style: ruleActionColor(ex.action) }, ex.action))
      })),
    h('button', {
      className: 'nsh-btn nsh-btn-sm', style: { alignSelf: 'flex-start' },
      onClick: function () { var rules = (draft.rules || []).slice(); rules.push({ pattern: '', action: 'ask' }); upd({ rules: rules }) }
    }, text('addRule')))
  return h('div', { className: 'nsh-editor' },
    h('div', { className: 'nsh-title2', style: { fontSize: 14 } }, draft.id ? text('editServer') + ' ' + draft.name : text('newServer')),
    h('div', { className: 'nsh-grid' },
      h(Field, { label: text('name') },
        h('input', { className: 'nsh-in', value: draft.name || '', onChange: function (e) { upd({ name: e.target.value }) }, placeholder: text('newNamePlaceholder') })),
      h(Field, { label: text('host'), grow: true },
        h('input', { className: 'nsh-in', value: draft.host || '', onChange: function (e) { upd({ host: e.target.value }) }, placeholder: text('hostPlaceholder') })),
      h(Field, { label: text('port') },
        h('input', { className: 'nsh-in', value: String(draft.port || 22), onChange: function (e) { upd({ port: e.target.value }) } })),
      h(Field, { label: text('user') },
        h('input', { className: 'nsh-in', value: draft.user || '', onChange: function (e) { upd({ user: e.target.value }) } }))),
    h('div', { className: 'nsh-grid' },
      h(Field, { label: text('auth') },
        h('select', { className: 'nsh-in', value: draft.auth || 'password', onChange: function (e) { upd({ auth: e.target.value }) } },
          h('option', { value: 'password' }, text('password')),
          h('option', { value: 'key' }, text('key')),
          h('option', { value: 'agent' }, text('agent')))),
      draft.auth === 'key'
        ? h(Field, { label: text('keyPath'), grow: true },
          h('input', { className: 'nsh-in', value: draft.keyPath || '', onChange: function (e) { upd({ keyPath: e.target.value }) }, placeholder: '~/.ssh/id_ed25519' }))
        : null,
      h(Field, { label: text('level') },
        h('select', { className: 'nsh-in', value: draft.level || 'guarded', onChange: function (e) { upd({ level: e.target.value }) } },
          h('option', { value: 'open' }, text('open')),
          h('option', { value: 'guarded' }, text('guarded')),
          h('option', { value: 'locked' }, text('locked'))))),
    draft.auth === 'password'
      ? h('div', { className: 'nsh-grid', style: { alignItems: 'flex-end' } },
        h(Field, { label: text('password'), grow: true },
          h('input', { className: 'nsh-in', type: 'password', value: password, onChange: function (e) { setPassword(e.target.value) }, placeholder: draft.hasPassword ? text('passwordKeep') : text('passwordHint') })),
        draft.hasPassword
          ? h('label', { style: { display: 'flex', alignItems: 'center', gap: 5, paddingBottom: 6, fontSize: 12, color: TK.ls } },
            h('input', { type: 'checkbox', checked: clearPw, onChange: function (e) { setClearPw(e.target.checked) } }),
            text('clearPassword'))
          : null)
      : null,
    rulesSection,
    err ? h('p', { className: 'nsh-err' }, err) : null,
    h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } },
      h('button', { className: 'nsh-btn nsh-btn-pri', onClick: save }, text('save')),
      h('button', { className: 'nsh-btn', onClick: props.onDone }, text('cancel'))))
}

function SettingsPage(props) {
  var st = useStore()
  React.useEffect(function () { refreshServers() }, [])
  if (st.editing) {
    return h('div', { className: 'nsh-section' },
      h(ServerEditor, { draft: st.editing, onDone: function () { store.set({ editing: null }) } }))
  }
  var rows = st.servers.map(function (s) {
    return h('div', { key: s.id, className: 'nsh-row' },
      h('span', { className: 'nsh-dot', style: { background: s.hasPassword ? TK.ok : TK.t3 }, title: s.hasPassword ? text('passwordConfigured') : text('passwordNotConfigured') }),
      h('div', { className: 'nsh-identity', style: { minWidth: 0 } },
        h('span', { className: 'nsh-name', style: { maxWidth: 140 } }, s.name),
        h('span', { className: 'nsh-pill' }, text(s.level || 'guarded'))),
      h('span', { className: 'nsh-meta', style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' } }, s.user + '@' + s.host + ':' + s.port),
      h('span', { className: 'nsh-actions' },
        h('button', { className: 'nsh-btn nsh-btn-pri nsh-btn-sm', onClick: function () { doConnect(s) } }, text('connection')),
        h('button', { className: 'nsh-btn nsh-btn-sm', onClick: function () { store.set({ editing: s }) } }, text('edit')),
        h('button', {
          className: 'nsh-btn nsh-btn-danger nsh-btn-sm',
          onClick: function () {
            host.call('netshell.profiles.delete', { id: s.id })
              .then(function () { return refreshServers() })
              .catch(function () {})
          }
        }, text('delete'))))
  })
  return h('div', { className: 'nsh-section' },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 12 } },
      h('h2', { className: 'nsh-title2' }, text('servers')),
      h('span', { style: { flex: 1 } }),
      h('button', { className: 'nsh-btn nsh-btn-pri', onClick: function () { store.set({ editing: { name: '', host: '', port: 22, user: 'root', auth: 'password', level: 'guarded', rules: [] } }) } }, '+ ' + text('newSession'))),
    rows.length === 0
      ? h('div', { style: { border: '1px dashed ' + TK.b3, borderRadius: 12, padding: 20, textAlign: 'center', color: TK.t3, fontSize: 13, lineHeight: '20px' } }, text('noServers'))
      : h('div', { className: 'nsh-rows' }, rows),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
      h('h2', { className: 'nsh-title2', style: { fontSize: 14, marginBottom: 2 } }, text('levels')),
      h('p', { className: 'nsh-cap' }, text('openHelp')),
      h('p', { className: 'nsh-cap' }, text('guardedHelp')),
      h('p', { className: 'nsh-cap' }, text('lockedHelp'))))
}

return {
  inject: ['timer', 'locale'],
  apply: function (ctx) {
    var slots = ctx.get('slots')
    if (slots === undefined) return
    var timer = ctx.timer
    localeService = ctx.locale || ctx.get('locale')
    if (localeService) {
      ctx.effect(function () {
        return localeService.subscribe(function () { store.set({ tick: store.st.tick + 1 }) })
      })
    }
    ctx.effect(function () { return styles.insert(CSS) })
    // 自适应轮询(取代旧的固定 80ms 全局 interval):
    //   · 有会话 → 80ms 拉当前会话快照 + ~1s 刷新会话列表;
    //   · 无会话且终端视图打开 → 约 1s 探测列表;关闭时恢复 5s;
    //   · 页面不可见 → 一次 RPC 都不发。
    ctx.effect(function () {
      var pollAcc = 0
      var discoverAcc = 0
      var idleViewOpen = false
      var onVisibility = function () {
        if (isHidden()) return
        // 页面重新可见:下一 tick 立刻补一轮(会话快照 + 列表)。
        pollAcc = POLL_ACTIVE_MS
        discoverAcc = DISCOVER_IDLE_MS
      }
      var visBound = typeof document !== 'undefined' && document.addEventListener
        ? (document.addEventListener('visibilitychange', onVisibility), true)
        : false
      var stop = timer.interval(function () {
        if (isHidden()) return
        var id = store.st.activeId
        if (screens.size > 0) {
          pollAcc += TICK_MS
          discoverAcc += TICK_MS
          if (id && pollAcc >= POLL_ACTIVE_MS) { pollAcc = 0; void pollOne(id) }
          if (discoverAcc >= DISCOVER_ACTIVE_MS) { discoverAcc = 0; void discoverSessions() }
          return
        }
        // 空闲时视图打开用约 1s 探测;视图关闭仍保持 5s 低频。
        pollAcc = 0
        var viewOpen = netshellViewMounts > 0
        if (viewOpen !== idleViewOpen) {
          idleViewOpen = viewOpen
          discoverAcc = 0
        }
        discoverAcc += TICK_MS
        var idleDiscoverMs = netshellViewMounts > 0 ? DISCOVER_VIEW_IDLE_MS : DISCOVER_IDLE_MS
        if (discoverAcc >= idleDiscoverMs) { discoverAcc = 0; void discoverSessions() }
      }, TICK_MS)
      return function () {
        if (typeof stop === 'function') stop()
        if (visBound) { try { document.removeEventListener('visibilitychange', onVisibility) } catch (e) {} }
      }
    })
    void refreshServers()
    void discoverSessions()
    slots.inject('conversation.view', function () {
      return slots.register(
        { name: 'conversation.view', id: 'netshell', order: 20, label: tabLabelEl },
        function (props) { return NetshellView(props) })
    })
    slots.inject('conversation.session.header.actions', function () {
      return slots.register(
        { name: 'conversation.session.header.actions', id: 'netshell-session-count', order: 100 },
        function () { return SessionCount() })
    })
    slots.inject('settings.section', function () {
      return slots.register(
        { name: 'settings.section', id: 'netshell', order: 50, label: settingsNavLabel },
        function (props) { return SettingsPage(props) })
    })
  }
}
    })(React, __host, __styles)

    return {
      name: 'netshell',
      inject: ['slots', 'locale'],
      apply: function (ctx) {
        // 动态源码读取 ctx.timer(客户端没有该服务)——在原型链上增广,保留 ctx.get 原语义
        var scoped = Object.create(ctx)
        Object.defineProperty(scoped, 'timer', { value: __timer })
        return __plugin.apply(scoped)
      },
    }
  },
})
