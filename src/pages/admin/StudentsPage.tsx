import { useEffect, useMemo, useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { api, errorMessage, type StudentListItem } from '@/lib/api'
import { yearLevel } from '@/lib/name'

export default function StudentsPage() {
  const [students, setStudents] = useState<StudentListItem[] | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getStudents()
      .then(setStudents)
      .catch((err) => setError(errorMessage(err)))
  }, [])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? (students ?? []).filter((s) =>
          [s.fullName, s.section, s.adviser, s.grade && yearLevel(s.grade)].some((v) => v.toLowerCase().includes(q)),
        ) : (students ?? [])
  }, [students, query])

  const remove = async (s: StudentListItem) => {
    if (
      busy ||
      !window.confirm(
        `Delete ${s.fullName}'s account?\n\nThey can then register again (on any phone). Their past attendance stays in the sheet.`,
      )
    )
      return
    setBusy(s.studentId)
    setError('')
    try {
      setStudents(await api.deleteStudent(s.studentId))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Students</CardTitle>
        <CardDescription>
          Everyone who registered. Delete an account to let that student register again, e.g. after changing phones.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Input placeholder="Search name, section, adviser" aria-label="Search students" value={query} onChange={(e) => setQuery(e.target.value)} />

        {error && <p className="text-sm text-destructive">{error}</p>}

        {students === null ? (
          !error && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </p>
          )
        ) : shown.length === 0 ? (
          <p className="text-muted-foreground">{students.length ? 'No match.' : 'No students yet.'}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {students.length} registered{query.trim() && shown.length !== students.length ? ` (${shown.length} shown)` : ''}
            </p>
            <ul className="divide-y rounded-md border bg-background">
              {shown.map((s) => (
                <li key={s.studentId} className="flex items-center justify-between gap-2 py-3 pl-4 pr-2">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium">{s.fullName}</p>
                    {s.grade && (
                      <>
                        <p className="text-sm text-muted-foreground">
                          {yearLevel(s.grade)} · {s.section}
                        </p>
                        <p className="text-sm text-muted-foreground">Adviser: {s.adviser}</p>
                      </>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      Registered {s.registeredAt}
                      {!s.hasPhone && ' · no phone linked'}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${s.fullName}`}
                    disabled={!!busy}
                    onClick={() => void remove(s)}
                  >
                    {busy === s.studentId ? <Loader2 className="animate-spin" /> : <Trash2 className="text-destructive" />}
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
