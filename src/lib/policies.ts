import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import matter from "gray-matter";
import { z } from "zod";

/**
 * 政策文件规矩见 content/policies/AGENTS.md：
 * 一个政策一个 .md，文件名即 slug，frontmatter 三个字段。
 */
export const policySlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug 只能是小写字母、数字与连字符");

/**
 * YAML 会把不加引号的 `updated: 2026-06-30` 读成 Date，
 * 这里统一转回 YYYY-MM-DD 字符串再校验。
 */
const updatedSchema = z
  .union([z.string(), z.date()])
  .transform((value) =>
    value instanceof Date ? value.toISOString().slice(0, 10) : value.trim(),
  )
  .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "updated 用 YYYY-MM-DD"));

export const policyFrontMatterSchema = z.object({
  title: z.string().trim().min(1),
  owner: z.enum(["operations", "finance", "support", "it"]),
  updated: updatedSchema,
});

export const policySchema = policyFrontMatterSchema.extend({
  slug: policySlugSchema,
  body: z.string(),
});

export type Policy = z.infer<typeof policySchema>;
export type PolicyOwner = Policy["owner"];
export type PolicyFrontMatter = z.infer<typeof policyFrontMatterSchema>;

const policiesDir = join(process.cwd(), "content", "policies");

/** 解析结果进程内缓存一次：这些文件只在部署时变，没必要每次请求都读盘。 */
let cache: Policy[] | undefined;

function parsePolicyFile(fileName: string): Policy {
  const slug = fileName.replace(/\.md$/, "");
  const raw = readFileSync(join(policiesDir, fileName), "utf8");
  const parsed = matter(raw);
  const front = policyFrontMatterSchema.safeParse(parsed.data);
  if (!front.success) {
    throw new Error(
      `政策文件 ${fileName} 的 frontmatter 不合规矩：${z.prettifyError(front.error)}`,
    );
  }
  return policySchema.parse({ ...front.data, slug, body: parsed.content });
}

/** 全部政策，按标题字母序。 */
export function getAllPolicies(): Policy[] {
  cache ??= readdirSync(policiesDir)
    .filter((file) => file.endsWith(".md") && file !== "AGENTS.md")
    .map(parsePolicyFile)
    .sort((a, b) => a.title.localeCompare(b.title));
  return cache;
}

/**
 * 按 slug 取一篇。先校验 slug 形态，`../package` 这类路径
 * 在读任何文件之前就被拒绝，返回 null。
 */
export function getPolicyBySlug(slug: string): Policy | null {
  if (!policySlugSchema.safeParse(slug).success) return null;
  return getAllPolicies().find((policy) => policy.slug === slug) ?? null;
}
