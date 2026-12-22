/**
 * 建表语句列表。
 *
 * 迁移约定：只允许在数组末尾追加新语句，永远不要修改已经发布过的语句 ——
 * 已经跑过的数据库不会重新执行旧语句，改了也不生效。
 * 每条都必须是幂等的，启动时按顺序全部执行。
 */
export const schema = [
  `create table if not exists requests (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    details text not null default '',
    team text not null,
    priority text not null default 'normal',
    status text not null default 'open',
    created_at timestamptz not null default now()
  )`,
  `create table if not exists notes (
    id uuid primary key default gen_random_uuid(),
    content text not null,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists memories (
    id uuid primary key default gen_random_uuid(),
    visitor text not null,
    kind text not null check (kind in ('preference', 'entity', 'case')),
    text text not null,
    created_at timestamptz not null default now(),
    unique (visitor, text)
  )`,
  `create index if not exists memories_visitor_created_at_idx
    on memories (visitor, created_at desc)`,
];
