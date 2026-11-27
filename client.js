window.__ModuleLoader__.load({
  id: '@local/magpie-balance',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useRef } = React
    const NS = 'magpieBalance'
    const FOOT_ID = 'magpie-balance'
    const POLL_MS = 10_000

    const STRINGS = {
      zh: {
        title: 'Magpie 余额', panel: 'Magpie 余额',
        description: '侧栏底部显示实际路由模型与对应账号积分：自动刷新、手动刷新、按来源分组的详情弹窗',
        magpie: 'Magpie', used: '已用', detailTitle: 'Magpie 路由与积分',
        viewDetail: '查看 Magpie 路由与积分详情', refreshBalance: '刷新 Magpie 数据',
        refreshShort: '刷新', refreshing: '刷新中…', refreshNow: '立即刷新',
        close: '关闭', updated: '更新于', autoRefresh: '每 10 秒刷新路由',
        actualRoute: '实际路由', noRoute: '暂无路由（等一次 magpie 请求后出现）',
        noCredits: '暂无积分', source: '来源', accountCount: '个账号',
        todayUsage: '今日用量', calls: '调用次数', errors: '错误', credits: '消耗积分',
        cost: '成本', inputTok: '输入 token', outputTok: '输出 token', statusline: '状态行',
        footnote: '路由与积分实时读取自 Magpie 网关 · 不含密钥',
        notFresh: '数据可能不是最新的，已显示上次成功获取的结果',
        loading: '获取中…', stale: '非最新数据', noGroups: '暂无可展示的积分数据',
        hours: '小时', days: '天', toReset: '后重置', runsOut: '后耗尽',
        resetNow: '即将重置', usedUp: '已耗尽',
        wCredits: '积分', wExtra: '额外积分', wTotal: '总积分',
        wDaily: '每日额度', wAddon: '附加积分', wTokens: ' Tokens',
        settingsNav: 'Magpie 余额', settingsTitle: 'Magpie 余额设置',
        settingsDesc: '设置网关地址和 API Key。留空保存即恢复默认：地址走环境变量/内置默认值，Key 走 DSH 凭据引用 MAGPIE_API_KEY。',
        gatewayLabel: '网关地址', gatewayPlaceholder: '例：http://127.0.0.1:3425',
        keyLabel: 'API Key', keyPlaceholder: '留空表示不修改；填新值保存到 DSH 凭据',
        keyStatus: 'API Key 状态', keySet: '已配置', keyNotSet: '未配置', keySource: '来源',
        sourceStored: '已存储', sourceEnv: '环境变量',
        save: '保存设置', saved: '已保存', saving: '保存中…', clear: '清除网关覆盖',
        saveFail: '保存失败', clearKey: '清除 Key', note: '注意：API Key 只保存在本机 DSH 凭据中，不写入插件配置，也不会上传到任何仓库。',
      },
      en: {
        title: 'Magpie balance', panel: 'Magpie balance',
        description: 'Sidebar-foot widget showing the actual routed model and its account credits, with refresh and a source-grouped detail modal',
        magpie: 'Magpie', used: 'used', detailTitle: 'Magpie route & credits',
        viewDetail: 'View Magpie route and credits', refreshBalance: 'Refresh Magpie data',
        refreshShort: 'Refresh', refreshing: 'Refreshing…', refreshNow: 'Refresh now',
        close: 'Close', updated: 'Updated', autoRefresh: 'route refreshes every 10 seconds',
        actualRoute: 'Actual route', noRoute: 'No route yet (appears after a magpie request)',
        noCredits: 'No credits', source: 'Source', accountCount: 'accounts',
        todayUsage: "Today's usage", calls: 'Calls', errors: 'Errors', credits: 'Credits used',
        cost: 'Cost', inputTok: 'Input tokens', outputTok: 'Output tokens', statusline: 'Status line',
        footnote: 'Route and credits read live from the Magpie gateway · no key included',
        notFresh: 'Data may be stale; showing the last successful snapshot',
        loading: 'Loading…', stale: 'Stale data', noGroups: 'No credit data to show',
        hours: 'h', days: 'd', toReset: ' to reset', runsOut: ' to run out',
        resetNow: 'resets soon', usedUp: 'used up',
        wCredits: 'Credits', wExtra: 'Extra credits', wTotal: 'Total credits',
        wDaily: 'Daily pool', wAddon: 'Add-on credits', wTokens: ' tokens',
        settingsNav: 'Magpie balance', settingsTitle: 'Magpie balance settings',
        settingsDesc: 'Set the gateway URL and API key. Save empty to restore defaults: URL from env/built-in default, key from the DSH credential ref MAGPIE_API_KEY.',
        gatewayLabel: 'Gateway URL', gatewayPlaceholder: 'e.g. http://127.0.0.1:3425',
        keyLabel: 'API key', keyPlaceholder: 'Leave blank to keep; enter a new key to store in DSH credentials',
        keyStatus: 'API key status', keySet: 'Configured', keyNotSet: 'Not configured', keySource: 'Source',
        sourceStored: 'stored', sourceEnv: 'environment',
        save: 'Save settings', saved: 'Saved', saving: 'Saving…', clear: 'Clear gateway override',
        saveFail: 'Save failed', clearKey: 'Clear key', note: 'Note: the API key is stored only in local DSH credentials, never in plugin config or any repository.',
      },
    }
    let t = (key) => STRINGS.zh[key] || STRINGS.en[key] || key
    let lastFocus = null
    let uiSessionId = null // current conversation session, from the session-scoped dock slot

    function pluginURL(relative) {
      const base = document.baseURI.endsWith('/') ? document.baseURI : `${document.baseURI}/`
      return new URL(relative, base).href
    }
    async function api(fresh) {
      const query = []
      if (uiSessionId) query.push(`session=${encodeURIComponent(uiSessionId)}`)
      if (fresh) query.push('fresh=1')
      const suffix = query.length ? `?${query.join('&')}` : ''
      const response = await fetch(pluginURL(`magpie-balance/snapshot${suffix}`), {
        credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' },
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || `HTTP ${response.status}`)
      return data
    }

    function createStore(initial) {
      let value = initial
      const subs = new Set()
      return {
        get: () => value,
        set: (next) => { value = next; for (const fn of subs) fn() },
        subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn) },
      }
    }
    const store = createStore({ data: null, error: '', loading: true, refreshing: false, modalOpen: false })
    function useStore() {
      const [v, setV] = useState(store.get())
      useEffect(() => store.subscribe(() => setV(store.get())), [])
      return v
    }
    function patch(part) { store.set({ ...store.get(), ...part }) }

    let loadGeneration = 0
    async function load(fresh) {
      const gen = ++loadGeneration
      patch({ refreshing: !!fresh, error: '' })
      try {
        const data = await api(fresh)
        if (gen !== loadGeneration) return
        patch({ data, error: data.error || '', loading: false, refreshing: false })
      } catch (e) {
        if (gen !== loadGeneration) return
        patch({ error: e?.message || String(e), loading: false, refreshing: false })
      }
    }
    function openModal() { lastFocus = typeof document !== 'undefined' ? document.activeElement : null; patch({ modalOpen: true }) }
    function closeModal() {
      patch({ modalOpen: false })
      try { lastFocus?.focus?.() } catch {}
      lastFocus = null
    }

    const styles = h('style', {}, `
      .mbb-footcard{width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);padding:7px 8px;color:var(--dsw-alias-label-primary)}
      .mbb-head{display:flex;align-items:center;gap:6px;min-width:0;cursor:pointer}
      .mbb-avatar{flex:none;width:19px;height:19px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}
      .mbb-user{flex:1;min-width:0;font-size:11.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .mbb-plan{flex:none;font-size:10px;line-height:16px;padding:0 6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);white-space:nowrap}
      .mbb-refresh{flex:none;width:19px;height:19px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;border-radius:5px;color:var(--dsw-alias-label-tertiary);cursor:pointer;padding:0;margin-left:auto}
      .mbb-refresh:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .mbb-refresh:disabled{cursor:default;opacity:.6}
      .mbb-refresh.spin svg{animation:mbb-spin .8s linear infinite}
      @keyframes mbb-spin{to{transform:rotate(360deg)}}
      .mbb-route{display:flex;align-items:center;gap:5px;margin:2px 0 6px;font-size:11px;color:var(--dsw-alias-label-secondary);min-width:0}
      .mbb-route .mbb-tag{flex:none;font-size:10px;color:var(--dsw-alias-label-tertiary)}
      .mbb-route .mbb-model{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-weight:500}
      .mbb-qrow{display:flex;align-items:center;gap:6px;margin-top:5px;font-size:10.5px;min-width:0}
      .mbb-qlabel{flex:none;width:46px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .mbb-qbar{position:relative;flex:1;min-width:18px;height:5px;border-radius:2px;background:var(--dsw-alias-bg-layer-3);overflow:hidden}
      .mbb-qbar>i{position:absolute;inset:0 auto 0 0;display:block;border-radius:2px;background:var(--dsw-alias-label-primary)}
      .mbb-qbar.warn>i{background:var(--dsw-alias-state-warn-primary)}
      .mbb-qbar.low>i{background:var(--dsw-alias-state-error-primary)}
      .mbb-qmeta{flex:1.4;min-width:0;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .mbb-none{font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:4px}
      .mbb-compact{display:flex;flex-direction:column;align-items:center;gap:2px;width:100%;padding:4px 0}
      .mbb-ring{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:9px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);background:conic-gradient(var(--dsw-alias-state-business-primary) calc(var(--mbb-pct) * 1%),var(--dsw-alias-bg-layer-3) 0);position:relative;border:0;cursor:pointer;padding:0}
      .mbb-ring>i{position:absolute;inset:3px;border-radius:50%;background:var(--dsw-alias-bg-base)}
      .mbb-ring>span{position:relative;z-index:1}
       .mbb-backdrop{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.45))}
       .mbb-dialog{position:relative;display:flex;flex-direction:column;width:min(640px,100%);max-height:min(82vh,780px);overflow:hidden;box-sizing:border-box;border-radius:14px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#222);box-shadow:var(--dsw-shadow-lv3,0 12px 40px rgba(0,0,0,.3));font-size:13px;line-height:1.5}
       .mbb-dhead{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 18px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1,#fff)}
      .mbb-dtitle{font-size:15px;font-weight:650}
       .mbb-dtitle-wrap{min-width:0;flex:1}
      .mbb-dsub{font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:2px}
      .mbb-close{flex:none;width:28px;height:28px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:18px;line-height:1}
      .mbb-close:hover{background:var(--dsw-alias-interactive-bg-hover)}
       .mbb-body{flex:1 1 auto;min-height:0;overflow:auto;padding:16px 18px}
      .mbb-h{font-size:11px;font-weight:650;letter-spacing:.4px;text-transform:uppercase;color:var(--dsw-alias-label-tertiary);margin:14px 0 8px}
      .mbb-h:first-child{margin-top:0}
      .mbb-src{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:10px 12px;margin-bottom:10px}
      .mbb-srchead{display:flex;align-items:center;gap:8px;padding-bottom:6px;border-bottom:1px solid var(--dsw-alias-border-l1)}
      .mbb-srcname{font-weight:650;font-size:13px}
      .mbb-srccount{font-size:10px;color:var(--dsw-alias-label-tertiary);border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:0 7px;line-height:16px}
      .mbb-acct{margin-top:8px}
      .mbb-aname{font-size:12px;color:var(--dsw-alias-label-secondary)}
      .mbb-aname b{color:var(--dsw-alias-label-primary);font-weight:600}
      .mbb-err{color:var(--dsw-alias-state-error-primary);font-size:12px;margin-top:6px}
      .mbb-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
      .mbb-stat{border-radius:10px;background:var(--dsw-alias-bg-layer-2);padding:10px 12px}
      .mbb-stat>b{display:block;font-size:17px;font-variant-numeric:tabular-nums}
      .mbb-stat>span{font-size:11px;color:var(--dsw-alias-label-tertiary)}
      .mbb-status{font-size:11px;color:var(--dsw-alias-label-secondary);word-break:break-word;background:var(--dsw-alias-bg-layer-2);padding:8px 10px;border-radius:8px}
       .mbb-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 18px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1,#fff)}
      .mbb-footnote{font-size:11px;color:var(--dsw-alias-label-tertiary)}
      .mbb-btn{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);border-radius:8px;padding:5px 12px;font-size:12px;cursor:pointer;font-family:inherit}
      .mbb-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .mbb-btn:disabled{cursor:default;opacity:.6}
       .mbb-set{max-width:560px}
       .mbb-setrow{margin-bottom:14px}
       .mbb-setlabel{display:block;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);margin-bottom:5px}
       .mbb-setinput{width:100%;box-sizing:border-box;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit}
       .mbb-sethint{font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:4px;line-height:1.5}
       .mbb-setstatus{font-size:12px;color:var(--dsw-alias-label-secondary);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:8px 10px;background:var(--dsw-alias-bg-layer-2)}
       .mbb-setok{color:var(--dsw-alias-state-success-primary)}
    `)

    function RefreshIcon() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { display: 'block' } },
        h('path', { d: 'M21 12a9 9 0 1 1-2.64-6.36' }), h('polyline', { points: '21 3 21 9 15 9' }))
    }
    function CheckIcon() {
      return h('svg', { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { display: 'block' } },
        h('polyline', { points: '20 6 9 17 4 12' }))
    }
    function usedOf(w) {
      return typeof w?.remaining === 'number' ? Math.max(0, Math.min(100, Math.round((100 - w.remaining) * 10) / 10)) : null
    }
    function untilText(s, kind) {
      if (!s) return ''
      const ms = new Date(s).getTime() - Date.now()
      if (!Number.isFinite(ms)) return ''
      if (ms <= 0) return kind === 'out' ? t('usedUp') : t('resetNow')
      const hours = ms / 3_600_000
      if (hours < 24) return `${Math.max(1, Math.ceil(hours))}${t('hours')}${kind === 'out' ? t('runsOut') : t('toReset')}`
      return `${Math.ceil(hours / 24)}${t('days')}${kind === 'out' ? t('runsOut') : t('toReset')}`
    }
    function barProps(pct) {
      return { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct == null ? 0 : pct, 'aria-label': t('used') }
    }
    function windowLabel(name) {
      const map = { Credits: 'wCredits', 'Extra credits': 'wExtra', 'Total credits': 'wTotal', 'Daily pool': 'wDaily', 'Add-on credits': 'wAddon' }
      let out = map[name] ? t(map[name]) : name
      if (/tokens/i.test(name || '') && out && !/token/i.test(out)) out += t('wTokens')
      return out
    }
    function fmtNum(n) { return typeof n === 'number' ? n.toLocaleString() : '—' }
    function fmtTokens(n) {
      if (typeof n !== 'number') return '—'
      if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`
      if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
      if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`
      return String(n)
    }
    function fmtTime(ts) {
      if (!ts) return '—'
      try { return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }) } catch { return '—' }
    }

    function QuotaRow({ w }) {
      const used = usedOf(w)
      const tail = [w.display || '', used != null ? `${t('used')} ${used}%` : '', untilText(w.runsOutAt || w.resetsAt, w.runsOutAt ? 'out' : 'reset')].filter(Boolean).join(' · ')
      const cls = used == null ? '' : used >= 90 ? 'low' : used >= 60 ? 'warn' : ''
      return h('div', { className: 'mbb-qrow', title: `${w.name}: ${tail}` },
        h('span', { className: 'mbb-qlabel' }, windowLabel(w.name)),
        h('span', Object.assign({ className: `mbb-qbar ${cls}` }, barProps(used)), h('i', { style: { width: `${used == null ? 0 : used}%` } })),
        h('span', { className: 'mbb-qmeta' }, tail))
    }

    function RouteLine({ route }) {
      const model = route && !route.empty ? (route.model || route.served || '') : ''
      return h('div', { className: 'mbb-route', title: route && !route.empty ? `${t('source')}: ${route.sourceName}` : t('noRoute') },
        h('span', { className: 'mbb-tag' }, t('actualRoute')),
        h('span', { className: 'mbb-model' }, model || t('noRoute')))
    }

    function FootWidget({ wide }) {
      const s = useStore()
      const d = s.data || {}
      const route = d.route || { empty: true }
      const acct = !route.empty ? route.account : null
      const windows = acct && !acct.error && Array.isArray(acct.windows) ? acct.windows.slice(0, 3) : []
      const pct = acct && windows.length ? Math.max(0, Math.min(100, Math.round(100 - (windows[0].remaining ?? 100)))) : null
      useEffect(() => { void load(false) }, [])

      if (wide === false) {
        return h('div', { className: 'mbb-compact', title: `${t('actualRoute')}: ${route.model || t('noRoute')}` },
          h('button', { type: 'button', className: 'mbb-ring', style: { '--mbb-pct': pct == null ? 0 : pct }, onClick: openModal, 'aria-label': t('viewDetail') },
            h('i', {}), h('span', {}, pct == null ? '·' : String(pct))),
          h('button', { type: 'button', className: `mbb-refresh${s.refreshing ? ' spin' : ''}`, onClick: () => { void load(true) }, disabled: s.refreshing, 'aria-label': t('refreshBalance'), title: t('refreshShort') }, h(RefreshIcon)),
          styles)
      }

      return h('div', { className: 'mbb-footcard', title: `${t('title')} · ${t('viewDetail')}${d.stale ? ` · ${t('stale')}` : ''}` },
        h('div', { className: 'mbb-head', onClick: openModal },
          h('span', { className: 'mbb-avatar', 'aria-hidden': true }, h(CheckIcon)),
          h('span', { className: 'mbb-user', title: route.sourceName || t('magpie') }, route.sourceName || t('magpie')),
          h('span', { className: 'mbb-plan' }, (acct && acct.plan) || ''),
          h('button', { type: 'button', className: `mbb-refresh${s.refreshing ? ' spin' : ''}`, onClick: (e) => { e.stopPropagation(); void load(true) }, disabled: s.refreshing, 'aria-label': t('refreshBalance'), title: t('refreshShort') }, h(RefreshIcon))),
        h(RouteLine, { route }),
        windows.map((w, i) => h(QuotaRow, { w, key: `q${i}` })),
        acct && !windows.length && h('div', { className: 'mbb-none' }, t('noCredits')),
        !acct && !route.empty && h('div', { className: 'mbb-none' }, t('noCredits')),
        s.loading && h('div', { className: 'mbb-none' }, t('loading')),
        styles)
    }

    function DetailModal() {
      const s = useStore()
      const closeRef = useRef(null)
      const dialogRef = useRef(null)
      useEffect(() => {
        if (!s.modalOpen) return
        const onKey = (e) => {
          if (e.key === 'Escape') { closeModal(); return }
          if (e.key !== 'Tab' || !dialogRef.current) return
          const nodes = dialogRef.current.querySelectorAll('button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])')
          if (!nodes.length) return
          const first = nodes[0], last = nodes[nodes.length - 1]
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [s.modalOpen])
      useEffect(() => { if (s.modalOpen && closeRef.current) closeRef.current.focus?.() }, [s.modalOpen])
      if (!s.modalOpen) return null

      const d = s.data || {}
      const route = d.route || { empty: true }
      const groups = Array.isArray(d.groups) ? d.groups : []
      const usage = d.usage || null

      // Build each section as an array first, then combine — keeps the tree explicit.
      const body = []

      if (s.error || d.stale) {
        body.push(h('div', { className: 'mbb-err', role: 'alert', key: 'err' },
          `⚠ ${s.error || d.error || t('notFresh')}`))
      }

      body.push(h('div', { className: 'mbb-h', key: 'rh' }, t('actualRoute')))
      body.push(h(RouteLine, { route, key: 'route' }))

      body.push(h('div', { className: 'mbb-h', key: 'sh' }, t('source')))
      if (groups.length) {
        for (const [gi, g] of groups.entries()) {
          const accts = []
          for (const [ai, a] of g.accounts.entries()) {
            const rows = (a.windows || []).map((w, wi) => h(QuotaRow, { w, key: `w${wi}` }))
            accts.push(h('div', { className: 'mbb-acct', key: `a${ai}` },
              h('div', { className: 'mbb-aname' },
                h('b', {}, a.user || a.name || g.name),
                a.plan ? ` · ${a.plan}` : ''),
              ...rows))
          }
          body.push(h('div', { className: 'mbb-src', key: `g${gi}` },
            h('div', { className: 'mbb-srchead' },
              h('span', { className: 'mbb-srcname' }, g.name || g.provider),
              h('span', { className: 'mbb-srccount' }, `${g.count} ${t('accountCount')}`)),
            ...accts))
        }
      } else {
        body.push(h('div', { className: 'mbb-none', key: 'nog' }, t('noGroups')))
      }

      if (usage) {
        const stat = (value, label, key) => h('div', { className: 'mbb-stat', key },
          h('b', {}, value), h('span', {}, label))
        body.push(h('div', { className: 'mbb-h', key: 'uh' }, `${t('todayUsage')}（${usage.period || 'today'}）`))
        body.push(h('div', { className: 'mbb-grid', key: 'usage' },
          stat(fmtNum(usage.calls), t('calls'), 'c1'),
          stat(fmtNum(usage.errors), t('errors'), 'c2'),
          stat(fmtNum(usage.credits), t('credits'), 'c3'),
          stat(`$${Number(usage.cost || 0).toFixed(3)}`, t('cost'), 'c4'),
          stat(fmtTokens(usage.input), t('inputTok'), 'c5'),
          stat(fmtTokens(usage.output), t('outputTok'), 'c6')))
      }

      if (d.statusline) {
        body.push(h('div', { className: 'mbb-h', key: 'sth' }, t('statusline')))
        body.push(h('div', { className: 'mbb-status', key: 'st' }, d.statusline))
      }

      const header = h('div', { className: 'mbb-dhead', key: 'head' },
        h('div', { className: 'mbb-dtitle-wrap', key: 'title' },
          h('div', { className: 'mbb-dtitle' }, t('detailTitle')),
          h('div', { className: 'mbb-dsub' },
            d.fetchedAt ? `${t('updated')} ${fmtTime(d.fetchedAt)} · ${t('autoRefresh')}` : t('loading'))),
        h('button', {
          type: 'button', className: 'mbb-close', 'aria-label': t('close'), title: t('close'),
          ref: closeRef, onClick: closeModal, key: 'close',
        }, '×'))

      const foot = h('div', { className: 'mbb-foot', key: 'foot' },
        h('span', { className: 'mbb-footnote' }, t('footnote')),
        h('button', {
          type: 'button', className: 'mbb-btn', disabled: s.refreshing,
          onClick: () => { void load(true) },
        }, s.refreshing ? t('refreshing') : t('refreshNow')))

      return h('div', {
        className: 'mbb-backdrop',
        onClick: (e) => { if (e.target === e.currentTarget) closeModal() },
      },
        styles,
        h('div', {
          className: 'mbb-dialog', role: 'dialog', 'aria-modal': 'true',
          'aria-label': t('detailTitle'),
          ref: (el) => { dialogRef.current = el },
        }, header, h('div', { className: 'mbb-body', key: 'body' }, ...body), foot))
    }

    function SettingsPage() {
      const [gateway, setGateway] = useState('')
      const [apiKey, setApiKey] = useState('')
      const [info, setInfo] = useState(null)
      const [message, setMessage] = useState('')
      const [busy, setBusy] = useState(false)

      useEffect(() => {
        let alive = true
        fetch(pluginURL('magpie-balance/settings'), {
          credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' },
        }).then((r) => r.json()).then((d) => {
          if (!alive) return
          setInfo(d)
          setGateway(d.gateway || '')
        }).catch(() => {})
        return () => { alive = false }
      }, [])

      const onSave = async () => {
        setBusy(true); setMessage('')
        try {
          const body = { gateway }
          if (apiKey.trim()) body.apiKey = apiKey.trim()
          const res = await fetch(pluginURL('magpie-balance/settings'), {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(body),
          })
          const data = await res.json().catch(() => ({}))
          if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`)
          setInfo((prev) => ({ ...(prev || {}), ...(data.info || {}), gateway: data.gateway || gateway }))
          setApiKey('')
          setMessage(`${t('saved')}${data.gateway ? ` · ${data.gateway}` : ''}`)
          void load(false)
        } catch (e) {
          setMessage(`${t('saveFail')}: ${e?.message || String(e)}`)
        } finally { setBusy(false) }
      }

      const keyText = info
        ? `${info.key?.configured ? t('keySet') : t('keyNotSet')}${info.key?.source ? ` · ${t('keySource')}: ${info.key.source}` : ''}`
        : t('loading')

      return h('div', { className: 'mbb-set' },
        styles,
        h('div', { className: 'mbb-dtitle' }, t('settingsTitle')),
        h('div', { className: 'mbb-sethint' }, t('settingsDesc')),
        h('div', { className: 'mbb-setrow', style: { marginTop: 16 } },
          h('label', { className: 'mbb-setlabel' }, t('gatewayLabel')),
          h('input', {
            className: 'mbb-setinput', type: 'text', value: gateway,
            placeholder: t('gatewayPlaceholder'),
            onChange: (e) => setGateway(e.target.value),
          }),
          h('div', { className: 'mbb-sethint' }, info ? `当前：${info.gateway || ''}${info.gatewayFromEnv ? ` (${t('sourceEnv')})` : ''}` : '')),
        h('div', { className: 'mbb-setrow' },
          h('label', { className: 'mbb-setlabel' }, t('keyLabel')),
          h('input', {
            className: 'mbb-setinput', type: 'password', value: apiKey,
            placeholder: t('keyPlaceholder'), autoComplete: 'off',
            onChange: (e) => setApiKey(e.target.value),
          }),
          h('div', { className: 'mbb-setstatus', style: { marginTop: 6 } }, `${t('keyStatus')}: ${keyText}`),
        ),
        h('div', { className: 'mbb-sethint' }, t('note')),
        message && h('div', { className: message.startsWith(t('saveFail')) ? 'mbb-err' : 'mbb-sethint mbb-setok', role: 'status' }, message),
        h('div', { style: { display: 'flex', gap: 8, marginTop: 14 } },
          h('button', {
            type: 'button', className: 'mbb-btn', disabled: busy,
            onClick: () => { void onSave() },
          }, busy ? t('saving') : t('save')),
          h('button', {
            type: 'button', className: 'mbb-btn', disabled: busy || !gateway,
            onClick: () => { setGateway(''); void (async () => {
              setBusy(true)
              try {
                const res = await fetch(pluginURL('magpie-balance/settings'), {
                  method: 'POST', credentials: 'same-origin',
                  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                  body: JSON.stringify({ gateway: '' }),
                })
                const data = await res.json().catch(() => ({}))
                if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`)
                setInfo((prev) => ({ ...(prev || {}), ...(data.info || {}), gateway: data.gateway || '' }))
                setMessage(t('saved'))
                void load(false)
              } catch (e) { setMessage(`${t('saveFail')}: ${e?.message || String(e)}`) }
              finally { setBusy(false) }
            })() },
          }, t('clear')),
          h('button', {
            type: 'button', className: 'mbb-btn', disabled: busy || !info?.key?.configured,
            onClick: () => { void (async () => {
              setBusy(true); setMessage('')
              try {
                const res = await fetch(pluginURL('magpie-balance/settings'), {
                  method: 'POST', credentials: 'same-origin',
                  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                  body: JSON.stringify({ apiKey: '' }),
                })
                const data = await res.json().catch(() => ({}))
                if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`)
                setInfo((prev) => ({ ...(prev || {}), ...(data.info || {}) }))
                setApiKey(''); setMessage(t('saved')); void load(false)
              } catch (e) { setMessage(`${t('saveFail')}: ${e?.message || String(e)}`) }
              finally { setBusy(false) }
            })() },
          }, t('clearKey')),
        ),
      )
    }

    function SessionProbe({ routeSessionId }) {
      useEffect(() => {
        const next = typeof routeSessionId === 'string' && routeSessionId ? routeSessionId : null
        if (next !== uiSessionId) { uiSessionId = next; void load(false) }
      }, [routeSessionId])
      return null
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        if (ctx.locale && typeof ctx.locale.register === 'function') {
          try {
            const dispose = ctx.locale.register(NS, STRINGS)
            if (typeof dispose === 'function') ctx.effect(() => dispose, 'magpie-balance: unregister locale')
          } catch (e) { console.warn('[magpie-balance] locale define failed', e) }
        }
        if (ctx.locale && typeof ctx.locale.bind === 'function') {
          try {
            const bound = ctx.locale.bind(NS)
            if (typeof bound === 'function') t = (key) => bound(key) || STRINGS.zh[key] || STRINGS.en[key] || key
          } catch {}
        }
        if (ctx.slots && typeof ctx.slots.inject === 'function') {
          const face = () => ({ t })
          ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({ name: 'sidebar.footer.action', id: FOOT_ID, order: 25, locale: NS, inject: face }, FootWidget))
          ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'magpie-balance.detail', locale: NS, inject: face }, DetailModal))
          // Session-scoped slot: its inject receives the current conversation's session id.
          // A null renderer captures it without drawing anything in the composer.
          ctx.slots.inject('settings.section', () => ctx.slots.register({
            name: 'settings.section',
            id: 'magpie-balance',
            order: 90,
            label: () => t('settingsNav'),
            locale: NS,
          }, SettingsPage))
          ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
            name: 'conversation.composer.dock',
            id: 'magpie-balance.session-probe',
            inject: sessionId => ({ routeSessionId: sessionId }),
          }, SessionProbe))
        }
        const timer = setInterval(() => { void load(false) }, POLL_MS)
        timer.unref?.()
        return () => clearInterval(timer)
      },
    }
  },
})
