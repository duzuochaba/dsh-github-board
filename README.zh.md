# 开源看板 · dsh-github-board

中文 | [English](README.md)

DeepSeek Harness（DSH）主界面里的 GitHub 仓库看板：**一屏看仓库状态、Star 与 14 天浏览 / 克隆数据；发 Release 之前先给你看草稿，只有你点「确认发布」才会发出去。**

> 给开源作者的个人工作台，不是 Issue / PR 管理控制台。中文界面，零 Agent 工具注入。

**它能帮你省什么：** 把「查仓库数据、核对发布内容、点确认发布」收进 DSH 主界面——少在 GitHub 页面之间来回切，也少一次手滑发错 Release。


## 它长什么样

- 左栏出现「开源看板」入口，点开是主界面面板。
- 顶部账号条：头像、账号名、是否已授权；右上角「刷新」。
- 四张数字卡：仓库数、Star 总数、Fork 总数、14 天浏览（未授权显示「—」）。
- 仓库卡片：名字、简介、公开 / 私有、Star / Fork / 14 天浏览 / 14 天克隆、语言、最近推送时间、话题标签。
- 「准备发布」→ 发布前确认页：可改的版本标签、标题、发布说明（Markdown），开源检查清单，待发布提交列表；勾选「我已核对…」后点「确认发布」。

![开源看板主界面：仓库与 14 天数据](docs/screenshot.jpg)

![发布前确认页：标签、标题、发布说明、检查清单与确认勾选](docs/draft-preview.jpg)

> 截图是 DSH Desktop 真界面的示例画面：账号与仓库均为**虚构演示数据**（example-maker / dsh-demo-kit 等），不代表任何真实用户。

## 安装

```sh
# 从 GitHub 直装
dsh plugin --profile desktop add github:duzuochaba/dsh-github-board

# 或 npm（发布后）
dsh plugin --profile desktop add dsh-github-board
```

DSH Desktop 也可以在 **插件 → 安装 → 选择本地目录** 里指向这个目录。

要求：DSH `^0.3.0-rc.4`（见 `package.json` 的 `engines.dsh`）。

## 发布区副本（固定机制）

对外公开的代码放在一个独立的**发布区**文件夹里（默认 `~/Github/`）：每个子文件夹 = 一个公开仓库的副本，自带 `package.json` 与 git 历史。

它**不是**你在用的插件目录（例如 `~/智能体/插件/`）。公开副本是快照，可以落后于真实在用的版本——GitHub 的作用是建立 IP，不要求和本机在用版本同步。

看板把这个约定做成了固定机制：

- `publishRoot`（默认 `~/Github`）：只从这里的子目录读发布副本；
- 主界面「发布区副本」列出每份副本的目录名、版本、最后提交；有未提交修改会标出；
- 「准备发布」时必须在该目录找到同名（或 `package.json` name 同名）的副本，否则报错、不出草稿；
- 草稿页显示本地发布副本的路径 / 版本 / 提交，检查清单里多一项「发布区副本」；
- `requirePublishArea: false` 可以关掉这个门槛（默认 `true`）。

发布区副本只被**只读**扫描；插件不会改这些文件夹。同步哪一版到发布区，由你决定。

## 连接 GitHub

打开左栏「开源看板」：

1. 点「读取本机 GitHub CLI 登录」——前提是这台机器已经 `gh auth login`（它会自动拿到 `gh auth token`）；
2. 或点「改用 GitHub Token」，粘贴一个有 `repo` 权限的 Personal Access Token。

授权不是必须的：不授权也能看公开仓库和 Star。只有连接之后才能看 **14 天浏览 / 克隆**（GitHub 只给仓库管理员看这些数据）并使用「准备发布」。

令牌只保存在本机 DSH 的 credentials 服务里（记录键 `github-board/default`），不会写入配置文件，也不会回传给浏览器。面板可以随时「断开授权」。

## 发布前确认是怎么工作的

1. 在仓库卡片上点「准备发布」。Host 读取仓库、最近一次 Release、最近 20 条提交与 `package.json` 的版本号，**只生成一份草稿**——什么都不发。
2. 页面显示将发布的内容：标签（自动建议下一个版本号）、标题、发布说明（从上次发布之后的提交自动生成）、检查清单（简介 / 许可证 / 话题标签 / README / 公开仓库）、提交列表。
3. 你可以改标签、标题和发布说明。修改任何字段后，确认勾选框会清空。
4. 勾选「我已核对标签、标题和发布说明」，点「确认发布」。
5. Host 才调用 GitHub `POST /repos/{owner}/{repo}/releases`：用默认分支的最新提交打一个 tag，创建一个正式 Release（不是草稿），然后返回 Release 链接。

注意：仓库必须已经存在且你有写权限；标签冲突时 GitHub 会拒绝（422），草稿会留在原处；插件**不提供**删除 Release、改仓库设置或删除仓库的操作。发布之后页面会显示 GitHub 上的 Release 链接。

## 设置（`cordis.patch.yml`）

```yaml
- insert:
    - id: github-board
      name: dsh-github-board
      config:
        user: duzuochaba       # 未授权时看谁的公开仓库
        cacheSeconds: 90        # 仓库列表缓存秒数
        trafficSeconds: 600     # 浏览 / 克隆数据缓存秒数
        trafficTop: 12          # 最多为多少个有写权限的仓库取 traffic
        publishRoot: ~/Github   # 对外发布区：每个子文件夹 = 一份公开快照
        requirePublishArea: true # 草稿必须能找到发布区副本（默认开）
        # apiBase: https://api.github.com  # 仅供测试/自托管改网关
```

## 成本与边界

- **每步注入：0 字。** 不注册 Agent 工具、不注入系统提示，界面数据只走 `/github-board/*` HTTP 接口。
- **仓库接口需要认证。** 未授权：60 次/小时；用 token：5,000 次/小时。面板带缓存并显示剩余额度。
- **traffic 数据只有最近 14 天**，由 GitHub 提供，且只对仓库管理员可见；没有写权限的仓库显示「—」。
- 只创建 Release；不删除、不改仓库、不操作 Issue / PR。
- 数据只在浏览器 ↔ 本机 DSH 之间走；Host 直接访问 `https://api.github.com`。

## 开发与文档

- 设计：见 [`docs/DESIGN.zh.md`](docs/DESIGN.zh.md)
- 目录：`index.js`（Host 接口）、`client.js`（主界面）、`locale/`、`icon.svg`、`docs/`

```sh
npm run check    # node --check index.js && node --check client.js
npm test         # 本地 mock GitHub API：未授权/授权、草稿、确认、拒绝、防重复发
```

`test/host.test.mjs` 不联网、不真发布：mock 了 `/user`、`/user/repos`、traffic、draft 所需接口和 `POST /releases`，断言「未勾确认不发」「勾了才 POST 一次」「重复确认 409」。

## 语言

[English README](README.md)

## License

[MIT](LICENSE)
