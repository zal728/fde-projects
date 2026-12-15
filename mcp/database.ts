import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import postgres from "postgres";

import { databaseServer } from "../src/mcp/database";

const url = process.env.DATABASE_URL;

if (!url || !url.startsWith("postgres://")) {
  console.error(
    "DATABASE_URL 必须以 postgres:// 开头：数据库 MCP 服务器只连接 PostgreSQL，不会打开 PGlite 文件库。",
  );
  process.exit(1);
}

const sql = postgres(url, {
  // postgres.js 把该启动参数声明成 boolean，但 PostgreSQL 实际接受 "on"；
  // 只读由数据库连接层强制，模型写任何 SQL 都写不进去。
  connection: { default_transaction_read_only: "on" as unknown as boolean },
  onnotice: () => {},
});

const query = async <T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> => {
  const rows = await sql.unsafe<Record<string, unknown>[]>(
    text,
    params as never,
  );
  return rows as T[];
};

async function main(): Promise<void> {
  await databaseServer(query).connect(new StdioServerTransport());
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
