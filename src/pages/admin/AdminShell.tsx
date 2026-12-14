import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { ExternalLink, LogOut, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { adminSession, api } from '@/lib/api'
import { cn } from '@/lib/utils'
import Logo from '@/components/Logo'

export type MaintenanceContext = { maintenance: boolean; setMaintenance: (on: boolean) => void }

export default function AdminShell() {
  const isSuper = adminSession.role() === 'super'
  // Staff only run events: no Students page or sheet link.
  const links = [{ to: '/admin/events', label: 'Events' }, ...(isSuper ? [{ to: '/admin/students', label: 'Students' }] : [])]
  const [sheetUrl, setSheetUrl] = useState('')
  // Shared with the pages (Events has the super admin's switch).
  const [maintenance, setMaintenance] = useState(false)
  useEffect(() => {
    api.getMaintenance().then(setMaintenance, () => {})
  }, [])
  useEffect(() => {
    if (isSuper) api.getSheetUrl().then(setSheetUrl, () => {})
  }, [isSuper])

  const logout = () => {
    void api.adminLogout().catch(() => {})
    adminSession.clear()
  }

  return (
    <div className="min-h-dvh bg-muted/40">
      <header className="sticky top-0 z-10 border-b bg-background">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-2 px-4 py-2">
          <Logo className="mr-auto sm:mr-2" />
          {/* Phones: nav gets its own full-width row so links never clip. Staff have only Events, so no nav. */}
          {(links.length > 1 || sheetUrl) && (
          <nav className="order-last -mx-1 flex w-full gap-1 overflow-x-auto sm:order-none sm:mx-0 sm:w-auto sm:flex-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-12 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium',
                    isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
            {sheetUrl && (
              <a
                href={sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center gap-1 whitespace-nowrap rounded-md px-3 text-sm font-medium hover:bg-accent"
              >
                Google Sheet <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </nav>
          )}
          <span className="whitespace-nowrap rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
            {isSuper ? 'Super admin' : 'Staff'}
          </span>
          <Button variant="ghost" size="sm" onClick={logout} aria-label="Log out">
            <LogOut /> <span className="hidden sm:inline">Log out</span>
          </Button>
        </div>
      </header>
      {maintenance && (
        <div role="status" className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-900">
          <Wrench className="h-4 w-4 shrink-0" aria-hidden />
          Maintenance mode is on. Students see the maintenance page and the attendance desk is paused.
        </div>
      )}
      <main className="mx-auto max-w-5xl p-4">
        <Outlet context={{ maintenance, setMaintenance } satisfies MaintenanceContext} />
      </main>
    </div>
  )
}
