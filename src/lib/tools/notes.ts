import { z } from "zod";

import { query } from "@/lib/db";

import { tool } from "./types";

/** 成功写入数据库后的笔记记录。 */
export interface SavedNote {
  id: string;
  content: string;
  created_at: string;
}

/** 把模型整理出的笔记文本插入 notes 表。 */
export async function saveNote(content: string): Promise<SavedNote> {
  const rows = await query<SavedNote>(
    `insert into notes (content)
     values ($1)
     returning id, content, created_at`,
    [content],
  );

  const saved = rows[0];
  if (!saved) {
    throw new Error(
      "The note was not saved because the database returned no inserted row.",
    );
  }

  return saved;
}

export const saveNoteTool = tool({
  name: "save_note",
  description:
    "Save a durable fact, vendor name, decision, or other note to the WorkBot notes database. Use whenever the user asks to remember, save, write down, or note information for later. Pass the complete note text without adding unrelated commentary.",
  input: z.object({
    text: z.string().trim().min(1, "note text is required"),
  }),
  /** 执行这个工具。 */
  async run({ text }) {
    await saveNote(text);
    return `Saved note: ${text}`;
  },
});
