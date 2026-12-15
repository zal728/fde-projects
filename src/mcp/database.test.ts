import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { query } from "../lib/db";
import { createRequest } from "../lib/requests";
import { databaseServer } from "./database";

let client: Client;
let server: McpServer;

function textContent(result: CallToolResult): string {
  const content = result.content[0];
  if (content.type !== "text") {
    throw new Error("Expected a text tool result");
  }
  return content.text;
}

async function callTool(name: string, args: Record<string, unknown>) {
  return (await client.callTool({ name, arguments: args })) as CallToolResult;
}

beforeAll(async () => {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  client = new Client({ name: "workbot-mcp-test", version: "1.0.0" });
  server = databaseServer(query);
  await server.connect(serverTransport);
  await client.connect(clientTransport);
});

afterAll(async () => {
  await client.close();
  await server.close();
});

beforeEach(async () => {
  await query("delete from requests");
  const created = await createRequest({
    title: "Repair laptop",
    details: "Screen is cracked",
    team: "operations",
  });
  expect(created.success).toBe(true);
});

describe("database MCP server", () => {
  it("注册三个工具和 db://tables 资源", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "describe-table",
      "query",
      "schema",
    ]);

    const { resources } = await client.listResources();
    expect(resources.map((resource) => resource.uri)).toContain("db://tables");
  });

  it("query 执行 SQL 并把结果序列化成 JSON text", async () => {
    const result = await callTool("query", {
      sql: "select title, team from requests",
    });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textContent(result))).toEqual([
      { title: "Repair laptop", team: "operations" },
    ]);
  });

  it("query 最多返回 100 行", async () => {
    const result = await callTool("query", {
      sql: "select generate_series(1, 150) as n",
    });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textContent(result))).toHaveLength(100);
  });

  it("query 出错时以 isError 结果返回，不炸掉调用", async () => {
    const result = await callTool("query", {
      sql: "select * from no_such_table",
    });

    expect(result.isError).toBe(true);
    expect(textContent(result)).toContain("no_such_table");
  });

  it("schema 返回所有表的列、类型与约束", async () => {
    const result = await callTool("schema", {});

    expect(result.isError).toBeFalsy();
    const body = JSON.parse(textContent(result)) as {
      tables: {
        name: string;
        columns: { name: string; type: string; nullable: boolean }[];
        constraints: { type: string; definition: string }[];
      }[];
    };
    const requests = body.tables.find((table) => table.name === "requests");
    expect(requests).toBeDefined();
    const columns = new Map(
      requests?.columns.map((column) => [column.name, column]),
    );
    expect(columns.get("id")?.type).toBe("uuid");
    expect(columns.get("title")).toMatchObject({
      type: "text",
      nullable: false,
    });
    expect(
      requests?.constraints.some(
        (constraint) =>
          constraint.type === "PRIMARY KEY" &&
          constraint.definition.includes("id"),
      ),
    ).toBe(true);
  });

  it("describe-table 返回列、行数与 5 行样例", async () => {
    const result = await callTool("describe-table", { table: "requests" });

    expect(result.isError).toBeFalsy();
    const body = JSON.parse(textContent(result)) as {
      table: string;
      columns: { name: string }[];
      rowCount: number;
      sampleRows: Record<string, unknown>[];
    };
    expect(body.table).toBe("requests");
    expect(body.columns.map((column) => column.name)).toContain("title");
    expect(body.rowCount).toBe(1);
    expect(body.sampleRows).toHaveLength(1);
    expect(body.sampleRows[0]).toMatchObject({
      title: "Repair laptop",
      team: "operations",
    });
  });

  it("describe-table 先校验真实表清单，拒绝不存在的表名", async () => {
    const result = await callTool("describe-table", {
      table: 'requests"; drop table requests; --',
    });

    expect(result.isError).toBe(true);
    expect(textContent(result)).toContain("does not exist");

    const check = await callTool("query", {
      sql: "select count(*)::int as count from requests",
    });
    expect(JSON.parse(textContent(check))).toEqual([{ count: 1 }]);
  });

  it("tables 资源列出所有表名", async () => {
    const result = await client.readResource({ uri: "db://tables" });
    const content = result.contents[0];
    expect(content.uri).toBe("db://tables");
    expect(content.mimeType).toBe("application/json");
    if (!("text" in content)) {
      throw new Error("Expected a text resource");
    }
    expect(JSON.parse(content.text)).toContain("requests");
  });
});
