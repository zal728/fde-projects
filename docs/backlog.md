# WorkBot Backlog

团队前缀 WB。S = 1 小时内，M = 2–4 小时。本文件与 Linear 同步，工单号两边一致。

| ID | 标题 | 大小 | 状态 | 设计参考 |
| --- | --- | --- | --- | --- |
| WB-1 | 项目骨架与首页 | M | Done | - |
| WB-2 | 设置页（环境与 commit 展示） | S | Done | - |
| WB-3 | 健康检查接口 /api/health | S | Done | - |
| WB-4 | CI 门禁与部署流水线 | M | Done | - |
| WB-5 | 请求数据模型与内存存储 | S | Done | - |
| WB-6 | 提交请求表单 /requests/new | M | Done | [Figma：New request](https://www.figma.com/design/y39DLqmpyCubozlEv2pIRv/workbot?node-id=4-2) |
| WB-7 | 请求列表 /requests | S | Done | [Figma：Requests](https://www.figma.com/design/y39DLqmpyCubozlEv2pIRv/workbot?node-id=4-170) |
| WB-8 | 请求 API GET/POST /api/requests | M | Done | - |
| WB-9 | 管理后台外壳 /admin 布局 | S | Done | [Figma：Admin](https://www.figma.com/design/y39DLqmpyCubozlEv2pIRv/workbot?node-id=4-70) |
| WB-10 | 后台总览页（状态计数 + 最新请求） | S | Done | [Figma：Admin](https://www.figma.com/design/y39DLqmpyCubozlEv2pIRv/workbot?node-id=4-70) |
| WB-11 | 设置页迁入 /admin/settings | S | Done | - |
| WB-12 | 请求详情页 /requests/[id] | S | Backlog | - |
| WB-13 | 请求状态流转（open → in_progress → done） | S | Backlog | - |
| WB-14 | 列表按团队与状态筛选 | S | Backlog | - |
| WB-15 | 公司政策库（Markdown） | M | Backlog | - |
| WB-16 | 编辑请求 | M | Backlog | - |
| WB-17 | 取消请求（带确认） | S | Backlog | - |
| WB-18 | 引入数据库与 requests 表 | M | Backlog | - |
| WB-19 | 数据访问层从内存切换到数据库 | M | Backlog | - |
| WB-20 | 种子数据脚本与数据层测试 | S | Backlog | - |
| WB-21 | 列表关键词搜索 | S | Backlog | - |
| WB-22 | 公开官网骨架 | M | Backlog | - |

## 验收标准

### WB-5 请求数据模型与内存存储
- Zod schema：title（trim 后 1–120 字符、必填）、details（trim、可空默认 ""）、team（operations/finance/support 枚举）、priority（low/normal/high 枚举，默认 normal）；导出 z.infer 推导的 Request 类型
- createRequest 校验失败返回错误不入库；成功生成 id、createdAt，status 默认 open
- 列表挂在 globalThis 上，同进程内多个路由 import 拿到同一份；listRequests  newest 在前
- 单测覆盖：trim、默认值、非法 team/priority 被拒

### WB-6 提交请求表单
- /requests/new 有 Title、Details、Team、Priority 四个字段，下拉用原生 select
- 通过 Server Action 提交；校验失败时错误显示在对应字段下方，已填内容不丢
- 成功后 redirect 到 /requests
- 禁用 JavaScript 时表单仍能提交（原生 select + form action）

### WB-7 请求列表
- /requests 用 Table 展示，newest 在前；priority 和 status 用 Badge
- 空列表显示空态文案和"New request"入口
- 页头加 Requests 链接；列表数据每次请求时渲染（io() + Suspense），不被构建冻结

### WB-8 请求 API
- GET /api/requests 返回列表；POST 用与表单同一个 schema 校验，成功 201、失败 400 带字段错误
- types.ts 里定义响应 schema；测试直接调导出的 GET/POST（传 Request 对象，不起服务器），每个响应都过响应 schema 校验

### WB-9 管理后台外壳
- /admin 有独立 layout：左侧导航含 Overview、Settings 两项
- 页头加 Admin 链接

### WB-10 后台总览页
- /admin 首页每个状态一张卡片显示数量（open / in_progress / done）
- 下方展示最新 5 条请求，附"All requests"链接到 /requests

### WB-11 设置页迁入后台
- 原 /settings 内容迁到 /admin/settings；旧地址 redirect 到新地址
- 相关测试与页头链接同步更新

### WB-12 请求详情页
- /requests/[id] 展示全部字段与创建时间，team/priority/status 用 Badge
- 不存在的 id 返回 404 页
- 列表页每条标题链接到对应详情页

### WB-13 请求状态流转
- 详情页对"除当前状态外的每个状态"各有一个按钮，点击走 Server Action 更新，成功后调 refresh()（next/cache）页面立即显示新状态
- 状态值先过 requestStatusSchema 校验；非法状态值、不存在的 id 都被拒绝，有测试

### WB-14 列表按团队与状态筛选
- /requests?team=&status= 生效；筛选 UI 是链接，筛过的列表有自己的网址，可直接分享
- 查询参数用 schema 解析，未知值忽略（?team=legal 显示全量列表而不是报错），有测试
- 筛选后无结果时显示空态

### WB-15 公司政策库（Markdown）
- content/policies/ 下 8 篇政策，一政策一文件，frontmatter 含 title/owner/updated
- src/lib/policies.ts 统一读取并校验；非 slug 路径（如 ../package）在读文件之前就被拒绝，有测试
- /policies 列出全部政策，/policies/[slug] 渲染正文；generateStaticParams 预渲染全部政策页
- 按 content/policies/AGENTS.md 的规矩新增第 9 篇政策，不改任何代码就能过 pnpm test

### WB-16 编辑请求
- /requests/[id]/edit 复用表单组件与 schema，保存后回详情页；校验失败不丢输入

### WB-17 取消请求
- 详情页可取消请求（status → cancelled 或软删，实现时定），需二次确认；有测试

### WB-18 数据库与表结构
- 引入数据库（Day 5 定选型）与 requests 表迁移；schema 与 Zod 模型字段一致

### WB-19 数据层切库
- createRequest/listRequests 等改为读写数据库，接口签名不变，上层页面零改动；测试全绿

### WB-20 种子与测试
- 一条命令灌入演示数据；数据层测试覆盖增查改与非法输入

### WB-21 列表关键词搜索
- 列表支持 q 参数对 title/details 不区分大小写搜索，可与筛选叠加

### WB-22 公开官网骨架
- site/ 作为同仓库第二个 Next.js 应用，name 为 workbot-site，dev 端口 3001
- 根 pnpm check 两个应用全绿；落地页一句话产品定位 + 三个能力块
- site/AGENTS.md 写清它是什么、不是什么
