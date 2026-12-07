import Link from "next/link";
import { Pipo } from "@/components/pipo/pipo";
import { ShieldCheck, Sparkles, TrendingUp } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-brand-dark p-10 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/30 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl" aria-hidden />
        <Link href="/" className="relative flex items-center gap-2 text-xl font-extrabold tracking-tight">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10">
            <Pipo still size={34} title="PIPO logo" />
          </span>
          PIPO
        </Link>
        <div className="relative my-auto">
          <Pipo action="wave" holdingCoin size={240} className="-ml-4" />
          <h2 className="mt-6 max-w-md text-4xl font-bold leading-tight tracking-tight">Save Smart. Spend Wisely. Live Better.</h2>
          <p className="mt-3 max-w-md text-emerald-100/80">Track every peso, plan your budget and grow your ipon — with PIPO cheering you on.</p>
          <ul className="mt-8 grid gap-3 text-sm text-emerald-50/90">
            <li className="flex items-center gap-3"><TrendingUp className="h-5 w-5 text-emerald-300" /> Clear dashboards built from your real numbers</li>
            <li className="flex items-center gap-3"><Sparkles className="h-5 w-5 text-emerald-300" /> Goals, challenges and badges that make saving fun</li>
            <li className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-emerald-300" /> Your data is private — only you can see it</li>
          </ul>
        </div>
        <p className="relative text-xs text-emerald-100/60">© {new Date().getFullYear()} PIPO</p>
      </div>
      <div className="flex flex-col items-center justify-center px-4 py-8 pt-safe sm:px-8">
        <div className="mb-6 mt-4 flex flex-col items-center lg:hidden">
          <Pipo action="wave" size={120} />
          <p className="mt-1 text-2xl font-extrabold tracking-tight">PIPO</p>
          <p className="text-sm text-muted-foreground">Save Smart. Spend Wisely. Live Better.</p>
        </div>
        <div className="glass-card w-full max-w-sm rounded-[28px] p-6 sm:max-w-md sm:p-8">{children}</div>
      </div>
    </div>
  );
}
