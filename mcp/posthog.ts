import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { posthogServer } from "../src/mcp/posthog";

const projectId = process.env.POSTHOG_PROJECT_ID;
const personalKey = process.env.POSTHOG_PERSONAL_KEY;

if (!projectId || !personalKey) {
  console.error(
    "缺少 POSTHOG_PROJECT_ID 或 POSTHOG_PERSONAL_KEY：PostHog MCP 服务器需要项目 ID 和个人 API key 才能查询事件，请在 .env.local 里补齐这两个变量。",
  );
  process.exit(1);
}

async function main(): Promise<void> {
  await posthogServer(fetch).connect(new StdioServerTransport());
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
