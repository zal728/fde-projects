import { Generator } from "@/components/generator";
import { SiteHeader } from "@/components/site-header";

/** 生成式运营看板页面。 */
export default function DashboardsPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-6 py-8">
        <div className="mb-6 flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Generative UI
          </h1>
          <p className="text-sm text-muted-foreground">
            Describe the operations screen you need. WorkBot uses approved
            components and live request data, then keeps editing the same page.
          </p>
        </div>
        <Generator />
      </main>
    </div>
  );
}
