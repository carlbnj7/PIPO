"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Download, Filter, Plus, Search, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/finance/page-header";
import { EmptyState } from "@/components/finance/empty-state";
import { ErrorState } from "@/components/finance/error-state";
import { Amount } from "@/components/finance/amount";
import { useDateFormat } from "@/components/session-provider";
import { TransactionDialog } from "./transaction-dialog";
import { TransactionRow } from "./transaction-row";
import { TransactionDetails } from "./transaction-details";
import { useTransactions, type TransactionFilters } from "@/lib/queries/finance";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, paymentLabel } from "@/lib/constants";
import { useDebounce } from "@/lib/use-debounce";
import { toCSV } from "@/lib/csv";
import { downloadFile } from "@/lib/utils";
import { sumMoney, money } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import type { Transaction, TransactionType } from "@/lib/types";

export function TransactionsView() {
  const router = useRouter();
  const params = useSearchParams();
  const fmtDate = useDateFormat();

  const [search, setSearch] = React.useState("");
  const [type, setType] = React.useState<"all" | TransactionType>("all");
  const [category, setCategory] = React.useState("all");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [sort, setSort] = React.useState<NonNullable<TransactionFilters["sort"]>>("date_desc");
  const [showFilters, setShowFilters] = React.useState(false);
  const debounced = useDebounce(search, 300);

  const [dialog, setDialog] = React.useState<{ open: boolean; tx: Transaction | null; type: TransactionType }>({ open: false, tx: null, type: "expense" });
  const [selected, setSelected] = React.useState<Transaction | null>(null);

  // /transactions?new=income|expense opens the add dialog (used by quick actions)
  React.useEffect(() => {
    const n = params.get("new");
    if (n === "income" || n === "expense") {
      setDialog({ open: true, tx: null, type: n });
      router.replace("/transactions", { scroll: false });
    }
  }, [params, router]);

  const filters: TransactionFilters = { search: debounced, type, category, from: from || undefined, to: to || undefined, sort };
  const { data = [], isLoading, error, refetch, isFetching } = useTransactions(filters);

  const income = sumMoney(data.filter((t) => t.type === "income").map((t) => t.amount));
  const expense = sumMoney(data.filter((t) => t.type === "expense").map((t) => t.amount));
  const filtersActive = !!(debounced || type !== "all" || category !== "all" || from || to);

  const grouped = React.useMemo(() => {
    if (!sort.startsWith("date")) return null;
    const map = new Map<string, Transaction[]>();
    for (const t of data) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return [...map.entries()];
  }, [data, sort]);

  const clearFilters = () => {
    setSearch("");
    setType("all");
    setCategory("all");
    setFrom("");
    setTo("");
  };

  const exportCSV = () => {
    const csv = toCSV(data, [
      { header: "Date", value: (t) => t.date },
      { header: "Title", value: (t) => t.title },
      { header: "Type", value: (t) => t.type },
      { header: "Category", value: (t) => t.category },
      { header: "Amount", value: (t) => money(t.amount) },
      { header: "Payment method", value: (t) => paymentLabel(t.payment_method) },
      { header: "Notes", value: (t) => t.notes },
    ]);
    downloadFile(`pipo-transactions-${todayISO()}.csv`, csv);
  };

  const categoryOptions =
    type === "income" ? INCOME_CATEGORIES : type === "expense" ? EXPENSE_CATEGORIES : null;

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Every peso in and out, in one place."
        actions={
          <>
            <Button variant="outline" onClick={exportCSV} disabled={data.length === 0}>
              <Download /> Export CSV
            </Button>
            <Button variant="secondary" onClick={() => setDialog({ open: true, tx: null, type: "income" })}>
              <ArrowDownLeft /> Income
            </Button>
            <Button onClick={() => setDialog({ open: true, tx: null, type: "expense" })}>
              <Plus /> Expense
            </Button>
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="grid gap-3 p-4 sm:p-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, category or notes"
                className="pl-10"
                aria-label="Search transactions"
              />
            </div>
            <Button variant="outline" size="icon" className="sm:hidden" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} aria-label="Filters">
              <Filter />
            </Button>
          </div>
          <div className={`${showFilters ? "grid" : "hidden"} gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-5`}>
            <Select value={type} onValueChange={(v) => { setType(v as typeof type); setCategory("all"); }}>
              <SelectTrigger aria-label="Type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="income">Income</SelectItem>
                <SelectItem value="expense">Expenses</SelectItem>
              </SelectContent>
            </Select>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger aria-label="Category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {categoryOptions ? (
                  categoryOptions.map((c) => (
                    <SelectItem key={c.name} value={c.name}>
                      {c.name}
                    </SelectItem>
                  ))
                ) : (
                  <>
                    <SelectGroup>
                      <SelectLabel>Expenses</SelectLabel>
                      {EXPENSE_CATEGORIES.filter((c) => c.name !== "Other").map((c) => (
                        <SelectItem key={`e-${c.name}`} value={c.name}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Income</SelectLabel>
                      {INCOME_CATEGORIES.map((c) => (
                        <SelectItem key={`i-${c.name}`} value={c.name}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </>
                )}
              </SelectContent>
            </Select>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" max={to || undefined} />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" min={from || undefined} />
            <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
              <SelectTrigger aria-label="Sort">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date_desc">Newest first</SelectItem>
                <SelectItem value="date_asc">Oldest first</SelectItem>
                <SelectItem value="amount_desc">Highest amount</SelectItem>
                <SelectItem value="amount_asc">Lowest amount</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {filtersActive && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="text-muted-foreground">{data.length} result{data.length === 1 ? "" : "s"}</span>
              <span className="flex items-center gap-1 text-income">
                <ArrowDownLeft className="h-3.5 w-3.5" /> <Amount value={income} />
              </span>
              <span className="flex items-center gap-1 text-expense">
                <ArrowUpRight className="h-3.5 w-3.5" /> <Amount value={expense} />
              </span>
              <button onClick={clearFilters} className="ml-auto inline-flex items-center gap-1 font-medium text-primary hover:underline">
                <X className="h-3.5 w-3.5" /> Clear filters
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card aria-busy={isFetching}>
        <CardContent className="p-2 sm:p-3">
          {isLoading ? (
            <div className="grid gap-2 p-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 py-1.5">
                  <Skeleton className="h-10 w-10" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="mt-1.5 h-3 w-24" />
                  </div>
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </div>
          ) : error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : data.length === 0 ? (
            filtersActive ? (
              <EmptyState compact mood="calm" title="No matching transactions" description="Try a different search or clear the filters." action={<Button variant="outline" onClick={clearFilters}>Clear filters</Button>} />
            ) : (
              <EmptyState
                title="No transactions yet"
                description="Log your first income or expense and PIPO will start tracking your money."
                action={<Button onClick={() => setDialog({ open: true, tx: null, type: "expense" })}><Plus /> Add transaction</Button>}
              />
            )
          ) : grouped ? (
            grouped.map(([date, items]) => {
              const net = sumMoney(items.map((t) => (t.type === "income" ? Number(t.amount) : -Number(t.amount))));
              return (
                <section key={date} className="mb-1">
                  <div className="sticky top-16 z-[1] flex items-center justify-between bg-card/95 px-2 py-2 text-xs font-semibold text-muted-foreground backdrop-blur">
                    <span>{date === todayISO() ? "Today" : fmtDate(date)}</span>
                    <Amount value={net} signed className={net >= 0 ? "text-income" : ""} />
                  </div>
                  {items.map((t) => (
                    <TransactionRow key={t.id} tx={t} onClick={() => setSelected(t)} />
                  ))}
                </section>
              );
            })
          ) : (
            data.map((t) => <TransactionRow key={t.id} tx={t} onClick={() => setSelected(t)} />)
          )}
          {data.length >= 1000 && <p className="p-3 text-center text-xs text-muted-foreground">Showing the first 1,000 results. Narrow the date range to see more.</p>}
        </CardContent>
      </Card>

      <TransactionDetails
        tx={selected}
        onOpenChange={(o) => !o && setSelected(null)}
        onEdit={(tx) => {
          setSelected(null);
          setDialog({ open: true, tx, type: tx.type });
        }}
      />
      <TransactionDialog open={dialog.open} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} transaction={dialog.tx} defaultType={dialog.type} />
    </>
  );
}
