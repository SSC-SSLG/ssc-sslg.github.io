import { useEffect, useState } from 'react'
import { ADMIN_SESSION_EVENT, adminSession } from '@/lib/api'

/** Current admin token; updates on login, logout, or when the server rejects the session. */
export function useAdminToken() {
  const [token, setToken] = useState<string | null>(() => adminSession.get())
  useEffect(() => {
    const update = () => setToken(adminSession.get())
    window.addEventListener(ADMIN_SESSION_EVENT, update)
    return () => window.removeEventListener(ADMIN_SESSION_EVENT, update)
  }, [])
  return token
}
