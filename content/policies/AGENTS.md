# 政策文件规矩（只管本目录）

- 一个政策一个 .md 文件，文件名即 slug：只用小写字母、数字、连字符。
- frontmatter 三个字段：title（标题）、owner（operations/finance/support/it 之一）、updated（YYYY-MM-DD）。
- 正文是普通 Markdown：小节用 ##，清单用 -，不写 HTML。
- 新增或修改必须过 src/lib/policies.ts 的校验（pnpm test 会跑），不许为单篇政策改代码。
