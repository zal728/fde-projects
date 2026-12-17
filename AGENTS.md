# AGENTS.md

本文件写给在本仓库工作的编码智能体，每次新会话自动加载。请把它当作硬性约定，而不是建议。

## 项目是什么

WorkBot 是一个面向企业运营、财务与客服团队的 AI 助手：回答问题、受理请求、执行工作流。

本仓库同时是 Plank AI FDE 课程（40 天）的唯一工程：每天在同一个项目上叠加一层能力，不设按天拆分的目录。项目本身就是交付物。

当前进度：Day 5 完成——请求数据从内存搬到 Postgres（`src/lib/db.ts` 的 `query()` 是唯一入口），两个自建只读 MCP 服务器（`database`、`posthog`）已在 DSH 里跑通，四事件漏斗埋点闭环验证过。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 启动开发服务器（http://localhost:3000），热更新 |
| `pnpm build` | 生产构建 |
| `pnpm start` | 以生产模式运行已构建的产物 |
| `pnpm lint` | ESLint（警告数必须为 0）+ Prettier 格式检查 |
| `pnpm typecheck` | 生成路由类型后执行 TypeScript 类型检查 |
| `pnpm test` | 跑一次全部测试（Vitest，非监听模式） |
| `pnpm check` | 依次执行 lint → typecheck → test → build，与 CI 完全一致 |
| `pnpm verify:deploy <地址>` | 部署后自检：线上 `/api/health` 与 `/admin/settings` 的 commit 是否等于本地 `HEAD`（旧 `/settings` 会 307 过去，脚本自己跟跳转） |

**提交前必须在本地跑通 `pnpm check`。** CI 在每次 push 和每个 PR 上执行同一条命令，任何警告都会让流水线变红。

## 目录约定

| 路径 | 放什么 |
| --- | --- |
| `src/app/<route>/page.tsx` | 页面。一个目录即一个路由 |
| `src/app/api/<name>/route.ts` | 接口。每个 HTTP 方法导出一个同名函数（`GET`、`POST`…） |
| `src/app/layout.tsx` | 全局布局，挂载页头、页脚与站点元数据 |
| `src/components/ui/` | shadcn 组件。它们由 CLI 生成后即属于本仓库代码，可直接修改 |
| `src/components/` | 业务组件（页头、页脚等） |
| `src/lib/` | 可复用逻辑与数据访问 |
| `src/lib/config.ts` | **唯一**读取 `process.env` 的模块 |
| `src/lib/db.ts` | **唯一**碰数据库的模块，只导出 `query(text, params)` |
| `src/lib/schema.ts` | 幂等建表语句，只追加不改旧语句，启动即跑 |
| `src/lib/request-model.ts` | Zod schema 与常量，不含数据库代码（客户端组件可 import） |
| `src/mcp/` | 两个自建只读 MCP 服务器的工厂与进程内测试（注入 query / fetch，不联网） |
| `mcp/` | MCP 的 stdio 入口，缺环境变量就人话报错退出 |
| `content/policies/` | 政策 Markdown。一政策一文件，文件名即 slug，规矩见该目录的 `AGENTS.md` |
| `site/` | 公开官网，独立 Next.js 应用（`workbot-site`，3001 端口），有自己的配置和 check，根 check 会带上它 |

## 自动化工具（Day 2）

- **技能**：`.dsh/skills/` 下四个。
  - `component`：建组件 + 同名测试，风格照 `site-header.tsx`，不建 barrel 文件。
  - `api-route`：建 `src/app/api/<name>/` 三件套（types / route / test），Zod 校验，400/404/409。
  - `pre-deploy`：上线前四查（类型、测试、console.log、环境变量），用户给了线上地址再追加 `pnpm verify:deploy` 比对线上 commit 与本地 HEAD，只出表不修改代码。已设 `disable-model-invocation`，只在明确要求时运行。
  - `pr-review`：读三份审查说明书，开三个子 agent，合并成一份带严重度的评审。
- **审查员**：`.dsh/reviewers/` 下三份岗位说明（Bug / 性能 / 安全）。改完一批代码，优先走一遍评审，不要只靠 `pnpm check`。
- **格式门禁**：`.githooks/pre-commit` 对暂存文件跑 Prettier。新克隆仓库要执行 `git config core.hooksPath .githooks` 才生效。不要用 `--no-verify` 绕过。
- **环境变量自检**：`node scripts/check-env.mjs` 对比 `.env.example` 声明的必填项与 `process.env` / `.env.local`。

