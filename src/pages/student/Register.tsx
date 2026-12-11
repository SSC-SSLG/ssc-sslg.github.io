import { useEffect, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { api, errorMessage } from '@/lib/api'
import { buildFullName, cleanInitial, yearLevel } from '@/lib/name'
import { getDeviceId, type StudentProfile } from '@/lib/storage'

export default function Register({ onRegistered }: { onRegistered: (p: StudentProfile) => void }) {
  const [lastName, setLastName] = useState('')
  const [firstName, setFirstName] = useState('')
  const [mi, setMi] = useState('')
  const [grade, setGrade] = useState('')
  const [section, setSection] = useState('')
  const [adviser, setAdviser] = useState('')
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
  const missing = [
    !lastName.trim() && 'last name',
    !firstName.trim() && 'first name',
    !grade && 'year level',
    !section.trim() && 'department - section',
    !adviser.trim() && 'adviser',
  ].filter(Boolean) as string[]

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Register</h1>
        <p className="mt-1 text-base text-muted-foreground">
          Do this once. After this, the app opens straight to your Time In and Time Out screen.
        </p>
      </header>

      <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
        <fieldset className="flex flex-col gap-4">
          <legend className="sr-only">Your name</legend>
          <p aria-hidden className="-mb-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Your name
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="lastName">Last name *</Label>
            <Input
              id="lastName"
              autoComplete="family-name"
              autoCapitalize="words"
              maxLength={50}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Dela Cruz"
              required
            />
          </div>
          {/* First name and the one-letter initial share a row. */}
          <div className="grid grid-cols-[1fr_5.5rem] gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="firstName">First name *</Label>
              <Input
                id="firstName"
                autoComplete="given-name"
                autoCapitalize="words"
                maxLength={50}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Juan"
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="mi">M.I.</Label>
              <Input
                id="mi"
                autoComplete="additional-name"
                autoCapitalize="characters"
                maxLength={1}
                value={mi}
                onChange={(e) => setMi(cleanInitial(e.target.value))}
                placeholder="D"
                aria-describedby="mi-hint"
                className="text-center uppercase"
              />
            </div>
          </div>
          <p id="mi-hint" className="-mt-2 text-xs text-muted-foreground">
            Middle initial is optional.
          </p>
        </fieldset>

        <fieldset className="flex flex-col gap-4 border-t pt-6">
          <legend className="sr-only">Your class</legend>
          <p aria-hidden className="-mb-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Your class
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="grade">Year Level *</Label>
            <NativeSelect id="grade" value={grade} onChange={(e) => setGrade(e.target.value)} required>
              <option value="" disabled>
                Choose your year level
              </option>
              {['1', '2', '3', '4', '5'].map((g) => (
                <option key={g} value={g}>
                  {yearLevel(g)}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="section">Department - Section *</Label>
            <Input
              id="section"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={50}
              value={section}
              onChange={(e) => setSection(e.target.value)}
              placeholder="IT-1A"
              required
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="adviser">Adviser (complete name) *</Label>
            <Input
              id="adviser"
              autoComplete="off"
              autoCapitalize="words"
              maxLength={80}
              value={adviser}
              onChange={(e) => setAdviser(e.target.value)}
              placeholder="Maria L. Santos"
              required
            />
          </div>
        </fieldset>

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
