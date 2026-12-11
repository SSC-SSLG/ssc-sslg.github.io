import { lazy, Suspense, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Register from './Register'
import { clearProfile, getProfile, saveProfile, type StudentProfile } from '@/lib/storage'

// The scanner (and the html5-qrcode library) loads only after registration.
const Scanner = lazy(() => import('./Scanner'))

export default function StudentHome() {
  const [profile, setProfile] = useState<StudentProfile | null>(() => getProfile())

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

  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-black text-white">
          <Loader2 className="h-10 w-10 animate-spin" />
        </div>
      }
    >
      <Scanner
        profile={profile}
        onReset={() => {
          clearProfile()
          setProfile(null)
        }}
      />
    </Suspense>
  )
}
