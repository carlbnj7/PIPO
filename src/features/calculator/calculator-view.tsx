"use client";

import * as React from "react";
import { addMonths } from "date-fns";
import { AlertTriangle, Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/finance/page-header";
import { AmountInput } from "@/components/finance/amount-input";
import { Amount } from "@/components/finance/amount";
import { AreaTrendChart } from "@/components/charts";
import { useSession } from "@/components/session-provider";
import { savingsPlan } from "@/lib/finance/goals";
import { allocateBudget, compoundGrowth } from "@/lib/finance/calculators";
import { toISODate, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

const num = (v: string) => {
  const n = Number(v.replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

function SavingsCalculator() {
  const [target, setTarget] = React.useState("20000");
  const [current, setCurrent] = React.useState("0");
  const [date, setDate] = React.useState(toISODate(addMonths(new Date(), 6)));
  const t = num(target);
  const c = num(current);
  const valid = t > 0 && !Number.isNaN(c) && !!date;
  const plan = valid ? savingsPlan(t, c, date) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Savings calculator</CardTitle>
          <CardDescription>How much should you save to hit a target by a date?</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Field label="Target amount" htmlFor="sc-target">
            <AmountInput id="sc-target" value={target} onChange={(e) => setTarget(e.target.value)} />
          </Field>
          <Field label="Current savings" htmlFor="sc-current">
            <AmountInput id="sc-current" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label="Target completion date" htmlFor="sc-date">
            <Input id="sc-date" type="date" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </CardContent>
      </Card>
      <Card className="bg-brand-dark text-white dark:bg-emerald-950">
        <CardHeader>
          <CardTitle>Your plan</CardTitle>
          <CardDescription className="text-emerald-100/70">Amounts are rounded up to the centavo so you always reach the target.</CardDescription>
        </CardHeader>
        <CardContent>
          {!plan ? (
            <p className="text-sm text-emerald-100/80">Enter a target greater than zero, your current savings and a date.</p>
          ) : plan.reached ? (
            <p className="text-lg font-semibold">You&apos;ve already reached this target!</p>
          ) : plan.overdue || plan.perDay === null ? (
            <p className="text-sm text-emerald-100/80">Pick a date in the future.</p>
          ) : (
            <div className="grid gap-3">
              <p className="text-sm text-emerald-100/80">
                Remaining: <Amount value={plan.remaining} className="font-semibold text-white" /> over {plan.daysLeft} day{plan.daysLeft === 1 ? "" : "s"}
              </p>
              {[
                { l: "Every day", v: plan.perDay, n: `${Math.max(1, plan.daysLeft ?? 1)} days` },
                { l: "Every week", v: plan.perWeek, n: `${plan.weeksLeft} weeks` },
                { l: "Every month", v: plan.perMonth, n: `${plan.monthsLeft} month${plan.monthsLeft === 1 ? "" : "s"}` },
              ].map((r) => (
                <div key={r.l} className="flex items-center justify-between rounded-2xl bg-white/10 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium">{r.l}</p>
                    <p className="text-xs text-emerald-100/70">for {r.n}</p>
                  </div>
                  <p className="text-xl font-bold">
                    <Amount value={r.v} />
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function AllocationCalculator() {
  const { profile } = useSession();
  const [income, setIncome] = React.useState(profile.monthly_income ? String(Number(profile.monthly_income)) : "20000");
  const [pct, setPct] = React.useState({ needs: 50, wants: 30, savings: 20 });
  const inc = num(income);
  const a = allocateBudget(Number.isNaN(inc) ? 0 : inc, pct.needs, pct.wants, pct.savings);
  const rows = [
    { key: "needs" as const, label: "Needs", desc: "Rent, food, bills, transport, tuition", color: "#257de0" },
    { key: "wants" as const, label: "Wants", desc: "Dining out, shopping, entertainment", color: "#f47230" },
    { key: "savings" as const, label: "Savings", desc: "Ipon Goals, emergency fund, investments", color: "#059669" },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Budget allocation (50/30/20)</CardTitle>
        <CardDescription>A simple guide for splitting your monthly income. Adjust the percentages to fit your life.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="grid h-fit gap-4">
          <Field label="Monthly income" htmlFor="al-income">
            <AmountInput id="al-income" value={income} onChange={(e) => setIncome(e.target.value)} />
          </Field>
          {rows.map((r) => (
            <div key={r.key} className="grid gap-1.5">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor={`al-${r.key}`} className="font-medium">
                  {r.label}
                </label>
                <span className="tabular font-semibold">{pct[r.key]}%</span>
              </div>
              <input
                id={`al-${r.key}`}
                type="range"
                min={0}
                max={100}
                step={1}
                value={pct[r.key]}
                onChange={(e) => setPct((p) => ({ ...p, [r.key]: Number(e.target.value) }))}
                className="w-full accent-[hsl(var(--primary))]"
              />
            </div>
          ))}
          <div className="flex items-center justify-between">
            <p className={cn("text-sm", a.valid ? "text-muted-foreground" : "font-medium text-destructive")}>
              {a.valid ? "Total: 100%" : (
                <span className="flex items-center gap-1">
                  <AlertTriangle className="h-4 w-4" /> Total is {a.totalPercent}% — make it 100%
                </span>
              )}
            </p>
            <Button variant="ghost" size="sm" onClick={() => setPct({ needs: 50, wants: 30, savings: 20 })}>
              Reset
            </Button>
          </div>
        </div>
        <div className="grid gap-3">
          <div className="flex h-4 overflow-hidden rounded-full bg-muted" aria-hidden>
            {rows.map((r) => (
              <div key={r.key} style={{ width: `${Math.min(100, pct[r.key])}%`, backgroundColor: r.color }} className="h-full border-r-2 border-card last:border-r-0" />
            ))}
          </div>
          {rows.map((r) => (
            <div key={r.key} className="flex items-center gap-3 rounded-2xl border p-4">
              <span className="h-10 w-1.5 rounded-full" style={{ backgroundColor: r.color }} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {r.label} · {pct[r.key]}%
                </p>
                <p className="text-xs text-muted-foreground">{r.desc}</p>
              </div>
              <p className="text-xl font-bold">
                <Amount value={a[r.key]} />
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function CompoundCalculator() {
  const [initial, setInitial] = React.useState("5000");
  const [monthly, setMonthly] = React.useState("1000");
  const [rate, setRate] = React.useState("4");
  const [years, setYears] = React.useState("5");
  const i = num(initial);
  const m = num(monthly);
  const r = Number(rate);
  const y = Number(years);
  const valid = !Number.isNaN(i) && !Number.isNaN(m) && Number.isFinite(r) && r >= 0 && r <= 50 && Number.isInteger(y) && y >= 1 && y <= 50;
  const rows = valid ? compoundGrowth(i, m, r, y) : [];
  const last = rows[rows.length - 1];

  return (
    <div className="grid gap-4">
      <div className="flex items-start gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong>Estimates only — not guaranteed returns.</strong> Real interest rates change, and taxes, fees and inflation are not included. This is not financial advice.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Compound savings</CardTitle>
            <CardDescription>Monthly compounding, deposits at month end</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label="Initial amount" htmlFor="cp-i">
              <AmountInput id="cp-i" value={initial} onChange={(e) => setInitial(e.target.value)} />
            </Field>
            <Field label="Monthly contribution" htmlFor="cp-m">
              <AmountInput id="cp-m" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
            </Field>
            <Field label="Estimated annual interest rate (%)" htmlFor="cp-r" hint="e.g. 4% for a digital bank savings account">
              <Input id="cp-r" type="number" inputMode="decimal" min={0} max={50} step={0.1} value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <Field label="Time period (years)" htmlFor="cp-y">
              <Input id="cp-y" type="number" inputMode="numeric" min={1} max={50} value={years} onChange={(e) => setYears(e.target.value)} />
            </Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Estimated balance</CardTitle>
            <CardDescription>{valid ? `After ${y} year${y === 1 ? "" : "s"}` : "Enter valid values (rate 0–50%, 1–50 years)"}</CardDescription>
          </CardHeader>
          <CardContent>
            {last && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl bg-muted/60 p-3">
                    <p className="text-xs text-muted-foreground">Est. balance</p>
                    <p className="text-lg font-bold">
                      <Amount value={last.balance} />
                    </p>
                  </div>
                  <div className="rounded-2xl bg-muted/60 p-3">
                    <p className="text-xs text-muted-foreground">You contribute</p>
                    <p className="text-lg font-bold">
                      <Amount value={last.contributed} />
                    </p>
                  </div>
                  <div className="rounded-2xl bg-muted/60 p-3">
                    <p className="text-xs text-muted-foreground">Est. interest</p>
                    <p className="text-lg font-bold text-income">
                      <Amount value={last.interest} />
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <AreaTrendChart name="Estimated balance" data={[{ label: "Start", value: i }, ...rows.map((row) => ({ label: `Yr ${row.year}`, fullLabel: `End of year ${row.year}`, value: row.balance }))]} height={220} />
                </div>
                <div className="mt-4 max-h-64 overflow-auto rounded-xl border">
                  <table className="w-full text-sm">
                    <caption className="sr-only">Year-by-year estimate</caption>
                    <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Year</th>
                        <th className="px-3 py-2 text-right font-semibold">Contributed</th>
                        <th className="px-3 py-2 text-right font-semibold">Interest</th>
                        <th className="px-3 py-2 text-right font-semibold">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.year} className="border-t">
                          <td className="px-3 py-2">{row.year}</td>
                          <td className="px-3 py-2 text-right"><Amount value={row.contributed} /></td>
                          <td className="px-3 py-2 text-right"><Amount value={row.interest} /></td>
                          <td className="px-3 py-2 text-right font-semibold"><Amount value={row.balance} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function CalculatorView() {
  return (
    <>
      <PageHeader title="Financial calculators" description="Quick math for smarter money decisions." />
      <Tabs defaultValue="savings">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="savings">Savings</TabsTrigger>
          <TabsTrigger value="allocation">50/30/20</TabsTrigger>
          <TabsTrigger value="compound">Compound</TabsTrigger>
        </TabsList>
        <TabsContent value="savings">
          <SavingsCalculator />
        </TabsContent>
        <TabsContent value="allocation">
          <AllocationCalculator />
        </TabsContent>
        <TabsContent value="compound">
          <CompoundCalculator />
        </TabsContent>
      </Tabs>
    </>
  );
}
