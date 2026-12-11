import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import StudentFields, {
  emptyStudentFields,
  missingStudentFields,
  studentPreviewName,
  type StudentFieldValues,
} from "@/components/StudentFields";
import {
  api,
  errorMessage,
  type ScanMode,
  type WalkInItem,
  type WalkInResult,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type Result = { ok: true; data: WalkInResult } | { ok: false; message: string };

/** Staff time in/out students who have no phone at the event, by typing their details. */
export default function WalkInPage() {
  const { eventId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const kind: ScanMode = params.get("kind") === "out" ? "out" : "in";
  const setKind = (k: ScanMode) =>
    setParams(k === "out" ? { kind: "out" } : {}, { replace: true });

  const [eventName, setEventName] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    api.getEvents().then(
      (list) => setEventName(list.find((e) => e.eventId === eventId)?.name ?? ""),
      () => {},
    );
  }, [eventId]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2">
        <Link
          to="/admin/events"
          aria-label="Back to events"
          className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-accent"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-bold">Walk-in</h1>
          <p className="break-words text-sm text-muted-foreground">
            {eventName || "…"} · For students without a phone. Check their
            school ID first.
          </p>
        </div>
      </div>

      <div
        role="group"
        aria-label="Time In or Time Out"
        className="grid grid-cols-2 gap-1 rounded-full border bg-muted p-1"
      >
        {(["in", "out"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => {
              setKind(k);
              setResult(null);
            }}
            className={cn(
              "flex min-h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition",
              kind === k
                ? k === "in"
                  ? "bg-green-600 text-white"
                  : "bg-slate-900 text-white"
                : "text-muted-foreground",
            )}
          >
            {k === "in" ? <LogIn className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}
            {k === "in" ? "Time In" : "Time Out"}
          </button>
        ))}
      </div>

      {result && <ResultCard result={result} kind={kind} />}

      {kind === "in" ? (
        <TimeInForm eventId={eventId} onResult={setResult} />
      ) : (
        <TimeOutList eventId={eventId} onResult={setResult} />
      )}
    </div>
  );
}

function ResultCard({ result, kind }: { result: Result; kind: ScanMode }) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-xl p-4",
        result.ok ? "bg-green-50 text-green-900" : "bg-red-50 text-red-900",
      )}
    >
      {result.ok ? (
        <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-green-600" />
      ) : (
        <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
      )}
      {result.ok ? (
        <div className="min-w-0">
          <p className="font-semibold">
            {kind === "in" ? "Timed in" : "Timed out"} · {result.data.time}
          </p>
          <p className="break-words">{result.data.fullName}</p>
          <p className="text-sm opacity-80">
            {result.data.yearLevel} · {result.data.section}
            {result.data.existing && " · already registered"}
          </p>
        </div>
      ) : (
        <p className="font-medium">{result.message}</p>
      )}
    </div>
  );
}

function TimeInForm({
  eventId,
  onResult,
}: {
  eventId: string;
  onResult: (r: Result) => void;
}) {
  const [v, setV] = useState<StudentFieldValues>(emptyStudentFields);
  const [submitting, setSubmitting] = useState(false);
  const missing = missingStudentFields(v);
  const preview = studentPreviewName(v);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (missing.length || submitting) return;
    setSubmitting(true);
    try {
      const data = await api.walkInTimeIn(eventId, {
        ...v,
        section: v.section.trim(),
        adviser: v.adviser.trim(),
      });
      onResult({ ok: true, data });
      setV(emptyStudentFields); // ready for the next student
    } catch (err) {
      onResult({ ok: false, message: errorMessage(err) });
    } finally {
      setSubmitting(false);
      window.scrollTo({ top: 0 });
    }
  };

  return (
    <Card>
      <CardContent className="pt-6">
        <form onSubmit={submit} noValidate className="flex flex-col gap-6">
          <StudentFields value={v} onChange={setV} idPrefix="walkin-" whose="Student's" />
          {preview && (
            <p className="rounded-lg bg-muted px-4 py-3 text-sm">
              Will be timed in as{" "}
              <span className="font-semibold">{preview}</span>
            </p>
          )}
          <div className="flex flex-col gap-2">
            <Button
              type="submit"
              size="lg"
              disabled={!!missing.length || submitting}
              className="w-full bg-green-600 text-white hover:bg-green-700"
            >
              {submitting ? <Loader2 className="animate-spin" /> : <LogIn />}
              Time In
            </Button>
            {/* Hidden on a blank form, so it doesn't read as an error right after a time-in. */}
            {!submitting && missing.length > 0 && missing.length < 5 && (
              <p className="text-center text-sm text-muted-foreground">
                Still needed: {missing.join(", ")}.
              </p>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function TimeOutList({
  eventId,
  onResult,
}: {
  eventId: string;
  onResult: (r: Result) => void;
}) {
  const [items, setItems] = useState<WalkInItem[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError("");
    setItems(null);
    try {
      setItems(await api.getWalkIns(eventId));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter(
      (i) => !q || `${i.fullName} ${i.section}`.toLowerCase().includes(q),
    );
  }, [items, query]);

  const timeOut = async (item: WalkInItem) => {
    setBusy(item.studentId);
    try {
      const data = await api.walkInTimeOut(eventId, item.studentId);
      onResult({ ok: true, data });
      setItems((prev) => prev?.filter((x) => x.studentId !== item.studentId) ?? null);
    } catch (err) {
      onResult({ ok: false, message: errorMessage(err) });
    } finally {
      setBusy(null);
      window.scrollTo({ top: 0 });
    }
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">Walk-ins still timed in</p>
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            <RefreshCw /> Refresh
          </Button>
        </div>
        <Input
          placeholder="Search name or section"
          aria-label="Search walk-ins"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {error && <p className="text-sm text-destructive">{error}</p>}
        {items === null && !error && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        )}
        {items && shown.length === 0 && (
          <p className="text-muted-foreground">
            {items.length ? "No match." : "No walk-ins are timed in right now."}
          </p>
        )}
        {shown.length > 0 && (
          <ul className="divide-y rounded-md border bg-background">
            {shown.map((i) => (
              <li key={i.studentId} className="flex items-center gap-2 py-3 pl-4 pr-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">{i.fullName}</p>
                  <p className="text-sm text-muted-foreground">
                    {i.yearLevel} · {i.section} · In {i.timeIn}
                  </p>
                </div>
                <Button
                  disabled={!!busy}
                  onClick={() => void timeOut(i)}
                  className="shrink-0"
                >
                  {busy === i.studentId ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <LogOut className="hidden sm:block" />
                  )}
                  Time Out
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
