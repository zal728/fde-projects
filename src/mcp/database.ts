import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

type Row = Record<string, unknown>;

/** 与 src/lib/db.ts 的 query 保持同一函数签名，连接由调用方注入。 */
type DatabaseQuery = <T = Row>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

type ColumnRow = {
  table_name: string;
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
};

type TableColumnRow = Omit<ColumnRow, "table_name">;

type ConstraintRow = {
  table_name: string;
  constraint_name: string;
  constraint_type: string;
  definition: string;
};

type ColumnInfo = {
  name: string;
  type: string;
  nullable: boolean;
  default: string | null;
};

type TableInfo = {
  name: string;
  columns: ColumnInfo[];
  constraints: {
    name: string;
    type: string;
    definition: string;
  }[];
};

const MAX_ROWS = 100;
const SCHEMA = "public";

const constraintTypeLabels: Record<string, string> = {
  p: "PRIMARY KEY",
  f: "FOREIGN KEY",
  u: "UNIQUE",
  c: "CHECK",
  x: "EXCLUDE",
  t: "TRIGGER",
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function textResult(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof value === "string" ? value : JSON.stringify(value),
      },
    ],
  };
}

function errorResult(error: unknown) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: errorMessage(error) }],
  };
}

function toColumn(row: TableColumnRow): ColumnInfo {
  return {
    name: row.column_name,
    type: row.data_type,
    nullable: row.is_nullable === "YES",
    default: row.column_default,
  };
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

async function tableNames(query: DatabaseQuery): Promise<string[]> {
  const rows = await query<{ table_name: string }>(
    `select table_name
     from information_schema.tables
     where table_schema = $1 and table_type = 'BASE TABLE'
     order by table_name`,
    [SCHEMA],
  );
  return rows.map((row) => row.table_name);
}

async function databaseSchema(query: DatabaseQuery): Promise<TableInfo[]> {
  const columns = await query<ColumnRow>(
    `select c.table_name, c.column_name, c.data_type, c.is_nullable, c.column_default
     from information_schema.columns c
     join information_schema.tables t
       on t.table_schema = c.table_schema and t.table_name = c.table_name
     where c.table_schema = $1 and t.table_type = 'BASE TABLE'
     order by c.table_name, c.ordinal_position`,
    [SCHEMA],
  );
  const constraints = await query<ConstraintRow>(
    `select c.relname as table_name,
            con.conname as constraint_name,
            con.contype as constraint_type,
            pg_get_constraintdef(con.oid) as definition
     from pg_constraint con
     join pg_class c on c.oid = con.conrelid
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = $1
     order by c.relname, con.conname`,
    [SCHEMA],
  );

  const tables = new Map<string, TableInfo>();
  const table = (name: string): TableInfo => {
    let info = tables.get(name);
    if (!info) {
      info = { name, columns: [], constraints: [] };
      tables.set(name, info);
    }
    return info;
  };

  for (const row of columns) {
    table(row.table_name).columns.push(toColumn(row));
  }
  for (const row of constraints) {
    table(row.table_name).constraints.push({
      name: row.constraint_name,
      type: constraintTypeLabels[row.constraint_type] ?? row.constraint_type,
      definition: row.definition,
    });
  }

  return [...tables.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * 数据库 MCP 服务器。query 由调用方注入，测试用内存 PGlite，入口用只读 Postgres。
 */
export function databaseServer(query: DatabaseQuery): McpServer {
  const server = new McpServer({ name: "workbot-database", version: "1.0.0" });

  server.registerTool(
    "query",
    {
      description:
        "Run one read-only SQL statement against the WorkBot database and return at most 100 rows as JSON.",
      inputSchema: {
        sql: z.string().describe("The SQL statement to run."),
      },
    },
    async ({ sql }) => {
      try {
        const rows = await query<Row>(sql);
        return textResult(rows.slice(0, MAX_ROWS));
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "schema",
    {
      description:
        "Describe every table in the public schema: columns, column types, and constraints.",
      inputSchema: {},
    },
    async () => {
      try {
        return textResult({ tables: await databaseSchema(query) });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "describe-table",
    {
      description:
        "Validate a table name against the real table list, then return its columns, row count, and up to 5 sample rows.",
      inputSchema: {
        table: z
          .string()
          .describe("An existing table name in the public schema."),
      },
    },
    async ({ table }) => {
      try {
        const tables = await tableNames(query);
        if (!tables.includes(table)) {
          throw new Error(
            `Table "${table}" does not exist. Available tables: ${tables.join(", ") || "(none)"}`,
          );
        }

        // 表名不能作为参数绑定，必须先通过真实表清单白名单校验，再安全地拼进 SQL。
        const reference = `${quoteIdentifier(SCHEMA)}.${quoteIdentifier(table)}`;
        const columns = await query<TableColumnRow>(
          `select column_name, data_type, is_nullable, column_default
           from information_schema.columns
           where table_schema = $1 and table_name = $2
           order by ordinal_position`,
          [SCHEMA, table],
        );
        const countRows = await query<{ count: number }>(
          `select count(*)::int as count from ${reference}`,
        );
        const sampleRows = await query<Row>(
          `select * from ${reference} limit 5`,
        );

        return textResult({
          table,
          columns: columns.map(toColumn),
          rowCount: Number(countRows[0]?.count ?? 0),
          sampleRows,
        });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerResource(
    "tables",
    "db://tables",
    {
      description: "All table names in the public schema.",
      mimeType: "application/json",
    },
    async (uri) => {
      const tables = await tableNames(query);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(tables),
          },
        ],
      };
    },
  );

  return server;
}
