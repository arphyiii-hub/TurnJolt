import { createServer } from 'node:http'
import { once } from 'node:events'
import { answer, toolAnswer, events } from '../examples/fixtures.js'
import type { Driver } from './shared.js'
export const http: Driver = async (s, run) => {
  let turn = 0
  const server = createServer((req, res) => {
    req.resume()
    if (s === 'response.timeout') return
    if (s.startsWith('stream')) {
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      for (const e of events) {
        res.write('data: ' + JSON.stringify(e) + '\n\n')
        if (s === 'stream.disconnect') return res.end()
      }
      return res.end('data: [DONE]\n\n')
    }
    res.setHeader('content-type', 'application/json')
    if (s === 'http.unavailable')
      return res.writeHead(503).end('{"error":{"message":"unavailable"}}')
    if (s === 'http.rateLimit') return res.writeHead(429).end('{"error":{"message":"limited"}}')
    if ((s === 'agent' || s.startsWith('tool.')) && !turn++) {
      const body = structuredClone(toolAnswer)
      const fn = body.choices[0].message.tool_calls[0].function
      if (s === 'tool.invalidArguments') fn.arguments = '{'
      if (s === 'tool.unknownName') fn.name = 'unknown'
      return res.end(JSON.stringify(body))
    }
    res.end(JSON.stringify(answer))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const addr = server.address()
  try {
    if (addr && typeof addr !== 'string') await run('http://127.0.0.1:' + addr.port + '/v1')
  } finally {
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
}
