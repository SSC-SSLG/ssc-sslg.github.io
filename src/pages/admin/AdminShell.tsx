import { NavLink, Outlet } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { adminSession, api } from '@/lib/api'
import { cn } from '@/lib/utils'

const links = [
  { to: '/admin/events', label: 'Events' },
  { to: '/admin/advisers', label: 'Advisers' },
  { to: '/admin/attendance', label: 'Attendance' },
]

export default function AdminShell() {
  const logout = () => {
    void api.adminLogout().catch(() => {})
    adminSession.clear()
  }

  return (
    <div className="min-h-dvh bg-muted/40">
      <header className="sticky top-0 z-10 border-b bg-background">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2">
          <span className="mr-2 hidden font-bold sm:inline">QR Attendance</span>
          <nav className="flex flex-1 gap-1 overflow-x-auto">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-12 items-center rounded-md px-3 text-sm font-medium',
                    isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <Button variant="ghost" size="sm" onClick={logout} aria-label="Log out">
            <LogOut /> <span className="hidden sm:inline">Log out</span>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4">
        <Outlet />
      </main>
    </div>
  )
}
