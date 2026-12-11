import { lazy, Suspense, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Register from './Register'
import Home from './Home'
import type { ScanMode } from '@/lib/api'
import {
  clearProfile,
  getLastActivity,
  getProfile,
  localDay,
  saveLastActivity,
  saveProfile,
  type LastActivity,
  type StudentProfile,
} from '@/lib/storage'

// The scanner (and the html5-qrcode library) loads only when a student taps Time In or Time Out.
const Scanner = lazy(() => import('./Scanner'))

export default function StudentHome() {
  const [profile, setProfile] = useState<StudentProfile | null>(() => getProfile())
  const [last, setLast] = useState<LastActivity | null>(() => getLastActivity())
  const [mode, setMode] = useState<ScanMode | null>(null)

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
    return (
      <Home
        profile={profile}
        last={last}
        onScan={(m) => {
          // Start loading the scanner code right away; it is usually cached already.
          void import('./Scanner')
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
      <Scanner
        key={mode}
        profile={profile}
        mode={mode}
        onDone={() => setMode(null)}
        onSuccess={(data) => {
          const a: LastActivity = { mode, eventName: data.eventName, time: data.time, day: localDay() }
          saveLastActivity(a)
          setLast(a)
        }}
        onReset={() => {
          // Only reachable after an organizer removed this student (STUDENT_NOT_FOUND).
          clearProfile()
          setProfile(null)
          setLast(null)
          setMode(null)
        }}
      />
    </Suspense>
  )
}
