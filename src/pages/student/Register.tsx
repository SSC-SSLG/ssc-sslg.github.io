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

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Register</h1>
        <p className="mt-1 text-base text-muted-foreground">
          Do this once. After this, the app opens straight to your Time In and Time Out screen.
        </p>
      </header>

      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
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

        <div className="flex flex-col gap-2">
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
          <Label htmlFor="mi">Middle initial (optional)</Label>
          <Input
            id="mi"
            autoComplete="additional-name"
            autoCapitalize="characters"
            maxLength={1}
            value={mi}
            onChange={(e) => setMi(cleanInitial(e.target.value))}
            placeholder="D"
            className="w-24 text-center uppercase"
          />
        </div>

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

        <div className="rounded-md bg-muted px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">You will appear as</p>
          <p className="mt-1 min-h-6 text-lg font-semibold">{preview || '—'}</p>
          {grade && section.trim() && (
            <p className="text-sm text-muted-foreground">
              {yearLevel(grade)} · {section.trim()}
              {adviser.trim() && ` · ${adviser.trim()}`}
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" size="lg" disabled={!canSubmit} className="w-full">
          {submitting ? (
            <>
              <Loader2 className="animate-spin" /> Registering…
            </>
          ) : (
            'Register'
          )}
        </Button>
      </form>
    </main>
  )
}
