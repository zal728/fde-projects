// 本地和 CI 的数据层测试都跑在内存 PGlite 上，不需要 Postgres 服务。
process.env.DATABASE_URL ||= "memory://";
