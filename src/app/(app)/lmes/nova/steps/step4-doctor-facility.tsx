'use client'

import { useEffect } from 'react'
import type { WizardData, DoctorItem, FacilityItem } from '../lme-wizard'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Stethoscope, Building2 } from 'lucide-react'
import Link from 'next/link'
import { exigePreceptor } from '@/lib/preceptor'

interface Props {
  data: WizardData
  update: (patch: Partial<WizardData>) => void
  /** Perfil do usuário logado + médicos responsáveis (preceptores) do ambulatório. */
  doctors: DoctorItem[]
  facilities: FacilityItem[]
  canManageFacilities: boolean
}

export function Step4DoctorFacility({ data, update, doctors, facilities, canManageFacilities }: Props) {
  const meuMedico = doctors.find(d => !d.is_preceptor)
  const preceptores = doctors.filter(d => d.is_preceptor)
  const assinante = doctors.find(d => d.id === data.doctor_id)
  const assinaOutro = Boolean(assinante?.is_preceptor)
  const unicoEstab = facilities.length === 1 ? facilities[0] : null

  // Só as doenças que dependem de aval do preceptor abrem o seletor de quem assina.
  // Nas demais o próprio médico assina (comportamento padrão).
  const precisaPreceptor = exigePreceptor(data.disease)
  const mostrarSeletor = precisaPreceptor && preceptores.length > 0

  // Com um único estabelecimento, seleciona automaticamente (sem precisar escolher).
  useEffect(() => {
    if (unicoEstab && data.facility_id !== unicoEstab.id) {
      update({ facility_id: unicoEstab.id })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unicoEstab?.id])

  // Mantém quem assina coerente com a doença escolhida: nas doenças sem exigência de
  // preceptor volta pro próprio perfil (caso o usuário tenha trocado a doença depois de
  // escolher um preceptor); nas que exigem, zera para forçar uma escolha explícita —
  // assim ninguém emite no nome do preceptor errado por um padrão silencioso.
  useEffect(() => {
    if (!mostrarSeletor) {
      if (meuMedico && data.doctor_id !== meuMedico.id) update({ doctor_id: meuMedico.id })
    } else if (assinante && !assinante.is_preceptor) {
      update({ doctor_id: null })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mostrarSeletor, data.disease])

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Médico e estabelecimento</h2>
        <p className="text-sm text-gray-500">Defina quem assina a LME e o local de atendimento</p>
      </div>

      <div className="space-y-4">
        <div>
          <Label className="flex items-center gap-2 mb-2">
            <Stethoscope className="h-4 w-4 text-gray-400" />
            Médico responsável (assina a LME) *
          </Label>

          {!mostrarSeletor ? (
            // Doença sem exigência de preceptor (ou nenhum cadastrado): o próprio médico assina.
            <div className="p-3 rounded-lg border border-gray-200 bg-gray-50">
              {meuMedico ? (
                <div className="text-sm text-gray-800">
                  <strong>Dr(a). {meuMedico.full_name}</strong> — CRM {meuMedico.crm}/{meuMedico.crm_uf}
                  {meuMedico.specialty ? ` · ${meuMedico.specialty}` : ''}
                  <div className="text-xs text-gray-400 mt-0.5">
                    <Link href="/perfil-medico" className="hover:underline">Editar meu perfil</Link>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-gray-500">
                  Perfil de médico não encontrado.{' '}
                  <Link href="/perfil-medico/novo" className="text-blue-600 hover:underline">Completar perfil</Link>
                </div>
              )}
              {precisaPreceptor && preceptores.length === 0 && (
                <p className="text-xs text-amber-700 mt-2 pt-2 border-t border-gray-200">
                  Esta doença depende da aprovação de um médico responsável, e nenhum está cadastrado.
                  {canManageFacilities ? (
                    <>
                      {' '}
                      <Link href="/configuracoes/medicos-responsaveis" target="_blank" className="underline">
                        Cadastrar médico responsável
                      </Link>
                    </>
                  ) : ' Peça para um administrador do ambulatório cadastrar.'}
                </p>
              )}
            </div>
          ) : (
            <>
              <Select value={data.doctor_id ?? undefined} onValueChange={v => update({ doctor_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione quem aprova e assina" />
                </SelectTrigger>
                <SelectContent>
                  {preceptores.map(p => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.full_name} — CRM {p.crm}/{p.crm_uf}
                      {p.specialty ? ` · ${p.specialty}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="mt-2 p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900">
                {assinaOutro ? (
                  <>
                    A medicação desta doença depende da aprovação do preceptor. A LME e a receita sairão
                    com o nome, CRM e CNS de <strong>{assinante?.full_name}</strong>, para assinatura dele(a).
                    Seu nome fica registrado como quem preencheu o processo.
                  </>
                ) : (
                  <>Escolha o médico responsável que aprova a medicação — ele(a) é quem assina este processo.</>
                )}
              </div>
            </>
          )}
        </div>

        <div>
          <Label className="flex items-center gap-2 mb-2">
            <Building2 className="h-4 w-4 text-gray-400" />
            Estabelecimento *
          </Label>
          {facilities.length === 0 ? (
            <div className="p-3 rounded-lg border border-dashed border-gray-300 text-sm text-gray-500 text-center">
              Nenhum estabelecimento cadastrado.
              {canManageFacilities ? (
                <>
                  {' '}
                  <Link href="/configuracoes/estabelecimentos" target="_blank" className="text-blue-600 hover:underline">
                    Cadastrar estabelecimento
                  </Link>
                </>
              ) : (
                <span className="block mt-1">Peça para um administrador do ambulatório cadastrar o estabelecimento.</span>
              )}
            </div>
          ) : unicoEstab ? (
            <div className="p-3 rounded-lg border border-gray-200 bg-gray-50 text-sm text-gray-800">
              <strong>{unicoEstab.name}</strong>
              {unicoEstab.cnes ? ` — CNES ${unicoEstab.cnes}` : ''}
              {unicoEstab.city ? ` — ${unicoEstab.city}${unicoEstab.state ? `/${unicoEstab.state}` : ''}` : ''}
              <div className="text-xs text-gray-400 mt-0.5">
                Selecionado automaticamente (único cadastrado).
                {canManageFacilities && (
                  <>
                    {' '}
                    <Link href="/configuracoes/estabelecimentos" target="_blank" className="hover:underline">Gerenciar</Link>
                  </>
                )}
              </div>
            </div>
          ) : (
            <Select value={data.facility_id ?? undefined} onValueChange={v => update({ facility_id: v })}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o estabelecimento" />
              </SelectTrigger>
              <SelectContent>
                {facilities.map(f => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name}
                    {f.cnes ? ` — CNES ${f.cnes}` : ''}
                    {f.city ? ` — ${f.city}${f.state ? `/${f.state}` : ''}` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>
    </div>
  )
}
