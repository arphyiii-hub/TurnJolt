import OpenAI from 'openai'
import { request } from 'node:http'
import { Readable } from 'node:stream'
export function client(baseURL: string, timeout = 1500) {
  if (!/^http:\/\/127\.0\.0\.1:\d+\/(openai\/)?v1$/.test(baseURL)) throw Error('local only')
  if (process.env.NODE_USE_ENV_PROXY === '1' || process.env.OPENAI_CUSTOM_HEADERS)
    throw Error('remove proxy/custom headers for local examples')
  return new OpenAI({
    baseURL,
    apiKey: 'test-only',
    adminAPIKey: null,
    webhookSecret: null,
    logLevel: 'off',
    maxRetries: 0,
    timeout,
    organization: null,
    project: null,
    fetch: (url, init) => {
      if (String(url) !== baseURL + '/chat/completions') throw Error('unexpected URL')
      if (typeof init?.body !== 'string') throw Error('expected JSON')
      const body = init.body
      return new Promise<Response>((resolve, reject) => {
        const req = request(
          new URL(String(url)),
          {
            method: 'POST',
            agent: false,
            signal: init.signal ?? undefined,
            headers: { 'content-type': 'application/json', authorization: 'Bearer test-only' },
          },
          (res) => {
            const status = res.statusCode ?? 500
            if (status >= 300 && status < 400) {
              res.destroy()
              reject(Error('redirect denied'))
              return
            }
            resolve(
              new Response(Readable.toWeb(res) as ReadableStream<Uint8Array>, {
                status,
                headers: { 'content-type': res.headers['content-type'] ?? 'application/json' },
              }),
            )
          },
        )
        req.on('error', reject)
        req.end(body)
      })
    },
  })
}
