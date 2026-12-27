import type { ZodType } from "zod";

/** 工具执行结果。工具内部错误也走这里，由模型读到后自行修正。 */
export interface ToolResult {
  ok: boolean;
  output: string;
}

/** 一个模型可调用的工具：描述给模型看，参数用 Zod 校验，run 是真正执行的代码。 */
export interface Tool<I = unknown> {
  name: string;
  description: string;
  input: ZodType<I>;
  /** 工具真正执行的本地函数。 */
  run: (input: I) => Promise<string> | string;
}

// 注册表里会同时存放不同入参类型的工具；统一执行前一定先经过 Zod 校验。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTool = Tool<any>;

/** 让 TypeScript 从 Zod schema 自动推导 run 的入参类型。 */
export function tool<I>(definition: Tool<I>): Tool<I> {
  return definition;
}
