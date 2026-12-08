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

启动后打开 http://localhost:3000。三个可访问的地址：

- `/` —— 产品首页
- `/settings` —— 展示当前运行环境与所服务的 commit
- `/api/health` —— 返回 `{"status":"ok","commit":"..."}`

停止服务：终端按 `Ctrl + C`。若 3000 端口被占用，可执行 `pnpm dev --port 3001`。

## 可用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 开发服务器，热更新 |
| `pnpm build` | 生产构建 |
| `pnpm start` | 以生产模式运行构建产物 |
| `pnpm lint` | ESLint（零警告）与 Prettier 格式检查 |
| `pnpm typecheck` | 生成路由类型后执行类型检查 |
| `pnpm test` | 跑一次全部测试（Vitest） |
| `pnpm check` | lint → typecheck → test → build，与 CI 使用同一条命令 |

## 目录结构

```
src/
├── app/
│   ├── layout.tsx          全局布局：页头、页脚、站点元数据
│   ├── page.tsx            首页
│   ├── not-found.tsx       404 页
│   ├── robots.ts           生成 robots.txt
│   ├── icon.svg            站点图标
│   ├── settings/page.tsx   设置页
│   └── api/health/route.ts 健康检查接口
├── components/
│   ├── ui/                 shadcn 组件（Button、Card、Badge）
│   ├── site-header.tsx     页头
│   └── site-footer.tsx     页脚
└── lib/
    ├── config.ts           唯一读取环境变量的模块
    └── utils.ts            通用工具

.dsh/
├── skills/                 可复用的工作流程（component / api-route / pre-deploy / pr-review）
└── reviewers/              Bug、性能、安全三份审查岗位说明
scripts/check-env.mjs       对比 .env.example 与当前环境变量
.githooks/pre-commit        提交前对暂存文件跑 Prettier
```

## 配置

所有环境变量集中在 `src/lib/config.ts` 一处读取，其余代码只从该模块取值：

| 变量 | 用途 | 本地缺省 |
| --- | --- | --- |
| `VERCEL_ENV` | 当前运行环境 | `local` |
| `VERCEL_GIT_COMMIT_SHA` | 取前 7 位作为 commit 标识 | `local` |

在 Vercel 上这两个变量由平台注入，构建时与运行时都可用，因此 `/settings` 与 `/api/health` 在生产环境展示的是真实 commit，而在本地统一显示 `local`。

## 质量保障

一次 `pnpm check` 覆盖五道关：ESLint 不允许任何警告、Prettier 校验格式、`tsc` 校验类型、Vitest 跑测试、`next build` 确认可构建。

CI 配置在 `.github/workflows/check.yml`：每次 push 到 `main` 以及每个 PR 都会执行同一套检查。任一环节失败即阻断合并，无论代码由人还是由智能体编写。

本地还装了一道提交前门禁：`.githooks/pre-commit` 对暂存文件跑 Prettier。新克隆仓库后执行一次 `git config core.hooksPath .githooks` 让它生效。

## 部署

尚未接入托管平台。接入方式为在 Vercel 导入本仓库：分支推送生成预览部署，合并到 `main` 自动上线生产。代码无需改动，`VERCEL_ENV` 与 `VERCEL_GIT_COMMIT_SHA` 会被平台自动注入。

## 课程与验证

每完成一天，在课程页面点击 **Verify Day N**。课程只读取本公开仓库、从不写入，并比对上次验证以来的提交是否对应当天产出。因此：

- 提交要小，信息要如实——验收读的就是提交历史；
- 天与天之间按顺序验证，部分完成也计入。

各天产出会同步展示在公开主页 `joinplank.com/fde/<GitHub 用户名>`。

## 进度记录

### Day 1 —— 开发环境与 PR 闭环
- **新增能力。** Next.js 16 + TypeScript + Tailwind 骨架，shadcn 组件（Button、Card、Badge）；一条 `pnpm check` 统一门禁并由 GitHub Actions 在 push 与 PR 上执行；`AGENTS.md` 约定文件；首批页面：首页、`/settings`、`/api/health`，以及 404 页、robots、站点图标、页面元数据与页脚。
- **数据流向。** `src/lib/config.ts` 是全项目唯一读取 `process.env` 的模块，读取 `VERCEL_ENV` 与 `VERCEL_GIT_COMMIT_SHA` 前 7 位；`/api/health` 以 JSON 返回，`/settings` 以 Card + Badge 展示。本地两者均回落为 `local`。
- **卡点与解决。** `pnpm check` 先报 `prettier: command not found`（脚手架不安装 Prettier，但检查脚本依赖它），补齐后又报 lockfile 格式错误。解决方式：`pnpm add -D prettier`、新增 `.prettierignore` 排除 `pnpm-lock.yaml`、`pnpm-workspace.yaml` 与 Markdown，再执行一次 `prettier --write .`。

### Day 2 —— 技能、审查与门禁

- **新增能力。** Vitest 测试跑道（`vitest.config.mts` 把 `@/` 映射到 `src/`，`pnpm check` 里插入测试步骤）；四个技能：`component`（建组件 + 测试）、`api-route`（types / route / test 三件套 + Zod 校验）、`pre-deploy`（上线前四查，只出表）、`pr-review`（三角度并行评审）；三份审查岗位说明（Bug / 性能 / 安全）；提交前 Prettier 门禁。
- **数据流向。** 提问 → `.dsh/skills/<名>/SKILL.md` 的固定步骤 → 生成代码或跑检查；`git diff` → 三个子 agent 各出一份报告 → 合并成一份带严重度的评审；暂存文件 → pre-commit → Prettier → 回到暂存区。
- **卡点与解决。** 一是技能文件被写成 `SKILL.MD`（大写），DSH 与 macOS 上会找不到，统一改成 `SKILL.md`；二是 Windows 上不能用 `jq` 读钩子入参，改成用 git 的 `pre-commit` 钩子对暂存文件跑 Prettier，效果等价且不依赖 AI 工具本身；三是新克隆仓库要执行 `git config core.hooksPath .githooks`，否则门禁不生效，已写进本节与「质量保障」。
