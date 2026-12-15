import { mkdir } from "node:fs/promises";

import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";

import { databaseUrl } from "./config";
import { schema } from "./schema";

type Row = Record<string, unknown>;

type Connection = {
  query<T>(text: string, params: unknown[]): Promise<T[]>;
};

/**
 * 连接与建表标记都挂在 globalThis 上：Next 每个路由单独打包，
 * 模块级变量会变成一路由一份，连接会被开成好几份。
 */
const globalForDb = globalThis as unknown as {
  workbotDbConnection?: Connection;
  workbotDbConnectionPromise?: Promise<Connection>;
  workbotDbSchemaPromise?: Promise<void>;
};

async function connect(): Promise<Connection> {
  const url = databaseUrl();

  if (url?.startsWith("postgres://")) {
    // onnotice 关掉：建表的 "already exists, skipping" 是预期内的，不该刷进日志。
    const sql = postgres(url, { onnotice: () => {} });
    return {
      async query<T>(text: string, params: unknown[]): Promise<T[]> {
        const rows = await sql.unsafe<Row[]>(text, params as never);
        return rows as T[];
      },
    };
  }

  if (url === "memory://") {
    const db = await PGlite.create();
    return {
      async query<T>(text: string, params: unknown[]): Promise<T[]> {
        const result = await db.query<T>(text, params);
        return result.rows;
      },
    };
  }

  // 文件模式兜底：PGlite 只创建最后一级目录，先把 .data 建好。
  await mkdir(".data", { recursive: true });
  const db = await PGlite.create(".data/pg");

  return {
    async query<T>(text: string, params: unknown[]): Promise<T[]> {
      const result = await db.query<T>(text, params);
      return result.rows;
    },
  };
}

function getConnection(): Promise<Connection> {
  if (globalForDb.workbotDbConnection) {
    return Promise.resolve(globalForDb.workbotDbConnection);
  }
  globalForDb.workbotDbConnectionPromise ??= connect().then((connection) => {
    globalForDb.workbotDbConnection = connection;
    return connection;
  });
  return globalForDb.workbotDbConnectionPromise;
}

async function readyConnection(): Promise<Connection> {
  const connection = await getConnection();
  globalForDb.workbotDbSchemaPromise ??= (async () => {
    for (const statement of schema) {
      await connection.query(statement, []);
    }
  })();
  await globalForDb.workbotDbSchemaPromise;
  return connection;
}

/** 跑一条带 $1..$n 占位符的语句，返回对象数组。 */
export async function query<T = Row>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const connection = await readyConnection();
  return connection.query<T>(text, params);
}
