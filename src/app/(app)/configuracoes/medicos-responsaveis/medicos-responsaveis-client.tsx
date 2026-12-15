'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Plus, Edit, Stethoscope, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { Doctor } from '@/lib/supabase/types'

const PreceptorSchema = z.object({
  full_name: z.string().trim().min(3, 'Informe o nome completo do médico'),
  crm:       z.string().trim().min(3, 'CRM obrigatório'),
  crm_uf:    z.string().trim().regex(/^[A-Za-z]{2}$/, 'UF inválida — use a sigla do estado (ex: MG)').toUpperCase(),
  cns:       z.string().trim().refine(v => !v || v.replace(/\D/g, '').length === 15, 'CNS inválido — deve ter 15 dígitos').optional().or(z.literal('')),
  specialty: z.string().trim().optional(),
})
type PreceptorForm = z.infer<typeof PreceptorSchema>

const EMPTY: PreceptorForm = { full_name: '', crm: '', crm_uf: 'MG', cns: '', specialty: '' }

interface Props {
  preceptors: Doctor[]
  workspaceId: string
  userId: string
}

export function MedicosResponsaveisClient({ preceptors: initial, workspaceId, userId }: Props) {
  const supabase = createClient()
  const [preceptors, setPreceptors] = useState(initial)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Doctor | null>(null)
  const [loading, setLoading] = useState(false)

  const { register, handleSubmit, watch, reset, formState: { errors } } = useForm<PreceptorForm>({
    resolver: zodResolver(PreceptorSchema),
    defaultValues: EMPTY,
  })

  // Base UI inputs ficam controlados para o RHF capturar a digitação.
  const v = watch()

  function openCreate() {
    setEditing(null)
    reset(EMPTY)
    setOpen(true)
  }

  function openEdit(doctor: Doctor) {
    setEditing(doctor)
    reset({
      full_name: doctor.full_name,
      crm: doctor.crm,
      crm_uf: doctor.crm_uf,
      cns: doctor.cns ?? '',
      specialty: doctor.specialty ?? '',
    })
    setOpen(true)
  }

  async function onSubmit(data: PreceptorForm) {
    setLoading(true)
    try {
      const payload = {
        full_name: data.full_name,
        crm: data.crm,
        crm_uf: data.crm_uf,
        cns: data.cns ? data.cns.replace(/\D/g, '') : null,
        specialty: data.specialty || null,
      }

      if (editing) {
        const { data: updated, error } = await supabase
          .from('doctors')
          .update(payload)
          .eq('id', editing.id)
          .select()
          .single()
        if (error) throw error
        setPreceptors(prev => prev.map(d => d.id === editing.id ? updated : d))
        toast.success('Médico responsável atualizado!')
      } else {
        const { data: created, error } = await supabase
          .from('doctors')
          .insert({
            ...payload,
            workspace_id: workspaceId,
            created_by_user_id: userId,
            // Preceptor não tem conta no sistema — owner_user_id fica nulo.
            owner_user_id: null,
            is_preceptor: true,
            cpf: null,
            phone: null,
            email: null,
            signature_image_url: null,
            is_active: true,
          })
          .select()
          .single()
        if (error) throw error
        setPreceptors(prev => [...prev, created].sort((a, b) => a.full_name.localeCompare(b.full_name)))
        toast.success('Médico responsável cadastrado!')
      }
      setOpen(false)
    } catch (err: unknown) {
      const e = err as { message?: string; details?: string; code?: string }
      const msg = e.message ?? 'Erro ao salvar'
      const detail = e.details ? ` (${e.details})` : e.code ? ` [${e.code}]` : ''
      toast.error(msg + detail)
    } finally {
      setLoading(false)
    }
  }

  async function remover(doctor: Doctor) {
    if (!confirm(`Remover ${doctor.full_name} da lista de médicos responsáveis?\n\nLMEs já emitidas em nome dele continuam intactas.`)) return
    const { error } = await supabase.from('doctors').delete().eq('id', doctor.id)
    if (error) {
      // LMEs apontam pro médico (FK) — nesse caso só desativamos.
      const { error: deactivateErr } = await supabase
        .from('doctors')
        .update({ is_active: false })
        .eq('id', doctor.id)
      if (deactivateErr) {
        toast.error(deactivateErr.message)
        return
      }
      setPreceptors(prev => prev.map(d => d.id === doctor.id ? { ...d, is_active: false } : d))
      toast.success('Médico desativado (há LMEs emitidas em nome dele).')
      return
    }
    setPreceptors(prev => prev.filter(d => d.id !== doctor.id))
    toast.success('Médico responsável removido.')
  }

  async function reativar(doctor: Doctor) {
    const { error } = await supabase.from('doctors').update({ is_active: true }).eq('id', doctor.id)
    if (error) { toast.error(error.message); return }
    setPreceptors(prev => prev.map(d => d.id === doctor.id ? { ...d, is_active: true } : d))
    toast.success('Médico reativado.')
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Médicos responsáveis</h1>
          <p className="text-gray-500 text-sm">{preceptors.length} médico(s) cadastrado(s)</p>
        </div>
        <Button onClick={openCreate} className="gap-2 shrink-0">
          <Plus className="h-4 w-4" /> Novo médico
        </Button>
      </div>

      <div className="p-4 rounded-lg border border-blue-200 bg-blue-50 text-sm text-blue-900">
        <p>
          Médicos responsáveis (preceptores) <strong>não têm conta no sistema</strong>. Eles aparecem
          como opção de assinatura ao criar ou renovar uma LME: os dados cadastrados aqui (nome, CRM e CNS)
          são os que saem na LME e na receita.
        </p>
        <p className="mt-2 text-blue-800">
          Quem preencheu a LME continua registrado internamente e aparece na tela de detalhes do processo.
        </p>
      </div>

      <div className="space-y-2">
        {preceptors.length === 0 && (
          <div className="text-center py-12 text-gray-400">
            <Stethoscope className="h-12 w-12 mx-auto mb-3 opacity-20" />
            <p>Nenhum médico responsável cadastrado.</p>
            <Button size="sm" className="mt-3" onClick={openCreate}>Cadastrar primeiro médico</Button>
          </div>
        )}
        {preceptors.map(doctor => (
          <div key={doctor.id} className="flex items-center justify-between gap-3 p-4 bg-white rounded-lg border border-gray-200">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                <Stethoscope className="h-4 w-4 text-blue-600" />
              </div>
              <div className="min-w-0">
                <p className="font-medium text-gray-900 truncate">
                  {doctor.full_name}
                  {!doctor.is_active && (
                    <span className="ml-2 text-xs font-normal text-gray-400">(desativado)</span>
                  )}
                </p>
                <p className="text-sm text-gray-500 truncate">
                  CRM {doctor.crm}/{doctor.crm_uf}
                  {doctor.specialty ? ` · ${doctor.specialty}` : ''}
                  {doctor.cns ? ` · CNS ${doctor.cns}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button variant="ghost" size="sm" onClick={() => openEdit(doctor)} title="Editar">
                <Edit className="h-4 w-4" />
              </Button>
              {doctor.is_active ? (
                <Button variant="ghost" size="sm" onClick={() => remover(doctor)} title="Remover">
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => reativar(doctor)}>Reativar</Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar médico responsável' : 'Novo médico responsável'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label>Nome completo *</Label>
              <Input {...register('full_name')} value={v.full_name ?? ''} className="mt-1" placeholder="Ex: Virgínia Souza" />
              {errors.full_name && <p className="text-xs text-red-500 mt-1">{errors.full_name.message}</p>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Label>CRM *</Label>
                <Input {...register('crm')} value={v.crm ?? ''} className="mt-1" placeholder="00000" />
                {errors.crm && <p className="text-xs text-red-500 mt-1">{errors.crm.message}</p>}
              </div>
              <div>
                <Label>UF *</Label>
                <Input {...register('crm_uf')} value={v.crm_uf ?? ''} className="mt-1" placeholder="MG" maxLength={2} />
                {errors.crm_uf && <p className="text-xs text-red-500 mt-1">{errors.crm_uf.message}</p>}
              </div>
            </div>
            <div>
              <Label>CNS</Label>
              <Input {...register('cns')} value={v.cns ?? ''} className="mt-1" placeholder="000000000000000" />
              {errors.cns && <p className="text-xs text-red-500 mt-1">{errors.cns.message}</p>}
              <p className="text-xs text-gray-400 mt-1">Sai no campo do profissional solicitante da LME.</p>
            </div>
            <div>
              <Label>Especialidade</Label>
              <Input {...register('specialty')} value={v.specialty ?? ''} className="mt-1" placeholder="Pneumologia" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={loading}>{loading ? 'Salvando...' : editing ? 'Salvar' : 'Cadastrar'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
