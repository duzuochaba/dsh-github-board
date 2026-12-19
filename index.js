/**
 * 开源看板 · Host 侧
 *
 * - 只做主界面用的 HTTP 接口（/github-board/*），不注册 Agent 工具、不注入上下文：每步 0 字。
 * - 数据源：GitHub REST API（公开仓库无需授权；自己的仓库与 traffic 数据需要 token）。
 * - token 存在 DSH 的 credentials 服务里（记录键 github-board/default），不进配置文件、不回传浏览器。
 * - 发布永远分两步：prepare（生成草稿，读）→ confirm（用户点了确认才 POST /releases）。
 * - 写操作只有「正式发布一个 Release」；不删除、不改仓库设置。
 */

import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const API = 'https://api.github.com'
const PREFIX = '/github-board'
const CRED_KEY = 'github-board/default'
const UA = 'dsh-github-board'

export const inject = []

function normalizeSettings(input) {
  const raw = input && typeof input === 'object' ? input : {}
  const num = (value, fallback, min, max) => {
    const n = Number(value)
    if (!Number.isFinite(n)) return fallback
    return Math.min(max, Math.max(min, Math.floor(n)))
  }
  const user = typeof raw.user === 'string' && raw.user.trim() ? raw.user.trim() : 'duzuochaba'
  return {
    user,
    cacheSeconds: num(raw.cacheSeconds, 90, 10, 3600),
    trafficSeconds: num(raw.trafficSeconds, 600, 60, 24 * 3600),
    trafficTop: num(raw.trafficTop, 12, 0, 40),
    timeoutMs: num(raw.timeoutMs, 20000, 3000, 60000),
    // 仅供测试/自托管改网关；默认 GitHub 官方 API。
    apiBase: typeof raw.apiBase === 'string' && /^https?:\/\//.test(raw.apiBase) ? raw.apiBase.replace(/\/+$/, '') : API,
    // 对外发布区：GitHub 上的公开快照都从这里的独立文件夹来，和 ~/智能体/插件 里的在用版本分开。
    publishRoot: typeof raw.publishRoot === 'string' && raw.publishRoot.trim() ? raw.publishRoot.trim() : '~/Github',
    requirePublishArea: raw.requirePublishArea !== false,
  }
}

function expandHome(input) {
  const value = String(input || '').trim()
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return join(homedir(), value.slice(2))
  return value
}

/** 扫描对外发布区：每个带 package.json 的直接子目录就是一份公开快照。 */
async function scanPublishArea(publishRoot) {
  const root = expandHome(publishRoot)
  let dirents
  try {
    dirents = readdirSync(root, { withFileTypes: true })
  } catch {
    return { root: publishRoot, exists: false, entries: [] }
  }
  const entries = []
  for (const dirent of dirents) {
    if (!dirent.isDirectory() || dirent.name.startsWith('.')) continue
    const dir = join(root, dirent.name)
    let pkg
    try {
      pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    } catch {
      continue
    }
    if (!pkg || typeof pkg !== 'object') continue
    let commit = ''
    let branch = ''
    let commitAt = ''
    let dirty = false
    const git = (args) => execFileAsync('git', ['-C', dir, ...args], { timeout: 5000, maxBuffer: 256 * 1024 })
    const parts = await Promise.allSettled([
      git(['rev-parse', '--short', 'HEAD']),
      git(['rev-parse', '--abbrev-ref', 'HEAD']),
      git(['log', '-1', '--format=%cI']),
      git(['status', '--porcelain']),
    ])
    const stdout = (i) => (parts[i].status === 'fulfilled' ? String(parts[i].value.stdout || '').trim() : '')
    commit = stdout(0)
    branch = stdout(1)
    commitAt = stdout(2)
    dirty = stdout(3).length > 0
    entries.push({
      dir: dirent.name,
      path: `${publishRoot.replace(/\/+$/, '')}/${dirent.name}`,
      packageName: typeof pkg.name === 'string' ? pkg.name : '',
      version: typeof pkg.version === 'string' ? pkg.version : '',
      description: typeof pkg.description === 'string' ? pkg.description : '',
      hasGit: existsSync(join(dir, '.git')),
      commit,
      branch,
      commitAt,
      dirty,
    })
  }
  entries.sort((a, b) => a.dir.localeCompare(b.dir))
  return { root: publishRoot, exists: true, entries }
}

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function ghMessage(result, fallback) {
  const message = result && result.json && typeof result.json.message === 'string' ? result.json.message : ''
  return message || fallback || 'GitHub 接口失败'
}

