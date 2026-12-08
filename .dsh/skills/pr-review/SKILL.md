---
name: pr-review
description: 用三个子 agent 从 Bug、性能、安全三个角度并行审一个 PR 或当前分支，最后合并成一份带严重度和结论的评审。
---

# 三角度代码评审

## 第一步：先确定拿 diff 的命令

- 用户给了 PR 号（"审 PR 3" / "pr-review 3"）：用 `gh pr diff <号>`
- 没给号：用 `git diff main...HEAD`
- 用户直接给了一个提交范围（比如 `9b5dba3..HEAD`）：就用他给的那个

如果 `git diff main...HEAD` 输出为空，说明当前就在 main 上、没有相对 main 的改动。这时**停下来**，回一句：

> 当前分支相对 main 没有改动。给我一个 PR 号，或者先切到功能分支，或者给我一个提交范围。

不要自己编一个 diff 去审。

## 第二步：开三个子 agent

依次读这三个文件，每个文件开一个子 agent，把**文件全文**作为它的任务说明，并附上这一段：

> 你要审的 diff 用这条命令拿：`<第一步确定的那条命令>`。
> 自己跑，自己读，不要向我要 diff 内容。
> 输出严格按说明书里的格式，不要加别的内容。

- `.dsh/reviewers/bug-hunter.md`
- `.dsh/reviewers/performance-reviewer.md`
- `.dsh/reviewers/security-reviewer.md`

三个能同时跑就同时跑；工具不支持并行就一个一个来，不要因为不能并行就停下或省略。

## 第三步：合并成一份

1. 按严重程度分三组：`Blocking`（必须改才能合）/ `Should fix`（该改）/ `Nit`（随便）
2. 同一个问题被两个以上审查员提到，合成一条，署名并列写：`(bug-hunter, security-reviewer)`
3. 每条必须有 `文件:行号` 和一行修法
4. **不许自己新增问题**。每一条都必须能追到某个审查员，合并时只做归类、去重、排序
5. 全文控制在 400 字以内。某个角度没问题，不用单独占一段
6. 最后一行：`结论：可以合并` 或 `结论：先修 Blocking`

## 命名注意

这个技能叫 `pr-review`，**不能叫 `review`**。Claude Code 自己占用了 `/review` 这个名字；虽然你用 DSH，但这个习惯保留着，以后换工具不踩坑。
