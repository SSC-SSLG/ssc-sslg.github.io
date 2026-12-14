import { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  LogIn,
  LogOut,
  ClipboardList,
  RefreshCw,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  api,
  ApiError,
  errorMessage,
  type StatusRecord,
  type StudentStatus,
} from "@/lib/api";
import { usePolling } from "@/hooks/usePolling";
import { yearLevel } from "@/lib/name";
import { getDeviceId, type StudentProfile } from "@/lib/storage";
import { cn } from "@/lib/utils";

function initials(fullName: string): string {
  // fullName is "DELA CRUZ, Juan D." -> "JD"
  const [last = "", rest = ""] = fullName.split(",");
  const first = rest.trim()[0] ?? "";
  return (first + (last.trim()[0] ?? "")).toUpperCase();
}

export default function Home({
  profile,
  onReset,
}: {
  profile: StudentProfile;
  /** The organizer removed this student: go back to the Register form. */
  onReset: () => void;
}) {
  const [records, setRecords] = useState<StatusRecord[] | null>(null);
  const [openEvent, setOpenEvent] = useState(false);
  const [requirements, setRequirements] = useState<
    StudentStatus["requirements"]
  >([]);
  const [openEvents, setOpenEvents] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setError("");
    setRecords(null);
    try {
      const s = await api.getStatus({
        studentId: profile.studentId,
        deviceId: getDeviceId(),
      });
      setRecords(s.records);
      setOpenEvent(s.canTimeIn);
      setRequirements(s.requirements ?? []);
      setOpenEvents(s.openEvents ?? []);
    } catch (err) {
      if (err instanceof ApiError && err.code === "STUDENT_NOT_FOUND")
        setNotFound(true);
      setError(errorMessage(err));
    }
  }, [profile.studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Quiet re-check: keeps what's on screen and ignores failures (the next tick retries).
  const refresh = useCallback(async () => {
    try {
      const s = await api.getStatus({
        studentId: profile.studentId,
        deviceId: getDeviceId(),
      });
      setRecords(s.records);
      setOpenEvent(s.canTimeIn);
      setRequirements(s.requirements ?? []);
      setOpenEvents(s.openEvents ?? []);
    } catch (err) {
      // The account was deleted while the app was open.
      if (err instanceof ApiError && err.code === "STUDENT_NOT_FOUND")
        setNotFound(true);
    }
  }, [profile.studentId]);

  // Time Out is offered only after a time-in that hasn't been timed out yet (and the event is still open).
  // Events the student can time out of now (shown on the Time Out button).
  const timeOutEvents = (records ?? [])
    .filter((r) => r.active && !r.timeOut && r.timeOutOpen)
    .map((r) => r.eventName);
  const canTimeOut = !!records?.some(
    (r) => r.active && !r.timeOut && r.timeOutOpen,
  );
  // Timed in, but the super admin hasn't opened Time Out yet.
  const waitingForTimeOut =
    !canTimeOut && !!records?.some((r) => r.active && !r.timeOut);
  // An event open today still needs this student's time-in.
  const canTimeIn = !canTimeOut && openEvent;
  const done = records !== null && !canTimeOut && !canTimeIn;
  const timedOut = !!records?.some((r) => r.timeOut);
  // Staff time students in at the desk, so keep checking (also runs when the student reopens the tab).
  usePolling(refresh, 120_000, !notFound);

  if (notFound) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-5 py-8 text-center">
        <UserX className="h-16 w-16 text-destructive" aria-hidden />
        <h1 className="text-2xl font-bold">Account not found</h1>
        <p className="text-base text-muted-foreground">
          We couldn't find your registration. It may have been removed by your
          organizer. Please register again to time in.
        </p>
        <Button size="lg" className="mt-2 w-full" onClick={onReset}>
          Register
        </Button>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      {/* Who this phone belongs to */}
      <section className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-sm">
        <div
          aria-hidden
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-slate-900 text-lg font-bold text-white"
        >
          {initials(profile.fullName)}
        </div>
        <div className="min-w-0">
          <p className="break-words text-lg font-bold leading-tight">
            {profile.fullName}
          </p>
          {profile.grade && (
            <>
              <p className="text-sm text-muted-foreground">
                {yearLevel(profile.grade)} · {profile.section}
              </p>
              <p className="text-sm text-muted-foreground">
                Adviser: {profile.adviser}
              </p>
            </>
          )}
        </div>
      </section>

      {/* Today's attendance */}
      <section
        className="mt-4 rounded-xl bg-slate-50 px-4 py-3"
        aria-live="polite"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Today
        </p>
        {records === null && !error && (
          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking your
            attendance…
          </p>
        )}
        {error && (
          <div className="mt-1 text-sm">
            <p className="text-destructive">{error}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => void load()}
            >
              <RefreshCw /> Try again
            </Button>
          </div>
        )}
        {records?.length === 0 && (
          <p className="mt-1 text-sm text-muted-foreground">
            You haven't timed in today.
          </p>
        )}
        {records?.map((r) => (
          <div key={r.eventId} className="mt-2 flex items-start gap-3">
            {r.timeOut ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
            ) : (
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
            )}
            <div className="min-w-0 text-sm">
              <p className="truncate font-semibold">{r.eventName}</p>
              <p className="text-muted-foreground">
                In{" "}
                <span className="font-medium text-foreground">{r.timeIn}</span>
                {" · "}
                Out{" "}
                {r.timeOut ? (
                  <span className="font-medium text-foreground">
                    {r.timeOut}
                  </span>
                ) : (
                  "not yet"
                )}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* What to do next: staff time students in and out at the attendance desk. */}
      <section className="mt-8 flex flex-col gap-4" aria-live="polite">
        {(canTimeIn || canTimeOut) && (
          <div
            className={cn(
              "flex items-start gap-4 rounded-2xl px-6 py-5 text-white shadow-md",
              canTimeOut ? "bg-slate-900" : "bg-green-600",
            )}
          >
            {canTimeOut ? (
              <LogOut className="mt-1 h-10 w-10 shrink-0" strokeWidth={2.5} aria-hidden />
            ) : (
              <LogIn className="mt-1 h-10 w-10 shrink-0" strokeWidth={2.5} aria-hidden />
            )}
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold">
                {canTimeOut ? "Time Out is open" : "Time In is open"}
              </h1>
              <p className="break-words text-lg font-semibold">
                {(canTimeOut ? timeOutEvents : openEvents).join(" · ")}
              </p>
              <p className="mt-2 text-base opacity-90">
                Go to the attendance desk and give your name. Staff will{" "}
                {canTimeOut ? "time you out" : "time you in"}.
              </p>
            </div>
          </div>
        )}

        {canTimeIn && requirements.length > 0 && (
          <div className="rounded-2xl border bg-card px-6 py-5">
            <div className="flex items-center gap-3">
              <ClipboardList className="h-6 w-6 shrink-0 text-green-600" aria-hidden />
              <h2 className="text-lg font-bold">Bring these</h2>
            </div>
            {requirements.map((r) => (
              <div key={r.eventName} className="mt-3">
                {requirements.length > 1 && (
                  <p className="text-sm font-semibold">{r.eventName}</p>
                )}
                <p className="text-base">{r.text}</p>
              </div>
            ))}
          </div>
        )}

        {/* Nothing to do: the status message is the main content, so it's big. */}
        {(done || (waitingForTimeOut && !canTimeIn)) && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-8 text-center">
            {waitingForTimeOut ? (
              <Clock className="h-12 w-12 text-green-600" aria-hidden />
            ) : timedOut ? (
              <CheckCircle2 className="h-12 w-12 text-slate-500" aria-hidden />
            ) : (
              <CalendarClock className="h-12 w-12 text-slate-500" aria-hidden />
            )}
            <p className="text-xl font-bold">
              {waitingForTimeOut
                ? "You're timed in."
                : timedOut
                  ? "You've timed out."
                  : "No event is open right now."}
            </p>
            <p className="text-base text-muted-foreground">
              {waitingForTimeOut
                ? "Time Out isn't open yet. Please wait until it's time to time out."
                : timedOut
                  ? "This page will update if another event opens."
                  : "This page will update when one opens."}
            </p>
          </div>
        )}

        {records !== null && (
          <Button
            variant="ghost"
            className="self-center"
            onClick={() => void load()}
          >
            <RefreshCw /> Refresh
          </Button>
        )}
      </section>
    </main>
  );
}
