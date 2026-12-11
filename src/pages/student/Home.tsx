import { CheckCircle2, LogIn, LogOut, QrCode } from 'lucide-react'
import type { ScanMode } from '@/lib/api'
import { localDay, type LastActivity, type StudentProfile } from '@/lib/storage'
import { cn } from '@/lib/utils'

function initials(fullName: string): string {
  // fullName is "DELA CRUZ, Juan D." -> "JD"
  const [last = '', rest = ''] = fullName.split(',')
  const first = rest.trim()[0] ?? ''
  return (first + (last.trim()[0] ?? '')).toUpperCase()
}

export default function Home({
  profile,
  last,
  onScan,
}: {
  profile: StudentProfile
  last: LastActivity | null
  onScan: (mode: ScanMode) => void
}) {
  const lastIsToday = !!last && last.day === localDay()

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
          <p className="truncate text-lg font-bold leading-tight">{profile.fullName}</p>
          <p className="truncate text-sm text-muted-foreground">Adviser: {profile.adviser}</p>
        </div>
      </section>

      {/* Last activity on this phone */}
      {last && (
        <section
          className={cn(
            'mt-4 flex items-center gap-3 rounded-xl px-4 py-3',
            last.mode === 'in' ? 'bg-green-50 text-green-900' : 'bg-slate-100 text-slate-900',
          )}
        >
          <CheckCircle2 className={cn('h-6 w-6 shrink-0', last.mode === 'in' ? 'text-green-600' : 'text-slate-500')} />
          <div className="min-w-0 text-sm">
            <p className="font-semibold">
              {last.mode === 'in' ? 'Timed in' : 'Timed out'} {lastIsToday ? 'today' : ''} at {last.time}
            </p>
            <p className="truncate opacity-80">{last.eventName}</p>
          </div>
        </section>
      )}

      {/* Actions */}
      <section className="mt-8 flex flex-1 flex-col gap-4">
        <h1 className="text-2xl font-bold">What would you like to do?</h1>

        <button
          type="button"
          onClick={() => onScan('in')}
          className="flex min-h-28 w-full items-center gap-4 rounded-2xl bg-green-600 px-6 text-left text-white shadow-md transition active:scale-[0.98] active:bg-green-700"
        >
          <LogIn className="h-10 w-10 shrink-0" strokeWidth={2.5} />
          <span>
            <span className="block text-3xl font-extrabold">Time In</span>
            <span className="block text-base opacity-90">When you arrive at the event</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onScan('out')}
          className="flex min-h-28 w-full items-center gap-4 rounded-2xl bg-slate-900 px-6 text-left text-white shadow-md transition active:scale-[0.98] active:bg-slate-800"
        >
          <LogOut className="h-10 w-10 shrink-0" strokeWidth={2.5} />
          <span>
            <span className="block text-3xl font-extrabold">Time Out</span>
            <span className="block text-base opacity-90">When you leave the event</span>
          </span>
        </button>

        <p className="mt-2 flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <QrCode className="h-4 w-4" /> Both open the camera. Scan the QR code on the event screen.
        </p>
      </section>
    </main>
  )
}
