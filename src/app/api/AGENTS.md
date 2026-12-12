# API 路由规矩（只管本目录）

- 一个路由 = 一个文件夹：route.ts + types.ts + route.test.ts，三件齐。
- Zod schema 是契约：请求和响应都过 schema；src/lib 已有的 schema 直接复用，不另抄。
- 状态码：成功 200/201，校验失败 400（带字段错误），找不到 404，冲突 409。
- handler 只做三件事：解析 → 调 src/lib → 按结果返回。业务逻辑一律放 src/lib，这里不写。
- 测试直接 import 导出的 GET/POST 传 new Request(...)，不起服务器。