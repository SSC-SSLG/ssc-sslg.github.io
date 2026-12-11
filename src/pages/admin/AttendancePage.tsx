import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ExternalLink, Loader2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { usePolling } from '@/hooks/usePolling'
import { api, errorMessage, type AttendanceData, type EventItem } from '@/lib/api'
import { formatDate } from '@/lib/time'

export default function AttendancePage() {
  const [params, setParams] = useSearchParams()
  const eventId = params.get('event') ?? ''

  const [events, setEvents] = useState<EventItem[] | null>(null)
  const [data, setData] = useState<AttendanceData | null>(null)
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    api
      .getEvents()
      .then((list) => {
        setEvents(list)
        if (!eventId && list.length) setParams({ event: list[0].eventId }, { replace: true })
      })
      .catch((err) => setError(errorMessage(err)))
  }, [])

  useEffect(() => {
    setData(null)
    setError('')
  }, [eventId])

  const load = useCallback(async () => {
    if (!eventId) return
    try {
      const d = await api.getAttendance(eventId)
      setData(d)
      setError('')
      setUpdatedAt(new Date())
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [eventId])

  usePolling(load, 10_000, !!eventId)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!data) return []
    return q ? data.rows.filter((r) => r.fullName.toLowerCase().includes(q) || r.adviser.toLowerCase().includes(q)) : data.rows
  }, [data, query])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Attendance</CardTitle>
        <CardDescription>Refreshes every 10 seconds{updatedAt ? ` · updated ${updatedAt.toLocaleTimeString()}` : ''}.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="att-event">Event</Label>
            <NativeSelect
              id="att-event"
              value={eventId}
              disabled={!events}
              onChange={(e) => setParams({ event: e.target.value }, { replace: true })}
            >
              <option value="" disabled>
                {events ? (events.length ? 'Choose an event' : 'No events yet') : 'Loading…'}
              </option>
              {events?.map((ev) => (
                <option key={ev.eventId} value={ev.eventId}>
                  {ev.name} ({formatDate(ev.date)})
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="att-search">Search</Label>
            <Input id="att-search" placeholder="Name or adviser" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {eventId && !data && !error && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        )}

        {data && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg">
                <span className="text-3xl font-bold tabular-nums">{data.count}</span> timed in
                <span className="mx-2 text-muted-foreground">·</span>
                <span className="text-3xl font-bold tabular-nums">{data.timedOutCount ?? 0}</span> timed out
                {query && rows.length !== data.count ? ` (${rows.length} shown)` : ''}
              </p>
              <a href={data.sheetUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-1 text-sm font-medium underline">
                Open Google Sheet <ExternalLink className="h-4 w-4" />
              </a>
            </div>
            <div className="rounded-md border bg-background">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Full name</TableHead>
                    <TableHead>Adviser</TableHead>
                    <TableHead className="text-right">Time in</TableHead>
                    <TableHead className="text-right">Time out</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                        {data.count === 0 ? 'Nobody has timed in yet.' : 'No matches.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.map((r, i) => (
                      <TableRow key={r.studentId + r.timeInFull}>
                        <TableCell className="tabular-nums text-muted-foreground">{rows.length - i}</TableCell>
                        <TableCell className="font-medium">{r.fullName}</TableCell>
                        <TableCell>{r.adviser}</TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">{r.timeIn}</TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">
                          {r.timeOut || <span className="text-muted-foreground">—</span>}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
