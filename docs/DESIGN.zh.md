# 开源看板 · 设计

中文 | [English](DESIGN.md)

## 1. 目标

在 DSH 主界面里，一屏回答作者最常问的四件事：我的仓库现在怎么样？有多少 Star / 浏览？哪些开源项还缺？我要发的新 Release，内容是什么、点哪里才会发出去？

## 2. 入口与座位

- 座位：`main`（key `github-board`），左栏入口 `sidebar.panellist`（id `github-board`，order 6）。
- 不放右栏、不放设置页：这是「看全貌」的页面，需要宽度放仓库卡片；右栏留给会话中的临时操作。
- 不放 Agent 工具：用户要的是自己在主界面上看，不需要模型每步读一遍。

## 3. 界面与交互

页面分区：标题/刷新 → 账号条 → 授权卡（未授权时）→ 4 张 KPI → 仓库工具条（搜索 / 全部·公开·私有）→ 仓库卡片网格 → 页脚（数据说明 + API 剩余）。

发布前确认分两段：仓库卡片 →「准备发布」→ 草稿编辑页（标签、标题、发布说明、检查清单、提交列表、确认勾选）→「确认发布」→ 成功条（链接）。

三态：
- 空：没有仓库 → 账号卡显示「这个账号还没有可显示的仓库」；筛选为空 → 「没有匹配的仓库」。
- 加载：首屏居中「正在读取 GitHub…」；刷新按钮变成「刷新中…」。
- 错：首行 `gb-alert-error` 显示 JSON 接口返回的中文错误（无权限 / 次数用完 / 网络超时等），并保持旧数据。

## 3.5 发布区副本（固定机制）

- 对外公开的代码在**独立发布区**（`publishRoot`，默认 `~/Github`）里：每个子文件夹带 `package.json`（最好还有自己的 git），是公开仓库的一份快照。
- 它和 `~/智能体/插件/` 里的在用版本**不混**：公开副本可以落后于在用版本，GitHub 的作用是建立 IP。
- Host：`scanPublishArea(settings)` 只读扫描发布区，产出 `state.publishArea = { root, exists, entries[{dir, version, commit, branch, commitAt, dirty, hasGit}] }`。
- `/release/draft`：要求存在同名（或 `package.json` name 同名）副本；找不到返回 412，不出草稿。草稿带 `localCopy`；检查清单多一项 `publishArea`（dirty 视为未就绪）。
- `/release/confirm`：`requirePublishArea: true` 时再核一次 `localCopy` 存在。
- 界面：主界面「发布区副本」一栏列出各副本与版本 / 提交 / 未提交修改；草稿页显示 `localCopy.path` 与版本、提交。
- 绝不写发布区文件夹：只读。

## 4. 数据与接口（Host，`/github-board/*`，均 `cache-control: no-store`）

| 路径 | 方法 | 输入 | 输出 |
|:--|:--|:--|:--|
| `/state` | GET | `refresh=1` 可强刷 | account、authenticated、scopes、repos、traffic、rate、fetchedAt |
| `/auth/token` | POST | `{ token }` | 校验后存凭据，返回账号 + 最新 state |
| `/auth/gh-cli` | POST | — | 读 `gh auth token`，校验后存凭据 |
| `/auth/logout` | POST | — | 删凭据、清缓存 |
| `/release/draft` | POST | `{ repo: owner/name }` | 生成草稿（无任何写入） |
| `/release/confirm` | POST | `{ id, tag, title, body, confirmed: true }` | 创建 Release，返回 `{ html_url, tag_name, name, published_at }` |
| `/release/discard` | POST | `{ id }` | 丢弃内存草稿 |

数据来源：GitHub REST API v2022-11-28（`apiBase` 默认 `https://api.github.com`，仅供测试改网关）。`/user/repos`（分页最多 3×100）、`/users/{user}/repos`（未授权）、`/repos/{o}/{r}`、`/releases?per_page=1`、`/commits?per_page=20`、`/contents/package.json`、`/readme`、`/traffic/views`、`/traffic/clones`。

注意：GitHub REST 的 `watchers_count` 等于 Star 数；真正的关注者是 `subscribers_count`。面板上不展示 watchers，避免误导。

## 5. 写入模型

- 唯一的写操作：`POST /repos/{owner}/{repo}/releases`，`draft:false`、`prerelease:false`。
- 草稿在 Host 内存（`Map<id, draft>`），`status` 三态 `draft → publishing → published`。进入 `publishing` 是同步的，防重入；失败退回 `draft`，成功保持 `published` 不可重复用。
- 确认是用户界面上的动作，不经 Agent 工具；`confirmed !== true` 直接 400。
- 超时 2 小时的草稿在下次生成草稿时清理。

## 6. 降级与错误

- 无凭据服务：保存 token 报 500（插件仍可看公开数据）。
- token 失效（401）：返回 `authError`，并退回公开仓库展示。
- 限流（403 + `x-ratelimit-remaining: 0`）：转成 429 中文提示，附恢复时间。
- traffic 403 / 404：该仓库的 views / clones 为 null 并带 `error`，不影响其他仓库。
- 网络超时：20s（`timeoutMs`），返回 502「连不上 GitHub API（超时）」。
- 草稿接口错误：草稿保留，用户可改后可再试。

## 7. 安全与隐私

- 令牌存 `ctx.credentials.modifyRecord('github-board/default', …)`，形如 `{ kind: 'api-key', key }`；只存在 Host 进程内存之外的本机凭据里。
- 任何接口都不回传 token；`state` 只带 scopes、剩余额度。
- 路由注册走 `webServer.register`，不传 `auth` → 默认 `required`（需要已认证 Peer）。
- 只接受同源文档的 fetch（cookie / Peer 由 DSH 维护）。
- 不读取本地文件、不改 profile 配置；只读 GitHub 数据 + 一次发布写入。

## 8. 成本

- 每步注入 0 字；0 个工具。
- HTTP 调用：state 默认 90s 缓存；traffic 600s 缓存，最多 `trafficTop` 个有写权限仓库；一次刷新 = 账号 1 + 仓库 1 + traffic 2×N（N≤12）。
- 主界面打开时请求一次 state；刷新按钮强制。

## 9. 可移植性

- 纯 JS、零依赖、`node --check` 通过即可；只有 `gh` CLI 路径在 macOS/Linux/Windows 各有默认 PATH（已补 `/opt/homebrew/bin`、`/usr/local/bin`）。
- 未授权模式可在任何支持 `window.__ModuleLoader__` + 该 slot 拓扑的 DSH 版本里用。

## 10. 验收与回归

1. `node --check index.js && node --check client.js`
2. 安装后 `cordis_inspect` 的 Config listConfigs 能看到 `dsh-github-board#github-board`。
3. 真界面：左栏出现「开源看板」，点开有账号条、KPI、仓库卡片。
4. 未授权：看到公开仓库与 Star；traffic 显示 —；「准备发布」不出现。
5. 授权后：能读到 traffic；「准备发布」出现；草稿页显示字段、勾选后才可点确认。
6. 发布确认：在测试仓库走通一次真实 Release，`release.html_url` 可打开。
7. 刷新 / 错误 / 空态。
