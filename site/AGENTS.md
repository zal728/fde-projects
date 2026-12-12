# 官网目录规矩（只管 site/）

这是公开官网，跟主应用（WorkBot 内部系统）不是同一个 Next 应用。

- 这个目录是独立的 Next 应用，包名 `workbot-site`，只在 3001 端口跑；主应用是 3000。
- 不连数据库、不调内部接口、不读 `content/policies`：官网只能有公开信息。
- 文案说人话，不堆形容词；英文页面，不写中文。
- 组件能少就少：落地页写在 `src/app/page.tsx`，不要为了一个页面引入 UI 库。
- 改完在 `site/` 里跑 `pnpm check`（lint + typecheck + build），绿了再提交。
