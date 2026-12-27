// ChatGPT subscription sign-in and quota for DeepSeek Harness. Tokens never leave this process.
import { createHash } from 'node:crypto'
import { credentialKey, credentialKeyScope } from '@deepseek-ai/dsh-credentials'
import { openaiCodexProvider } from '@earendil-works/pi-ai/providers/openai-codex'

export const name = 'alfred-chatgpt'
export const inject = ['webServer', 'credentials', 'agentDefaultModel']

const PATH = '/api/alfred/chatgpt'
const KEY = credentialKey('llm-pi-ai', 'openai-codex')
const USAGE = 'https://chatgpt.com/backend-api/wham/usage'
const MODEL = { provider: 'openai-codex', model: 'gpt-6.3-astra', reasoningEffort: 'medium' }

/** Keep only documented numbers; anything unexpected is dropped rather than shown. */
export function parseUsage(data) {
  const limit = data?.rate_limit
  const windows = [limit?.primary_window, limit?.secondary_window].flatMap((w) =>
    w && [w.used_percent, w.limit_window_seconds, w.reset_at].every(Number.isFinite)
      ? [{ seconds: w.limit_window_seconds, remaining: Math.min(100, Math.max(0, 100 - w.used_percent)), resetAt: w.reset_at * 1000 }]
      : [])
  if (!windows.length) return undefined
  return { plan: typeof data.plan_type === 'string' ? data.plan_type.slice(0, 40) : undefined, blocked: limit.limit_reached === true || limit.allowed === false, windows }
}

const scope = 'alfred-chatgpt'
const savedKey = id => credentialKey(scope, 'account-' + id)
const read = record => record?.kind === 'grant' && record.payload?.type === 'oauth' ? record.payload : undefined
const text = value => typeof value === 'string' && value ? value.slice(0, 200) : undefined

function identify(token) {
  let data
  try { data = JSON.parse(Buffer.from(token.access.split('.')[1], 'base64url').toString()) }
  catch { data = undefined } // Older grants may have opaque access tokens.
  const auth = data?.['https://api.openai.com/auth']
  const email = text(data?.['https://api.openai.com/profile']?.email) ?? text(data?.email)
  const person = text(auth?.chatgpt_user_id) ?? text(auth?.user_id) ?? text(data?.sub) ?? email
  const workspace = text(token.accountId) ?? text(auth?.chatgpt_account_id)
  const id = createHash('sha256').update(JSON.stringify([person ?? token.access, workspace])).digest('hex').slice(0, 16)
  return { id, email, workspace, plan: text(auth?.chatgpt_plan_type) }
}

