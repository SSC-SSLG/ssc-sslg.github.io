import { useEffect, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import StudentFields, { emptyStudentFields, missingStudentFields, type StudentFieldValues } from '@/components/StudentFields'
import { api, errorMessage } from '@/lib/api'
import { buildFullName, yearLevel } from '@/lib/name'
import { getDeviceId, type StudentProfile } from '@/lib/storage'

export default function Register({ onRegistered }: { onRegistered: (p: StudentProfile) => void }) {
  const [v, setV] = useState<StudentFieldValues>(emptyStudentFields)
  const { lastName, firstName, mi, grade, section, adviser } = v
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    // Warm up the scanner code while the student types (helps on slow data).
    const warm = () => void import('html5-qrcode').catch(() => {})
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number }
    if (w.requestIdleCallback) w.requestIdleCallback(warm)
    else window.setTimeout(warm, 1500)
  }, [])

  const preview = buildFullName(lastName, firstName, mi)
  const canSubmit = !!preview && !!grade && !!section.trim() && !!adviser.trim() && !submitting

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setSubmitting(true)
    setError('')
    try {
      const s = await api.register({
        lastName,
        firstName,
        mi,
        grade,
        section: section.trim(),
        adviser: adviser.trim(),
        deviceId: getDeviceId(),
      })
      onRegistered({
        studentId: s.studentId,
        fullName: s.fullName,
        grade: s.grade,
        section: s.section,
        adviser: s.adviser,
        registeredAt: new Date().toISOString(),
      })
    } catch (err) {
      setError(errorMessage(err))
      setSubmitting(false)
    }
  }

  // Tell the student what's still missing instead of a silent disabled button.
  const missing = missingStudentFields(v)

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Register</h1>
        <p className="mt-1 text-base text-muted-foreground">
          Do this once. After this, the app opens straight to your Time In and Time Out screen.
        </p>
      </header>

      <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
        <StudentFields value={v} onChange={setV} />

        {/* Same layout as the name card on the home screen, so students see exactly what they'll get. */}
        {preview && (
          <section aria-live="polite" className="rounded-xl border bg-muted/40 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">You will appear as</p>
            <p className="mt-1 break-words text-lg font-bold leading-tight">{preview}</p>
            {grade && section.trim() && (
              <p className="text-sm text-muted-foreground">
                {yearLevel(grade)} · {section.trim()}
              </p>
            )}
            {adviser.trim() && <p className="text-sm text-muted-foreground">Adviser: {adviser.trim()}</p>}
          </section>
        )}

        {error && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2">
          <Button type="submit" size="lg" disabled={!canSubmit} className="w-full">
            {submitting ? (
              <>
                <Loader2 className="animate-spin" /> Registering…
              </>
            ) : (
              'Register'
            )}
          </Button>
          {!submitting && missing.length > 0 && (
            <p className="text-center text-sm text-muted-foreground">Still needed: {missing.join(', ')}.</p>
          )}
        </div>
      </form>
    </main>
  )
}
