#!/usr/bin/env node
// WorkBot 终端聊天入口。只负责读命令行参数、读输入、打印输出；
// 对话状态和计费都在 Session 里。
import { parseArgs } from "node:util";
import * as readline from "node:readline/promises";
import { Session } from "../lib/session";
import { SYSTEM_PROMPT } from "../lib/system-prompt";
import {
  createProvider,
  type Effort,
  type ProviderName,
} from "../lib/providers";
import { createToolRegistry } from "../lib/tools";
import { formatToolError, formatToolStart } from "./tool-events";

const HELP = `可用命令：
  /model                      列出当前厂商可用模型
  /model <model-id>           只切换模型（也接受价格表外的 id）
  /model <provider> <model>   切换厂商和模型，例如 /model openai gpt-5.4-mini
  /system                     查看当前系统提示词
  /system <新提示词>           替换系统提示词（对下一轮生效）
  /cost                       显示本次会话 token 用量和估算花费
  /research <问题>            读取内部政策和可选网页资料，生成带引用的研究报告
  /help                       显示本帮助
  /exit                       退出`;

/** 把命令行里的推理强度参数转换成模型支持的 low/medium/high。 */
function parseEffort(value?: string): Effort | undefined {
  if (!value) return undefined;
  if (value === "low" || value === "medium" || value === "high") return value;
  console.error(
    `--effort 只能是 low / medium / high，收到的是 "${value}"，已忽略。`,
  );
  return undefined;
}

/** 识别用户选择的模型协议；填错时给出可选项。 */
function parseProvider(value: string): ProviderName {
  if (value === "openai" || value === "anthropic") return value;
  console.error(
    `--provider 只能是 anthropic 或 openai，收到 "${value}"，用 anthropic。`,
  );
  return "anthropic";
}

