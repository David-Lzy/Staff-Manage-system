// Deterministic test fixture, never used by the production application.
import http from 'node:http'
let requests = 0
http.createServer(async (req, res) => {
  if (req.url === '/healthz') { res.writeHead(200); res.end('ok'); return }
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { res.writeHead(404); res.end(); return }
  let text = ''
  for await (const chunk of req) { text += chunk; if (text.length > 262144) { res.writeHead(413); res.end(); return } }
  try {
    const body = JSON.parse(text)
    const user = body.messages.at(-1).content
    requests++
    if (user.includes('TIMEOUT')) await new Promise(resolve => setTimeout(resolve, 2500))
    if (user.includes('PROVIDER_ERROR')) { res.writeHead(503); res.end('{}'); return }
    if (user.includes('INVALID_JSON')) { res.writeHead(200); res.end('{invalid'); return }
    const planning = body.messages[0].content.includes('ONE read-only tool plan')
    let content
    if (planning) {
      content = { tool: 'search_employees', filters: {} }
      if (user.includes('INVALID_TOOL')) content.tool = 'execute_sql'
      else if (user.includes('BAD_FILTER')) content.filters.sql = 'SELECT * FROM employees'
      else if (user.includes('UNSUPPORTED')) content.tool = 'unsupported'
      else if (user.includes('DEPARTMENT')) content.tool = 'department_stats'
      else if (user.includes('CONTRACT')) content.tool = 'contract_summary'
      else if (user.includes('EMPTY')) content.filters.q = 'fixture-no-such-employee-xyz'
    } else {
      const input = JSON.parse(user)
      if (input.evidence.some(e => 'notes' in e.snapshot)) throw new Error('Notes must not be forwarded')
      content = { answer: `测试模型根据数据库查询得到 ${input.evidence[0].snapshot.total ?? input.evidence.length} 项结果。此回答仅用于自动化测试。`, citations: [input.evidence[0].id] }
      if (user.includes('UNKNOWN_CITATION')) content.citations = ['E:99999999:1']
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }], usage: { total_tokens: 100 }, fixture_request: requests }))
  } catch { res.writeHead(500); res.end('{}') }
}).listen(9101, '0.0.0.0', () => console.log('Deterministic model fixture listening on 9101'))
