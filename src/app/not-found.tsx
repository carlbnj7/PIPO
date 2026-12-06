import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Pipo } from "@/components/pipo/pipo";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <Pipo mood="worried" size={150} />
        <h1 className="mt-4 text-2xl font-bold">Oink! Page not found</h1>
        <p className="mt-1 text-muted-foreground">PIPO looked everywhere, but this page doesn&apos;t exist.</p>
        <Button asChild className="mt-6">
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