/** 终端聊天入口：解析启动参数、连接会话、读取输入并处理斜杠命令。 */
async function main() {
  const { values } = parseArgs({
    options: {
      provider: { type: "string", default: "anthropic" },
      model: { type: "string" },
      effort: { type: "string" },
      temperature: { type: "string" },
      "max-tokens": { type: "string" },
    },
  });

  const providerName = parseProvider(values.provider);
  const effort = parseEffort(values.effort);
  const temperature =
    values.temperature !== undefined ? Number(values.temperature) : undefined;
  const maxTokens = values["max-tokens"] ? Number(values["max-tokens"]) : 1024;
  const toolRegistry = createToolRegistry();

  const session = new Session({
    provider: providerName,
    model: values.model,
    systemPrompt: SYSTEM_PROMPT,
    settings: {
      effort,
      // 注意：当前一代 Claude 会拒绝 temperature，provider 层不会发送它；
      // 这个值只对仍支持 temperature 的模型/厂商生效。
      temperature: Number.isFinite(temperature) ? temperature : undefined,
      maxTokens: Number.isFinite(maxTokens) ? maxTokens : 1024,
    },
    toolRegistry,
  });

  const isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  if (isTTY) {
    console.log(
      `WorkBot · ${session.providerName} ${session.model} · /help for commands`,
    );
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let shouldExit = false;

  /** 打印当前可用模型和默认模型。 */
  const printModels = () => {
    for (const name of ["anthropic", "openai"] as ProviderName[]) {
      // 只取模型清单，不创建 SDK 客户端（不会因为缺 key 报错）。
      const provider = createProvider(name);
      console.log(name);
      for (const m of provider.models) {
        const active =
          name === session.providerName && m.id === session.model ? "* " : "  ";
        const price =
          m.inputPricePerMTok != null && m.outputPricePerMTok != null
            ? `$${m.inputPricePerMTok}/$${m.outputPricePerMTok} 每百万 in/out`
            : "未定价";
        console.log(`  ${active}${m.id}  ${m.label}  (${price})`);
      }
    }
    console.log(`当前：${session.providerName} ${session.model}`);
  };

  /** 打印本轮累计 token、估算费用和尚未定价的模型。 */
  const printCost = () => {
    const c = session.cost();
    const money =
      c.pricedTurns > 0 ? `$${c.dollars.toFixed(4)}` : "暂无已计价轮次";
    console.log(`${c.inputTokens} tokens in, ${c.outputTokens} out, ${money}`);
    if (c.unpriced.length > 0) {
      console.log(`以下模型没有价格，金额未包含它们：${c.unpriced.join(", ")}`);
    }
  };

  /** 处理 /model、/system、/cost、/research 等终端命令。 */
  const handleCommand = async (line: string): Promise<void> => {
    const match = line.match(/^\/(\w+)\s*([\s\S]*)$/);
    const cmd = match?.[1] ?? line.slice(1);
    const rest = (match?.[2] ?? "").trim();

    switch (cmd) {
      case "exit":
      case "quit":
        shouldExit = true;
        break;
      case "help":
        console.log(HELP);
        break;
      case "cost":
        printCost();
        break;
      case "model": {
        if (!rest) {
          printModels();
          break;
        }
        const parts = rest.split(/\s+/);
        if (
          parts.length >= 2 &&
          (parts[0] === "anthropic" || parts[0] === "openai")
        ) {
          const next = session.use(parts[0] as ProviderName, parts[1]);
          console.log(
            `已切换到 ${next.provider} ${next.model}（对话历史保留）。`,
          );
        } else {
          const next = session.use(undefined, parts[0]);
          console.log(`已切换模型 ${next.model}（对话历史保留）。`);
        }
        break;
      }
      case "system": {
        if (!rest) {
          console.log(session.systemPrompt);
        } else {
          session.setSystem(rest);
          console.log("系统提示词已替换，对下一轮生效。");
        }
        break;
      }
      case "research": {
        if (!rest) {
          console.log("用法：/research <你的问题>");
          break;
        }

        console.log();
        try {
          await session.research(rest, {
            /** 把研究链当前进行到的步骤打印到终端。 */
            step: (message) => console.log(`· ${message}`),
            /** 输出模型流式文本片段。 */
            text: (chunk) => process.stdout.write(chunk),
          });
          process.stdout.write("\n");
        } catch (error) {
          process.stdout.write("\n");
          const message =
            error instanceof Error ? error.message : String(error);
          console.error(`[研究失败] ${message}`);
          console.error("这一轮研究结果没有写入对话历史，可修正问题后重试。");
        }
        break;
      }
      default:
        console.log(`未知命令 /${cmd}，输入 /help 看全部命令。`);
    }
  };

  if (isTTY) rl.setPrompt("you> ");
  rl.prompt();

  for await (const rawLine of rl) {
    const line = rawLine.trim();

    if (line) {
      if (line.startsWith("/")) {
        await handleCommand(line);
      } else {
        if (isTTY) process.stdout.write("workbot> ");
        let printedText = false;
        try {
          await session.send(line, {
            /** 输出模型流式文本片段。 */
            text: (chunk) => {
              printedText = true;
              process.stdout.write(chunk);
            },
            /** 在终端显示模型开始调用的工具和截断后的参数。 */
            toolStart: (call) => {
              if (printedText) process.stdout.write("\n");
              console.log(formatToolStart(call, isTTY));
              printedText = false;
            },
            /** 在终端显示工具执行成功或失败的结果。 */
            tool: (call) => {
              if (call.isError) {
                console.error(formatToolError(call, isTTY));
              }
            },
          });
          process.stdout.write("\n");
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          console.error(`\n[调用失败] ${message}`);
          console.error(
            "常见原因：没配 API key、余额不足、触发限流且重试 3 次仍失败。对话历史没有写入这一轮，可直接重试。",
          );
        }
      }
    }

    if (shouldExit) break;
    if (isTTY) rl.prompt();
  }

  rl.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
