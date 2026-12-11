import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Plus, QrCode, ScanLine, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage, type EventItem } from '@/lib/api'
import { formatDate, manilaToday, to12h } from '@/lib/time'

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[] | null>(null)
  const [listError, setListError] = useState('')

  const [name, setName] = useState('')
  const [date, setDate] = useState(manilaToday)
  const [startTime, setStartTime] = useState('07:00')
  const [endTime, setEndTime] = useState('09:00')
  const [requirements, setRequirements] = useState('')
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState('')
  const [toggling, setToggling] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  useEffect(() => {
    api
      .getEvents()
      .then(setEvents)
      .catch((err) => setListError(errorMessage(err)))
  }, [])

  const create = async (e: FormEvent) => {
    e.preventDefault()
    if (creating) return
    if (!name.trim()) return setFormError('Event name is required.')
    if (startTime >= endTime) return setFormError('End time must be after start time.')
    setCreating(true)
    setFormError('')
    try {
      const created = await api.createEvent({ name: name.trim(), date, startTime, endTime, requirements: requirements.trim() })
      setEvents((prev) => [created, ...(prev ?? [])])
      setName('')
      setRequirements('')
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  const remove = async (ev: EventItem) => {
    if (
      deleting ||
      !window.confirm(
        `Delete "${ev.name}"?\n\nIts QR codes stop working. Attendance already recorded stays in the Google Sheet.`,
      )
    )
      return
    setDeleting(ev.eventId)
    setListError('')
    try {
      await api.deleteEvent(ev.eventId)
      setEvents((prev) => prev?.filter((x) => x.eventId !== ev.eventId) ?? null)
    } catch (err) {
      setListError(errorMessage(err))
    } finally {
      setDeleting(null)
    }
  }

  const toggle = async (ev: EventItem) => {
    setToggling(ev.eventId)
    setListError('')
    try {
      const updated = await api.setEventActive(ev.eventId, !ev.active)
      setEvents((prev) => prev?.map((x) => (x.eventId === updated.eventId ? updated : x)) ?? null)
    } catch (err) {
      setListError(errorMessage(err))
    } finally {
      setToggling(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>New event</CardTitle>
          <CardDescription>Times are Philippine time (Asia/Manila). Students can only time in inside this window.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="ev-name">Event name</Label>
              <Input id="ev-name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Foundation Day Assembly" />
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="ev-date">Date</Label>
              <Input id="ev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="ev-start">Time-in starts</Label>
              <Input id="ev-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="ev-end">Time-in ends</Label>
              <Input id="ev-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="ev-req">Requirements (optional)</Label>
              <textarea
                id="ev-req"
                rows={2}
                maxLength={300}
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                placeholder="Please present your ticket and proof of enrollment."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="text-xs text-muted-foreground">Students see this when they tap Time In.</p>
            </div>
            {formError && <p className="text-sm text-destructive sm:col-span-2">{formError}</p>}
            <Button type="submit" disabled={creating} className="sm:col-span-2 sm:justify-self-start">
              {creating ? <Loader2 className="animate-spin" /> : <Plus />} Create event
            </Button>
          </form>
        </CardContent>
      </Card>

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
          {events?.length === 0 && <p className="text-muted-foreground">No events yet.</p>}
          {events?.map((ev) => (
            <div key={ev.eventId} className="flex flex-col gap-3 rounded-md border bg-background p-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{ev.name}</p>
                  <Badge variant={ev.active ? 'success' : 'muted'}>{ev.active ? 'Active' : 'Inactive'}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {formatDate(ev.date)} · {to12h(ev.startTime)} – {to12h(ev.endTime)}
                </p>
                {ev.requirements && <p className="mt-1 text-sm">Requirements: {ev.requirements}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={toggling === ev.eventId} onClick={() => void toggle(ev)}>
                  {toggling === ev.eventId && <Loader2 className="animate-spin" />}
                  {ev.active ? 'Deactivate' : 'Activate'}
                </Button>
                <Link to={`/admin/display/${encodeURIComponent(ev.eventId)}`} className={buttonVariants({ size: 'sm' })}>
                  <QrCode /> Time In QR
                </Link>
                <Link
                  to={`/admin/display/${encodeURIComponent(ev.eventId)}?kind=out`}
                  className={buttonVariants({ size: 'sm', variant: 'secondary' })}
                >
                  <QrCode /> Time Out QR
                </Link>
                <Link
                  to={`/admin/scan/${encodeURIComponent(ev.eventId)}`}
                  className={buttonVariants({ size: 'sm', variant: 'outline' })}
                >
                  <ScanLine /> Scan students
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${ev.name}`}
                  disabled={!!deleting}
                  onClick={() => void remove(ev)}
                >
                  {deleting === ev.eventId ? <Loader2 className="animate-spin" /> : <Trash2 className="text-destructive" />}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
