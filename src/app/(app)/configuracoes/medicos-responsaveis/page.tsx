import { createClient } from '@/lib/supabase/server'
import { getActiveWorkspace } from '@/lib/active-workspace'
import { redirect } from 'next/navigation'
import { MedicosResponsaveisClient } from './medicos-responsaveis-client'

export default async function MedicosResponsaveisPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const active = await getActiveWorkspace(supabase, user.id)
  if (!active) redirect('/onboarding')
  if (active.role !== 'owner' && active.role !== 'admin') redirect('/dashboard')

  const { data: preceptors } = await supabase
    .from('doctors')
    .select('*')
    .eq('workspace_id', active.workspaceId)
    .eq('is_preceptor', true)
    .order('full_name', { ascending: true })

  return (
    <MedicosResponsaveisClient
      preceptors={preceptors ?? []}
      workspaceId={active.workspaceId}
      userId={user.id}
    />
  )
}
