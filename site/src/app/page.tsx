const problems = [
  {
    title: "Asks get lost in chat",
    body: "Someone needs access, a refund, a new laptop. It lands in a DM, then a thread, then nowhere. WorkBot gives every ask a number and an owner.",
  },
  {
    title: "Nobody knows the status",
    body: "Open, in progress, done — visible to the person who asked and the team doing the work, without a single follow-up message.",
  },
  {
    title: "The rules live in someone's head",
    body: "Refund limits, travel budgets, response times: published as policies in the product, so the answer is one click away.",
  },
];

const steps = [
  {
    step: "1",
    title: "Raise it",
    body: "Pick a team, say what you need, add a priority. It takes a minute and it is tracked from the first second.",
  },
  {
    step: "2",
    title: "Work it",
    body: "The team filters the queue by team and status, opens the request, and moves it forward with one click.",
  },
  {
    step: "3",
    title: "Close it",
    body: "Marked done, with the whole history of who did what and when. Reopen in a click if it comes back.",
  },
];

export default function Home() {
  return (
    <main>
      <header className="border-b border-[var(--line)]">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
          <span className="text-lg font-semibold tracking-tight">WorkBot</span>
          <a
            href="mailto:hello@workbot.example"
            className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]"
          >
            Talk to us
          </a>
        </div>
      </header>

      <section className="mx-auto w-full max-w-5xl px-6 py-24">
        <p className="text-sm font-medium text-[var(--accent)]">
          Internal requests, tracked
        </p>
        <h1 className="mt-4 max-w-2xl text-5xl leading-tight font-semibold tracking-tight">
          Stop chasing people for things you already asked for.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-[var(--muted)]">
          WorkBot turns internal asks into real requests — one place to raise
          them, one place to see exactly where they stand.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <a
            href="mailto:hello@workbot.example?subject=WorkBot%20demo"
            className="rounded-md bg-[var(--accent)] px-5 py-3 text-sm font-medium text-white"
          >
            Book a walkthrough
          </a>
          <a
            href="#how"
            className="rounded-md border border-[var(--line)] px-5 py-3 text-sm font-medium"
          >
            See how it works
          </a>
        </div>
      </section>

      <section className="border-t border-[var(--line)] bg-black/[0.02] dark:bg-white/[0.03]">
        <div className="mx-auto grid w-full max-w-5xl gap-10 px-6 py-20 sm:grid-cols-3">
          {problems.map((item) => (
            <div key={item.title}>
              <h2 className="text-base font-semibold">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="mx-auto w-full max-w-5xl px-6 py-24">
        <h2 className="text-3xl font-semibold tracking-tight">
          Three steps, no training needed
        </h2>
        <ol className="mt-12 grid gap-10 sm:grid-cols-3">
          {steps.map((item) => (
            <li key={item.step}>
              <span className="font-mono text-sm text-[var(--accent)]">
                {item.step}
              </span>
              <h3 className="mt-2 text-base font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                {item.body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-t border-[var(--line)]">
        <div className="mx-auto w-full max-w-5xl px-6 py-20">
          <h2 className="text-2xl font-semibold tracking-tight">
            What is in the box
          </h2>
          <ul className="mt-8 grid gap-4 text-sm text-[var(--muted)] sm:grid-cols-2">
            <li>Request list with team and status filters</li>
            <li>Request detail page with the full history</li>
            <li>Status flow: open, in progress, done, reopened</li>
            <li>Policy library your team can actually read</li>
          </ul>
        </div>
      </section>

      <footer className="border-t border-[var(--line)]">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-sm text-[var(--muted)]">
          <span>WorkBot</span>
          <span>Built as a working product, not a mockup.</span>
        </div>
      </footer>
    </main>
  );
}
