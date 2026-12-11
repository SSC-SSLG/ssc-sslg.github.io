import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api, ApiError, errorMessage } from '@/lib/api'
import { yearLevel } from '@/lib/name'
import { getDeviceId, type StudentProfile } from '@/lib/storage'

/** Backup lane: the student shows this to staff, who scan it. The code changes every 30 seconds. */
export default function MyQr({
  profile,
  onDone,
}: {
  profile: StudentProfile
  /** Back to the home screen (which also shows "Account not found" if the account was deleted). */
  onDone: () => void
}) {
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const [img, setImg] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    let timer: number | undefined
    const load = async () => {
      let next = 3000
      try {
        const t = await api.getMyQr({ studentId: profile.studentId, deviceId: getDeviceId() })
        const url = await QRCode.toDataURL(t.qr, { errorCorrectionLevel: 'M', margin: 1, width: 600 })
        if (cancelled) return
        setImg(url)
        setError('')
        next = t.secondsLeft * 1000 + 300 // fetch the new code right after it rotates
      } catch (err) {
        if (cancelled) return
        if (err instanceof ApiError && err.code === 'STUDENT_NOT_FOUND') return doneRef.current()
        setError(errorMessage(err))
      }
      timer = window.setTimeout(load, next)
    }
    void load()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [profile.studentId])

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center gap-5 bg-white px-5 pb-8 pt-[max(1rem,env(safe-area-inset-top))] text-center">
      <div className="flex w-full">
        <Button variant="ghost" onClick={onDone}>
          <ArrowLeft /> Back
        </Button>
      </div>

      <div>
        <h1 className="text-2xl font-bold">Show this to staff</h1>
        <p className="mt-1 text-base text-muted-foreground">They will scan it to time you in or out.</p>
      </div>

      <div className="flex aspect-square w-full max-w-xs items-center justify-center">
        {img ? (
          <img src={img} alt="Your QR code" className="h-full w-full [image-rendering:pixelated]" />
        ) : (
          !error && <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error} Retrying…</p>}

      <div>
        <p className="break-words text-lg font-bold">{profile.fullName}</p>
        {profile.grade && (
          <p className="text-sm text-muted-foreground">
            {yearLevel(profile.grade)} · {profile.section}
          </p>
        )}
      </div>

      <p className="text-sm text-muted-foreground">
        The code changes every 30 seconds, so a screenshot won't work. When staff are done, tap Back.
      </p>
    </main>
  )
}
