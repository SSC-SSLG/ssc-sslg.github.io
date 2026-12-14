import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  UserPlus,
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
  type DeskItem,
  type WalkInResult,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { usePolling } from "@/hooks/usePolling";

type Result =
  | { ok: true; data: WalkInResult; kind: ScanMode }
  | { ok: false; message: string };

const MAX_SHOWN = 30;

/** Staff search a student by name and time them in or out. No phones or QR needed. */
export default function DeskPage() {
  const { eventId = "" } = useParams();
  const [eventName, setEventName] = useState("");
  const [roster, setRoster] = useState<DeskItem[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    api.getEvents().then(
      (list) => setEventName(list.find((e) => e.eventId === eventId)?.name ?? ""),
      () => {},
    );
  }, [eventId]);

  const load = useCallback(async () => {
    try {
      setRoster(await api.getDeskRoster(eventId));
      setLoadError("");
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [eventId]);

  // Other desks may time students in too, so keep the list fresh.
  usePolling(load, 30_000);

  const matches = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length || !roster) return [];
    return roster.filter((s) => {
      const hay = `${s.fullName} ${s.section}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [roster, query]);

  const counts = useMemo(() => {
    const r = roster ?? [];
    return {
      inside: r.filter((s) => s.timeIn && !s.timeOut).length,
      out: r.filter((s) => s.timeOut).length,
    };
  }, [roster]);

  const act = async (s: DeskItem, kind: ScanMode) => {
    setBusy(s.studentId);
    try {
      const data =
        kind === "in"
          ? await api.deskTimeIn(eventId, s.studentId)
          : await api.walkInTimeOut(eventId, s.studentId);
      setResult({ ok: true, data, kind });
      setRoster(
        (prev) =>
          prev?.map((x) =>
            x.studentId !== s.studentId
              ? x
              : kind === "in"
                ? { ...x, timeIn: data.time }
                : { ...x, timeOut: data.time },
          ) ?? null,
      );
      setQuery(""); // ready for the next student
    } catch (err) {
      setResult({ ok: false, message: errorMessage(err) });
      void load(); // another desk may have done it already
    } finally {
      setBusy(null);
      window.scrollTo({ top: 0 });
    }
  };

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
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold">Attendance desk</h1>
          <p className="break-words text-sm text-muted-foreground">
            {eventName || "…"} · Check their school ID first.
          </p>
        </div>
      </div>

      {result && <ResultCard result={result} />}

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              autoFocus
              placeholder="Type the student's name"
              aria-label="Search student by name or section"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span aria-live="polite">
              {roster
                ? `${counts.inside} inside · ${counts.out} timed out · ${roster.length} registered`
                : "Loading students…"}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void load()}>
              <RefreshCw /> Refresh
            </Button>
          </div>
          {loadError && <p className="text-sm text-destructive">{loadError}</p>}

          {roster === null && !loadError && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </p>
          )}
          {roster && query.trim() && matches.length === 0 && (
            <p className="text-muted-foreground">
              No student matches “{query.trim()}”. Check the spelling, or add
              them below.
            </p>
          )}
          {matches.length > 0 && (
            <ul className="divide-y rounded-md border bg-background">
              {matches.slice(0, MAX_SHOWN).map((s) => (
                <li key={s.studentId} className="flex items-center gap-2 py-3 pl-4 pr-2">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium">{s.fullName}</p>
                    <p className="text-sm text-muted-foreground">
                      {[s.yearLevel, s.section].filter(Boolean).join(" · ")}
                      {s.timeIn && ` · In ${s.timeIn}`}
                      {s.timeOut && ` · Out ${s.timeOut}`}
                    </p>
                  </div>
                  {s.timeOut ? (
                    <span className="shrink-0 px-2 text-sm font-medium text-muted-foreground">
                      Done
                    </span>
                  ) : (
                    <Button
                      disabled={!!busy}
                      onClick={() => void act(s, s.timeIn ? "out" : "in")}
                      className={cn(
                        "shrink-0",
                        !s.timeIn && "bg-green-600 text-white hover:bg-green-700",
                      )}
                    >
                      {busy === s.studentId ? (
                        <Loader2 className="animate-spin" />
                      ) : s.timeIn ? (
                        <LogOut className="hidden sm:block" />
                      ) : (
                        <LogIn className="hidden sm:block" />
                      )}
                      {s.timeIn ? "Time Out" : "Time In"}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {matches.length > MAX_SHOWN && (
            <p className="text-sm text-muted-foreground">
              Showing {MAX_SHOWN} of {matches.length}. Type more of the name.
            </p>
          )}
        </CardContent>
      </Card>

      {adding ? (
        <TimeInForm
          eventId={eventId}
          onCancel={() => setAdding(false)}
          onResult={(r) => {
            setResult(r);
            if (r.ok) {
              setAdding(false);
              setQuery("");
              void load();
            }
          }}
        />
      ) : (
        <Button variant="outline" size="lg" onClick={() => setAdding(true)}>
          <UserPlus /> Not registered? Add student
        </Button>
      )}
    </div>
  );
}

function ResultCard({ result }: { result: Result }) {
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
            {result.kind === "in" ? "Timed in" : "Timed out"} · {result.data.time}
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
  onCancel,
}: {
  eventId: string;
  onResult: (r: Result) => void;
  onCancel: () => void;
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
      onResult({ ok: true, data, kind: "in" });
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
        <p className="mb-4 font-semibold">Add a student who isn't registered</p>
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
              Add and Time In
            </Button>
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancel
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