## 外部系统（Day 3）

- 工单在 Linear（团队 WB），本地镜像 `docs/backlog.md`，两边编号一致。领活先读工单验收标准，提交信息带 `(WB-x)`，合并后把工单标 Done。
- MCP：DSH 侧配置在用户目录 profile（token 不进仓库）；仓库根 `.mcp.json` 是对齐课程用的声明，DSH 不读它。除 Linear / GitHub / Figma 外，Day 5 加了两个自建 stdio 服务器：`database`（只读 SQL，只读在连接层强制）与 `posthog`（查事件与事件定义）。Windows 上 stdio 命令必须套 `cmd /c`，cwd 指到仓库根。

## 数据与埋点（Day 5）

- 请求数据在 Postgres，`DATABASE_URL` 不配时自动退到进程内 PGlite（`memory://`）或文件 PGlite。**别再往 `globalThis` 上放业务数据。**
- 表结构只通过 `src/lib/schema.ts` 追加，不改历史语句；改动后跑一遍 `pnpm seed` 确认幂等。
- 环境变量四个：`DATABASE_URL`、`POSTHOG_KEY`、`POSTHOG_PROJECT_ID`、`POSTHOG_PERSONAL_KEY`（最后一个只给 posthog MCP）。本地写在 `.env.local`，脚本与 MCP 入口都要显式加载它，别指望 shell 里有。
- 埋点只在 `src/lib/analytics.tsx` 的 `track()` 一处上报，走 `after()`，没 `POSTHOG_KEY` 就静默跳过。四个事件名固定：`request_form_viewed` / `request_submitted` / `request_viewed` / `request_status_changed`；属性只放 `requestId`、`team`、`priority`、`status` 这类记录标识，**不放任何个人信息**。
- PostHog 事件入库有几十秒延迟，`event_definitions` 的 `lastSeenAt` 比 `/events/` 列表快一步。查不到最新事件时先等一会儿再查，不要急着改 `get-events` 的时间算法。

## AI 对话核心（Day 6）

- 终端聊天：`pnpm chat`。flags：`--provider`、`--model`、`--effort`、`--temperature`、`--max-tokens`；会话内命令 `/model`、`/system`、`/cost`、`/help`、`/exit`。
- 适配层 `src/lib/providers.ts`（模型与价格表、流式、SDK 重试），会话与计费 `src/lib/session.ts`，系统提示词 `src/lib/system-prompt.ts`，CLI 只是薄壳 `src/cli/chat.ts`。
- 价格只登记在 providers.ts 的模型表；未定价模型 `/cost` 只报名字、不猜价。`temperature` 仅对模型表 `acceptsTemperature: true` 的模型发送（DeepSeek 兼容端点支持；Claude 5.x / GPT-5.4 系改用 `effort`）。
- `pnpm test` 离线、不打模型；`pnpm test:live` 打真实 API（花费极小），改了 provider 或系统提示词后跑。
- 模型 key 只放 `.env.local`。DeepSeek 路线：`ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic` 且 `ANTHROPIC_API_KEY` 填 DeepSeek key；`OPENAI_API_KEY` 可选。

## 文件夹级规矩（Day 4）

- 进 `src/app/api/` 干活前，先读该目录的 `AGENTS.md`，严格照做。
- 进 `content/policies/` 干活前，先读该目录的 `AGENTS.md`，严格照做。
- 这两份文件只管各自目录，别把它们的规矩套到别处；全局约定仍以本文件为准。

## 部署注意（IGA Pages）

- 预渲染的静态页默认响应头是 `Cache-Control: s-maxage=31536000`，IGA Pages 的 CDN 会照这个把 HTML 缓存一年，且**部署后不主动失效**。所以部署完访问同一个预览域名，可能拿到的还是上一版页面。`/admin/settings` 与旧地址 `/settings` 已在 `next.config.ts` 里显式设为 `no-store`；新增「必须显示当前状态」的页面时照此办理。
- 改完配置后，CDN 上的旧条目不会自动消失，需要在平台控制台刷新一次缓存，或换新的预览链接。
- 部署后自检：`pnpm verify:deploy "<含 iga_token 的完整预览链接>"`，它比对 `/api/health` 与设置页展示的 commit 是否等于本地 HEAD。预览链接有效期只有 3 小时。

