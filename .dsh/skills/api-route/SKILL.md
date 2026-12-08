---
name: api-route
description: 按项目约定新建一个 Next.js API 路由，带 Zod 校验、正确的状态码和对应测试。用户话里给路由名，可能还给方法列表。
---

# 新建 API 路由

从用户这句话里取：路由名（比如 echo）、方法列表（比如 POST；没写就默认 GET）。

## 动手前先确认

本项目是 Next.js 16，route handler 的签名、缓存行为和旧版有破坏性差异。写之前先读 `node_modules/next/dist/docs/` 里 route handlers 相关那篇，按本地版本的写法来，不要凭记忆套旧写法。

## 产出三个文件

### 1. `src/app/api/<name>/types.ts`

- 用 Zod 定义请求体 schema：`export const XxxRequestSchema = z.object({ ... })`
- 导出推导类型：`export type XxxRequest = z.infer<typeof XxxRequestSchema>`
- 响应类型也在这里定义并导出

### 2. `src/app/api/<name>/route.ts`

- 每个 HTTP 方法导出一个同名 async 函数，签名 `(request: Request) => Promise<Response>`
- 用 `XxxRequestSchema.safeParse(await request.json())` 校验入参
- 校验失败：`Response.json({ error: "invalid input", issues }, { status: 400 })`
- 资源不存在：404；状态冲突：409
- 成功：`Response.json(...)`，默认 200，创建用 201
- schema 只从 `types.ts` 导入，不在 `route.ts` 里重复定义一遍

### 3. `src/app/api/<name>/route.test.ts`

- 每个方法至少一个"正常输入"的测试：直接从 `./route` 导入函数，构造
  `new Request("http://localhost/api/<name>", { method: "POST", body: JSON.stringify({...}) })` 传进去
- 再加一个"坏输入 → 400"的测试
- 断言 `res.status` 和 `await res.json()` 里的关键字段

## 收尾

1. `pnpm exec prettier --write src/app/api/<name>`
2. `pnpm test` 通过，`pnpm typecheck` 通过
3. 只回三行：建了哪几个文件、支持哪几个方法、测试结果
