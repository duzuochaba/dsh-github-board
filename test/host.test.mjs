/**
 * 开源看板 · Host 冒烟测试（不联网、不真发布：本地 mock GitHub API）
 * 运行：node --test test/host.test.mjs
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { apply } from '../index.js'

const REPO = {
  id: 1,
  name: 'demo',
  full_name: 'tester/demo',
  owner: { login: 'tester' },
  private: false,
  fork: false,
  archived: false,
  html_url: 'https://github.com/tester/demo',
  description: 'A demo repository',
  homepage: '',
  language: 'JavaScript',
  topics: ['dsh-plugin', 'deepseek-harness'],
  stargazers_count: 5,
  forks_count: 2,
  subscribers_count: 1,
  open_issues_count: 0,
  default_branch: 'main',
  pushed_at: '2026-12-19T00:00:00Z',
  license: { name: 'MIT License', spdx_id: 'MIT' },
  permissions: { push: true, admin: true, pull: true },
  visibility: 'public',
  size: 10,
}

function baseHeaders() {
  return {
    'content-type': 'application/json; charset=utf-8',
    'x-ratelimit-limit': '5000',
    'x-ratelimit-remaining': '4999',
    'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600),
    'x-oauth-scopes': 'repo, read:org',
  }
}

async function startMock() {
  const calls = []
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost')
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const text = Buffer.concat(chunks).toString('utf8')
    let body = null
    try {
      body = text ? JSON.parse(text) : null
    } catch {
      body = null
    }
    calls.push({ method: request.method, path: url.pathname, query: url.search, body, auth: request.headers.authorization || '' })

    const send = (status, payload, extra = {}) => {
      response.writeHead(status, { ...baseHeaders(), ...extra })
      response.end(JSON.stringify(payload))
    }
    const p = url.pathname

    if (p === '/user') {
      if (request.headers.authorization !== 'Bearer tester-token') return send(401, { message: 'Bad credentials' })
      return send(200, { login: 'tester', name: 'Test User', avatar_url: '', html_url: 'https://github.com/tester', public_repos: 1, followers: 1 })
    }
    if (p === '/users/tester') return send(200, { login: 'tester', name: 'Test User', public_repos: 1, followers: 1 })
    if (p === '/users/tester/repos' || p === '/user/repos') {
      return send(200, [p === '/user/repos' ? REPO : { ...REPO, permissions: undefined }])
    }
    if (p === '/repos/tester/demo') return send(200, REPO)
    if (p === '/repos/tester/demo/traffic/views') {
      return send(200, { count: 7, uniques: 5, views: [{ timestamp: '2026-12-19T00:00:00Z', count: 7, uniques: 5 }] })
    }
    if (p === '/repos/tester/demo/traffic/clones') {
      return send(200, { count: 2, uniques: 2, clones: [{ timestamp: '2026-12-19T00:00:00Z', count: 2, uniques: 2 }] })
    }
    if (p === '/repos/tester/demo/releases' && request.method === 'GET') return send(200, [])
    if (p === '/repos/tester/demo/releases' && request.method === 'POST') {
      return send(201, {
        id: 99,
        html_url: 'https://github.com/tester/demo/releases/tag/' + (body && body.tag_name),
        tag_name: body && body.tag_name,
        name: body && body.name,
        published_at: '2026-12-20T00:00:00Z',
      })
    }
    if (p === '/repos/tester/demo/commits') {
      return send(200, [
        { sha: 'b'.repeat(40), commit: { message: 'feat: second', author: { name: 'Tester', date: '2026-12-19T12:00:00Z' } }, html_url: '' },
        { sha: 'a'.repeat(40), commit: { message: 'first', author: { name: 'Tester', date: '2026-12-18T12:00:00Z' } }, html_url: '' },
      ])
    }
    if (p === '/repos/tester/demo/contents/package.json') {
      return send(200, { content: Buffer.from(JSON.stringify({ name: 'demo', version: '0.2.0' })).toString('base64') })
    }
    if (p === '/repos/tester/demo/readme') return send(200, { name: 'README.md' })
    return send(404, { message: 'Not Found' })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { server, port: server.address().port, calls }
}

// 真实 DSH credentials 服务（0.3.0-rc.4，dsh-credentials）的记录键语法：
// "<scope>/<id>" 两段，每段为 /^[a-z][a-z0-9-]*$/。启动时整份凭据文件会按这个
// 语法校验，任何一条不合法都会让整个文件被拒；旧版 Map 假对象照单全收，所以没拦住。
const CRED_KEY_SEGMENT = /^[a-z][a-z0-9-]*$/
function assertCredentialKey(key) {
  const segments = String(key).split('/')
  if (segments.length !== 2 || !segments.every((segment) => CRED_KEY_SEGMENT.test(segment))) {
    throw new TypeError(`credential key "${key}" must be "<scope>/<id>" with each segment matching ${CRED_KEY_SEGMENT}`)
  }
  return key
}

function makeHost(port, options = {}) {
  const routes = []
  const records = new Map()
  // 发布区：临时目录里放一份 demo 快照（和真实 ~/Github 无关）
  const ownRoot = !options.publishRoot
  const publishRoot = options.publishRoot || mkdtempSync(join(tmpdir(), 'gb-pub-'))
  if (ownRoot) {
    mkdirSync(join(publishRoot, 'demo'))
    writeFileSync(join(publishRoot, 'demo', 'package.json'), JSON.stringify({ name: 'demo', version: '0.2.0' }))
  }
  const ctx = {
    get(name) {
      if (name !== 'credentials') return null
      return {
        async readRecord(key) {
          assertCredentialKey(key)
          return records.get(key)
        },
        async modifyRecord(key, mutate) {
          assertCredentialKey(key)
          const current = records.get(key)
          const value = await mutate(current)
          if (value === undefined) return current
          records.set(key, value)
          return value
        },
        async deleteRecord(key) {
          assertCredentialKey(key)
          records.delete(key)
        },
      }
    },
    inject(deps, callback) {
      return callback({ webServer: { register(route) { routes.push(route); return () => {} } } })
    },
  }
  const dispose = apply(ctx, { user: 'tester', apiBase: `http://127.0.0.1:${port}`, trafficTop: 2, cacheSeconds: 10, publishRoot })
  async function call(path, method = 'GET', body) {
    const route = routes.find((item) => item.path === '/github-board' + path)
    assert.ok(route, 'route exists: ' + path)
    const request = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))])
    request.method = method
    request.url = '/github-board' + path
    request.headers = {}
    const response = {
      status: 0,
      text: '',
      headers: {},
      writeHead(status, headers) { this.status = status; this.headers = headers || {} },
      end(chunk) { this.text = String(chunk || '') },
    }
    await route.handler(request, response)
    let json = null
    try { json = JSON.parse(response.text) } catch {}
    return { status: response.status, json }
  }
  const cleanup = () => {
    dispose()
    if (ownRoot) rmSync(publishRoot, { recursive: true, force: true })
  }
  return { call, dispose: cleanup, records }
}

test('未授权：公开仓库可读，traffic 为 null；授权后可读 traffic', async () => {
  const mock = await startMock()
  const host = makeHost(mock.port)
  try {
    const state = await host.call('/state')
    assert.equal(state.status, 200)
    assert.equal(state.json.ok, true)
    assert.equal(state.json.authenticated, false)
    assert.equal(state.json.repos.length, 1)
    assert.equal(state.json.repos[0].full_name, 'tester/demo')
    assert.equal(state.json.traffic, null)

    const bad = await host.call('/auth/token', 'POST', { token: 'not a real token' })
    assert.equal(bad.status, 401)

    const good = await host.call('/auth/token', 'POST', { token: 'tester-token' })
    assert.equal(good.status, 200)
    assert.equal(good.json.account.login, 'tester')
    assert.equal(good.json.authenticated, undefined)
    assert.ok(good.json.state.authenticated)
    assert.equal(good.json.state.traffic['tester/demo'].views.count, 7)
    assert.equal(good.json.state.traffic['tester/demo'].clones.count, 2)
    assert.equal(good.json.state.scopes.includes('repo'), true)
    assert.equal(mock.calls.some((c) => c.path === '/user' && c.auth === 'Bearer tester-token'), true)
  } finally {
    host.dispose()
    mock.server.close()
  }
})

test('凭据记录键：令牌只写进合法的两段键 github-board/default，读回与删除走同一条', async () => {
  const mock = await startMock()
  const host = makeHost(mock.port)
  try {
    const saved = await host.call('/auth/token', 'POST', { token: 'tester-token' })
    assert.equal(saved.status, 200)
    assert.deepEqual([...host.records.keys()], ['github-board/default'])
    assert.deepEqual(host.records.get('github-board/default'), { kind: 'api-key', key: 'tester-token' })
    const state = await host.call('/state')
    assert.equal(state.status, 200)
    assert.equal(state.json.authenticated, true)

    const logout = await host.call('/auth/logout', 'POST', {})
    assert.equal(logout.status, 200)
    assert.equal(host.records.size, 0)
  } finally {
    host.dispose()
    mock.server.close()
  }
})

test('发布前确认：先草稿，没勾确认不会发；确认后才 POST releases；不能重复发', async () => {
  const mock = await startMock()
  const host = makeHost(mock.port)
  try {
    const auth = await host.call('/auth/token', 'POST', { token: 'tester-token' })
    assert.equal(auth.status, 200)

    const noAuthDraft = await host.call('/release/draft', 'POST', { repo: 'tester/demo' })
    assert.equal(noAuthDraft.status, 200) // 已授权；仅验证正常草稿
    assert.equal(noAuthDraft.json.draft.tag, 'v0.2.0')
    assert.equal(noAuthDraft.json.draft.title, 'demo v0.2.0')
    assert.match(noAuthDraft.json.draft.body, /feat: second/)
    assert.match(noAuthDraft.json.draft.body, /first/)
    assert.deepEqual(noAuthDraft.json.draft.checks.map((c) => c.ok), [true, true, true, true, true, true])
    assert.equal(noAuthDraft.json.draft.localCopy.dir, 'demo')
    assert.equal(noAuthDraft.json.draft.localCopy.version, '0.2.0')
    assert.equal(noAuthDraft.json.draft.localCopy.path.endsWith('/demo'), true)

    const draftId = noAuthDraft.json.draft.id
    const releaseCalls = () => mock.calls.filter((c) => c.method === 'POST' && c.path === '/repos/tester/demo/releases')
    assert.equal(releaseCalls().length, 0, 'draft 阶段不能写')

    const refused = await host.call('/release/confirm', 'POST', { id: draftId, tag: 'v0.2.0', title: 'demo v0.2.0', body: 'x' })
    assert.equal(refused.status, 400)
    assert.match(refused.json.error, /确认/)
    const refused2 = await host.call('/release/confirm', 'POST', { id: draftId, confirmed: false, tag: 'v0.2.0' })
    assert.equal(refused2.status, 400)
    assert.equal(releaseCalls().length, 0)

    const confirmed = await host.call('/release/confirm', 'POST', {
      id: draftId,
      tag: 'v0.2.0',
      title: 'demo v0.2.0',
      body: '发布说明',
      confirmed: true,
    })
    assert.equal(confirmed.status, 200)
    assert.equal(confirmed.json.release.tag_name, 'v0.2.0')
    assert.equal(releaseCalls().length, 1)
    assert.equal(releaseCalls()[0].body.draft, false)
    assert.equal(releaseCalls()[0].body.prerelease, false)
    assert.equal(releaseCalls()[0].body.target_commitish, 'main')
    assert.equal(releaseCalls()[0].body.body, '发布说明')

    const again = await host.call('/release/confirm', 'POST', { id: draftId, confirmed: true })
    assert.equal(again.status, 409)
    assert.equal(releaseCalls().length, 1, '不能重复发布')

    const discard = await host.call('/release/discard', 'POST', { id: draftId })
    assert.equal(discard.status, 200)
    const after = await host.call('/release/confirm', 'POST', { id: draftId, confirmed: true })
    assert.equal(after.status, 404)
  } finally {
    host.dispose()
    mock.server.close()
  }
})

test('仓库不存在 / 没有写权限 / 方法不对 的错误路径', async () => {
  const mock = await startMock()
  const host = makeHost(mock.port)
  try {
    await host.call('/auth/token', 'POST', { token: 'tester-token' })
    const missing = await host.call('/release/draft', 'POST', { repo: 'tester/nope' })
    assert.equal(missing.status, 404)
    const statePost = await host.call('/state', 'POST', {})
    assert.equal(statePost.status, 405)
    const logout = await host.call('/auth/logout', 'POST', {})
    assert.equal(logout.status, 200)
    const state = await host.call('/state')
    assert.equal(state.json.authenticated, false)
  } finally {
    host.dispose()
    mock.server.close()
  }
})


test('发布区机制：没有 ~/Github 发布副本时不能准备发布；状态里列出发布区副本', async () => {
  const mock = await startMock()
  const emptyRoot = mkdtempSync(join(tmpdir(), 'gb-empty-area-'))
  const host = makeHost(mock.port, { publishRoot: emptyRoot })
  try {
    await host.call('/auth/token', 'POST', { token: 'tester-token' })
    const state = await host.call('/state')
    assert.equal(state.status, 200)
    assert.equal(state.json.publishArea.exists, true)
    assert.equal(state.json.publishArea.entries.length, 0)
    const blocked = await host.call('/release/draft', 'POST', { repo: 'tester/demo' })
    assert.equal(blocked.status, 412)
    assert.match(blocked.json.error, /发布区副本/)
  } finally {
    host.dispose()
    rmSync(emptyRoot, { recursive: true, force: true })
    mock.server.close()
  }
})
