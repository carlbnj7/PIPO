import Link from "next/link";
import { ArrowRight, BarChart3, CalendarDays, PiggyBank, Receipt, ShieldCheck, Trophy, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pipo } from "@/components/pipo/pipo";
import { InteractivePipo } from "@/components/pipo/interactive-pipo";

const FEATURES = [
  { icon: Wallet, title: "Income & expenses", text: "Log every peso with categories built for Filipino life — GCash, Maya, cash and more." },
  { icon: PiggyBank, title: "Ipon Goals", text: "Save for a new phone, tuition or an emergency fund with daily, weekly and monthly targets." },
  { icon: BarChart3, title: "Budgets & reports", text: "Category limits, gentle alerts, interactive charts and CSV exports." },
  { icon: Trophy, title: "Savings challenges", text: "30-day, 52-week and no-spend challenges with streaks and badges." },
  { icon: Receipt, title: "Bills & allowance", text: "Never miss a due date, and know exactly how much you can spend each day." },
  { icon: CalendarDays, title: "Money calendar", text: "See income, spending, savings and bills day by day." },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10">
            <Pipo still size={32} title="IPON logo" />
          </span>
          IPON
        </Link>
        <nav className="flex items-center gap-2">
          <Button asChild variant="ghost">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild>
            <Link href="/register">Get started</Link>
          </Button>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-8 md:grid-cols-2 md:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <ShieldCheck className="h-3.5 w-3.5" /> Free · Private · Made for Filipinos
            </p>
            <h1 className="mt-4 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              Save Smart.
              <br />
              Spend Wisely.
              <br />
              <span className="text-primary">Live Better.</span>
            </h1>
            <p className="mt-5 max-w-md text-lg text-muted-foreground">
              IPON is your all-in-one money companion — track spending, plan budgets and grow your savings with PIPO, the piggy bank who cheers for every peso.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  Start saving — it&apos;s free <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/login">I have an account</Link>
              </Button>
            </div>
          </div>
          <div className="relative flex justify-center">
            <div className="absolute inset-8 -z-10 rounded-full bg-primary/15 blur-3xl" aria-hidden />
            <InteractivePipo mood="happy" initialAction="wave" holdingCoin size={300} message="Hi! I'm PIPO. Tap me!" autoHideMs={3600} />
          </div>
        </section>

        <section className="border-t bg-card/60">
          <div className="mx-auto max-w-6xl px-5 py-16">
            <h2 className="text-center text-3xl font-bold tracking-tight">Everything your ipon needs</h2>
            <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">Ten modules, one simple app. Built on your real numbers — no fake data, no paid add-ons.</p>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="rounded-2xl border bg-card p-6 shadow-soft">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
                    <f.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-semibold">{f.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16">
          <div className="flex flex-col items-center gap-6 rounded-3xl bg-brand-dark px-6 py-12 text-center text-white md:flex-row md:text-left">
            <Pipo action="idle" mood="excited" size={140} />
            <div className="flex-1">
              <h2 className="text-2xl font-bold sm:text-3xl">Small savings, big dreams.</h2>
              <p className="mt-2 text-emerald-100/80">Create your free account and set your first Ipon Goal in under a minute.</p>
            </div>
            <Button asChild size="lg" className="bg-white text-brand-dark hover:bg-emerald-50">
              <Link href="/register">Create free account</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-5 py-6 text-sm text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} IPON. Save Smart. Spend Wisely. Live Better.</p>
          <p>Your financial data is private and protected by row-level security.</p>
        </div>
      </footer>
    </div>
  );
}
