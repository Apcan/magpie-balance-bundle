import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Same-origin JSON for the sidebar-foot widget. The Magpie gateway key is a
// DSH credential ref and never leaves the Host / enters the browser.
const ROUTE_PREFIX = '/magpie-balance'
const DEFAULT_GATEWAY = 'http://127.0.0.1:3425'
const KEY_REF = 'MAGPIE_API_KEY'
const QUOTA_TTL_MS = 60_000

let ctxRef = null
let gateway = DEFAULT_GATEWAY
let pollMs = 10_000
let lastSessionId = null
let quotaCache = { data: null, at: 0 }
let modelsCache = { data: null, at: 0 }
let inFlight = null
let timer = null

const guard = globalThis.__magpieBalanceGuard ?? (globalThis.__magpieBalanceGuard = {})

function credentialsFallback() {
  const home = process.env.DSH_HOME || join(process.env.HOME || '', '.dsh')
  let text
  try { text = readFileSync(join(home, '.credentials.yaml'), 'utf8') } catch { return undefined }
  let inRefs = false
  for (const line of text.split(/\r?\n/)) {
    if (/^refs:\s*$/.test(line)) { inRefs = true; continue }
    if (inRefs && line && !/^\s/.test(line)) break
    if (!inRefs) continue
    const m = line.match(/^\s{2}([A-Za-z_][A-Za-z0-9_]*):\s*(.*?)\s*$/)
    if (!m || m[1] !== KEY_REF) continue
    let v = m[2]
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    return v || undefined
  }
  return undefined
}

async function resolveKey() {
  try {
    const credentials = ctxRef?.get?.('credentials')
    if (credentials && typeof credentials.resolve === 'function') {
      const hit = await credentials.resolve(KEY_REF)
      if (hit && typeof hit.value === 'string' && hit.value.length > 0) return hit.value
    }
  } catch { /* fall through */ }
  const env = process.env[KEY_REF]
  if (typeof env === 'string' && env.length > 0) return env
  return credentialsFallback()
}

