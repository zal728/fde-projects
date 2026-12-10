import { redirect } from "next/navigation";

/** 旧 /settings 路由：迁移到 /admin/settings 后保留重定向。 */
export default function LegacySettingsPage() {
  redirect("/admin/settings");
}
