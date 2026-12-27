import Link from "next/link";

/** 全站顶部导航，提供聊天、看板和设置入口。 */
export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-6">
        <Link href="/" className="text-sm font-semibold tracking-tight">
          WorkBot
        </Link>
        <nav className="flex items-center gap-6 text-sm text-muted-foreground">
          <Link href="/chat" className="hover:text-foreground">
            Chat
          </Link>
          <Link href="/requests" className="hover:text-foreground">
            Requests
          </Link>
          <Link href="/dashboards" className="hover:text-foreground">
            Dashboards
          </Link>
          <Link href="/policies" className="hover:text-foreground">
            Policies
          </Link>
          <Link href="/admin" className="hover:text-foreground">
            Admin
          </Link>
          <Link href="/admin/settings" className="hover:text-foreground">
            Settings
          </Link>
        </nav>
      </div>
    </header>
  );
}
