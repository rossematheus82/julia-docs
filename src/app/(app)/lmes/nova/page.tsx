import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getActiveWorkspace } from '@/lib/active-workspace'
import { LmeWizard } from './lme-wizard'

export default async function NovaLmePage({
  searchParams,
}: {
  searchParams: Promise<{ paciente?: string }>
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const active = await getActiveWorkspace(supabase, user.id)
  if (!active) redirect('/onboarding')

  const { paciente } = await searchParams

  const [
    { data: patients },
    { data: myDoctor },
    { data: preceptors },
    { data: facilities },
  ] = await Promise.all([
    supabase.from('patients').select('id, full_name, birth_date, cpf, cns, sex, race_ethnicity, ethnicity_detail, weight_kg, height_cm, mother_name, address, social_name, phone, email, is_incapable, responsible_name')
      .eq('workspace_id', active.workspaceId).is('deleted_at', null).order('full_name'),
    // Apenas o médico do usuário logado (perfil próprio neste workspace)
    supabase.from('doctors').select('id, full_name, crm, crm_uf, specialty, cns')
      .eq('workspace_id', active.workspaceId)
      .eq('owner_user_id', user.id)
      .maybeSingle(),
    // Médicos responsáveis (preceptores) do ambulatório — assinam LMEs preenchidas por residentes.
    supabase.from('doctors').select('id, full_name, crm, crm_uf, specialty, cns, is_preceptor')
      .eq('workspace_id', active.workspaceId)
      .eq('is_preceptor', true)
      .eq('is_active', true)
      .order('full_name'),
    supabase.from('health_facilities').select('id, name, cnes, cnpj, address, city, state')
      .eq('workspace_id', active.workspaceId).eq('is_active', true).order('name'),
  ])

  if (!myDoctor) redirect('/perfil-medico/novo')

  return (
    <LmeWizard
      patients={patients ?? []}
      doctors={[{ ...myDoctor, is_preceptor: false }, ...(preceptors ?? [])]}
      facilities={facilities ?? []}
      workspaceId={active.workspaceId}
      userId={user.id}
      canManageFacilities={active.role === 'owner' || active.role === 'admin'}
      defaultPatientId={paciente}
    />
  )
}
