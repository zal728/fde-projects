import { z } from "zod";

import { calculatorTool } from "./tools/calculator";
import { saveNoteTool } from "./tools/notes";
import {
  createReadUrlTool,
  createWebSearchTool,
  hasSearchApiKey,
  resolveSearchConfig,
  type AddressLookup,
  type FetchLike,
  type SearchProviderName,
} from "./tools/web";
import type { AnyTool, ToolResult } from "./tools/types";

export { tool } from "./tools/types";
export type { Tool, ToolResult } from "./tools/types";
export { calculateExpression, calculatorTool } from "./tools/calculator";
export { saveNote, saveNoteTool } from "./tools/notes";
export {
  assertPublicUrl,
  htmlToText,
  isBlockedIp,
  readLimitedBody,
  readPage,
  searchBrave,
  searchWeb,
} from "./tools/web";

/** 转换成模型可接受的 JSON Schema 结构。 */
export interface ToolJsonSchema {
  type?: string;
  properties?: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
  [key: string]: unknown;
}

/** 生成 Anthropic input_schema / OpenAI parameters 都能使用的 JSON Schema。 */
export function toolInputSchema(tool: AnyTool): ToolJsonSchema {
  const schema = z.toJSONSchema(tool.input) as ToolJsonSchema;
  delete schema.$schema;

  // OpenAI strict function tools要求对象不允许额外字段。
  if (schema.type === "object" && schema.properties) {
    schema.additionalProperties = false;
  }

  return schema;
}

/** 工具注册表：负责注册、查找、生成说明和安全执行工具。 */
export class ToolRegistry {
  private readonly tools = new Map<string, AnyTool>();

  /** 注册一个工具；重名时直接报错，避免静默覆盖。 */
  register(tool: AnyTool): this {
    this.tools.set(tool.name, tool);
    return this;
  }

  /** 按名称取出工具。 */
  get(name: string): AnyTool | undefined {
    return this.tools.get(name);
  }

  /** 返回全部已注册工具。 */
  getAll(): AnyTool[] {
    return [...this.tools.values()];
  }

  /** 返回全部工具名。 */
  names(): string[] {
    return this.getAll().map((tool) => tool.name);
  }

  /**
   * 所有可预期错误都转成 tool result。
   * 模型需要看到错误并决定改参数、换工具或放弃，而不是让整个终端进程崩掉。
   */
  async execute(name: string, rawInput: unknown): Promise<ToolResult> {
    const tool = this.tools.get(name);

    if (!tool) {
      const available = this.names().join(", ") || "none";
      return {
        ok: false,
        output: `Unknown tool "${name}". Available tools: ${available}. Choose one of these tools or answer without tools.`,
      };
    }

    const parsed = tool.input.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        output: `Invalid input for ${name}: ${z.prettifyError(parsed.error)}. Correct the arguments and call the tool again.`,
      };
    }

    try {
      const output = await tool.run(parsed.data);
      return {
        ok: true,
        output: typeof output === "string" ? output : JSON.stringify(output),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        output: `${message} Fix the input if possible, try another approach, or explain the limitation to the user.`,
      };
    }
  }
}

/** 创建默认工具注册表时的依赖和搜索配置。 */
export interface CreateToolRegistryOptions {
  braveApiKey?: string;
  serpApiKey?: string;
  searchProvider?: SearchProviderName;
  fetch?: FetchLike;
  lookup?: AddressLookup;
}

/**
 * 一个注册表同时服务 Anthropic/OpenAI。
 * web_search 是可选工具：没有配置搜索 key 时不暴露给模型，避免模型调用必败工具。
 */
export function createToolRegistry(
  options: CreateToolRegistryOptions = {},
): ToolRegistry {
  const searchConfig = resolveSearchConfig({
    braveApiKey: options.braveApiKey,
    serpApiKey: options.serpApiKey,
    searchProvider: options.searchProvider,
  });
  const webDeps = {
    fetch: options.fetch,
    lookup: options.lookup,
    ...searchConfig,
  };

  const registry = new ToolRegistry()
    .register(calculatorTool)
    .register(createReadUrlTool(webDeps))
    .register(saveNoteTool);

  if (hasSearchApiKey(searchConfig)) {
    registry.register(createWebSearchTool(webDeps));
  }

  return registry;
}
