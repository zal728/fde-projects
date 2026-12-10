import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin",
};

/** 占位页：WB-10 用总览内容替换。 */
export default function AdminPage() {
  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">Admin</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Overview coming soon.
      </p>
    </div>
  );
}
