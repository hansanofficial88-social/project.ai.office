import { Card } from '../components/ui'
import { ErrorNote, useAsync } from '../components/kit'
import { ActivityTimeline } from '../components/ActivityTimeline'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { listActivity } from '../lib/queries'

export default function ActivityPage() {
  const { profile } = useAuth()
  const { data, error } = useAsync(() => listActivity(supabase!), [])
  return (
    <div className="stack">
      <div className="page-h"><div><h1 className="h1">Aktivitas</h1><p className="muted">Jejak seluruh kejadian nyata dari database.</p></div></div>
      <ErrorNote error={error} />
      <Card>{!data ? <p className="muted">Memuat…</p> : <ActivityTimeline events={data} showTask me={profile?.id} />}</Card>
    </div>
  )
}
