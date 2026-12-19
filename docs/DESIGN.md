# Open-source board · Design

English | [中文](DESIGN.zh.md)

## 1. Goals

In the DSH main panel, answer in one screen the four questions an author asks most often: How are my repositories doing right now? How many stars / views? What is still missing for open source? For the new Release I want to publish, what will it contain, and where do I click to actually publish it?

## 2. Entry and seating

- Seat: `main` (key `github-board`); left-sidebar entry `sidebar.panellist` (id `github-board`, order 6).
- Not in the right sidebar and not on a settings page: this is an overview page that needs width for repository cards; the right sidebar is for transient actions within a session.
- No Agent tool: users want to look at it themselves in the main panel; the model does not need to read it on every step.

## 3. UI and interaction

Page layout: title/refresh → account strip → authorization card (when not authorized) → 4 KPI cards → repository toolbar (search / all · public · private) → repository card grid → footer (data notes + remaining API quota).

Pre-publish confirmation has two stages: repository card → **Prepare release** → draft edit page (tag, title, release notes, checklist, commit list, confirmation checkbox) → **Confirm publish** → success bar (link).

Three states:
- Empty: no repositories → the account card shows "This account has no repositories to display"; empty filter → "No matching repositories".
- Loading: the first screen shows "Reading GitHub…" centered; the refresh button becomes "Refreshing…".
- Error: the `gb-alert-error` banner on the first row shows the Chinese error text returned by the JSON API (no permission / quota exhausted / network timeout, etc.) and keeps the old data.

## 3.5 Publish-area copies (a fixed mechanism)

- Public code lives in a separate **publish area** (`publishRoot`, default `~/Github`): each subfolder carries a `package.json` (preferably its own git, too) and is a snapshot of one public repository.
- It is **not** mixed with the in-use version in `~/智能体/插件/`: a public copy may lag behind the in-use version — GitHub is for building IP.
- Host: `scanPublishArea(settings)` scans the publish area read-only and produces `state.publishArea = { root, exists, entries[{dir, version, commit, branch, commitAt, dirty, hasGit}] }`.
- `/release/draft`: requires a copy with the same folder name (or the same `package.json` name); if none is found it returns 412 and creates no draft. The draft includes `localCopy`; the checklist gains a `publishArea` item (`dirty` counts as not ready).
- `/release/confirm`: when `requirePublishArea: true`, checks once more that `localCopy` exists.
- UI: the "Publish-area copies" section of the main panel lists each copy with its version / commit / uncommitted changes; the draft page shows `localCopy.path`, version and commit.
- Publish-area folders are never written: read-only.

## 4. Data and API (Host, `/github-board/*`, all with `cache-control: no-store`)

| Path | Method | Input | Output |
|:--|:--|:--|:--|
| `/state` | GET | `refresh=1` forces a refresh | account, authenticated, scopes, repos, traffic, rate, fetchedAt |
| `/auth/token` | POST | `{ token }` | validates, then stores the credential; returns the account + latest state |
| `/auth/gh-cli` | POST | — | reads `gh auth token`, validates, then stores the credential |
| `/auth/logout` | POST | — | deletes the credential, clears the cache |
| `/release/draft` | POST | `{ repo: owner/name }` | creates a draft (performs no writes) |
| `/release/confirm` | POST | `{ id, tag, title, body, confirmed: true }` | creates the Release; returns `{ html_url, tag_name, name, published_at }` |
| `/release/discard` | POST | `{ id }` | discards the in-memory draft |

Data sources: GitHub REST API v2022-11-28 (`apiBase` defaults to `https://api.github.com`; change it only for tests / gateways). `/user/repos` (paged, at most 3×100), `/users/{user}/repos` (unauthenticated), `/repos/{o}/{r}`, `/releases?per_page=1`, `/commits?per_page=20`, `/contents/package.json`, `/readme`, `/traffic/views`, `/traffic/clones`.

Note: in GitHub REST, `watchers_count` equals the star count; actual watchers are `subscribers_count`. The panel does not show watchers, to avoid misleading users.

## 5. Write model

- The only write operation: `POST /repos/{owner}/{repo}/releases`, with `draft:false`, `prerelease:false`.
- Drafts live in Host memory (`Map<id, draft>`); `status` has three states: `draft → publishing → published`. Entering `publishing` is synchronous to prevent re-entry; on failure it returns to `draft`; on success it stays `published` and cannot be reused.
- Confirmation is a UI action, not an Agent tool; `confirmed !== true` returns 400 directly.
- Drafts older than 2 hours are cleaned up the next time a draft is created.

## 6. Degradation and errors

- Credentials service unavailable: saving a token returns 500 (the plugin can still show public data).
- Token invalid (401): returns `authError` and falls back to public-repository display.
- Rate limited (403 + `x-ratelimit-remaining: 0`): converted to a 429 Chinese message with the reset time.
- traffic 403 / 404: that repository's views / clones are null and carry an `error`; other repositories are unaffected.
- Network timeout: 20s (`timeoutMs`), returns 502 "Cannot reach the GitHub API (timeout)".
- Draft API error: the draft is kept; the user can edit and try again.

## 7. Security and privacy

- The token is stored via `ctx.credentials.modifyRecord('github-board/default', …)` as `{ kind: 'api-key', key }`; it exists only in local credentials outside Host process memory.
- No endpoint returns the token; `state` carries only scopes and the remaining quota.
- Routes are registered via `webServer.register`; omitting `auth` means the default `required` (an authenticated Peer is needed).
- Only same-origin document fetches are accepted (cookie / Peer are maintained by DSH).
- It does not read local files or change profile configuration; it only reads GitHub data plus one release write.

## 8. Cost

- 0 characters injected per step; 0 tools.
- HTTP calls: state is cached for 90s by default; traffic for 600s, for at most `trafficTop` repositories with write access; one refresh = 1 account + 1 repositories + traffic 2×N (N≤12).
- state is requested once when the main panel opens; the refresh button forces it.

## 9. Portability

- Pure JS, zero dependencies, `node --check` passes; only the `gh` CLI path has per-platform defaults for macOS/Linux/Windows PATH (with `/opt/homebrew/bin` and `/usr/local/bin` added).
- Unauthenticated mode works in any DSH version that supports `window.__ModuleLoader__` and this slot topology.

## 10. Acceptance and regression

1. `node --check index.js && node --check client.js`
2. After installation, `cordis_inspect` → Config listConfigs shows `dsh-github-board#github-board`.
3. Real UI: "开源看板 (Open-source board)" appears in the left sidebar; clicking it shows the account strip, KPIs and repository cards.
4. Unauthenticated: public repositories and stars are shown; traffic shows —; **Prepare release** does not appear.
5. After authorization: traffic can be read; **Prepare release** appears; the draft page shows its fields and **Confirm publish** is clickable only after ticking the box.
6. Publish confirmation: complete one real Release in a test repository; `release.html_url` can be opened.
7. Refresh / error / empty states.
