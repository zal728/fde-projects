# WorkBot

WorkBot 是一个面向企业运营、财务与客服团队的 AI 助手：它回答业务问题、受理各类请求、执行跨系统工作流，并把结果留给需要的人去确认。

本仓库同时是 [Plank AI FDE 课程](https://joinplank.com/ai-fde-course)的工程主体。课程共 40 天，每天在同一套代码上叠加一层能力，不按天拆分目录——项目本身就是交付物，也是最终用于展示的作品。

## 技术栈

| 类别 | 选型 |
| --- | --- |
| 框架 | Next.js 16.5（App Router、Turbopack、Cache Components） |
| 语言 | TypeScript 5，严格模式 |
| 界面 | React 19、Tailwind CSS 4、shadcn/ui |
| 包管理 | pnpm 10.5.2（版本由 `packageManager` 锁定） |
| 质量门禁 | ESLint、Prettier、`tsc`、生产构建 |
| 持续集成 | GitHub Actions |

## 快速开始

环境要求：Node.js ≥ 24.9，pnpm 10.5.2。

```bash
git clone https://github.com/zal728/fde-projects.git
cd fde-projects
pnpm install
pnpm dev
```

启动后打开 http://localhost:3000。主要地址：

- `/` —— 产品首页
- `/requests` —— 请求列表，`/requests/new` 提交新请求，`/requests/<id>` 看单条详情
- `/policies` —— 公司政策列表，`/policies/<slug>` 看正文
- `/admin` —— 后台总览（状态计数 + 最新请求），`/admin/settings` 展示当前运行环境与所服务的 commit（旧 `/settings` 会重定向到这里）
- `/api/health` —— 返回 `{"status":"ok","commit":"..."}`
- `/api/requests` —— 请求列表的 JSON 接口（GET），`POST` 同路径创建

停止服务：终端按 `Ctrl + C`。若 3000 端口被占用，可执行 `pnpm dev --port 3001`。

仓库里还有第二个 Next 应用：公开官网在 `site/`，包名 `workbot-site`，固定跑在 3001 端口：

```bash
pnpm --filter workbot-site dev    # http://localhost:3001
pnpm --filter workbot-site build
```

## 可用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 开发服务器，热更新 |
| `pnpm build` | 生产构建 |
| `pnpm start` | 以生产模式运行构建产物 |
| `pnpm lint` | ESLint（零警告）与 Prettier 格式检查 |
| `pnpm typecheck` | 生成路由类型后执行类型检查 |
| `pnpm test` | 跑一次全部测试（Vitest） |
| `pnpm check` | lint → typecheck → test → build，与 CI 使用同一条命令；末尾会顺带跑 `site/` 的 check |

## 目录结构

```
src/
├── app/
│   ├── layout.tsx              全局布局：页头、页脚、站点元数据
│   ├── page.tsx                首页
│   ├── not-found.tsx           404 页
│   ├── robots.ts               生成 robots.txt
│   ├── icon.svg                站点图标
│   ├── requests/page.tsx       请求列表（Suspense + 请求期渲染 + 筛选）
│   ├── requests/[id]/          单条详情：page.tsx + actions.ts（状态 Server Action）
│   ├── requests/new/           提交表单：page.tsx + actions.ts（Server Action）
│   ├── policies/               政策列表与 /policies/[slug] 详情
│   ├── admin/layout.tsx        后台外壳：左侧导航 + 内容区
│   ├── admin/page.tsx          后台总览：状态计数 + 最新 5 条
│   ├── admin/settings/page.tsx 设置页（环境与 commit）
│   ├── settings/page.tsx       旧地址，redirect 到 /admin/settings
│   └── api/
│       ├── AGENTS.md           API 路由目录的规矩（进目录先读）
│       ├── health/route.ts     健康检查接口
│       └── requests/           GET/POST /api/requests（types / route / test）
├── components/
│   ├── ui/                     shadcn 组件（Button、Card、Badge、Input、Textarea、Table）
│   ├── site-header.tsx         页头
│   ├── site-footer.tsx         页脚
│   ├── request-form.tsx        提交表单（客户端组件，useActionState 显示字段错误）
│   ├── request-filters.tsx     团队/状态筛选（纯链接，筛过的列表有自己的网址）
│   ├── status-actions.tsx      详情页的状态按钮，共用一个 form
│   └── requests-table.tsx      请求表格，列表页与后台总览共用
├── mcp/                      两个自建只读 MCP 服务器的实现与测试
│   ├── database.ts / posthog.ts   服务器工厂（注入 query / fetch，便于进程内测试）
│   └── *.test.ts                   假连接、假 fetch，不联网
├── proxy.ts                  给每个访客发 httpOnly 的 visitor cookie
└── lib/
    ├── config.ts               唯一读取环境变量的模块
    ├── db.ts                   唯一的 query(text, params)：postgres.js / 内存 PGlite / 文件 PGlite
    ├── schema.ts               幂等建表语句，启动即跑
    ├── request-model.ts        schema 与常量（不含数据库代码，客户端可 import）
    ├── analytics.tsx           track() 与 Track 组件，走 after() 上报 PostHog
    ├── requests.ts             请求的 Zod schema、存储、增删查与状态流转
    ├── filters.ts              列表筛选参数的 schema 与链接拼装
    ├── policies.ts             政策文件的读取与 frontmatter 校验
    └── utils.ts                通用工具

content/policies/             政策 Markdown：一政策一文件，文件名即 slug
site/                         公开官网：第二个 Next 应用，3001 端口
.dsh/
├── skills/                 可复用的工作流程（component / api-route / pre-deploy / pr-review）
└── reviewers/              Bug、性能、安全三份审查岗位说明
docs/backlog.md             25 张工单与验收标准（与 Linear 同步）
scripts/check-env.mjs       对比 .env.example 与当前环境变量
.githooks/pre-commit        提交前对暂存文件跑 Prettier
```

## 配置

所有配置集中在 `src/lib/config.ts` 一处读取，其余代码只从该模块取值。真正被业务代码读的只有两个名字：

| 变量 | 用途 | 缺省 |
| --- | --- | --- |
| `APP_ENV` | 当前运行环境 | `local` |
| `APP_COMMIT` | 取构建所用 commit 的前 7 位 | `local` |

这两个值不是手写进 `.env` 的，而是 `next.config.ts` 在**构建期**算好后通过 `env` 字段内联进产物，业务代码只当常量用。这样即使托管平台不注入任何提交信息，页面也能显示真实 commit。

`APP_COMMIT` 的取值顺序：`VERCEL_GIT_COMMIT_SHA` → `GITHUB_SHA` → `CI_COMMIT_SHA` → `COMMIT_SHA` → `git rev-parse HEAD` → 直接读 `.git/HEAD` → `local`。任何一级取不到就继续往下退，不会让构建失败。

`APP_ENV` 只认平台显式注入的 `VERCEL_ENV` 或 `APP_ENV`。不用 `NODE_ENV` 推断——`next build` 在本地也会把它设成 `production`，据此判断会把本地构建误标成生产环境。

环境变量自检脚本 `node scripts/check-env.mjs` 只看 `.env.example` 里声明的必填项；上面两个由构建期生成，不写进 `.env.example`。

Day 5 之后另有四个运行时变量，全部从 `src/lib/config.ts` 取，缺了就降级而不是崩：`DATABASE_URL`（不配则落文件 PGlite）、`POSTHOG_KEY` 与 `POSTHOG_PROJECT_ID`（不配则静默跳过上报）、`POSTHOG_PERSONAL_KEY`（只给 posthog MCP 用，权限只需 `query:read` 与 `event_definition:read`）。本机写在 `.env.local`，线上走平台环境变量。

## 质量保障

一次 `pnpm check` 覆盖五道关：ESLint 不允许任何警告、Prettier 校验格式、`tsc` 校验类型、Vitest 跑测试、`next build` 确认可构建。

CI 配置在 `.github/workflows/check.yml`：每次 push 到 `main` 以及每个 PR 都会执行同一套检查。任一环节失败即阻断合并，无论代码由人还是由智能体编写。

本地还装了一道提交前门禁：`.githooks/pre-commit` 对暂存文件跑 Prettier。新克隆仓库后执行一次 `git config core.hooksPath .githooks` 让它生效。

## 部署

托管在**火山引擎 IGA Pages**（全站加速 → Pages），从 Git 仓库自动构建，推送到 `main` 即上线。

控制台：`https://console.volcengine.com/dcdn/pages`

项目构建配置：

| 项 | 值 |
| --- | --- |
| 框架 | Next.js |
| 根目录 | `/` |
| 输出目录 | 留空（用 Next.js 默认的 `.next`） |
| 安装命令 | `pnpm install` |
| 构建命令 | `pnpm build` |
| Node.js 版本 | 22 |
| 加速区域 | 中国大陆 |

安装命令必须显式写 `pnpm install`，不能让平台自己猜。仓库有 `pnpm-lock.yaml`，用 npm 或 yarn 装会重新解析依赖，构建结果与 CI 不一致。

### 地址与有效期

部署成功后会分配一个 `*.preview.iga-pages.com` 预览域名，**有效期 3 小时，过期自动失效，可在部署记录里重新生成**。它只用于确认这次构建是否正常，不能当作长期地址。

需要长期可访问的地址，要在项目设置的「域名管理」里绑定自有域名；绑定后需要 SSL 证书，中国大陆加速区域还要求 ICP 备案。

### 部署后自检

每次上线后跑一条命令，就能确认线上确实在提供你刚推的那次构建：

```
pnpm verify:deploy https://<你的预览域名>
```

它做三件事：`/api/health` 返回 `ok`、返回的 commit 与本地 `HEAD` 一致、`/admin/settings` 页面展示同一个 commit（旧 `/settings` 会 307 过去，脚本自己跟随跳转）。任意一项不过就以非零退出码结束，并告诉你线上是 `local`（构建期没取到 commit）还是旧构建（该重新部署了）。

也可以手动指定要比对的 commit：`pnpm verify:deploy <地址> <commit 前 7 位>`。

注意预览域名不是公开可访问的：不带 `iga_token` 直接请求会返回 401，带 token 时服务端先下发 Cookie 再跳转。脚本里已经自己收 Cookie 并跟随跳转，所以直接把控制台「预览」弹窗里那条完整链接（含 `?iga_token=…&iga_time=…`）整条粘贴进去即可，不要手动删掉查询串。

### 环境变量

项目设置里可加 `APP_ENV=production`，让 `/admin/settings` 显示生产环境而不是 `local`。`APP_COMMIT` 不用手动设——构建时会自动从 git 取到本次部署的 commit。

如果平台的 Next.js 适配器不认 Next.js 16 的新渲染模型（构建日志里出现 `No server-handler detected`、`pure project` 一类字样而构建产物为空），在项目设置里加一条 `NEXT_CACHE_COMPONENTS=off` 再重新部署，即可退回旧渲染模型，不需要改代码。

## 课程与验证

每完成一天，在课程页面点击 **Verify Day N**。课程只读取本公开仓库、从不写入，并比对上次验证以来的提交是否对应当天产出。因此：

- 提交要小，信息要如实——验收读的就是提交历史；
- 天与天之间按顺序验证，部分完成也计入。

各天产出会同步展示在公开主页 `joinplank.com/fde/<GitHub 用户名>`。

## 进度记录

### Day 1 —— 开发环境与 PR 闭环
- **新增能力。** Next.js 16 + TypeScript + Tailwind 骨架，shadcn 组件（Button、Card、Badge）；一条 `pnpm check` 统一门禁并由 GitHub Actions 在 push 与 PR 上执行；`AGENTS.md` 约定文件；首批页面：首页、`/settings`、`/api/health`，以及 404 页、robots、站点图标、页面元数据与页脚。
- **数据流向。** `src/lib/config.ts` 是全项目唯一读取配置的模块；`next.config.ts` 在构建期解析出环境与 commit 并内联，`/api/health` 以 JSON 返回，`/settings` 以 Card + Badge 展示。取不到时回落为 `local`。
- **卡点与解决。** `pnpm check` 先报 `prettier: command not found`（脚手架不安装 Prettier，但检查脚本依赖它），补齐后又报 lockfile 格式错误。解决方式：`pnpm add -D prettier`、新增 `.prettierignore` 排除 `pnpm-lock.yaml`、`pnpm-workspace.yaml` 与 Markdown，再执行一次 `prettier --write .`。

### Day 2 —— 技能、审查与门禁

- **新增能力。** Vitest 测试跑道（`vitest.config.mts` 把 `@/` 映射到 `src/`，`pnpm check` 里插入测试步骤）；四个技能：`component`（建组件 + 测试）、`api-route`（types / route / test 三件套 + Zod 校验）、`pre-deploy`（上线前四查，只出表）、`pr-review`（三角度并行评审）；三份审查岗位说明（Bug / 性能 / 安全）；提交前 Prettier 门禁。
- **数据流向。** 提问 → `.dsh/skills/<名>/SKILL.md` 的固定步骤 → 生成代码或跑检查；`git diff` → 三个子 agent 各出一份报告 → 合并成一份带严重度的评审；暂存文件 → pre-commit → Prettier → 回到暂存区。
- **卡点与解决。** 一是技能文件被写成 `SKILL.MD`（大写），DSH 与 macOS 上会找不到，统一改成 `SKILL.md`；二是 Windows 上不能用 `jq` 读钩子入参，改成用 git 的 `pre-commit` 钩子对暂存文件跑 Prettier，效果等价且不依赖 AI 工具本身；三是新克隆仓库要执行 `git config core.hooksPath .githooks`，否则门禁不生效，已写进本节与「质量保障」。

### 部署接续 —— 从 Vercel 换到 IGA Pages

Day 1 的验收依赖一个能打开的生产地址，而 Vercel 在本地网络不可达，改用火山引擎 IGA Pages。

- **新增能力。** `next.config.ts` 在构建期解析环境与 commit，通过 `env` 字段内联；`APP_ENV` / `APP_COMMIT` 成为业务代码唯一读的两个名字。平台是否注入 `VERCEL_*`、是否装了 git 都不再影响结果。
- **数据流向。** 推送 `main` → 平台克隆仓库 → 构建前 `next.config.ts` 读公开变量或 `.git` 得到 commit → 内联进产物 → `/api/health` 与 `/settings` 展示同一个 7 位值。
- **卡点与解决。** 一是首个平台（EdgeOne Pages）把 Next 16 项目误判为纯静态站，日志出现 `No server-handler detected`，改用 IGA Pages 后构建通过；二是本机 `pnpm check` 在 Windows 上失败而 CI 通过，根因是 Prettier 默认要求 LF、仓库经 `core.autocrlf=true` 落成 CRLF，加 `.prettierrc.json` 设 `endOfLine: "auto"` 后两端一致；三是自检脚本对接预览域名时一直 401——预览域名先下发 `iga_token` Cookie 再 307 跳转，而 `fetch` 不保存 Cookie，改成手动跟随跳转并自己维护 Cookie 后通过。
- **上线结果。** 控制台项目设置里加了 `APP_ENV=production`，重新部署后线上 `/settings` 显示 `production`；`pnpm verify:deploy` 三项全绿，线上 `/api/health` 返回的 commit 与本地 `HEAD` 一致。

### Day 3 —— AI SDLC 全流程

- 新增能力：Linear 工作区 20 张工单（WB-1~4 补录 Done）；DSH 接通 Linear/GitHub/Figma 三个 MCP；请求功能全链路：数据模型、提交表单、列表、API、管理后台（外壳/总览/设置迁移），7 个功能 PR 全部合并上线。
- 数据流向：Linear 工单验收标准 → DSH 实现 → pr-review/check 门禁 → PR 合并 → IGA Pages 部署 → verify:deploy + 线上手测。表单/API/类型共用同一个 Zod schema。
- 卡点与解决：DSH 无 OAuth，三家 MCP 全部改 token 请求头；Figma 官方 MCP 要付费席位，换 Framelink + 免费 PAT；Windows 下 stdio 命令要套 cmd /c。

### Day 4 —— 并行工单、目录级规矩、第二个应用

- **新增能力。** 四张互不依赖的工单一次排开：WB-12 请求详情页、WB-13 状态流转（open → in_progress → done，可重新打开）、WB-14 列表按团队与状态筛选、WB-15 公司政策库（`content/policies/*.md` + `/policies`）；外加 WB-22 公开官网 `site/`，作为同仓库第二个 Next 应用。同时立了文件夹级规矩：`src/app/api/AGENTS.md` 与 `content/policies/AGENTS.md` 只管自己那一个目录，根 `AGENTS.md` 里登记一条「进目录先读」，避免规矩在别处被误用。
- **数据流向。** 工单 → 各自分支 → `pnpm check` → PR → 合并 → `main` 自动部署。政策这条链是：`content/policies/*.md`（frontmatter：title / owner / updated）→ `src/lib/policies.ts` 读取并校验（坏 slug、坏 owner、坏日期直接报错）→ `/policies` 列表与 `generateStaticParams` 预渲染的详情页。政策正文用 `react-markdown` 渲染，新增第 9 篇政策不需要改任何代码。
- **并行怎么做的。** 每个工单一个 `git worktree`（`D:\AI\FDE\fde-projects\workbot-wb-12` 这样的独立目录），一条分支一套依赖，互不抢同一个 `pnpm dev` 端口，也不互相打断文件。工单之间没有共享文件，所以并行是安全的；`main` 有分支保护，只能走 PR + `check`，最坏是一个 worktree 整个删掉重来。
- **卡点与解决。** 一是 `gray-matter` 会把不加引号的 `updated: 2026-06-30` 读成 `Date` 对象，zod 校验直接报「期望字符串」，改成先接 `Date` 再统一转 `YYYY-MM-DD`；二是 Next 16 开了 Cache Components 之后不允许页面写 `export const dynamic = "force-static"`，构建直接失败，删掉即可（只读文件的页面本来就是静态的）；三是 `pnpm-workspace.yaml` 加了 `site` 之后，根 `tsconfig.json` 和根 ESLint 都会顺带扫官网的代码，必须在根里排除 `site`，各应用管各自的 `check`；四是 Windows 上 `git worktree remove` 常因残留 `node_modules` 报 `Directory not empty`，手动删目录再 `git worktree prune` 即可，分支不受影响。
- **吞吐。** 这批工单 13:37 开工，13:57 第四个 PR 合并，4 个功能 20 分钟，合 **5 分钟/功能**（合并、等 CI 全算在内）；官网单干 13:48 开工、13:58 合并，**10 分钟/功能**。最慢的一步不是写代码，是每个 PR 的「等 CI（25～35 秒）→ 合并 → 拉最新」这一来一回，五轮串起来三分钟打底。并行不一定更快，但这次数据说明：真瓶颈在门禁的往返，不在手上的活。

### Day 5 —— 数据库、两个只读 MCP、漏斗闭环

- **新增能力。** 请求数据从 `globalThis` 内存搬到 Postgres：`src/lib/db.ts` 只导出 `query(text, params)`，`postgres://` 走 postgres.js，`memory://` 走进程内 PGlite，两个都没配才落文件 PGlite，测试与生产共用一条数据通路。两个自建只读 MCP 服务器：`database`（`query` / `schema` / `describe-table` + `db://tables` 资源，只读在连接层用 `default_transaction_read_only` 强制）与 `posthog`（`get-events` / `get-event-definitions` / `check-event-fired`）。埋点侧加了 `src/proxy.ts` 发 visitor cookie、`src/lib/analytics.tsx` 的 `track()` 走 `after()`，四个漏斗事件：`request_form_viewed` / `request_submitted` / `request_viewed` / `request_status_changed`。
- **数据流向。** 浏览器动作 → Server Action / 页面渲染 → `track()` 上报 `us.i.posthog.com/i/v0/e/` → PostHog 存事件 → DSH 内的 posthog MCP 用 Personal API Key 读回 `/api/projects/<id>/events/` 与 `event_definitions` → 模型回答「最近 N 分钟漏斗走到哪一步」。数据库这条同理：模型 → database MCP → 只读事务里的 `select`，DELETE 直接被连接层拒绝。
- **闭环怎么验的。** 本地走一遍「提交 → 详情 → Mark in progress」，再让 DSH 用 posthog MCP 报最近 10 分钟事件。第一轮发现窗口为空、但 `event_definitions` 的 `lastSeenAt` 已经是刚刚——不是工具坏了，是 PostHog 事件入库有几十秒延迟，而 `event_definitions` 的更新时间更快一步；等一会儿重查即齐。四步全在，后三步带 `requestId`，第一步 `request_form_viewed` 的 properties 是 `{}`（表单页还没创建请求，拿不到 id，属设计内行为）。
- **卡点与解决。** 一是 seed 脚本不读 `.env.local`，静默落到文件 PGlite，导致「库里灌了数据但页面看不到」，改成显式加载 `.env.local`；二是 Windows 上 DSH 的 stdio MCP 必须套 `cmd /c`，且 `--env-file-if-exists=.env.local` 的 cwd 要指到 workbot；三是 DSH 重启时 `.credentials.yaml.lock` 里留着已死进程的 pid 会卡住启动，清掉锁文件再启；四是 `pnpm check` 在真 Postgres + 并发 PGlite 初始化下会让 health 测试偶发超 5s 超时，用 `VITEST_MAX_WORKERS=1` 跑绿，属既存脆弱点未改；五是线上 `/api/health` 一直 503——平台没配 `DATABASE_URL`，文件 PGlite 又建不了库（平台文件系统只读），改成生产环境没配连接串时退回内存；六是修完 503 后 `verify:deploy` 仍不过：预渲染页默认 `s-maxage=31536000`，IGA Pages 的 CDN 把设置页 HTML 缓存一年且部署后不失效，同一个预览域名继续吐旧 commit，给 `/admin/settings` 与 `/settings` 加了 `no-store`，并写进 `AGENTS.md` 的部署注意事项。