export function apply(ctx, config = {}) {
  const usageUrl = config.usageUrl ?? USAGE
  const oauth = openaiCodexProvider().auth.oauth
  let login, tail = Promise.resolve()
  const cache = new Map()
  const store = ctx.credentials

  function exclusive(run) {
    const task = tail.then(run)
    tail = task.catch(() => undefined)
    return task
  }

  // Archive before replacing the route. A concurrent model refresh requires a new snapshot.
  async function activate(next, signal) {
    const { id } = identify(next)
    for (;;) {
      signal?.throwIfAborted()
      const record = await store.readRecord(KEY)
      const current = read(record)
      if (record && !current) throw new Error('Expected a ChatGPT grant')
      if (current && identify(current).id !== id) {
        await store.modifyRecord(savedKey(identify(current).id), async () => record)
      }
      let changed = false
      await store.modifyRecord(KEY, async latest => {
        signal?.throwIfAborted()
        if (read(latest)?.access !== current?.access || read(latest)?.refresh !== current?.refresh) return
        changed = true
        return { kind: 'grant', payload: next }
      })
      if (changed) break
    }
    await store.deleteRecord(savedKey(id))
  }

  async function change(action, id) {
    if (login?.running) return false
    const current = read(await store.readRecord(KEY))
    if (action === 'logout') {
      if (!current) return !id
      const active = identify(current).id
      if (id && active !== id) return false
      await store.deleteRecord(savedKey(active))
      await store.deleteRecord(KEY)
      cache.delete(active)
      return true
    }
    if (!/^[a-f0-9]{16}$/.test(id) || (current && identify(current).id === id)) return false
    const next = read(await store.readRecord(savedKey(id)))
    if (!next || identify(next).id !== id) return false
    if (action === 'activate') await activate(next)
    else {
      await store.deleteRecord(savedKey(id))
      cache.delete(id)
    }
    return true
  }

  /** The live grant. Refresh runs under the store lock that the model route also uses. */
  async function grant(key, current) {
    if (current.expires > Date.now() + 60000) return current
    return read(await store.modifyRecord(key, async (record) => {
      const latest = read(record)
      if (!latest || latest.expires > Date.now() + 60000) return undefined
      return { kind: 'grant', payload: { ...latest, ...await oauth.refresh(latest, AbortSignal.timeout(15000)) } }
    }))
  }

  async function load(token, quota) {
    if (!token) return { ...quota, error: 'unavailable' }
    let error
    try {
      const account = identify(token).workspace
      const response = await fetch(usageUrl, {
        headers: { authorization: 'Bearer ' + token.access, ...(account && { 'chatgpt-account-id': account }) },
        redirect: 'error', signal: AbortSignal.timeout(8000),
      })
      const usage = response.ok ? parseUsage(await response.json()) : undefined
      if (usage) return { ...usage, at: Date.now() }
      error = response.status === 401 ? 'expired' : 'unavailable'
    } catch { error = 'unavailable' }
    return { ...quota, error }
  }

  async function state(force) {
    const rows = await exclusive(async () => {
      const saved = (await store.listRecords()).filter(entry => credentialKeyScope(entry.key) === scope)
      const rows = []
      for (const key of [KEY, ...saved.map(entry => entry.key)]) {
        const token = read(await store.readRecord(key))
        if (!token) continue
        const { id, email, plan } = identify(token)
        if (rows.some(row => row.id === id)) continue
        let entry = cache.get(id)
        if (!entry || (!entry.pending && Date.now() - entry.tried > (force ? 5000 : 45000))) {
          entry = { quota: entry?.quota }
          cache.set(id, entry)
          const live = await grant(key, token).catch(() => undefined)
          entry.pending = load(live, entry.quota).then(quota => {
            entry.quota = quota
            entry.tried = Date.now()
            entry.pending = undefined
          })
        }
        rows.push({ id, email, plan, active: key === KEY, entry })
      }
      return rows
    })
    const accounts = await Promise.all(rows.map(async ({ entry, ...row }) => {
      await entry.pending
      return { ...row, quota: entry.quota }
    }))
    const active = accounts.find(row => row.active)
    return { accounts, signedIn: !!active, model: MODEL.model, quota: active?.quota, login: login && { url: login.url, code: login.code, error: login.error, running: login.running } }
  }

  function start() {
    if (login?.running) return
    const attempt = login = { running: true, abort: new AbortController() }
    const timer = setTimeout(() => attempt.abort.abort(), 15 * 60000)
    attempt.done = oauth.login({
        signal: attempt.abort.signal,
        notify(notice) {
          if (notice.type !== 'device_code' || !notice.verificationUri.startsWith('https://auth.openai.com/')) return
          attempt.url = notice.verificationUri
          attempt.code = notice.userCode
        },
        async prompt(prompt) {
          // The server is remote, so only the device code method can finish in the owner's browser.
          const device = prompt.type === 'select' && prompt.options.find((option) => option.id === 'device_code')
          if (!device) throw new Error('Unsupported sign-in step')
          return device.id
        },
    }).then(async token => {
      await exclusive(async () => {
        await activate(token, attempt.abort.signal)
        cache.delete(identify(token).id)
      })
      // Replace only the untouched factory default, never a model the owner picked.
      if (ctx.agentDefaultModel.currentSelection().provider === 'deepseek-official') await ctx.agentDefaultModel.saveSelection(MODEL)
      login = undefined
    }).catch(() => { attempt.error = attempt.abort.signal.aborted ? 'cancelled' : 'failed' }).finally(() => {
      clearTimeout(timer)
      attempt.running = false
      attempt.url = attempt.code = undefined
    })
  }

  ctx.effect(() => () => login?.abort?.abort())
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact', path: PATH,
    async handler(request, response) {
      const send = (status, body) => {
        response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
        response.end(JSON.stringify(body))
      }
      const query = new URL(request.url, 'http://localhost').searchParams
      if (request.method === 'GET') return send(200, await state(query.has('refresh')))
      if (request.method !== 'POST') return send(405, {})
      // A custom header forces a CORS preflight, so other sites cannot trigger these actions.
      if (request.headers['content-type'] !== 'application/json') return send(415, {})
      request.resume()
      const action = query.get('action')
      if (action === 'login') start()
      else if (action === 'cancel') { login?.abort.abort(); await login?.done }
      else if (['activate', 'forget', 'logout'].includes(action)) {
        if (!await exclusive(() => change(action, query.get('id')))) return send(409, {})
      }
      else return send(400, {})
      send(200, await state(false))
    },
  }))
}
