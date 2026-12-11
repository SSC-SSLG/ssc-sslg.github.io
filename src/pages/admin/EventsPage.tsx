import { useEffect, useState, type FormEvent } from "react";
import { Link, useOutletContext } from "react-router-dom";
import type { MaintenanceContext } from "./AdminShell";
import { Loader2, Pencil, Plus, QrCode, ScanLine, Trash2, UserPlus, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminSession,
  api,
  errorMessage,
  type EventItem,
  type NewEvent,
} from "@/lib/api";
import { formatDate, manilaToday, to12h } from "@/lib/time";

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [listError, setListError] = useState("");

  const [draft, setDraft] = useState<NewEvent>(() => ({
    name: "",
    date: manilaToday(),
    startTime: "07:00",
    endTime: "09:00",
    requirements: "",
  }));
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [toggling, setToggling] = useState<string | null>(null);
  // Staff only show QR codes and scan; the server enforces this too.
  const isSuper = adminSession.role() === "super";
  const [deleting, setDeleting] = useState<string | null>(null);
  // The event being edited in place, with its unsaved values.
  const [editing, setEditing] = useState<{
    eventId: string;
    values: NewEvent;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");

  useEffect(() => {
    api
      .getEvents()
      .then(setEvents)
      .catch((err) => setListError(errorMessage(err)));
  }, []);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (creating) return;
    const problem = checkEvent(draft);
    if (problem) return setFormError(problem);
    setCreating(true);
    setFormError("");
    try {
      const created = await api.createEvent(trimEvent(draft));
      setEvents((prev) => [created, ...(prev ?? [])]);
      setDraft((d) => ({ ...d, name: "", requirements: "" }));
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const remove = async (ev: EventItem) => {
    if (
      deleting ||
      !window.confirm(
        `Delete "${ev.name}"?\n\nIts QR codes stop working. Attendance already recorded stays in the Google Sheet.`,
      )
    )
      return;
    setDeleting(ev.eventId);
    setListError("");
    try {
      await api.deleteEvent(ev.eventId);
      setEvents(
        (prev) => prev?.filter((x) => x.eventId !== ev.eventId) ?? null,
      );
    } catch (err) {
      setListError(errorMessage(err));
    } finally {
      setDeleting(null);
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;
    const problem = checkEvent(editing.values);
    if (problem) return setEditError(problem);
    setSaving(true);
    setEditError("");
    try {
      const updated = await api.updateEvent(
        editing.eventId,
        trimEvent(editing.values),
      );
      setEvents(
        (prev) =>
          prev?.map((x) => (x.eventId === updated.eventId ? updated : x)) ??
          null,
      );
      setEditing(null);
    } catch (err) {
      setEditError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleSwitch = async (ev: EventItem, kind: "in" | "out") => {
    const label = kind === "in" ? "Time In" : "Time Out";
    const open = !(kind === "in" ? ev.timeInOpen : ev.timeOutOpen);
    if (
      open &&
      !window.confirm(
        `Open ${label} for "${ev.name}"?\n\nStudents can ${kind === "in" ? "time in" : "time out"} as soon as it's open.`,
      )
    )
      return;
    setToggling(ev.eventId + ":" + kind);
    setListError("");
    try {
      const updated = await (kind === "in"
        ? api.setTimeInOpen(ev.eventId, open)
        : api.setTimeOutOpen(ev.eventId, open));
      setEvents(
        (prev) =>
          prev?.map((x) => (x.eventId === updated.eventId ? updated : x)) ??
          null,
      );
    } catch (err) {
      setListError(errorMessage(err));
    } finally {
      setToggling(null);
    }
  };

  const toggle = async (ev: EventItem) => {
    setToggling(ev.eventId);
    setListError("");
    try {
      const updated = await api.setEventActive(ev.eventId, !ev.active);
      setEvents(
        (prev) =>
          prev?.map((x) => (x.eventId === updated.eventId ? updated : x)) ??
          null,
      );
    } catch (err) {
      setListError(errorMessage(err));
    } finally {
      setToggling(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {isSuper && <MaintenanceSwitch />}
      {isSuper && (
        <Card>
          <CardHeader>
            <CardTitle>New event</CardTitle>
            <CardDescription>
              Times are Philippine time (Asia/Manila). Students can only time in
              inside this window.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
              <EventFields idPrefix="ev" value={draft} onChange={setDraft} />
              {formError && (
                <p className="text-sm text-destructive sm:col-span-2">
                  {formError}
                </p>
              )}
              <Button
                type="submit"
                disabled={creating}
                className="sm:col-span-2 sm:justify-self-start"
              >
                {creating ? <Loader2 className="animate-spin" /> : <Plus />}{" "}
                Create event
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Events</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {listError && <p className="text-sm text-destructive">{listError}</p>}
          {events === null && !listError && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </p>
          )}
          {events?.length === 0 && (
            <p className="text-muted-foreground">No events yet.</p>
          )}
          {events?.map((ev) =>
            editing?.eventId === ev.eventId ? (
              <form
                key={ev.eventId}
                onSubmit={save}
                className="grid gap-4 rounded-md border-2 border-primary bg-background p-4 sm:grid-cols-2"
              >
                <p className="font-semibold sm:col-span-2">Edit event</p>
                <EventFields
                  idPrefix={`edit-${ev.eventId}`}
                  value={editing.values}
                  onChange={(values) =>
                    setEditing({ eventId: ev.eventId, values })
                  }
                />
                {editError && (
                  <p className="text-sm text-destructive sm:col-span-2">
                    {editError}
                  </p>
                )}
                <div className="flex gap-2 sm:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 className="animate-spin" />} Save
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={saving}
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <div
                key={ev.eventId}
                className="flex flex-col gap-4 rounded-md border bg-background p-4"
              >
                {/* Details, with Edit/Delete tucked top-right so they don't crowd the run buttons */}
                <div className="space-y-1">
                  <div className="flex items-start gap-2">
                    <p className="min-w-0 flex-1 break-words pt-1 font-semibold leading-snug">
                      {ev.name}
                    </p>
                    {isSuper && (
                      <div className="flex shrink-0 gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Edit ${ev.name}`}
                          onClick={() => {
                            setEditError("");
                            setEditing({
                              eventId: ev.eventId,
                              values: pickEvent(ev),
                            });
                          }}
                        >
                          <Pencil />{" "}
                          <span className="hidden sm:inline">Edit</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${ev.name}`}
                          disabled={!!deleting}
                          onClick={() => void remove(ev)}
                        >
                          {deleting === ev.eventId ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Trash2 className="text-destructive" />
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={ev.active ? "success" : "muted"}>
                      {ev.active ? "Active" : "Inactive"}
                    </Badge>
                    <Badge variant={ev.timeInOpen ? "success" : "muted"}>
                      Time In {ev.timeInOpen ? "open" : "closed"}
                    </Badge>
                    <Badge variant={ev.timeOutOpen ? "success" : "muted"}>
                      Time Out {ev.timeOutOpen ? "open" : "closed"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(ev.date)} · {to12h(ev.startTime)} –{" "}
                    {to12h(ev.endTime)}
                  </p>
                  {ev.requirements && (
                    <p className="text-sm">
                      <span className="font-medium">Requirements:</span>{" "}
                      {ev.requirements}
                    </p>
                  )}
                </div>

                {/* Run the event */}
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <Link
                    to={`/admin/display/${encodeURIComponent(ev.eventId)}`}
                    className={buttonVariants()}
                  >
                    <QrCode /> Time In QR
                  </Link>
                  <Link
                    to={`/admin/display/${encodeURIComponent(ev.eventId)}?kind=out`}
                    className={buttonVariants({ variant: "secondary" })}
                  >
                    <QrCode /> Time Out QR
                  </Link>
                  <Link
                    to={`/admin/scan/${encodeURIComponent(ev.eventId)}`}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    <ScanLine /> Scan students
                  </Link>
                  <Link
                    to={`/admin/walkin/${encodeURIComponent(ev.eventId)}`}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    <UserPlus /> Walk-in
                  </Link>
                </div>

                {/* Super admin switches */}
                {isSuper && (
                  <div className="grid grid-cols-2 gap-2 border-t pt-4 sm:flex">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={toggling === ev.eventId + ":in"}
                      onClick={() => void toggleSwitch(ev, "in")}
                    >
                      {toggling === ev.eventId + ":in" && (
                        <Loader2 className="animate-spin" />
                      )}
                      {ev.timeInOpen ? "Close Time In" : "Open Time In"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={toggling === ev.eventId + ":out"}
                      onClick={() => void toggleSwitch(ev, "out")}
                    >
                      {toggling === ev.eventId + ":out" && (
                        <Loader2 className="animate-spin" />
                      )}
                      {ev.timeOutOpen ? "Close Time Out" : "Open Time Out"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="col-span-2 sm:col-span-1"
                      disabled={toggling === ev.eventId}
                      onClick={() => void toggle(ev)}
                    >
                      {toggling === ev.eventId && (
                        <Loader2 className="animate-spin" />
                      )}
                      {ev.active ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                )}
              </div>
            ),
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const pickEvent = (ev: EventItem): NewEvent => ({
  name: ev.name,
  date: ev.date,
  startTime: ev.startTime,
  endTime: ev.endTime,
  requirements: ev.requirements,
});

const trimEvent = (e: NewEvent): NewEvent => ({
  ...e,
  name: e.name.trim(),
  requirements: e.requirements.trim(),
});

function checkEvent(e: NewEvent): string {
  if (!e.name.trim()) return "Event name is required.";
  if (e.startTime >= e.endTime) return "End time must be after start time.";
  return "";
}

/** The editable fields of an event, shared by the New event form and Edit. */
function EventFields({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: NewEvent;
  onChange: (v: NewEvent) => void;
}) {
  const set = (k: keyof NewEvent) => (e: { target: { value: string } }) =>
    onChange({ ...value, [k]: e.target.value });
  return (
    <>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-name`}>Event name</Label>
        <Input
          id={`${idPrefix}-name`}
          maxLength={100}
          value={value.name}
          onChange={set("name")}
          placeholder="Foundation Day Assembly"
        />
      </div>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-date`}>Date</Label>
        <Input
          id={`${idPrefix}-date`}
          type="date"
          value={value.date}
          onChange={set("date")}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${idPrefix}-start`}>Time-in starts</Label>
        <Input
          id={`${idPrefix}-start`}
          type="time"
          value={value.startTime}
          onChange={set("startTime")}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${idPrefix}-end`}>Time-in ends</Label>
        <Input
          id={`${idPrefix}-end`}
          type="time"
          value={value.endTime}
          onChange={set("endTime")}
          required
        />
      </div>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-req`}>Requirements (optional)</Label>
        <textarea
          id={`${idPrefix}-req`}
          rows={2}
          maxLength={300}
          value={value.requirements}
          onChange={set("requirements")}
          placeholder="Please present your ticket and proof of enrollment."
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p className="text-xs text-muted-foreground">
          Students see this when they tap Time In.
        </p>
      </div>
    </>
  );
}

/** Super admin's switch: students see a maintenance page and scans pause while it's on. */
function MaintenanceSwitch() {
  const { maintenance, setMaintenance } = useOutletContext<MaintenanceContext>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const flip = async () => {
    const on = !maintenance;
    if (
      on &&
      !window.confirm(
        "Turn on maintenance mode?\n\nStudents will see a maintenance page, and all Time In / Time Out scans pause until you turn it off.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      setMaintenance(await api.setMaintenance(on));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-6">
        <Wrench className="h-6 w-6 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            Maintenance mode
            <Badge variant={maintenance ? "warning" : "muted"}>
              {maintenance ? "On" : "Off"}
            </Badge>
          </p>
          <p className="text-sm text-muted-foreground">
            Turn on while you update the app. Students see a maintenance page
            and scans pause.
          </p>
          {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
        </div>
        <Button
          variant={maintenance ? "default" : "outline"}
          disabled={busy}
          onClick={() => void flip()}
          className="w-full sm:w-auto"
        >
          {busy && <Loader2 className="animate-spin" />}
          {maintenance ? "Turn off maintenance" : "Turn on maintenance"}
        </Button>
      </CardContent>
    </Card>
  );
}
