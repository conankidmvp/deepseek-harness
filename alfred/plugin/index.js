// ChatGPT subscription sign-in and quota for DeepSeek Harness. Tokens never leave this process.
import { credentialKey } from '@deepseek-ai/dsh-credentials'
import { openaiCodexProvider } from '@earendil-works/pi-ai/providers/openai-codex'

export const name = 'alfred-chatgpt'
export const inject = ['webServer', 'authorization', 'credentials', 'agentDefaultModel']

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

function accountId(token) {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())['https://api.openai.com/auth']?.chatgpt_account_id
  } catch { return undefined }
}

export function apply(ctx, config = {}) {
  const usageUrl = config.usageUrl ?? USAGE
  const oauth = openaiCodexProvider().auth.oauth
  let login, quota, pending

  /** The live grant. Refresh runs under the store lock that the model route also uses. */
  async function grant() {
    const read = (record) => (record?.kind === 'grant' && record.payload?.type === 'oauth' ? record.payload : undefined)
    const current = read(await ctx.credentials.readRecord(KEY))
    if (!current || current.expires > Date.now() + 60000) return current
    return read(await ctx.credentials.modifyRecord(KEY, async (record) => {
      const latest = read(record)
      if (!latest || latest.expires > Date.now() + 60000) return undefined
      return { kind: 'grant', payload: { ...latest, ...await oauth.refresh(latest, AbortSignal.timeout(15000)) } }
    }))
  }

  async function load() {
    let error
    try {
      const token = await grant()
      if (!token) { quota = undefined; return }
      const account = token.accountId ?? accountId(token.access)
      const response = await fetch(usageUrl, {
        headers: { authorization: 'Bearer ' + token.access, ...(account && { 'chatgpt-account-id': account }) },
        redirect: 'error', signal: AbortSignal.timeout(8000),
      })
      const usage = response.ok ? parseUsage(await response.json()) : undefined
      if (usage) { quota = { ...usage, at: Date.now(), tried: Date.now() }; return }
      error = response.status === 401 ? 'expired' : 'unavailable'
    } catch { error = 'unavailable' }
    quota = { ...quota, error, tried: Date.now() }
  }

  async function state(force) {
    const signedIn = (await ctx.credentials.describeRecord(KEY)).configured
    if (!signedIn) quota = undefined
    else if (!quota || Date.now() - quota.tried > (force ? 5000 : 45000)) await (pending ??= load().finally(() => { pending = undefined }))
    const { tried, ...shown } = quota ?? {}
    return { signedIn, model: MODEL.model, quota: quota && shown, login: login && { url: login.url, code: login.code, error: login.error, running: login.running } }
  }

  function start() {
    if (login?.running) return
    const attempt = login = { running: true, abort: new AbortController() }
    const timer = setTimeout(() => attempt.abort.abort(), 15 * 60000)
    attempt.done = ctx.authorization.begin({
      key: KEY, method: 'oauth', signal: attempt.abort.signal,
      interaction: {
        notify(notice) {
          if (notice.url?.startsWith('https://auth.openai.com/')) attempt.url = notice.url
          if (notice.code) attempt.code = notice.code
        },
        async prompt(prompt) {
          // The server is remote, so only the device code method can finish in the owner's browser.
          const device = prompt.kind === 'select' && prompt.options.find((option) => option.id === 'device_code')
          if (!device) throw new Error('Unsupported sign-in step')
          return device.id
        },
      },
    }).then(async (outcome) => {
      if (outcome.status !== 'authorized') { attempt.error = 'cancelled'; return }
      quota = undefined
      // Replace only the untouched factory default, never a model the owner picked.
      if (ctx.agentDefaultModel.currentSelection().provider === 'deepseek-official') await ctx.agentDefaultModel.saveSelection(MODEL)
      login = undefined
    }).catch(() => { attempt.error = 'failed' }).finally(() => {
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
      else if (action === 'logout') { login?.abort.abort(); await login?.done; await ctx.credentials.deleteRecord(KEY); quota = undefined }
      else return send(400, {})
      send(200, await state(false))
    },
  }))
}
