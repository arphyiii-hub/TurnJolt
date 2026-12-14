import { localError } from './locale.js'
import { LLMock } from '@copilotkit/aimock'
import { request } from 'node:http'
import { kinds, type Kind, type Step } from './plan.js'
export interface Replay {
  capabilities?(): readonly Kind[]
  start(steps: Step[]): Promise<void>
  read(index: number, stream: boolean, signal: AbortSignal): Promise<string>
  stop(): Promise<void>
  getJournal(): number
  readonly name: string
}
export class Aimock implements Replay {
  readonly name = '@copilotkit/aimock@1.59.0'
  private mock = new LLMock({
    host: '127.0.0.1',
    port: 0,
    strict: true,
    latency: 0,
    logLevel: 'silent',
  })
  private port = 0
  capabilities() {
    return kinds
  }
  async start(steps: Step[]) {
    steps.forEach((s, i) =>
      this.mock.onMessage(new RegExp('^step-' + i + '$'), {
        raw: { wire: 'openai-chat', ...s.response },
      }),
    )
    const url = new URL(await this.mock.start())
    if (url.hostname !== '127.0.0.1' || !url.port) throw localError('nonlocal engine')
    this.port = Number(url.port)
  }
  read(index: number, stream: boolean, signal: AbortSignal) {
    return new Promise<string>((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: this.port,
          agent: false,
          path: '/v1/chat/completions',
          method: 'POST',
          signal,
          headers: { 'content-type': 'application/json' },
        },
        (res) => {
          let body = ''
          res.setEncoding('utf8')
          res.on('error', reject)
          res.on('data', (chunk) => {
            body += chunk
            if (body.length > 1048576) res.destroy(localError('engine limit'))
          })
          res.on('end', () =>
            res.statusCode === 200 ? resolve(body) : reject(localError('engine response')),
          )
        },
      )
      req.on('error', reject)
      req.end(
        JSON.stringify({
          model: 'local',
          messages: [{ role: 'user', content: 'step-' + index }],
          stream,
        }),
      )
    })
  }
  getJournal() {
    return this.mock.getRequests().length
  }
  stop() {
    return this.mock.stop()
  }
}