function ghFailure(result, fallback) {
  const status = result ? result.status : 0
  const message = ghMessage(result, fallback)
  if (status === 401) return httpError(401, 'GitHub 授权已失效，请重新授权。')
  if (status === 403) {
    const remaining = result.headers ? result.headers.get('x-ratelimit-remaining') : null
    if (remaining === '0') {
      const reset = Number(result.headers.get('x-ratelimit-reset') || 0)
      const when = reset ? new Date(reset * 1000).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '稍后'
      return httpError(429, `GitHub API 次数用完了，${when} 之后恢复。`)
    }
    return httpError(403, `没有权限：${message}`)
  }
  if (status === 404) return httpError(404, `GitHub 找不到：${message}`)
  if (status === 422) return httpError(422, `GitHub 不接受这次提交：${message}`)
  if (status === 429) return httpError(429, '请求太频繁，缓一会儿再试。')
  return httpError(502, `GitHub 返回 ${status}：${message}`)
}

function rateFrom(headers) {
  if (!headers) return null
  const remaining = headers.get('x-ratelimit-remaining')
  if (remaining === null) return null
  const number = (key) => {
    const value = headers.get(key)
    const n = Number(value)
    return Number.isFinite(n) ? n : 0
  }
  return {
    limit: number('x-ratelimit-limit'),
    remaining: number('x-ratelimit-remaining'),
    resetAt: number('x-ratelimit-reset') * 1000,
  }
}

function pickUser(user) {
  return {
    login: user.login || '',
    name: user.name || '',
    avatar_url: user.avatar_url || '',
    html_url: user.html_url || (user.login ? `https://github.com/${user.login}` : ''),
    public_repos: user.public_repos ?? 0,
    followers: user.followers ?? 0,
    bio: user.bio || '',
  }
}

function normalizeRepo(repo) {
  return {
    id: repo.id,
    name: repo.name,
    full_name: repo.full_name,
    owner: repo.owner && repo.owner.login ? repo.owner.login : '',
    private: Boolean(repo.private),
    fork: Boolean(repo.fork),
    archived: Boolean(repo.archived),
    html_url: repo.html_url || '',
    description: repo.description || '',
    homepage: repo.homepage || '',
    language: repo.language || '',
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    stargazers_count: repo.stargazers_count ?? 0,
    forks_count: repo.forks_count ?? 0,
    // GitHub REST 里 watchers_count 等于 star 数；真正的「关注」是 subscribers_count。
    subscribers_count: repo.subscribers_count ?? 0,
    open_issues_count: repo.open_issues_count ?? 0,
    default_branch: repo.default_branch || 'main',
    pushed_at: repo.pushed_at || '',
    updated_at: repo.updated_at || '',
    created_at: repo.created_at || '',
    license: repo.license ? { name: repo.license.name || '', spdx_id: repo.license.spdx_id || '' } : null,
    permissions: {
      push: Boolean(repo.permissions && repo.permissions.push),
      admin: Boolean(repo.permissions && repo.permissions.admin),
      pull: Boolean(repo.permissions && repo.permissions.pull),
    },
    visibility: repo.visibility || (repo.private ? 'private' : 'public'),
    size: repo.size ?? 0,
  }
}

function summarizeTraffic(payload, key) {
  if (!payload || typeof payload !== 'object') return null
  const list = Array.isArray(payload[key]) ? payload[key] : []
  return {
    count: payload.count ?? 0,
    uniques: payload.uniques ?? 0,
    daily: list.map((row) => ({ timestamp: row.timestamp || '', count: row.count ?? 0, uniques: row.uniques ?? 0 })),
  }
}

