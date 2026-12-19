/**
 * 开源看板 · Client 侧
 *
 * 主界面「开源看板」：账号概览 → 仓库卡片（Star / Fork / 14 天浏览 / 克隆）→ 准备发布
 * → 发布前确认（草稿可改）→ 点「确认发布」才发 Release。
 * 所有数据来自 Host 的 /github-board/* 接口；浏览器拿不到 token。
 */
window.__ModuleLoader__.load({
  id: 'dsh-github-board',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'githubBoard'
    const PANEL = 'github-board'

    /* ------------------------------------------------------------ 文案 */

    const zh = {
      title: '开源看板',
      subtitle: 'GitHub 仓库 · Star · 浏览数据 · 发布前确认',
      refresh: '刷新',
      refreshing: '刷新中…',
      updated: '更新于 {time}',
      loading: '正在读取 GitHub…',
      loadFailed: '读取失败：{msg}',
      retry: '重试',
      publicOnly: '仅公开数据',
      connected: '已连接 GitHub',
      connectedHint: '权限：{scopes}',
      disconnect: '断开授权',
      disconnecting: '正在断开…',
      authTitle: '连接 GitHub，解锁完整看板',
      authBody: '不授权时只能看到公开仓库和 Star。要看到 14 天浏览 / 克隆数据，并给仓库「准备发布」，需要连接你的 GitHub 账号。',
      authGh: '读取本机 GitHub CLI 登录',
      authGhHint: '已用 gh auth login 登录过，点这个即可。',
      authTokenShow: '改用 GitHub Token',
      authTokenHide: '收起 Token 输入',
      authTokenPlaceholder: 'ghp_… 或 github_pat_…',
      authTokenSave: '保存并连接',
      authTokenHint: '令牌只存进本机 DSH 凭据，不回传浏览器；需要 repo 权限（浏览 / 克隆数据还要对仓库有推送权限）。',
      authWorking: '正在连接…',
      authPrivacy: '令牌不会显示在这页，也不会写入仓库。',
      authError: '连接失败：{msg}',
      kpiRepos: '仓库',
      kpiStars: 'Star 总数',
      kpiForks: 'Fork 总数',
      kpiViews: '14 天浏览',
      kpiViewsNoAuth: '授权后可见',
      kpiViewsHint: 'GitHub 只给仓库管理员看',
      reposTitle: '仓库',
      reposCount: '{n} 个',
      filterPlaceholder: '按名字、语言、话题筛选…',
      filterAll: '全部',
      filterPublic: '公开',
      filterPrivate: '私有',
      noDescription: '（没有简介）',
      btnOpenGithub: '在 GitHub 查看 ↗',
      btnPrepare: '准备发布',
      preparing: '正在准备草稿…',
      statStar: 'Star',
      statFork: 'Fork',
      statViews: '14 天浏览',
      statClones: '14 天克隆',
      public: '公开',
      private: '私有',
      updatedOn: '更新于 {date}',
      draftTitle: '发布前确认',
      draftBack: '← 返回仓库列表',
      draftHint: '下面是将要发布的内容。在你点「确认发布」之前，什么都不会发出去。',
      draftTag: '版本标签（tag）',
      draftName: '发布标题',
      draftBody: '发布说明（Markdown）',
      draftChecks: '开源检查清单',
      draftCommits: '本次包含的提交（上次发布之后）',
      draftCommitsEmpty: '没有找到符合的提交，发布说明用了最近几条提交。',
      draftLatest: '上一次发布：{tag} · {date}',
      draftFirstRelease: '这是这个仓库的第一次发布。',
      draftConfirmNote: '将在 {repo} 创建正式 Release「{tag}」：会在默认分支的最新提交上打 tag；发布后不会自动撤回。',
      draftAck: '我已核对标签、标题和发布说明',
      draftConfirm: '确认发布 {tag}',
      draftPublishing: '正在发布…',
      draftCancel: '取消',
      draftSuccessTitle: '已发布',
      draftSuccessLink: '在 GitHub 查看 Release ↗',
      draftSuccessBack: '继续看仓库',
      draftError: '操作失败：{msg}',
      emptyTitle: '没有匹配的仓库',
      emptyBody: '换个筛选或清空搜索。',
      noRepos: '这个账号还没有可显示的仓库。',
      footerNote: '开源看板 · 数据来自 GitHub API；浏览 / 克隆数据是最近 14 天，只对仓库管理员可见。',
      apiRemaining: 'GitHub API 剩余 {n} / {limit}',
      authNeeded: '需要先连接 GitHub',
      areaTitle: '发布区副本',
      areaNote: '这里是公开快照，独立于「智能体/插件」里的在用版本；公开版可以落后。',
      areaCount: '{n} 份',
      areaEmpty: '发布区还没有带 package.json 的副本文件夹。',
      areaDirty: '有未提交修改',
      areaCommit: '提交 {commit}',
      areaAria: '发布区副本列表',
      draftLocal: '发布区副本',
      draftLocalMeta: 'v{v} · {commit}{dirty}',
      draftLocalMissing: '未找到发布区副本（已禁止发布）',
      draftLocalDirty: '有未提交修改',
      loadingAria: '加载中',
    }

    const en = {
      title: 'Open-source board',
      subtitle: 'GitHub repositories · Stars · Traffic · Pre-publish review',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      updated: 'Updated {time}',
      loading: 'Reading GitHub…',
      loadFailed: 'Could not load: {msg}',
      retry: 'Retry',
      publicOnly: 'Public data only',
      connected: 'GitHub connected',
      connectedHint: 'Scopes: {scopes}',
      disconnect: 'Disconnect',
      disconnecting: 'Disconnecting…',
      authTitle: 'Connect GitHub to unlock the full board',
      authBody: 'Without authorization you see public repositories and stars. To see 14-day views / clones and prepare a release, connect your GitHub account.',
      authGh: 'Read local GitHub CLI sign-in',
      authGhHint: 'If gh auth login has been run on this machine, click this.',
      authTokenShow: 'Use a GitHub token instead',
      authTokenHide: 'Hide token field',
      authTokenPlaceholder: 'ghp_… or github_pat_…',
      authTokenSave: 'Save and connect',
      authTokenHint: 'The token is stored in local DSH credentials only and never sent back to the browser. It needs repo scope (push access for traffic data).',
      authWorking: 'Connecting…',
      authPrivacy: 'The token is never shown on this page and never written to any repository.',
      authError: 'Could not connect: {msg}',
      kpiRepos: 'Repositories',
      kpiStars: 'Total stars',
      kpiForks: 'Total forks',
      kpiViews: '14-day views',
      kpiViewsNoAuth: 'After connecting',
      kpiViewsHint: 'Visible to repository admins only',
      reposTitle: 'Repositories',
      reposCount: '{n} repos',
      filterPlaceholder: 'Filter by name, language, topic…',
      filterAll: 'All',
      filterPublic: 'Public',
      filterPrivate: 'Private',
      noDescription: '(no description)',
      btnOpenGithub: 'Open on GitHub ↗',
      btnPrepare: 'Prepare release',
      preparing: 'Preparing draft…',
      statStar: 'Stars',
      statFork: 'Forks',
      statViews: '14-day views',
      statClones: '14-day clones',
      public: 'Public',
      private: 'Private',
      updatedOn: 'Updated {date}',
      draftTitle: 'Pre-publish review',
      draftBack: '← Back to repositories',
      draftHint: 'This is exactly what will be published. Nothing goes out until you click Confirm publish.',
      draftTag: 'Version tag',
      draftName: 'Release title',
      draftBody: 'Release notes (Markdown)',
      draftChecks: 'Open-source checklist',
      draftCommits: 'Commits included (since the last release)',
      draftCommitsEmpty: 'No matching commits; release notes use the latest commits.',
      draftLatest: 'Last release: {tag} · {date}',
      draftFirstRelease: 'This is the first release for this repository.',
      draftConfirmNote: 'Creates a public Release “{tag}” in {repo}: tags the latest commit on the default branch. It will not be withdrawn automatically.',
      draftAck: 'I have checked the tag, title, and release notes',
      draftConfirm: 'Confirm publish {tag}',
      draftPublishing: 'Publishing…',
      draftCancel: 'Cancel',
      draftSuccessTitle: 'Published',
      draftSuccessLink: 'View the Release on GitHub ↗',
      draftSuccessBack: 'Back to repositories',
      draftError: 'Action failed: {msg}',
      emptyTitle: 'No matching repositories',
      emptyBody: 'Change the filter or clear the search.',
      noRepos: 'This account has no repositories to show.',
      footerNote: 'Open-source board · data from the GitHub API; views / clones cover the last 14 days and are visible to repository admins only.',
      apiRemaining: 'GitHub API remaining {n} / {limit}',
      areaTitle: 'Publish-area copies',
      areaNote: 'Public snapshots live here, separate from the in-use plugins under 智能体/插件; the public copy may lag behind.',
      areaCount: '{n} copies',
      areaEmpty: 'No copy folders with package.json in the publish area yet.',
      areaDirty: 'uncommitted changes',
      areaCommit: 'commit {commit}',
      areaAria: 'Publish-area copies list',
      draftLocal: 'Publish-area copy',
      draftLocalMeta: 'v{v} · {commit}{dirty}',
      draftLocalMissing: 'No publish-area copy found (publishing blocked)',
      draftLocalDirty: 'uncommitted changes',
      authNeeded: 'Connect GitHub first',
    }

    function fill(text, vars) {
      let out = String(text)
      if (vars) {
        for (const key of Object.keys(vars)) out = out.split(`{${key}}`).join(String(vars[key]))
      }
      return out
    }

    function localeOf(t) {
      try {
        return t('title') === en.title ? 'en' : 'zh'
      } catch {
        return 'zh'
      }
    }

    function formatDate(iso, lang) {
      if (!iso) return '—'
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return '—'
      try {
        return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'zh-CN', { year: 'numeric', month: 'short', day: 'numeric' }).format(date)
      } catch {
        return String(iso).slice(0, 10)
      }
    }

    function formatClock(ms, lang) {
      if (!ms) return '—'
      const date = new Date(ms)
      if (Number.isNaN(date.getTime())) return '—'
      try {
        return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date)
      } catch {
        return String(ms)
      }
    }

    /* ------------------------------------------------------------ 网络 */

    function urlOf(path) {
      try {
        const url = new URL(path, document.baseURI)
        return url.pathname + url.search
      } catch {
        return path
      }
    }

    async function requestJson(path, options) {
      let response
      try {
        response = await fetch(urlOf(path), { ...(options || {}), cache: 'no-store' })
      } catch (error) {
        throw new Error((error && error.message) || 'network error')
      }
      let payload = null
      try {
        payload = await response.json()
      } catch {
        /* 非 JSON 响应按 HTTP 状态处理 */
      }
      if (!response.ok || !payload || payload.ok === false) {
        throw new Error((payload && payload.error) || `HTTP ${response.status}`)
      }
      return payload
    }

    function post(path, body) {
      return requestJson(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      })
    }

    /* ------------------------------------------------------------ 图标 */

    function BoardIcon(props) {
      const size = (props && props.size) || 16
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
        h('rect', { x: 3, y: 12, width: 4, height: 8, rx: 1, fill: 'currentColor', opacity: 0.5 }),
        h('rect', { x: 10, y: 7, width: 4, height: 13, rx: 1, fill: 'currentColor', opacity: 0.78 }),
        h('rect', { x: 17, y: 3, width: 4, height: 17, rx: 1, fill: 'currentColor' }),
      )
    }

    /* ------------------------------------------------------------ 小组件 */

    function AccountAvatar(props) {
      const { url, login } = props
      const [failed, setFailed] = React.useState(false)
      React.useEffect(() => {
        setFailed(false)
      }, [url])
      if (url && !failed) {
        return h('img', {
          className: 'gb-avatar',
          src: url,
          alt: '',
          width: 40,
          height: 40,
          referrerPolicy: 'no-referrer',
          onError: () => setFailed(true),
        })
      }
      return h('div', { className: 'gb-avatar gb-avatar-fallback', 'aria-hidden': 'true' }, String(login || '?').slice(0, 1).toUpperCase())
    }

    function Kpi(props) {
      return h(
        'div',
        { className: 'gb-kpi' },
        h('div', { className: 'gb-kpi-label' }, props.label),
        h('div', { className: 'gb-kpi-num' }, props.value),
        props.hint ? h('div', { className: 'gb-kpi-hint' }, props.hint) : null,
      )
    }

    function RepoCard(props) {
      const { t, lang, repo, traffic, onPrepare, busy } = props
      const views = traffic && traffic.views ? traffic.views : null
      const clones = traffic && traffic.clones ? traffic.clones : null
      const hasPush = Boolean(repo.permissions && repo.permissions.push)
      const metaParts = []
      if (repo.language) metaParts.push(repo.language)
      metaParts.push(fill(t('updatedOn'), { date: formatDate(repo.pushed_at, lang) }))
      if (repo.archived) metaParts.push('archived')

      return h(
        'article',
        { className: 'gb-repo' },
        h(
          'div',
          { className: 'gb-repo-top' },
          h('a', { className: 'gb-repo-name', href: repo.html_url, target: '_blank', rel: 'noreferrer noopener' }, repo.name),
          h('span', { className: 'gb-chip' }, repo.private ? t('private') : t('public')),
          repo.fork ? h('span', { className: 'gb-chip' }, 'fork') : null,
        ),
        h('p', { className: 'gb-repo-desc' }, repo.description || t('noDescription')),
        h(
          'div',
          { className: 'gb-repo-stats' },
          h('span', { title: t('statStar') }, '★ ', h('b', null, repo.stargazers_count)),
          h('span', { title: t('statFork') }, '⑂ ', h('b', null, repo.forks_count)),
          h('span', { title: t('statViews') }, '◉ ', h('b', null, views ? views.count : '—')),
          h('span', { title: t('statClones') }, '⇣ ', h('b', null, clones ? clones.count : '—')),
        ),
        traffic && traffic.error && !views ? h('div', { className: 'gb-repo-note', role: 'note' }, traffic.error) : null,
        h('div', { className: 'gb-repo-meta' }, metaParts.join(' · ')),
        repo.topics && repo.topics.length
          ? h('div', { className: 'gb-topics' }, repo.topics.slice(0, 5).map((topic) => h('span', { className: 'gb-topic', key: topic }, `#${topic}`)))
          : null,
        h(
          'div',
          { className: 'gb-repo-foot' },
          hasPush
            ? h(
                'button',
                { type: 'button', className: 'gb-btn gb-btn-primary', disabled: Boolean(busy), onClick: () => onPrepare(repo) },
                busy ? t('preparing') : t('btnPrepare'),
              )
            : null,
          h('a', { className: 'gb-link', href: repo.html_url, target: '_blank', rel: 'noreferrer noopener' }, t('btnOpenGithub')),
        ),
      )
    }

    /* ------------------------------------------------------------ 主界面 */

    function BoardMain(props) {
      const t = props.t
      const lang = localeOf(t)

      const [data, setData] = React.useState(null)
      const [loading, setLoading] = React.useState(true)
      const [refreshing, setRefreshing] = React.useState(false)
      const [error, setError] = React.useState('')
      const [filter, setFilter] = React.useState('all')
      const [query, setQuery] = React.useState('')

      const [authOpen, setAuthOpen] = React.useState(false)
      const [tokenInput, setTokenInput] = React.useState('')
      const [authBusy, setAuthBusy] = React.useState('')
      const [authError, setAuthError] = React.useState('')

      const [draft, setDraft] = React.useState(null)
      const [draftBusy, setDraftBusy] = React.useState('')
      const [draftError, setDraftError] = React.useState('')
      const [ack, setAck] = React.useState(false)
      const [publishing, setPublishing] = React.useState(false)
      const [release, setRelease] = React.useState(null)

      const load = React.useCallback(async (force) => {
        try {
          if (force) setRefreshing(true)
          else setLoading(true)
          const payload = await requestJson(`/github-board/state${force ? '?refresh=1' : ''}`)
          setData(payload)
          setError('')
        } catch (err) {
          setError((err && err.message) || 'error')
        } finally {
          setLoading(false)
          setRefreshing(false)
        }
      }, [])

      React.useEffect(() => {
        load(false)
      }, [load])

      const connectGh = async () => {
        setAuthBusy('gh')
        setAuthError('')
        try {
          const result = await post('/github-board/auth/gh-cli', {})
          if (result.state) setData(result.state)
          else await load(true)
          setAuthOpen(false)
        } catch (err) {
          setAuthError((err && err.message) || 'error')
        } finally {
          setAuthBusy('')
        }
      }

      const connectToken = async () => {
        const token = tokenInput.trim()
        if (!token) {
          setAuthError(fill(t('authError'), { msg: ' ' }))
          return
        }
        setAuthBusy('token')
        setAuthError('')
        try {
          const result = await post('/github-board/auth/token', { token })
          if (result.state) setData(result.state)
          else await load(true)
          setTokenInput('')
          setAuthOpen(false)
        } catch (err) {
          setAuthError((err && err.message) || 'error')
        } finally {
          setAuthBusy('')
        }
      }

      const disconnect = async () => {
        setAuthBusy('logout')
        setAuthError('')
        try {
          await post('/github-board/auth/logout', {})
          await load(true)
        } catch (err) {
          setAuthError((err && err.message) || 'error')
        } finally {
          setAuthBusy('')
        }
      }

      const openDraft = async (repo) => {
        setDraftBusy(repo.full_name)
        setDraftError('')
        setRelease(null)
        try {
          const result = await post('/github-board/release/draft', { repo: repo.full_name })
          setDraft(result.draft)
          setAck(false)
        } catch (err) {
          setDraftError((err && err.message) || 'error')
        } finally {
          setDraftBusy('')
        }
      }

      const editDraft = (patch) => {
        setDraft((current) => (current ? { ...current, ...patch } : current))
        setAck(false)
      }

      const discardDraft = async () => {
        if (!draft) return
        const id = draft.id
        setDraft(null)
        setDraftError('')
        setAck(false)
        try {
          await post('/github-board/release/discard', { id })
        } catch {
          /* 草稿存在内存里，丢弃失败也不影响当前界面 */
        }
      }

      const confirmDraft = async () => {
        if (!draft || !ack || publishing) return
        setPublishing(true)
        setDraftError('')
        try {
          const result = await post('/github-board/release/confirm', {
            id: draft.id,
            tag: draft.tag,
            title: draft.title,
            body: draft.body,
            confirmed: true,
          })
          setRelease(result.release)
          setDraft(null)
          setAck(false)
          await load(true)
        } catch (err) {
          setDraftError((err && err.message) || 'error')
        } finally {
          setPublishing(false)
        }
      }

      const repos = (data && data.repos) || []
      const traffic = (data && data.traffic) || null
      const authenticated = Boolean(data && data.authenticated)
      const totalStars = repos.reduce((sum, repo) => sum + (repo.stargazers_count || 0), 0)
      const totalForks = repos.reduce((sum, repo) => sum + (repo.forks_count || 0), 0)
      const views14 = traffic ? Object.values(traffic).reduce((sum, row) => sum + ((row && row.views && row.views.count) || 0), 0) : null

      const needle = query.trim().toLowerCase()
      const visible = repos.filter((repo) => {
        if (filter === 'public' && repo.private) return false
        if (filter === 'private' && !repo.private) return false
        if (!needle) return true
        return [repo.name, repo.description, repo.language, ...(repo.topics || [])].join(' ').toLowerCase().includes(needle)
      })

      const scopesText = data && data.scopes && data.scopes.length ? data.scopes.join(', ') : '—'
      const publishArea = (data && data.publishArea) || { root: '', entries: [] }
      const areaEntries = Array.isArray(publishArea.entries) ? publishArea.entries : []

      /* ------------------------------------------------------ 发布前确认视图 */

      if (draft) {
        const confirmDisabled = !ack || publishing || !draft.tag.trim() || !draft.title.trim()
        return h(
          'div',
          { className: 'gb-root' },
          h('style', null, CSS),
          h(
            'div',
            { className: 'gb-wrap' },
            h('button', { type: 'button', className: 'gb-link gb-back', onClick: discardDraft, disabled: publishing }, t('draftBack')),
            h(
              'header',
              { className: 'gb-head' },
              h('div', null, h('h1', { className: 'gb-h1' }, t('draftTitle')), h('div', { className: 'gb-sub' }, draft.repo.full_name)),
            ),
            h('div', { className: 'gb-alert gb-alert-info', role: 'note' }, t('draftHint')),
            draftError ? h('div', { className: 'gb-alert gb-alert-error', role: 'alert' }, fill(t('draftError'), { msg: draftError })) : null,
            h(
              'section',
              { className: 'gb-card gb-draft-form' },
              h('label', { className: 'gb-field' }, h('span', { className: 'gb-field-label' }, t('draftTag')),
                h('input', { className: 'gb-input', value: draft.tag, onChange: (event) => editDraft({ tag: event.target.value }), disabled: publishing, spellCheck: false })),
              h('label', { className: 'gb-field' }, h('span', { className: 'gb-field-label' }, t('draftName')),
                h('input', { className: 'gb-input', value: draft.title, onChange: (event) => editDraft({ title: event.target.value }), disabled: publishing })),
              h('label', { className: 'gb-field' }, h('span', { className: 'gb-field-label' }, t('draftBody')),
                h('textarea', { className: 'gb-input gb-textarea', rows: 12, value: draft.body, onChange: (event) => editDraft({ body: event.target.value }), disabled: publishing })),
              h('div', { className: 'gb-draft-meta' }, draft.latestRelease
                ? fill(t('draftLatest'), { tag: draft.latestRelease.tag_name || '—', date: formatDate(draft.latestRelease.published_at, lang) })
                : t('draftFirstRelease')),
              draft.localCopy
                ? h('div', { className: 'gb-draft-meta' }, `${t('draftLocal')}：${draft.localCopy.path} · ${fill(t('draftLocalMeta'), { v: draft.localCopy.version || '—', commit: draft.localCopy.commit || '—', dirty: draft.localCopy.dirty ? ' · ' + t('draftLocalDirty') : '' })}`)
                : h('div', { className: 'gb-draft-meta gb-warn' }, t('draftLocalMissing')),
            ),
            h(
              'section',
              { className: 'gb-card' },
              h('h2', { className: 'gb-section-title' }, t('draftChecks')),
              h(
                'div',
                { className: 'gb-checks' },
                (draft.checks || []).map((check) =>
                  h(
                    'div',
                    { className: 'gb-check', key: check.key },
                    h('span', { className: check.ok ? 'gb-check-mark gb-ok' : 'gb-check-mark gb-miss' }, check.ok ? '✓' : '×'),
                    h('span', { className: 'gb-check-label' }, check.label),
                    !check.ok && check.hint ? h('span', { className: 'gb-check-hint' }, check.hint) : null,
                  ),
                ),
              ),
            ),
            h(
              'section',
              { className: 'gb-card' },
              h('h2', { className: 'gb-section-title' }, t('draftCommits')),
              (draft.commits || []).length
                ? h(
                    'ul',
                    { className: 'gb-commit-list' },
                    draft.commits.map((commit) =>
                      h(
                        'li',
                        { className: 'gb-commit', key: commit.sha || commit.shortSha },
                        h('span', { className: 'gb-commit-sha' }, commit.shortSha),
                        h('span', { className: 'gb-commit-msg' }, commit.message),
                        h('span', { className: 'gb-commit-meta' }, `${commit.author || ''}${commit.date ? ' · ' + formatDate(commit.date, lang) : ''}`),
                      ),
                    ),
                  )
                : h('div', { className: 'gb-note' }, t('draftCommitsEmpty')),
            ),
            h(
              'section',
              { className: 'gb-card gb-confirm' },
              h('div', { className: 'gb-confirm-note' }, fill(t('draftConfirmNote'), { repo: draft.repo.full_name, tag: draft.tag || '—' })),
              h(
                'label',
                { className: 'gb-ack' },
                h('input', { type: 'checkbox', checked: ack, onChange: (event) => setAck(event.target.checked), disabled: publishing }),
                h('span', null, t('draftAck')),
              ),
              h(
                'div',
                { className: 'gb-confirm-actions' },
                h('button', { type: 'button', className: 'gb-btn', onClick: discardDraft, disabled: publishing }, t('draftCancel')),
                h('button', { type: 'button', className: 'gb-btn gb-btn-primary gb-btn-publish', onClick: confirmDraft, disabled: confirmDisabled }, publishing ? t('draftPublishing') : fill(t('draftConfirm'), { tag: draft.tag || '' })),
              ),
            ),
          ),
        )
      }

      /* ------------------------------------------------------ 仓库列表视图 */

      return h(
        'div',
        { className: 'gb-root' },
        h('style', null, CSS),
        h(
          'div',
          { className: 'gb-wrap' },
          h(
            'header',
            { className: 'gb-head' },
            h(
              'div',
              null,
              h('h1', { className: 'gb-h1' }, h('span', { className: 'gb-mark' }, h(BoardIcon, { size: 20 })), t('title')),
              h('div', { className: 'gb-sub' }, t('subtitle')),
            ),
            h(
              'div',
              { className: 'gb-head-actions' },
              data ? h('span', { className: 'gb-updated' }, fill(t('updated'), { time: formatClock(data.fetchedAt, lang) })) : null,
              h('button', { type: 'button', className: 'gb-btn', onClick: () => load(true), disabled: refreshing || loading }, refreshing ? t('refreshing') : t('refresh')),
            ),
          ),

          release
            ? h(
                'div',
                { className: 'gb-alert gb-alert-success', role: 'status' },
                h('div', { className: 'gb-success-title' }, `✓ ${t('draftSuccessTitle')} · ${release.tag_name || ''} ${release.name || ''}`),
                h(
                  'div',
                  { className: 'gb-success-actions' },
                  release.html_url ? h('a', { className: 'gb-link', href: release.html_url, target: '_blank', rel: 'noreferrer noopener' }, t('draftSuccessLink')) : null,
                  h('button', { type: 'button', className: 'gb-link gb-link-btn', onClick: () => setRelease(null) }, t('draftSuccessBack')),
                ),
              )
            : null,

          error ? h('div', { className: 'gb-alert gb-alert-error', role: 'alert' }, fill(t('loadFailed'), { msg: error })) : null,
          draftError ? h('div', { className: 'gb-alert gb-alert-error', role: 'alert' }, fill(t('draftError'), { msg: draftError })) : null,

          loading && !data ? h('div', { className: 'gb-loading' }, t('loading')) : null,

          data
            ? h(
                React.Fragment,
                null,
                h(
                  'section',
                  { className: 'gb-account' },
                  h(AccountAvatar, { url: data.account && data.account.avatar_url, login: (data.account && data.account.login) || data.user }),
                  h(
                    'div',
                    { className: 'gb-account-main' },
                    h('div', { className: 'gb-account-name' }, data.account && data.account.name ? `${data.account.name} · @${data.user}` : `@${data.user}`),
                    h(
                      'div',
                      { className: 'gb-account-sub' },
                      h('span', { className: authenticated ? 'gb-dot gb-dot-on' : 'gb-dot' }),
                      authenticated ? t('connected') : t('publicOnly'),
                      authenticated && data.scopes && data.scopes.length ? ` · ${fill(t('connectedHint'), { scopes: scopesText })}` : '',
                    ),
                    data.authError ? h('div', { className: 'gb-account-warn' }, data.authError) : null,
                  ),
                  h(
                    'div',
                    { className: 'gb-account-actions' },
                    authenticated
                      ? h('button', { type: 'button', className: 'gb-link gb-link-btn', onClick: disconnect, disabled: authBusy === 'logout' }, authBusy === 'logout' ? t('disconnecting') : t('disconnect'))
                      : h('button', { type: 'button', className: 'gb-btn gb-btn-primary', onClick: () => setAuthOpen((value) => !value), disabled: authBusy !== '' }, t('authTitle').split('，')[0]),
                  ),
                ),

                !authenticated
                  ? h(
                      'section',
                      { className: 'gb-card gb-auth' },
                      h('div', { className: 'gb-auth-title' }, t('authTitle')),
                      h('div', { className: 'gb-auth-body' }, t('authBody')),
                      h(
                        'div',
                        { className: 'gb-auth-actions' },
                        h('button', { type: 'button', className: 'gb-btn gb-btn-primary', onClick: connectGh, disabled: authBusy !== '' }, authBusy === 'gh' ? t('authWorking') : t('authGh')),
                        h('button', { type: 'button', className: 'gb-btn', onClick: () => setAuthOpen((value) => !value), disabled: authBusy !== '' }, authOpen ? t('authTokenHide') : t('authTokenShow')),
                      ),
                      h('div', { className: 'gb-auth-hint' }, t('authGhHint')),
                      authOpen
                        ? h(
                            'div',
                            { className: 'gb-token-box' },
                            h('input', {
                              className: 'gb-input',
                              type: 'password',
                              autoComplete: 'off',
                              placeholder: t('authTokenPlaceholder'),
                              value: tokenInput,
                              onChange: (event) => setTokenInput(event.target.value),
                              disabled: authBusy !== '',
                            }),
                            h('button', { type: 'button', className: 'gb-btn gb-btn-primary', onClick: connectToken, disabled: authBusy !== '' || !tokenInput.trim() }, authBusy === 'token' ? t('authWorking') : t('authTokenSave')),
                          )
                        : null,
                      authOpen ? h('div', { className: 'gb-auth-hint' }, t('authTokenHint')) : null,
                      authError ? h('div', { className: 'gb-alert gb-alert-error' }, fill(t('authError'), { msg: authError })) : null,
                    )
                  : null,

                h(
                  'section',
                  { className: 'gb-kpis' },
                  h(Kpi, { label: t('kpiRepos'), value: repos.length }),
                  h(Kpi, { label: t('kpiStars'), value: totalStars }),
                  h(Kpi, { label: t('kpiForks'), value: totalForks }),
                  h(Kpi, {
                    label: t('kpiViews'),
                    value: views14 === null ? '—' : views14,
                    hint: views14 === null ? t('kpiViewsNoAuth') : t('kpiViewsHint'),
                  }),
                ),

                h(
                  'section',
                  { className: 'gb-area', 'aria-label': t('areaAria') },
                  h(
                    'div',
                    { className: 'gb-area-head' },
                    h('h2', { className: 'gb-section-title' }, `${t('areaTitle')} `, h('span', { className: 'gb-count' }, fill(t('areaCount'), { n: areaEntries.length }))),
                    h('span', { className: 'gb-area-root' }, publishArea.root || ''),
                    h('span', { className: 'gb-area-note' }, t('areaNote')),
                  ),
                  areaEntries.length
                    ? h(
                        'div',
                        { className: 'gb-area-list' },
                        areaEntries.map((entry) =>
                          h(
                            'div',
                            { className: entry.dirty ? 'gb-area-chip gb-area-dirty' : 'gb-area-chip', key: entry.dir, title: entry.path },
                            h('span', { className: 'gb-area-name' }, entry.dir),
                            h('span', { className: 'gb-area-ver' }, entry.version ? `v${entry.version}` : '—'),
                            entry.hasGit && entry.commit ? h('span', { className: 'gb-area-commit' }, fill(t('areaCommit'), { commit: entry.commit })) : null,
                            entry.dirty ? h('span', { className: 'gb-area-dirty' }, t('areaDirty')) : null,
                          ),
                        ),
                      )
                    : h('div', { className: 'gb-note' }, t('areaEmpty')),
                ),

                h(
                  'section',
                  { className: 'gb-list-head' },
                  h('h2', { className: 'gb-section-title' }, `${t('reposTitle')} `, h('span', { className: 'gb-count' }, fill(t('reposCount'), { n: visible.length }))),
                  h(
                    'div',
                    { className: 'gb-list-tools' },
                    h('input', { className: 'gb-input gb-search', type: 'search', placeholder: t('filterPlaceholder'), value: query, onChange: (event) => setQuery(event.target.value) }),
                    h(
                      'div',
                      { className: 'gb-seg', role: 'tablist' },
                      ['all', 'public', 'private'].map((key) =>
                        h(
                          'button',
                          {
                            type: 'button',
                            key,
                            className: filter === key ? 'gb-seg-btn gb-seg-on' : 'gb-seg-btn',
                            'aria-selected': filter === key,
                            onClick: () => setFilter(key),
                          },
                          key === 'all' ? t('filterAll') : key === 'public' ? t('filterPublic') : t('filterPrivate'),
                        ),
                      ),
                    ),
                  ),
                ),

                visible.length === 0
                  ? h('div', { className: 'gb-empty' }, h('div', { className: 'gb-empty-title' }, t('emptyTitle')), h('div', { className: 'gb-note' }, repos.length === 0 ? t('noRepos') : t('emptyBody')))
                  : h(
                      'section',
                      { className: 'gb-repos' },
                      visible.map((repo) =>
                        h(RepoCard, {
                          key: repo.full_name,
                          t,
                          lang,
                          repo,
                          traffic: traffic ? traffic[repo.full_name] || null : null,
                          onPrepare: openDraft,
                          busy: draftBusy === repo.full_name,
                        }),
                      ),
                    ),

                h(
                  'footer',
                  { className: 'gb-foot' },
                  h('span', null, t('footerNote')),
                  data.rate ? h('span', { className: 'gb-rate' }, fill(t('apiRemaining'), { n: data.rate.remaining, limit: data.rate.limit })) : null,
                ),
              )
            : null,
        ),
      )
    }

    /* ------------------------------------------------------------ 样式 */

    const CSS = `
.gb-root{height:100%;min-height:0;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:1.5;box-sizing:border-box}
.gb-root *,.gb-root *::before,.gb-root *::after{box-sizing:border-box}
.gb-wrap{max-width:1180px;margin:0 auto;padding:28px 32px 48px;display:flex;flex-direction:column;gap:16px;min-height:100%}
@media (max-width:700px){.gb-wrap{padding:18px 14px 36px;gap:12px}}
.gb-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
.gb-h1{margin:0;font-size:22px;font-weight:650;letter-spacing:-.01em;display:flex;align-items:center;gap:8px}
.gb-mark{display:inline-flex;color:var(--dsw-alias-brand-primary)}
.gb-sub{margin-top:3px;color:var(--dsw-alias-label-secondary);font-size:12px}
.gb-head-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.gb-updated{font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.gb-btn{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:8px;padding:6px 12px;font-size:12px;font-family:inherit;cursor:pointer;line-height:1.4;white-space:nowrap;transition:border-color .15s,background .15s,opacity .15s}
.gb-btn:hover:not(:disabled){border-color:var(--dsw-alias-border-l2)}
.gb-btn:disabled{opacity:.5;cursor:default}
.gb-btn-primary{background:var(--dsw-alias-brand-primary);border-color:transparent;color:var(--dsw-alias-bg-base);font-weight:600}
.gb-btn-publish{padding:8px 18px;font-size:12.5px}
.gb-link{color:var(--dsw-alias-brand-primary);text-decoration:none;font-size:12px;cursor:pointer;background:none;border:0;padding:0;font-family:inherit}
.gb-link:hover{text-decoration:underline}
.gb-link-btn{color:var(--dsw-alias-label-secondary)}
.gb-back{align-self:flex-start}
.gb-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:14px;padding:16px 18px}
.gb-alert{border-radius:10px;padding:10px 14px;font-size:12px;line-height:1.55;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
.gb-alert-info{color:var(--dsw-alias-label-secondary)}
.gb-alert-error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent)}
.gb-alert-success{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 7%,transparent);display:flex;flex-direction:column;gap:6px}
.gb-success-title{color:var(--dsw-alias-state-success-primary);font-weight:600}
.gb-success-actions{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
.gb-account{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);flex-wrap:wrap}
.gb-avatar{width:40px;height:40px;border-radius:50%;flex:none;object-fit:cover;border:1px solid var(--dsw-alias-border-l1)}
.gb-avatar-fallback{display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-2);font-weight:600;font-size:16px}
.gb-account-main{flex:1;min-width:180px}
.gb-account-name{font-size:13.5px;font-weight:600}
.gb-account-sub{font-size:11.5px;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:1px}
.gb-account-warn{font-size:11.5px;color:var(--dsw-alias-state-warn-primary);margin-top:2px}
.gb-account-actions{flex:none}
.gb-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-idle-primary);display:inline-block}
.gb-dot-on{background:var(--dsw-alias-state-success-primary)}
.gb-auth{display:flex;flex-direction:column;gap:10px;border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,var(--dsw-alias-border-l1))}
.gb-auth-title{font-size:13.5px;font-weight:600}
.gb-auth-body{font-size:12px;color:var(--dsw-alias-label-secondary);max-width:860px}
.gb-auth-actions{display:flex;gap:8px;flex-wrap:wrap}
.gb-auth-hint{font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.gb-token-box{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.gb-token-box .gb-input{flex:1;min-width:220px}
.gb-input{width:100%;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:7px 10px;font-size:12.5px;font-family:inherit;line-height:1.45;outline:none}
.gb-input:focus{border-color:var(--dsw-alias-brand-primary)}
.gb-input:disabled{opacity:.6}
.gb-search{max-width:280px}
.gb-textarea{resize:vertical;min-height:220px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;line-height:1.6;white-space:pre-wrap}
.gb-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
@media (max-width:760px){.gb-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
.gb-kpi{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:1px;min-width:0}
.gb-kpi-num{font-size:25px;font-weight:650;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.3}
.gb-kpi-label{font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.gb-kpi-hint{font-size:10.5px;color:var(--dsw-alias-label-secondary);opacity:.85}
.gb-list-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:4px}
.gb-section-title{margin:0;font-size:14px;font-weight:600}
.gb-count{font-size:11.5px;font-weight:400;color:var(--dsw-alias-label-secondary);margin-left:3px}
.gb-list-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.gb-seg{display:inline-flex;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;padding:2px;background:var(--dsw-alias-bg-layer-1);gap:2px}
.gb-seg-btn{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:11.5px;padding:4px 10px;border-radius:7px;cursor:pointer;white-space:nowrap}
.gb-seg-on{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}
.gb-repos{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px}
@media (max-width:380px){.gb-repos{grid-template-columns:1fr}}
.gb-repo{display:flex;flex-direction:column;gap:8px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:14px;padding:15px 16px;min-width:0}
.gb-repo-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.gb-repo-name{font-size:15px;font-weight:650;color:var(--dsw-alias-label-primary);text-decoration:none;overflow-wrap:anywhere;min-width:0}
.gb-repo-name:hover{color:var(--dsw-alias-brand-primary)}
.gb-chip{font-size:10.5px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;padding:0 7px;color:var(--dsw-alias-label-secondary);line-height:1.7;white-space:nowrap}
.gb-repo-desc{margin:0;font-size:12.5px;color:var(--dsw-alias-label-secondary);line-height:1.55;min-height:2.9em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.gb-repo-stats{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.gb-repo-stats b{color:var(--dsw-alias-label-primary);font-weight:600}
.gb-repo-note{font-size:10.5px;color:var(--dsw-alias-state-warn-primary);overflow-wrap:anywhere}
.gb-repo-meta{font-size:11px;color:var(--dsw-alias-label-secondary)}
.gb-topics{display:flex;flex-wrap:wrap;gap:4px}
.gb-topic{font-size:10.5px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border-radius:6px;padding:1px 6px}
.gb-repo-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;padding-top:6px;flex-wrap:wrap}
.gb-field{display:flex;flex-direction:column;gap:5px;margin-bottom:12px}
.gb-field-label{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}
.gb-draft-meta{font-size:11.5px;color:var(--dsw-alias-label-secondary)}

.gb-warn{color:var(--dsw-alias-state-warn-primary)}
.gb-area{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1)}
.gb-area-head{display:flex;align-items:baseline;gap:8px 12px;flex-wrap:wrap}
.gb-area-root{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);padding:1px 6px;border-radius:6px}
.gb-area-note{font-size:11.5px;color:var(--dsw-alias-label-secondary);flex:1;min-width:200px}
.gb-area-list{display:flex;flex-wrap:wrap;gap:6px}
.gb-area-chip{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:2px 8px;max-width:100%;background:var(--dsw-alias-bg-base)}
.gb-area-chip.gb-area-dirty{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,transparent)}
.gb-area-name{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-label-primary)}
.gb-area-ver,.gb-area-commit{font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.gb-area-dirty{font-size:10.5px;color:var(--dsw-alias-state-warn-primary)}
.gb-draft-form{padding-top:18px}
.gb-checks{display:flex;flex-direction:column;gap:7px;margin-top:10px}
.gb-check{display:flex;align-items:baseline;gap:8px;font-size:12.5px;flex-wrap:wrap}
.gb-check-mark{font-weight:700;font-size:12.5px;width:14px;flex:none}
.gb-ok{color:var(--dsw-alias-state-success-primary)}
.gb-miss{color:var(--dsw-alias-state-error-primary)}
.gb-check-hint{font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.gb-commit-list{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.gb-commit{display:flex;align-items:baseline;gap:8px;font-size:12px;flex-wrap:wrap}
.gb-commit-sha{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-label-secondary);flex:none}
.gb-commit-msg{flex:1;min-width:180px;overflow-wrap:anywhere}
.gb-commit-meta{font-size:11px;color:var(--dsw-alias-label-secondary);flex:none}
.gb-confirm{display:flex;flex-direction:column;gap:12px;border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 32%,var(--dsw-alias-border-l1))}
.gb-confirm-note{font-size:12.5px;line-height:1.6}
.gb-ack{display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;user-select:none}
.gb-ack input{width:15px;height:15px;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.gb-confirm-actions{display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap}
.gb-empty{padding:34px 12px;text-align:center;border:1px dashed var(--dsw-alias-border-l1);border-radius:14px}
.gb-empty-title{font-size:14px;font-weight:600;margin-bottom:4px}
.gb-note{font-size:12px;color:var(--dsw-alias-label-secondary)}
.gb-loading{padding:60px 12px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:12.5px}
.gb-foot{display:flex;justify-content:space-between;gap:8px 18px;flex-wrap:wrap;font-size:11px;color:var(--dsw-alias-label-secondary);padding-top:6px}
.gb-rate{white-space:nowrap}
.gb-root button:focus-visible,.gb-root input:focus-visible,.gb-root textarea:focus-visible,.gb-root a:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 70%,transparent);outline-offset:1px}
`

    /* ------------------------------------------------------------ 注册 */

    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.locale.register(NS, { zh, en }))
      ctx.effect(() =>
        ctx.slots.inject('main', () =>
          ctx.slots.register({ name: 'main', key: PANEL, locale: NS }, (props) => h(BoardMain, { ...props, t: props.t || t })),
        ),
      )
      ctx.effect(() =>
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: PANEL, order: 6, label: () => t('title'), locale: NS },
            () => h('span', { className: 'gb-sidebar-mark', style: { display: 'inline-flex' } }, h(BoardIcon, { size: 16 })),
          ),
        ),
      )
    }

    return { inject: ['slots', 'locale'], apply, __test: { zh, en, fill, BoardMain } }
  },
})
