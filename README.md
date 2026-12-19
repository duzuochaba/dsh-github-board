# Open-source board · dsh-github-board

English | [中文](README.zh.md)

A GitHub repository board in the **DeepSeek Harness (DSH) main panel**: see repository status, stars, and 14-day views / clones at a glance. Before a release goes out you get an editable draft — **nothing is published until you tick the confirmation box and click Confirm publish**.

> A personal workbench for open-source authors — not an Issue / PR management console. Chinese-first UI (zh/en strings included), zero Agent tools injected, zero prompt tokens per step.

**What it saves you:** repo stats, release prep and the explicit confirm-publish step in one DSH panel — less tab-hopping and fewer accidental releases.


## What it looks like

- A new entry, **开源看板 (Open-source board)**, appears in the left sidebar; clicking it opens the main-panel page.
- Account strip: avatar, account name, connection status; a Refresh button on the right.
- Four KPI cards: repositories, total stars, total forks, 14-day views (— until connected).
- Repository cards: name, description, visibility, stars / forks / 14-day views / 14-day clones, language, last push, topics.
- **Prepare release** → the pre-publish review page: editable tag, title, release notes (Markdown), open-source checklist, commit list; tick "I have checked the tag, title and release notes", then click **Confirm publish**.

![Main board with demo repositories and 14-day data](docs/screenshot.jpg)

![Pre-publish review page with tag, title, notes, checklist and confirmation](docs/draft-preview.jpg)

> The screenshots are the real DSH Desktop UI showing **fictional demo data** (example-maker / dsh-demo-kit etc.). They do not represent any real user.

## Install

```sh
# straight from GitHub
dsh plugin --profile desktop add github:duzuochaba/dsh-github-board

# or from npm (after publishing)
dsh plugin --profile desktop add dsh-github-board
```

In DSH Desktop you can also use **Plugins → Add → choose a local directory** and point it at this folder.

Requires DSH `^0.3.0-rc.4` (see `engines.dsh` in `package.json`).

## Publish-area copies (a fixed mechanism)

Public code lives in a separate **publish area** (default `~/Github/`): each subfolder is a copy of one public repository with its own `package.json` and git history.

It is **not** your in-use plugin directory (e.g. `~/智能体/插件/`). A public copy is a snapshot and may lag behind the version you actually use — GitHub is for building IP, not for staying in lockstep with your working tree.

The board turns this convention into a fixed mechanism:

- `publishRoot` (default `~/Github`): publish copies are read only from subfolders here;
- the main panel lists the copies (folder name, version, last commit; uncommitted changes are flagged);
- **Prepare release** requires a copy with the same folder name or `package.json` name inside the area, otherwise it errors out without creating a draft;
- the draft page shows the local copy's path / version / commit, and the checklist gets a "publish-area copy" item;
- set `requirePublishArea: false` to turn the gate off (default `true`).

Publish-area copies are scanned **read-only**; the plugin never changes those folders. Which snapshot to promote is up to you.

## Connect GitHub

Open **Open-source board** in the left sidebar:

1. Click **Read local GitHub CLI sign-in** — requires `gh auth login` to have been run on this machine (it reads `gh auth token`).
2. Or click **Use a GitHub token** and paste a Personal Access Token with `repo` scope.

Authorization is optional: public repositories and stars work without it. Connecting is needed for **14-day views / clones** (GitHub only exposes those to repository admins) and for **Prepare release**.

The token is stored only in the local DSH credentials service (record key `github-board`); it is never written to config files and never sent back to the browser. You can **Disconnect** at any time.

## How the pre-publish review works

1. Click **Prepare release** on a repository card. The Host reads the repo, its latest Release, the last 20 commits and `package.json`'s version, and **creates a draft only** — nothing is sent.
2. The page shows exactly what will be published: tag (next version suggested), title, release notes (generated from commits since the last release), checklist (description / license / topics / README / public repo) and the commit list.
3. You may edit tag, title and notes. Editing any field clears the confirmation box.
4. Tick **I have checked the tag, title and release notes**, then click **Confirm publish**.
5. Only then does the Host call GitHub `POST /repos/{owner}/{repo}/releases`: it tags the latest commit on the default branch, creates a real Release (not a draft), and returns the Release URL.

Notes: the repository must exist and you must have push access; a tag conflict is rejected by GitHub (422) and the draft stays; the plugin **does not** delete releases or change repository settings. After publishing, the page shows the Release link on GitHub.

## Settings (`cordis.patch.yml`)

```yaml
- insert:
    - id: github-board
      name: dsh-github-board
      config:
        user: duzuochaba       # whose public repos are shown before connecting
        cacheSeconds: 90        # repository list cache (seconds)
        trafficSeconds: 600     # traffic cache (seconds)
        trafficTop: 12          # max repositories with push access to fetch traffic for
        publishRoot: ~/Github   # public publish area: each subfolder is one public snapshot
        requirePublishArea: true # drafts must have a publish-area copy (default on)
        # apiBase: https://api.github.com  # tests / self-hosted gateways only
```

## Cost and boundaries

- **Per-step injection: 0 characters.** No Agent tools, no system-prompt injection; the UI only talks to `/github-board/*` HTTP routes.
- **GitHub API limits:** 60 requests/hour unauthenticated, 5,000 requests/hour with a token. The board caches data and shows the remaining quota.
- **Traffic covers the last 14 days only**, is provided by GitHub, and is visible to repository admins; repositories without push access show —.
- Only Release creation is supported. No deletes, no repository setting changes, no Issue / PR operations.
- Data flows only between the browser and the local DSH Host; the Host calls `https://api.github.com` directly.

## Development and docs

- Design notes: [`docs/DESIGN.md`](docs/DESIGN.md) (Chinese)
- Layout: `index.js` (Host routes), `client.js` (main panel), `locale/`, `icon.svg`, `docs/`

```sh
npm run check    # node --check index.js && node --check client.js
npm test         # local mock GitHub API: unauthenticated/authenticated, draft, confirm, refusal, double-publish guard
```

`test/host.test.mjs` uses no network and publishes nothing: it mocks `/user`, `/user/repos`, traffic, the draft endpoints and `POST /releases`, and asserts "no POST without confirmation", "exactly one POST after confirmation", "repeat confirmation → 409".

## License

[MIT](LICENSE)