function compareVersions(a, b) {
  const parse = (v) => {
    const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || '').trim())
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
  }
  const x = parse(a)
  const y = parse(b)
  if (!x || !y) return 0
  for (let i = 0; i < 3; i += 1) {
    if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1
  }
  return 0
}

function bumpPatch(version) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(version || '').trim())
  return m ? `${m[1]}.${m[2]}.${Number(m[3]) + 1}` : ''
}

function suggestVersion(latestTag, pkgVersion) {
  if (latestTag) {
    const bumped = bumpPatch(latestTag)
    if (bumped) return bumped
  }
  if (pkgVersion) {
    const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(pkgVersion).trim())
    if (m) return `${m[1]}.${m[2]}.${m[3]}`
  }
  return '0.1.0'
}

export function apply(ctx, config = {}) {
  const settings = normalizeSettings(config)
  const drafts = new Map()
  const trafficCache = new Map()
  const cache = { at: 0, value: null, pending: null }
  const disposers = []

  function credentials() {
    try {
      return typeof ctx.get === 'function' ? ctx.get('credentials') : null
    } catch {
      return null
    }
  }

  function recordValue(record) {
    if (!record) return ''
    if (typeof record === 'string') return record
    if (record.kind === 'api-key') return String(record.key || '')
    return String(record.token || record.value || record.secret || record.apiKey || record.password || '')
  }

  async function readToken() {
    const creds = credentials()
    if (!creds || typeof creds.readRecord !== 'function') return ''
    try {
      return recordValue(await creds.readRecord(CRED_KEY)).trim()
    } catch {
      return ''
    }
  }

  async function saveToken(token) {
    const creds = credentials()
    if (!creds || typeof creds.modifyRecord !== 'function') {
      throw httpError(500, '这台机器没有可用的凭据服务，令牌无处保存。')
    }
    await creds.modifyRecord(CRED_KEY, async () => ({ kind: 'api-key', key: token }))
    cache.at = 0
    cache.value = null
    trafficCache.clear()
  }

  async function clearToken() {
    const creds = credentials()
    if (!creds) return
    try {
      if (typeof creds.deleteRecord === 'function') await creds.deleteRecord(CRED_KEY)
      else if (typeof creds.modifyRecord === 'function') await creds.modifyRecord(CRED_KEY, async () => undefined)
    } catch {
      /* 没存过就不算错 */
    }
    cache.at = 0
    cache.value = null
    trafficCache.clear()
  }

  async function github(path, options = {}) {
    const { token, method = 'GET', body } = options
    const headers = {
      accept: 'application/vnd.github+json',
      'user-agent': UA,
      'x-github-api-version': '2022-11-28',
    }
    if (token) headers.authorization = `Bearer ${token}`
    if (body !== undefined) headers['content-type'] = 'application/json'
    let response
    try {
      response = await fetch(settings.apiBase + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(settings.timeoutMs),
      })
    } catch (error) {
      const reason = error && error.name === 'TimeoutError' ? '超时' : (error && error.message) || '网络错误'
      throw httpError(502, `连不上 GitHub API（${reason}）。`)
    }
    const text = await response.text()
    let json = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = { message: text.slice(0, 300) }
    }
    return { ok: response.ok, status: response.status, json, headers: response.headers }
  }

  async function listUserRepos(token) {
    const collected = []
    let rate = null
    const base = token
      ? '/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member'
      : `/users/${encodeURIComponent(settings.user)}/repos?per_page=100&sort=pushed`
    for (let page = 1; page <= 3; page += 1) {
      const result = await github(`${base}&page=${page}`, { token })
      if (!result.ok) throw ghFailure(result, '读取仓库列表失败')
      if (!Array.isArray(result.json)) break
      if (!rate) rate = rateFrom(result.headers)
      collected.push(...result.json)
      if (result.json.length < 100) break
    }
    return { repos: collected, rate }
  }

  async function trafficFor(token, repos) {
    const out = {}
    const targets = repos.filter((repo) => repo.permissions.push).slice(0, settings.trafficTop)
    for (const repo of targets) {
      const key = repo.full_name
      const hit = trafficCache.get(key)
      if (hit && Date.now() - hit.at < settings.trafficSeconds * 1000) {
        out[key] = hit.value
        continue
      }
      const [views, clones] = await Promise.all([
        github(`/repos/${key}/traffic/views?per=day`, { token }),
        github(`/repos/${key}/traffic/clones?per=day`, { token }),
      ])
      const value = {
        views: views.ok ? summarizeTraffic(views.json, 'views') : null,
        clones: clones.ok ? summarizeTraffic(clones.json, 'clones') : null,
        error: !views.ok ? ghMessage(views, '读取浏览数据失败') : !clones.ok ? ghMessage(clones, '读取克隆数据失败') : '',
        fetchedAt: Date.now(),
      }
      trafficCache.set(key, { at: Date.now(), value })
      out[key] = value
    }
    return out
  }

  async function buildState(force) {
    if (!force && cache.value && Date.now() - cache.at < settings.cacheSeconds * 1000) return cache.value
    if (cache.pending) return cache.pending
    cache.pending = (async () => {
      const token = await readToken()
      let authenticated = false
      let authError = ''
      let profile = null
      let rate = null
      let repos = []
      let scopes = []
      let traffic = null
      if (token) {
        const me = await github('/user', { token })
        if (me.ok) {
          authenticated = true
          profile = pickUser(me.json)
          scopes = String(me.headers.get('x-oauth-scopes') || '')
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean)
          rate = rateFrom(me.headers)
        } else if (me.status === 401) {
          authError = 'GitHub 授权已失效，请重新授权。'
        } else {
          authError = ghMessage(me, '读取 GitHub 账号失败')
        }
      }
      if (authenticated) {
        const listed = await listUserRepos(token)
        repos = listed.repos
        if (!rate) rate = listed.rate
      } else {
        const publicProfile = await github(`/users/${encodeURIComponent(settings.user)}`)
        if (publicProfile.ok) profile = pickUser(publicProfile.json)
        else if (!profile && publicProfile.status !== 404) authError = authError || ghMessage(publicProfile, '读取账号失败')
        const listed = await listUserRepos('')
        repos = listed.repos
        rate = rate || listed.rate
      }
      const normalized = repos.map(normalizeRepo).sort((a, b) => String(b.pushed_at).localeCompare(String(a.pushed_at)))
      if (authenticated) {
        try {
          traffic = await trafficFor(token, normalized)
        } catch (error) {
          traffic = null
          authError = authError || (error && error.message) || ''
        }
      }
      const publishArea = await scanPublishArea(settings.publishRoot)
      const payload = {
        ok: true,
        user: (profile && profile.login) || settings.user,
        authenticated,
        authError,
        scopes,
        account: profile,
        repos: normalized,
        traffic,
        rate,
        publishArea,
        fetchedAt: Date.now(),
      }
      cache.value = payload
      cache.at = Date.now()
      return payload
    })()
    try {
      return await cache.pending
    } finally {
      cache.pending = null
    }
  }

  async function ghCliToken() {
    const env = { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ''}` }
    let stdout = ''
    try {
      const result = await execFileAsync('gh', ['auth', 'token'], { timeout: 15000, env, maxBuffer: 64 * 1024 })
      stdout = String(result.stdout || '')
    } catch {
      throw httpError(400, '没有找到已登录的 GitHub CLI（gh）。先在终端运行 gh auth login。')
    }
    const token = stdout.trim()
    if (!token) throw httpError(400, 'GitHub CLI 没有返回令牌，请先运行 gh auth login。')
    return token
  }

  async function verifyToken(token) {
    const me = await github('/user', { token })
    if (!me.ok) throw ghFailure(me, '这个令牌读不到 GitHub 账号')
    return {
      account: pickUser(me.json),
      scopes: String(me.headers.get('x-oauth-scopes') || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      rate: rateFrom(me.headers),
    }
  }

  async function requireToken() {
    const token = await readToken()
    if (!token) throw httpError(401, '还没有授权：先在面板里连接 GitHub。')
    return token
  }

  async function createDraft(repoName) {
    const token = await requireToken()
    const full = String(repoName || '').trim()
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(full)) throw httpError(400, '仓库名格式不对。')
    const repoResult = await github(`/repos/${full}`, { token })
    if (!repoResult.ok) throw ghFailure(repoResult, '读不到这个仓库')
    const repo = normalizeRepo(repoResult.json)
    if (!repo.permissions.push) throw httpError(403, '你在这个仓库上没有写权限，不能准备发布。')

    const publishArea = await scanPublishArea(settings.publishRoot)
    const localEntry = publishArea.entries.find((entry) => entry.dir === repo.name || entry.packageName === repo.name) || null
    if (settings.requirePublishArea && !localEntry) {
      throw httpError(412, `没有找到发布区副本：先在 ${settings.publishRoot}/${repo.name} 建立公开副本（和 ~/智能体/插件 的在用版本分开，公开副本可以落后）。`)
    }
    const localCopy = localEntry ? { ...localEntry } : null

    const [releasesResult, commitsResult, pkgResult, readmeResult] = await Promise.all([
      github(`/repos/${full}/releases?per_page=1`, { token }),
      github(`/repos/${full}/commits?per_page=20&sha=${encodeURIComponent(repo.default_branch)}`, { token }),
      github(`/repos/${full}/contents/package.json`, { token }),
      github(`/repos/${full}/readme`, { token }),
    ])

    const rawLatest = Array.isArray(releasesResult.json) && releasesResult.json[0] ? releasesResult.json[0] : null
    const latestRelease = rawLatest
      ? {
          tag_name: rawLatest.tag_name || '',
          name: rawLatest.name || '',
          html_url: rawLatest.html_url || '',
          published_at: rawLatest.published_at || '',
        }
      : null

    let pkgVersion = ''
    if (pkgResult.ok && pkgResult.json && typeof pkgResult.json.content === 'string') {
      try {
        const parsed = JSON.parse(Buffer.from(pkgResult.json.content, 'base64').toString('utf8'))
        if (parsed && typeof parsed.version === 'string') pkgVersion = parsed.version
      } catch {
        /* package.json 不是合法 JSON 也不挡着发布 */
      }
    }

    const rawCommits = Array.isArray(commitsResult.json) ? commitsResult.json : []
    const commits = rawCommits.slice(0, 20).map((item) => ({
      sha: item.sha || '',
      shortSha: String(item.sha || '').slice(0, 7),
      message: String((item.commit && item.commit.message) || '').split('\n')[0].slice(0, 200),
      author: (item.commit && item.commit.author && item.commit.author.name) || (item.author && item.author.login) || '',
      date: (item.commit && item.commit.author && item.commit.author.date) || '',
      url: item.html_url || '',
    }))

    const sinceAt = latestRelease && latestRelease.published_at ? Date.parse(latestRelease.published_at) : 0
    const sinceCommits = sinceAt
      ? commits.filter((item) => (Date.parse(item.date) || 0) > sinceAt)
      : commits
    const shownCommits = (sinceCommits.length ? sinceCommits : commits.slice(0, 5)).slice(0, 10)
    const notes = shownCommits.length
      ? shownCommits.map((item) => `- ${item.message}（${item.shortSha}）`).join('\n')
      : '- 本次发布'

    const checks = [
      { key: 'description', label: '仓库简介', ok: Boolean(repo.description), hint: '在仓库首页 About 里写一句简介' },
      { key: 'license', label: '开源许可证', ok: Boolean(repo.license && repo.license.spdx_id), hint: '加一个 LICENSE（推荐 MIT）' },
      { key: 'topics', label: '话题标签', ok: repo.topics.length > 0, hint: '加 dsh-plugin、deepseek-harness 等话题' },
      { key: 'readme', label: 'README', ok: readmeResult.ok, hint: '写清是什么、截图、怎么装' },
      { key: 'public', label: '公开仓库', ok: !repo.private, hint: '开源前仓库要是公开的' },
      { key: 'publishArea', label: '发布区副本', ok: Boolean(localEntry && !localEntry.dirty), hint: `在 ${settings.publishRoot}/${repo.name} 准备公开副本并提交（公开副本可以落后于在用版本）` },
    ]

    const version = suggestVersion(latestRelease && latestRelease.tag_name, pkgVersion)
    const draft = {
      id: randomUUID(),
      status: 'draft',
      createdAt: Date.now(),
      branch: repo.default_branch,
      version,
      tag: `v${version}`,
      title: `${repo.name} v${version}`,
      body: `## 本次变更\n${notes}\n`,
      repo: {
        full_name: repo.full_name,
        name: repo.name,
        html_url: repo.html_url,
        description: repo.description,
        default_branch: repo.default_branch,
        private: repo.private,
        license: repo.license,
        topics: repo.topics,
        stargazers_count: repo.stargazers_count,
        forks_count: repo.forks_count,
      },
      latestRelease,
      pkgVersion,
      commits: shownCommits,
      checks,
      localCopy,
    }
    drafts.set(draft.id, draft)
    // 两小时没用过的草稿清掉，别让内存一直涨。
    const cutoff = Date.now() - 2 * 60 * 60 * 1000
    for (const [id, value] of drafts) {
      if (value.createdAt < cutoff) drafts.delete(id)
    }
    return draft
  }

  function publicDraft(draft) {
    const { status, ...rest } = draft
    return { ...rest, status: draft.status || 'draft' }
  }

  async function confirmRelease(input) {
    const id = String((input && input.id) || '')
    const draft = drafts.get(id)
    if (!draft) throw httpError(404, '发布草稿不存在，可能已经被取消。')
    if (draft.status !== 'draft') throw httpError(409, draft.status === 'published' ? '这份草稿已经发布过了。' : '这份草稿正在发布中。')
    if (settings.requirePublishArea && !draft.localCopy) throw httpError(412, '没有发布区副本，不能发布。')
    if (input.confirmed !== true) throw httpError(400, '没有拿到你的确认，不会发布。')

    const tag = String(input.tag ?? draft.tag).trim()
    const title = String(input.title ?? draft.title).trim()
    const body = String(input.body ?? draft.body)
    if (!tag) throw httpError(400, '标签（tag）不能为空。')
    if (!/^[A-Za-z0-9_.\/-]+$/.test(tag)) throw httpError(400, '标签只能包含字母、数字、. _ - /')
    if (!title) throw httpError(400, '发布标题不能为空。')
    if (title.length > 200) throw httpError(400, '发布标题不能超过 200 字。')
    if (body.length > 20000) throw httpError(400, '发布说明不能超过 20000 字。')

    const token = await requireToken()
    draft.status = 'publishing'
    const result = await github(`/repos/${draft.repo.full_name}/releases`, {
      token,
      method: 'POST',
      body: {
        tag_name: tag,
        target_commitish: draft.branch,
        name: title,
        body,
        draft: false,
        prerelease: false,
      },
    })
    if (!result.ok) {
      draft.status = 'draft'
      throw ghFailure(result, '发布失败')
    }
    draft.status = 'published'
    draft.confirmed = { tag, title, body, confirmedAt: Date.now() }
    draft.release = {
      id: result.json.id,
      html_url: result.json.html_url || '',
      tag_name: result.json.tag_name || tag,
      name: result.json.name || title,
      published_at: result.json.published_at || '',
    }
    cache.at = 0
    trafficCache.clear()
    return draft.release
  }

  function sendJson(response, status, payload) {
    response.writeHead(status, {
      'cache-control': 'no-store',
      'content-type': 'application/json; charset=utf-8',
    })
    response.end(JSON.stringify(payload))
  }

  async function respond(response, work) {
    try {
      const payload = await work()
      sendJson(response, 200, payload)
    } catch (error) {
      const status = error && error.status ? error.status : 500
      sendJson(response, status, { ok: false, error: (error && error.message) || '出错了' })
    }
  }

  async function readJson(request) {
    if (request.method !== 'POST') throw httpError(405, '这个接口只接受 POST。')
    const chunks = []
    let size = 0
    for await (const chunk of request) {
      size += chunk.length
      if (size > 256 * 1024) throw httpError(413, '请求体太大了。')
      chunks.push(chunk)
    }
    if (!chunks.length) return {}
    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      throw httpError(400, '请求体不是合法的 JSON。')
    }
  }

  function queryOf(request) {
    return new URL(typeof request.url === 'string' ? request.url : '/', 'http://localhost')
  }

  try {
    ctx.inject(['webServer'], (child) => {
      const releases = []
      const add = (route) => {
        try {
          releases.push(child.webServer.register(route))
        } catch (error) {
          console.warn('[github-board] 注册接口失败：', route.path, error)
        }
      }

      add({
        kind: 'exact',
        path: `${PREFIX}/state`,
        handler: (request, response) =>
          respond(response, async () => {
            if (request.method !== 'GET') throw httpError(405, '只接受 GET。')
            const query = queryOf(request)
            const force = query.searchParams.get('refresh') === '1'
            return buildState(force)
          }),
      })

      add({
        kind: 'exact',
        path: `${PREFIX}/auth/token`,
        handler: (request, response) =>
          respond(response, async () => {
            const body = await readJson(request)
            const token = String(body.token || '').trim()
            if (!token) throw httpError(400, '令牌不能为空。')
            const verified = await verifyToken(token)
            await saveToken(token)
            return { ok: true, ...verified, state: await buildState(true) }
          }),
      })

      add({
        kind: 'exact',
        path: `${PREFIX}/auth/gh-cli`,
        handler: (request, response) =>
          respond(response, async () => {
            if (request.method !== 'POST') throw httpError(405, '只接受 POST。')
            const token = await ghCliToken()
            const verified = await verifyToken(token)
            await saveToken(token)
            return { ok: true, ...verified, state: await buildState(true) }
          }),
      })

      add({
        kind: 'exact',
        path: `${PREFIX}/auth/logout`,
        handler: (request, response) =>
          respond(response, async () => {
            if (request.method !== 'POST') throw httpError(405, '只接受 POST。')
            await clearToken()
            return { ok: true }
          }),
      })

      add({
        kind: 'exact',
        path: `${PREFIX}/release/draft`,
        handler: (request, response) =>
          respond(response, async () => {
            const body = await readJson(request)
            const draft = await createDraft(body.repo)
            return { ok: true, draft: publicDraft(draft) }
          }),
      })

      add({
        kind: 'exact',
        path: `${PREFIX}/release/confirm`,
        handler: (request, response) =>
          respond(response, async () => {
            const body = await readJson(request)
            const release = await confirmRelease(body)
            return { ok: true, release }
          }),
      })

      add({
        kind: 'exact',
        path: `${PREFIX}/release/discard`,
        handler: (request, response) =>
          respond(response, async () => {
            const body = await readJson(request)
            const id = String(body.id || '')
            if (id) drafts.delete(id)
            return { ok: true }
          }),
      })

      return () => {
        for (const release of releases.splice(0)) {
          try {
            release()
          } catch {
            /* 卸载时忽略清理错误 */
          }
        }
      }
    })
  } catch (error) {
    console.warn('[github-board] 无法注册 HTTP 接口：', error)
  }

  return () => {
    drafts.clear()
    trafficCache.clear()
    for (const dispose of disposers.splice(0)) {
      try {
        dispose()
      } catch {
        /* ignore */
      }
    }
  }
}
