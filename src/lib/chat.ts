// Day 8 网页聊天的模型与工具装配。
// 终端（src/cli + src/lib/providers.ts）走自己的手写循环；
// 网页走 Vercel AI SDK 的 streamText，但两边共用同一份模型表、系统提示词和工具注册表。
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { tool, type LanguageModel, type ToolSet } from "ai";

import { chatModelOverride, chatSmallModelOverride } from "./config";
import { createProvider, type ProviderName } from "./providers";
import { createToolRegistry } from "./tools";

/** 网页聊天用哪家协议。默认 anthropic——本项目通过 ANTHROPIC_BASE_URL 接 DeepSeek。 */
export function chatProviderName(): ProviderName {
  return process.env.CHAT_PROVIDER === "openai" ? "openai" : "anthropic";
}

/** 返回记忆和摘要等轻量任务的默认模型。 */
function defaultSmallModelId(providerName: ProviderName): string {
  return providerName === "openai" ? "gpt-5.4-mini" : "deepseek-flash";
}

/** 网页聊天模型 id；reply 是主回答模型，small 用于提取记忆和压缩历史。 */
export function chatModelId(role: "reply" | "small" = "reply"): string {
  if (role === "small") {
    return chatSmallModelOverride() ?? defaultSmallModelId(chatProviderName());
  }
  return chatModelOverride() ?? createProvider(chatProviderName()).defaultModel;
}

/**
 * 每次请求现建模型客户端：环境变量在请求时读取，
 * 测试注入和平台启动后注入的 key/baseURL 才能生效（和 config.ts 的原则一致）。
 */
export function chatModel(role: "reply" | "small" = "reply"): LanguageModel {
  const providerName = chatProviderName();
  const modelId = chatModelId(role);

  if (providerName === "openai") {
    const openai = createOpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
    return openai(modelId);
  }

  const anthropic = createAnthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
    // 关键：不配 baseURL 时 SDK 默认打 Anthropic 官方，DeepSeek key 会 401。
    ...(process.env.ANTHROPIC_BASE_URL
      ? { baseURL: process.env.ANTHROPIC_BASE_URL }
      : {}),
  });
  return anthropic(modelId);
}

/**
 * 把 Day 7 的工具注册表映射成 AI SDK 的工具集。
 * 描述、Zod 参数、execute 全部来自同一份定义，网页和终端不会出现两套行为。
 */
export function chatTools(): ToolSet {
  const registry = createToolRegistry();
  const tools: ToolSet = {};

  for (const definition of registry.getAll()) {
    tools[definition.name] = tool({
      description: definition.description,
      inputSchema: definition.input,
      /** 执行共享工具；失败时把错误交给聊天界面和模型。 */
      execute: async (input) => {
        const result = await registry.execute(definition.name, input);
        if (!result.ok) {
          // 抛出后：UI 工具面板进入 output-error，
          // 同时 SDK 会把错误文本作为工具错误结果回传给模型，让它改参数重试。
          throw new Error(result.output);
        }
        return result.output;
      },
    });
  }

  return tools;
}
