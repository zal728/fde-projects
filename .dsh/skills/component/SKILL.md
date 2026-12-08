---
name: component
description: 按项目约定新建一个 React 组件，并在旁边生成一个能跑的渲染测试。用户话里给的组件名就是要建的组件。
---

# 新建组件

从用户这句话里取组件名（通常是 PascalCase，比如 Notice）。

## 产出两个文件

### 1. `src/components/<kebab-name>.tsx`

- **命名导出**函数组件，不写 default export
- 默认 Server Component：不加 `"use client"`，除非组件确实需要 state、事件处理或浏览器 API
- 样式只用 Tailwind class 和 `src/components/ui/` 里已有的 shadcn 组件
- 严格照 `src/components/site-header.tsx` 抄结构和风格：同样的导入顺序、同样的容器写法（外层 `border-b` 之类，内层 `mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-6`）
- 文案用中文或英文都行，但要跟现有页面语气一致（现有页面是英文短句）

### 2. `src/components/<kebab-name>.test.tsx`

- 照 `src/components/site-header.test.tsx` 的写法：`renderToStaticMarkup` + `expect(html).toContain(...)`
- 至少断言组件里最关键的一句文案，以及一个 className
- 用 `.tsx` 后缀，因为里面有 JSX

## 不要做的事

- 不建 `index.ts` barrel 文件（本项目一律按路径直接引用）
- 不新建任何 CSS 文件
- 不动 `src/app/` 下的任何东西
- 不顺手重构别的组件

## 收尾

1. `pnpm exec prettier --write src/components/<kebab-name>.tsx src/components/<kebab-name>.test.tsx`
2. `pnpm test`，测试必须通过
3. 只回三行：建了哪两个文件、测试结果、有没有偏离约定
