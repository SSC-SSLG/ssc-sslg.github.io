import { Navigate, Route, Routes } from 'react-router-dom'
import { useAdminToken } from '@/hooks/useAdminToken'
import AdminLogin from './AdminLogin'
import AdminShell from './AdminShell'
import EventsPage from './EventsPage'
import StudentsPage from './StudentsPage'
import DeskPage from './DeskPage'

export default function AdminApp() {
  const token = useAdminToken()
  if (!token) return <AdminLogin />

  return (
    <Routes>
      <Route element={<AdminShell />}>
        <Route index element={<Navigate to="/admin/events" replace />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="students" element={<StudentsPage />} />
        <Route path="desk/:eventId" element={<DeskPage />} />
        <Route path="*" element={<Navigate to="/admin/events" replace />} />
      </Route>
    </Routes>
  )
}