## 编码约定

1. **默认使用 Server Component。** 它在服务端渲染完成后再返回，本身不向浏览器发送 JavaScript。只有需要状态、副作用或浏览器 API 时才在文件顶部加 `"use client"`。
2. **环境变量只从 `src/lib/config.ts` 读。** 任何其他文件都不得直接访问 `process.env`，保证配置只有一个入口。
3. **样式只用 Tailwind 与既有组件。** 不新增独立样式文件，不引入第二套组件库。
4. **接口必须可验证。** 新增路由要能被一条命令或一个 URL 直接确认行为，不写只能靠肉眼判断的实现。
5. **改动必须通过 `pnpm check`** 才能提交。
6. **一个功能一个分支、一个提交、一个 PR。** 提交信息用 Conventional Commits：`feat:`、`fix:`、`chore:`、`docs:`、`ci:`。提交信息是课程验收读取的依据，务必如实描述改了什么。

## main 分支保护（Day 2 之后）

`main` 上有规则集 `protect-main`，**直推会被 GitHub 拒绝**（报 `GH013: Changes must be made through a pull request`）。不要试图绕过，照下面走：

```bash
git switch -c <类型>/<短名>
git add -A && git commit -m "type: ..."
git push -u origin <分支名>
gh pr create --fill
# 等 check 绿
gh pr merge <号> --merge
```

规则内容：必须走 PR；必须通过名为 `check` 的状态检查；禁止 force push；禁止删除分支。自己给自己开的 PR 不需要别人批准（`required_approving_review_count: 0`），但检查没绿就合不了。

改规则只能在 GitHub 网页 `Settings → Rules`（或 `gh api repos/zal728/fde-projects/rulesets`）里动。CI 因基础设施原因坏了需要紧急提交时，先去那里把 enforcement 改成 disabled，推完再改回来——不要在仓库里留绕过脚本。

## 环境变量

业务代码所有环境变量都只从 `src/lib/config.ts` 取。

构建期常量两个（`next.config.ts` 算好后内联，运行时不可变）：

- `APP_ENV`：运行环境（`production` / `preview` / `local`）
- `APP_COMMIT`：对外展示的 commit 标识，取前 7 位

运行时变量四个（缺了就降级，不抛错）：

- `DATABASE_URL`：不配则退到 PGlite
- `POSTHOG_KEY`、`POSTHOG_PROJECT_ID`：不配则静默跳过上报
- `POSTHOG_PERSONAL_KEY`：只给 posthog MCP 读事件用，权限只需 `query:read` 与 `event_definition:read`

前两个不是手写进 `.env` 的：`next.config.ts` 在构建期算好后通过 `env` 字段内联进产物。改这套逻辑只改 `next.config.ts`，不要在页面里另起一套读法。

`APP_COMMIT` 解析顺序：`VERCEL_GIT_COMMIT_SHA` → `GITHUB_SHA` → `CI_COMMIT_SHA` → `COMMIT_SHA` → `git rev-parse HEAD` → 读 `.git/HEAD` → `local`。每一级失败都继续往下退，禁止写成会抛错的形式。

`APP_ENV` 只认 `VERCEL_ENV` 或 `APP_ENV`，**不要用 `NODE_ENV` 推断环境**：`next build` 在本地也把 `NODE_ENV` 设为 `production`。

新增变量时：先在 `src/lib/config.ts` 加导出，再决定它属于构建期常量还是运行时变量。构建期常量走 `next.config.ts` 的 `env`；运行时密钥走平台环境变量，并在 `.env.example` 里声明必填项，让 `scripts/check-env.mjs` 能拦住漏配。

## 运行环境

- Node.js ≥ 24.9（本机 24.14）
- pnpm 10.5.2，版本由 `package.json` 的 `packageManager` 字段锁定，CI 也读它
- Next.js 16.5（App Router + Turbopack），已启用 Cache Components

## 已知约束

- Next.js 16 相对主流认知有破坏性变更，写新代码前先查本地文档，不要凭记忆套用旧写法。
- `next dev` 会自动维护本文件末尾的两个区块，不要删除，也不要手动改写。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
