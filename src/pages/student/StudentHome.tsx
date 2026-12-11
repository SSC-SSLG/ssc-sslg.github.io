import { lazy, Suspense, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Register from './Register'
import Home from './Home'
import type { ScanMode } from '@/lib/api'
import { clearProfile, getProfile, saveProfile, type StudentProfile } from '@/lib/storage'

// The scanner (and the html5-qrcode library) loads only when a student taps Time In or Time Out.
const Scanner = lazy(() => import('./Scanner'))

export default function StudentHome() {
  const [profile, setProfile] = useState<StudentProfile | null>(() => getProfile())
  const [mode, setMode] = useState<ScanMode | null>(null)

  // Only reachable after an organizer removed this student (STUDENT_NOT_FOUND).
  const reset = () => {
    clearProfile()
    setProfile(null)
    setMode(null)
  }

  if (!profile) {
    return (
      <Register
        onRegistered={(p) => {
          saveProfile(p)
          setProfile(p)
        }}
      />
    )
  }

  if (!mode) {
    // Home re-checks today's attendance every time it is shown (e.g. after a scan).
    return (
      <Home
        profile={profile}
        onReset={reset}
        onScan={(m) => {
          void import('./Scanner') // start loading the camera code right away
          setMode(m)
        }}
      />
    )
  }

  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-black text-white">
          <Loader2 className="h-10 w-10 animate-spin" />
        </div>
      }
    >
      <Scanner key={mode} profile={profile} mode={mode} onDone={() => setMode(null)} onReset={reset} />
    </Suspense>
  )
}
