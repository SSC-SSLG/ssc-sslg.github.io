import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { api, errorMessage } from '@/lib/api'

export default function AdvisersPage() {
  const [advisers, setAdvisers] = useState<string[] | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getAdvisers()
      .then(setAdvisers)
      .catch((err) => setError(errorMessage(err)))
  }, [])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || busy) return
    setBusy('__add')
    setError('')
    try {
      setAdvisers(await api.addAdviser(trimmed))
      setName('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (adviser: string) => {
    if (busy || !window.confirm(`Remove "${adviser}"? Students will no longer see this adviser as a suggestion when registering.`)) return
    setBusy(adviser)
    setError('')
    try {
      setAdvisers(await api.removeAdviser(adviser))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Advisers</CardTitle>
        <CardDescription>Students pick one of these when they register. Removing hides it (the sheet row is kept).</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={add} className="flex gap-2">
          <Input placeholder="e.g. Mrs. Santos - Grade 10 Rizal" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" disabled={!name.trim() || !!busy}>
            {busy === '__add' ? <Loader2 className="animate-spin" /> : <Plus />} Add
          </Button>
        </form>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {advisers === null ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        ) : advisers.length === 0 ? (
          <p className="text-muted-foreground">No advisers yet. Add one above.</p>
        ) : (
          <ul className="divide-y rounded-md border bg-background">
            {advisers.map((a) => (
              <li key={a} className="flex items-center justify-between gap-2 py-1 pl-4 pr-1">
                <span className="break-words">{a}</span>
                <Button variant="ghost" size="icon" aria-label={`Remove ${a}`} disabled={!!busy} onClick={() => void remove(a)}>
                  {busy === a ? <Loader2 className="animate-spin" /> : <Trash2 className="text-destructive" />}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
