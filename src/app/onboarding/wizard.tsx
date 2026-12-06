"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pipo, type PipoAction, type PipoMood } from "@/components/pipo/pipo";
import { SpeechBubble } from "@/components/pipo/speech-bubble";
import { createClient } from "@/lib/supabase/client";
import { CURRENCIES, currencySymbol, parseAmount } from "@/lib/money";
import { GOAL_TEMPLATES, goalIcon } from "@/lib/constants";
import { monthStartISO, todayISO } from "@/lib/dates";
import { cn, friendlyError } from "@/lib/utils";

const STEPS = ["Welcome", "Income", "Budget", "Savings", "Done"] as const;

function MoneyField({ id, value, onChange, symbol, placeholder = "0.00" }: { id: string; value: string; onChange: (v: string) => void; symbol: string; placeholder?: string }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">{symbol}</span>
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn("tabular font-semibold", symbol.length > 1 ? "pl-12" : "pl-8")}
      />
    </div>
  );
}

export function OnboardingWizard({ userId, defaultName }: { userId: string; defaultName: string }) {
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [data, setData] = React.useState({
    name: defaultName,
    currency: "PHP",
    income: "",
    budget: "",
    initialSavings: "",
    goalTemplate: "" as string,
    goalName: "",
    goalTarget: "",
  });
  const symbol = currencySymbol(data.currency);
  const set = <K extends keyof typeof data>(k: K, v: (typeof data)[K]) => setData((d) => ({ ...d, [k]: v }));

  const optionalAmount = (v: string) => (v.trim() === "" ? null : parseAmount(v));

  function validate(): string | null {
    if (step === 0 && !data.name.trim()) return "Please tell PIPO your name.";
    if (step === 1 && data.income.trim() && optionalAmount(data.income) === null) return "Enter a valid income amount, or leave it blank.";
    if (step === 2 && data.budget.trim() && optionalAmount(data.budget) === null) return "Enter a valid budget, or skip this step.";
    if (step === 3) {
      if (data.initialSavings.trim() && optionalAmount(data.initialSavings) === null) return "Enter a valid savings amount, or leave it blank.";
      if (data.goalName.trim() && optionalAmount(data.goalTarget) === null) return "Enter a target amount for your goal.";
    }
    return null;
  }

  function next() {
    const err = validate();
    setError(err);
    if (err) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function skip() {
    setError(null);
    if (step === 1) set("income", "");
    if (step === 2) set("budget", "");
    if (step === 3) setData((d) => ({ ...d, initialSavings: "", goalName: "", goalTarget: "", goalTemplate: "" }));
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  async function finish() {
    setSaving(true);
    setError(null);
    const supabase = createClient();
    try {
      const income = optionalAmount(data.income);
      const budget = optionalAmount(data.budget);
      const initial = optionalAmount(data.initialSavings);
      const goalTarget = optionalAmount(data.goalTarget);

      const prefsRes = await supabase.from("user_preferences").update({ currency: data.currency }).eq("user_id", userId);
      if (prefsRes.error) throw prefsRes.error;

      if (budget) {
        const { error } = await supabase.from("budgets").upsert({ month: monthStartISO(), total_amount: budget, user_id: userId }, { onConflict: "user_id,month" });
        if (error) throw error;
      }

      let goalId: string | null = null;
      if (data.goalName.trim() && goalTarget) {
        const tpl = GOAL_TEMPLATES.find((t) => t.name === data.goalTemplate);
        const { data: g, error } = await supabase
          .from("savings_goals")
          .insert({ name: data.goalName.trim(), target_amount: goalTarget, icon: tpl?.icon ?? "piggy-bank", color: tpl?.color ?? "#10B981" })
          .select("id")
          .single();
        if (error) throw error;
        goalId = g.id;
      }

      if (initial) {
        if (!goalId) {
          const target = Math.max(10000, Math.ceil((initial * 2) / 1000) * 1000);
          const { data: g, error } = await supabase
            .from("savings_goals")
            .insert({ name: "Personal Savings", target_amount: target, icon: "piggy-bank", color: "#EC4899", description: "Your starting ipon." })
            .select("id")
            .single();
          if (error) throw error;
          goalId = g.id;
        }
        // Money saved before using IPON: tracked as savings, not taken from cash balance.
        const { error } = await supabase
          .from("savings_contributions")
          .insert({ goal_id: goalId, amount: initial, kind: "deposit", date: todayISO(), note: "Initial savings", from_balance: false });
        if (error) throw error;
      }

      const { error: profileError } = await supabase
        .from("profiles")
        .update({ full_name: data.name.trim(), monthly_income: income, onboarded: true })
        .eq("id", userId);
      if (profileError) throw profileError;

      toast.success(`Welcome to IPON, ${data.name.trim().split(" ")[0]}!`);
      router.replace("/dashboard?welcome=1");
      router.refresh();
    } catch (e) {
      setError(friendlyError(e));
      setSaving(false);
    }
  }

  const pipo: { mood: PipoMood; action: PipoAction; message: string } = [
    { mood: "happy" as PipoMood, action: "wave" as PipoAction, message: "Hi! I'm PIPO, your savings buddy. What should I call you?" },
    { mood: "happy" as PipoMood, action: "idle" as PipoAction, message: "Knowing your income helps me give better tips. Totally optional!" },
    { mood: "calm" as PipoMood, action: "idle" as PipoAction, message: "A monthly budget keeps spending on track. You can change it anytime." },
    { mood: "happy" as PipoMood, action: "idle" as PipoAction, message: "Got some ipon already? Let's count it — and pick a dream to save for!" },
    { mood: "excited" as PipoMood, action: "celebrate" as PipoAction, message: "All set! Let's start saving smart together." },
  ][step];

  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-8 sm:justify-center">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <div key={s} className={cn("h-1.5 flex-1 rounded-full transition-colors", i <= step ? "bg-primary" : "bg-muted")} />
          ))}
        </div>

        <div className="mb-2 flex flex-col items-center">
          <SpeechBubble message={pipo.message} className="mb-2 max-w-xs text-center" />
          <Pipo mood={pipo.mood} action={pipo.action} playKey={step} size={130} holdingCoin={step === 3} />
        </div>

        <Card className="p-6">
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
              {step === 0 && (
                <div className="grid gap-4">
                  <div>
                    <h1 className="text-xl font-bold">Welcome to IPON</h1>
                    <p className="text-sm text-muted-foreground">Let&apos;s set things up. It only takes a minute.</p>
                  </div>
                  <Field label="Full name" htmlFor="name">
                    <Input id="name" autoComplete="name" value={data.name} onChange={(e) => set("name", e.target.value)} placeholder="Juan dela Cruz" autoFocus />
                  </Field>
                  <Field label="Preferred currency" htmlFor="currency">
                    <Select value={data.currency} onValueChange={(v) => set("currency", v)}>
                      <SelectTrigger id="currency">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CURRENCIES.map((c) => (
                          <SelectItem key={c.code} value={c.code}>
                            {c.symbol} — {c.label} ({c.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              )}
              {step === 1 && (
                <div className="grid gap-4">
                  <div>
                    <h2 className="text-xl font-bold">Monthly income</h2>
                    <p className="text-sm text-muted-foreground">Salary, allowance, or your average earnings per month.</p>
                  </div>
                  <Field label="Monthly income" htmlFor="income" optional>
                    <MoneyField id="income" value={data.income} onChange={(v) => set("income", v)} symbol={symbol} />
                  </Field>
                </div>
              )}
              {step === 2 && (
                <div className="grid gap-4">
                  <div>
                    <h2 className="text-xl font-bold">Monthly budget</h2>
                    <p className="text-sm text-muted-foreground">How much do you plan to spend this month?</p>
                  </div>
                  <Field
                    label="Monthly budget"
                    htmlFor="budget"
                    optional
                    hint={optionalAmount(data.income) ? `Tip: the 50/30/20 guide suggests spending up to ${symbol}${((optionalAmount(data.income) ?? 0) * 0.8).toLocaleString("en-PH", { maximumFractionDigits: 0 })} and saving the rest.` : undefined}
                  >
                    <MoneyField id="budget" value={data.budget} onChange={(v) => set("budget", v)} symbol={symbol} />
                  </Field>
                </div>
              )}
              {step === 3 && (
                <div className="grid gap-4">
                  <div>
                    <h2 className="text-xl font-bold">Savings & goals</h2>
                    <p className="text-sm text-muted-foreground">Both optional — you can add goals later too.</p>
                  </div>
                  <Field label="Savings you already have" htmlFor="initial" optional hint="Counted as savings, not as spendable cash.">
                    <MoneyField id="initial" value={data.initialSavings} onChange={(v) => set("initialSavings", v)} symbol={symbol} />
                  </Field>
                  <div className="grid gap-2">
                    <p className="text-sm font-medium">
                      Pick a first goal <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {GOAL_TEMPLATES.map((t) => {
                        const Icon = goalIcon(t.icon);
                        const active = data.goalTemplate === t.name;
                        return (
                          <button
                            type="button"
                            key={t.name}
                            onClick={() =>
                              setData((d) =>
                                active
                                  ? { ...d, goalTemplate: "", goalName: "", goalTarget: "" }
                                  : { ...d, goalTemplate: t.name, goalName: t.name, goalTarget: String(t.target) },
                              )
                            }
                            aria-pressed={active}
                            className={cn(
                              "flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition-colors",
                              active ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted",
                            )}
                          >
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ backgroundColor: `${t.color}1A`, color: t.color }}>
                              <Icon className="h-4 w-4" />
                            </span>
                            {t.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {data.goalTemplate && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Goal name" htmlFor="goalName">
                        <Input id="goalName" value={data.goalName} onChange={(e) => set("goalName", e.target.value)} />
                      </Field>
                      <Field label="Target amount" htmlFor="goalTarget">
                        <MoneyField id="goalTarget" value={data.goalTarget} onChange={(v) => set("goalTarget", v)} symbol={symbol} />
                      </Field>
                    </div>
                  )}
                </div>
              )}
              {step === 4 && (
                <div className="grid gap-3 text-center">
                  <h2 className="text-xl font-bold">You&apos;re all set, {data.name.trim().split(" ")[0] || "friend"}!</h2>
                  <ul className="mx-auto grid gap-2 text-left text-sm">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" /> Currency: {data.currency}
                    </li>
                    {optionalAmount(data.income) && (
                      <li className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-primary" /> Monthly income: {symbol}
                        {optionalAmount(data.income)?.toLocaleString("en-PH")}
                      </li>
                    )}
                    {optionalAmount(data.budget) && (
                      <li className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-primary" /> Monthly budget: {symbol}
                        {optionalAmount(data.budget)?.toLocaleString("en-PH")}
                      </li>
                    )}
                    {data.goalName && (
                      <li className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-primary" /> First goal: {data.goalName}
                      </li>
                    )}
                    {optionalAmount(data.initialSavings) && (
                      <li className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-primary" /> Starting savings: {symbol}
                        {optionalAmount(data.initialSavings)?.toLocaleString("en-PH")}
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="mt-6 flex items-center gap-2">
            {step > 0 && step < 4 && (
              <Button variant="ghost" onClick={() => setStep((s) => s - 1)} aria-label="Back">
                <ArrowLeft /> Back
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              {step >= 1 && step <= 3 && (
                <Button variant="outline" onClick={skip}>
                  Skip
                </Button>
              )}
              {step < 4 ? (
                <Button onClick={next}>
                  Continue <ArrowRight />
                </Button>
              ) : (
                <Button onClick={finish} loading={saving} size="lg">
                  Go to my dashboard
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