async function gatewayJson(path) {
  const key = await resolveKey()
  if (!key) throw new Error('MAGPIE_API_KEY 未配置')
  const res = await fetch(`${gateway}${path}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`网关 ${path} 返回 HTTP ${res.status}`)
  return res.json()
}

function isMagpieProvider(provider) {
  return typeof provider === 'string' && /^magpie(?:-|$)/u.test(provider)
}

function mapAccount(a) {
  return {
    provider: a.provider,
    name: a.name || a.provider,
    plan: a.plan || '',
    user: a.alias || a.user || '',
    error: a.error || '',
    readAt: a.readAt || null,
    windows: (a.windows || []).map((w) => ({
      name: w.name,
      display: w.display || '',
      amount: w.amount ?? null,
      limit: w.limit ?? null,
      unit: w.unit || '',
      remaining: typeof w.remaining === 'number' ? Math.round(w.remaining * 10) / 10 : null,
      resetsAt: w.resetsAt || null,
      runsOutAt: w.runsOutAt || null,
    })),
  }
}

async function fetchQuota() {
  const [quotaRaw, usageRaw, statusRaw] = await Promise.all([
    gatewayJson('/v1/magpie/quotas'),
    gatewayJson('/v1/magpie/usage?period=today').catch(() => null),
    gatewayJson('/v1/magpie/statusline')
      .then((r) => (typeof r === 'string' ? r : (r?.statusline ?? '')))
      .catch(() => ''),
  ])
  const accounts = (quotaRaw?.data || []).map(mapAccount)
  const groups = []
  const byProvider = new Map()
  for (const a of accounts) {
    // Requirement: accounts with no quota data / failed query are not shown.
    if (!a.windows.length || a.error) continue
    let g = byProvider.get(a.provider)
    if (!g) {
      g = { provider: a.provider, name: a.name || a.provider, count: 0, accounts: [] }
      byProvider.set(a.provider, g)
      groups.push(g)
    }
    g.accounts.push({ name: a.name, user: a.user, plan: a.plan, windows: a.windows, readAt: a.readAt })
    g.count += 1
  }
  const usage = usageRaw ? {
    period: usageRaw.period || 'today',
    calls: usageRaw.calls ?? 0,
    errors: usageRaw.errors ?? 0,
    credits: usageRaw.credits ?? 0,
    cost: usageRaw.cost ?? 0,
    input: usageRaw.input ?? 0,
    output: usageRaw.output ?? 0,
  } : null
  return {
    fetchedAt: Date.now(),
    accounts,
    groups,
    usage,
    statusline: String(statusRaw || '').slice(0, 800),
  }
}

async function modelOwners() {
  const now = Date.now()
  if (modelsCache.data && now - modelsCache.at < 10 * 60_000) return modelsCache.data
  try {
    const raw = await gatewayJson('/v1/models')
    const map = new Map()
    for (const m of (raw?.data || [])) {
      if (m?.id && m?.owned_by) map.set(m.id, m.owned_by)
    }
    modelsCache = { data: map, at: now }
    return map
  } catch { return modelsCache.data || new Map() }
}

async function readRoute(accounts, session) {
  const sid = session || lastSessionId
  if (!sid) return { empty: true, reason: 'no-session' }
  const raw = await gatewayJson(`/v1/magpie/route?session=${encodeURIComponent(sid)}`)
  const r = raw?.route
  if (!r || typeof r !== 'object') return { empty: true, reason: 'no-route', session: sid }
  const model = typeof r.model === 'string' ? r.model : ''
  const served = typeof r.served === 'string' ? r.served : ''
  const prefix = model.includes('/') ? model.slice(0, model.indexOf('/')) : ''
  let acct = accounts.find((a) => a.provider === prefix)
  if (!acct && model) {
    const owner = (await modelOwners()).get(model)
    if (owner) acct = accounts.find((a) => a.provider === owner)
  }
  return {
    empty: false,
    session: sid,
    asked: typeof r.asked === 'string' ? r.asked : '',
    model,
    served,
    group: typeof r.group === 'string' ? r.group : '',
    done: r.done !== false,
    status: r.status ?? null,
    time: r.time || null,
    source: acct ? acct.provider : (prefix || ''),
    sourceName: acct ? (acct.name || acct.provider) : (prefix || '未知来源'),
    account: acct ? {
      provider: acct.provider,
      name: acct.name,
      plan: acct.plan,
      user: acct.user,
      windows: acct.windows,
      error: acct.error,
    } : null,
  }
}

async function buildData(forceQuota, session) {
  const now = Date.now()
  if (forceQuota || !quotaCache.data || now - quotaCache.at >= QUOTA_TTL_MS) {
    quotaCache = { data: await fetchQuota(), at: Date.now() }
  }
  const base = quotaCache.data
  let route
  try { route = await readRoute(base.accounts, session) } catch (e) {
    route = { empty: true, reason: e?.message || String(e) }
  }
  return { ...base, route }
}

async function snapshot(force, session) {
  // Route is session-specific; never coalesce a different session onto an in-flight read.
  if (inFlight && !session) return inFlight
  inFlight = (async () => buildData(!!force, session))().finally(() => { inFlight = null })
  return inFlight
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 64 * 1024) throw new Error('request body too large')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function keyInfo() {
  try {
    const credentials = ctxRef?.get?.('credentials')
    if (credentials && typeof credentials.describe === 'function') {
      const info = await credentials.describe(KEY_REF)
      return {
        configured: !!(info && info.configured),
        source: info?.source || '',
        writable: !!(info && info.writable),
      }
    }
  } catch {}
  return { configured: !!(await resolveKey()), source: 'ambient', writable: false }
}

async function saveSettings(input) {
  const result = { gateway: undefined, key: false }
  // Gateway address: persist through the profile config editor (never by
  // rewriting cordis.patch.yml by hand). An empty value clears the override
  // so the existing fallback chain applies again.
  if (Object.prototype.hasOwnProperty.call(input, 'gateway')) {
    const raw = String(input.gateway ?? '').trim()
    const entry = ctxRef?.fiber?.entry
    const editor = ctxRef?.get?.('configEditor')
    if (entry === undefined || editor === undefined || typeof editor.edit !== 'function') {
      throw new Error('配置编辑器不可用，无法保存网关地址')
    }
    const value = raw || undefined
    await editor.edit(entry, (current) => {
      const next = { ...(current || {}) }
      if (value) next.gateway = value
      else delete next.gateway
      return next
    })
    result.gateway = value || `${process.env.MAGPIE_GATEWAY || DEFAULT_GATEWAY} (默认)`
  }
  // API key: store in the DSH credential ref only. Never in config.
  if (Object.prototype.hasOwnProperty.call(input, 'apiKey')) {
    const value = String(input.apiKey ?? '')
    const credentials = ctxRef?.get?.('credentials')
    if (!credentials || typeof credentials.set !== 'function' || typeof credentials.unset !== 'function') {
      throw new Error('凭据服务不可用，无法保存 API Key')
    }
    if (value.length > 0) await credentials.set(KEY_REF, value)
    else await credentials.unset(KEY_REF)
    result.key = true
  }
  return result
}

function writeJson(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(text),
  })
  res.end(text)
}

function sameOrigin(req) {
  const site = String(req.headers['sec-fetch-site'] || '')
  if (site === 'same-origin' || site === 'none') return true
  if (site) return false
  const hosts = new Set([String(req.headers.host || ''), String(req.headers['x-forwarded-host'] || '')].filter(Boolean))
  const origin = String(req.headers.origin || '')
  if (origin) {
    try { return hosts.has(new URL(origin).host) } catch { return false }
  }
  const referer = String(req.headers.referer || '')
  if (!referer) return true
  try { return hosts.has(new URL(referer).host) } catch { return false }
}

function pathname(req) {
  try { return new URL(req.url || '/', 'http://localhost').pathname } catch { return '' }
}

async function handle(req, res) {
  if (!sameOrigin(req)) { writeJson(res, 403, { ok: false, error: 'cross-origin request rejected' }); return }
  const path = pathname(req)
  const isSettings = path === `${ROUTE_PREFIX}/settings`
  const allowed = isSettings ? (req.method === 'GET' || req.method === 'POST') : (req.method === 'GET' || req.method === 'HEAD')
  if (!allowed) {
    res.writeHead(405, { Allow: isSettings ? 'GET, POST' : 'GET, HEAD', 'Cache-Control': 'no-store' }); res.end(); return
  }
  try {
    if (path === `${ROUTE_PREFIX}/health`) {
      writeJson(res, 200, {
        ok: true, pollMs, gateway, session: lastSessionId || null,
        quotaCached: !!quotaCache.data, quotaAgeMs: quotaCache.data ? Date.now() - quotaCache.at : null,
        keyConfigured: !!(await resolveKey()),
      }); return
    }
    if (isSettings) {
      if (req.method === 'POST') {
        const input = await readBody(req)
        const saved = await saveSettings(input)
        writeJson(res, 200, { ok: true, ...saved, info: await keyInfo() }); return
      }
      writeJson(res, 200, {
        ok: true,
        gateway,
        gatewayFromEnv: !!(process.env.MAGPIE_GATEWAY),
        key: await keyInfo(),
        pollMs,
      }); return
    }
    if (path === `${ROUTE_PREFIX}/snapshot`) {
      const params = new URL(req.url || '/', 'http://localhost').searchParams
      const force = params.get('fresh') === '1'
      const requestedSession = params.get('session')
      // The client supplies the session of the current conversation (from the
      // session-scoped composer dock), matching dsh-magpie-route's logic. Fall
      // back to the last session seen in request headers when absent.
      if (requestedSession) lastSessionId = requestedSession
      let data
      try { data = await snapshot(force, requestedSession) } catch (e) {
        if (quotaCache.data) {
          writeJson(res, 200, { ...quotaCache.data, ok: true, stale: true, error: e?.message || String(e) }); return
        }
        throw e
      }
      writeJson(res, 200, { ...data, ok: true, stale: false }); return
    }
    writeJson(res, 404, { ok: false, error: 'not found' })
  } catch (e) {
    writeJson(res, 502, { ok: false, error: e?.message || String(e) })
  }
}

export function apply(ctx, config = {}) {
  ctxRef = ctx
  gateway = String(config.gateway || process.env.MAGPIE_GATEWAY || DEFAULT_GATEWAY)
  const parsed = Number(config.pollMs ?? config.refreshMs ?? config.intervalMs)
  pollMs = Number.isFinite(parsed) ? Math.max(5_000, parsed) : 10_000

  if (guard.timer) { try { clearInterval(guard.timer) } catch {} }
  guard.timer = null

  // Capture the current session the same way dsh-magpie-route does, so a route
  // read names this session only. Never modify the request beyond the header.
  if (typeof ctx.on === 'function') {
    ctx.effect(() => ctx.on('llm-pi-ai/request-headers', (request, headers, next) => {
      if (isMagpieProvider(request?.provider) && typeof request.sessionId === 'string' && request.sessionId) {
        lastSessionId = request.sessionId
        try { headers?.set?.('x-magpie-session', request.sessionId) } catch {}
        // A new request means a new route; let the next poll pick it up.
        quotaCache.at = Math.min(quotaCache.at, Date.now() - QUOTA_TTL_MS)
      }
      return next()
    }), 'magpie-balance: capture magpie session')
  }

  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scope) => scope.effect(() => scope.webServer.register({
      kind: 'prefix',
      path: ROUTE_PREFIX,
      handler: handle,
    }), 'magpie-balance: host routes'))
  }

  const startTimer = () => {
    const t = setInterval(() => { void snapshot(false).catch(() => {}) }, pollMs)
    t.unref?.()
    guard.timer = t
    timer = t
    return () => {
      try { clearInterval(t) } catch {}
      if (guard.timer === t) guard.timer = null
      if (timer === t) timer = null
    }
  }
  if (typeof ctx.effect === 'function') ctx.effect(startTimer, 'magpie-balance: poll timer')
  else startTimer()

  void snapshot(false).catch(() => {})
  console.log(`[magpie-balance] applied v2 pollMs=${pollMs} gateway=${gateway}`)
}
