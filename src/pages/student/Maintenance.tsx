import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

/** Shown to students while the super admin has maintenance mode on. Leaves by itself once it's off. */
export default function Maintenance({ onBack, registered }: { onBack: () => void; registered: boolean }) {
  const [checking, setChecking] = useState(false);
  const backRef = useRef(onBack);
  backRef.current = onBack;

  const check = async () => {
    setChecking(true);
    try {
      await api.ping();
      backRef.current();
    } catch {
      // Still in maintenance (or offline): stay here; the next check retries.
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void api.ping().then(() => backRef.current(), () => {});
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-5 py-8 text-center">
      <Wrench className="h-16 w-16 text-amber-600" aria-hidden />
      <h1 className="text-2xl font-bold">We're updating the app</h1>
      <p className="text-base text-muted-foreground">
        The attendance app is under maintenance. Please try again in a few
        minutes. This page checks again every minute and opens the app when
        it's ready.
      </p>
      {registered && (
        <p className="text-sm text-muted-foreground">
          Your registration is safe. You don't need to register again.
        </p>
      )}
      <Button
        size="lg"
        variant="outline"
        className="mt-2 w-full"
        disabled={checking}
        onClick={() => void check()}
      >
        {checking ? <Loader2 className="animate-spin" /> : <RefreshCw />} Try
        again
      </Button>
    </main>
  );
}
