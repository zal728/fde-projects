import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-6 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>
          WorkBot — an AI assistant for the teams that keep a company running.
        </p>
        <nav className="flex items-center gap-6">
          <Link href="/admin/settings" className="hover:text-foreground">
            Settings
          </Link>
          <Link href="/api/health" className="hover:text-foreground">
            Status
          </Link>
        </nav>
      </div>
    </footer>
  );
}
