import { NextRequest, NextResponse } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { type SupportedDisease } from '@/lib/pdf/fill-specific'
import { gerarProcessoCompleto } from '@/lib/pdf/merge-processo'
import type { LmeCommonData } from '@/lib/schemas/lme-common'
import { adicionarDiasIsoBrasilia, dataHoje, calcularIdade, formatarCPF, formatarTelefone } from '@/lib/utils/date'
import { CIDS_PRINCIPAIS } from '@/lib/cid10'
import { getActiveWorkspace } from '@/lib/active-workspace'
import { readJsonBody, UUID_RE, safeErrorMessage } from '@/lib/api/security'
import { auditLog } from '@/lib/security/audit'
import { logError } from '@/lib/security/logger'
import { createSecurityAlert } from '@/lib/security/alerts'
import type { Database } from '@/lib/supabase/types'

type Snap = Record<string, unknown>

function createAdminClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

/** Nome da doença a partir do código CID (mesma fonte usada na UI). */
function diagnosticoDoCid(cid: string): string {
  const code = cid.trim().toUpperCase()
  return CIDS_PRINCIPAIS.find(c => c.codigo === code)?.descricao ?? ''
}

const PDF_SECURITY_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
}

function str(v: unknown): string {
  return v != null ? String(v) : ''
}

async function alertIfHighPdfVolume(input: {
  userId: string
  workspaceId: string
  lmeId: string
  patientId: string | null
  documentType: string
  ipAddress?: string | null
  userAgent?: string | null
}) {
  const admin = createAdminClient()
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString()
  const [{ count }, { data: recentAlert }] = await Promise.all([
    admin
      .from('audit_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', input.userId)
      .eq('action', 'pdf_generate')
      .gte('created_at', since),
    admin
      .from('security_alerts')
      .select('id')
      .eq('user_id', input.userId)
      .eq('type', 'high_pdf_volume')
      .gte('created_at', since)
      .limit(1)
      .maybeSingle(),
  ])

  if ((count ?? 0) < 20 || recentAlert) return

  await createSecurityAlert(admin, {
    severity: 'medium',
    type: 'high_pdf_volume',
    title: 'Volume incomum de PDFs gerados',
    description: 'Um usuario gerou 20 ou mais PDFs em 10 minutos.',
    workspaceId: input.workspaceId,
    userId: input.userId,
    resourceType: 'lme',
    resourceId: input.lmeId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: {
      pdf_count_10_min: count ?? 0,
      patient_id: input.patientId,
      document_type: input.documentType,
    },
  })
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const parsed = await readJsonBody<{ lmeId?: unknown; type?: unknown }>(request, 16 * 1024)
  if ('response' in parsed) return parsed.response
  const { lmeId, type } = parsed.data

  if (!lmeId || !type) {
    return NextResponse.json({ error: 'Parâmetros obrigatórios: lmeId, type' }, { status: 400 })
  }

  if (typeof lmeId !== 'string' || !UUID_RE.test(lmeId)) {
    return NextResponse.json({ error: 'lmeId invalido' }, { status: 400 })
  }
  if (type !== 'lme' && type !== 'all') {
    return NextResponse.json({ error: 'Tipo nao suportado' }, { status: 400 })
  }
  const ipAddress = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? request.headers.get('x-real-ip')
  const userAgent = request.headers.get('user-agent')

  const active = await getActiveWorkspace(supabase, user.id)
  if (!active) return NextResponse.json({ error: 'Sem workspace' }, { status: 403 })
  const memberData = { workspace_id: active.workspaceId }

  const { data: lme } = await supabase
    .from('lmes')
    .select('*')
    .eq('id', lmeId)
    .eq('workspace_id', memberData.workspace_id)
    .single()

  if (!lme) return NextResponse.json({ error: 'LME não encontrada' }, { status: 404 })

  // Dados do paciente vêm do CADASTRO ATUAL (o snapshot pode estar incompleto/desatualizado).
  // Buscamos todos os campos usados na LME/processo para que nome, mãe, CPF, CNS, nascimento,
  // sexo, raça, peso, altura, telefone, e-mail, endereço e capacidade civil sejam preenchidos.
  let currentPatient: Snap | null = null
  if (lme.patient_id) {
    const { data: cur } = await supabase
      .from('patients')
      .select('full_name, social_name, mother_name, cpf, cns, birth_date, sex, race_ethnicity, ethnicity_detail, weight_kg, height_cm, phone, email, address, is_incapable, responsible_name')
      .eq('id', lme.patient_id)
      .single()
    currentPatient = (cur ?? null) as Snap | null
  }

  // Dados do MÉDICO: só relemos do cadastro atual quando quem gera é o criador da LME.
  // Assim, edições no próprio perfil (ex.: CNS preenchido depois) refletem no PDF, mas
  // outro médico que baixa o "processo original" continua vendo o snapshot do emissor.
  let currentDoctor: Snap | null = null
  if (lme.doctor_id && lme.created_by_user_id === user.id) {
    const { data: dCur } = await supabase
      .from('doctors')
      .select('full_name, crm, crm_uf, cns')
      .eq('id', lme.doctor_id)
      .single()
    currentDoctor = (dCur ?? null) as Snap | null
  }

  // Estabelecimento: relemos o cadastro atual porque o snapshot antigo não guarda
  // endereço/CNPJ — dados que o CEAF exige no cabeçalho da receita.
  let currentFacility: Snap | null = null
  if (lme.facility_id) {
    const { data: fCur } = await supabase
      .from('health_facilities')
      .select('name, cnes, cnpj, address, phone, city, state')
      .eq('id', lme.facility_id)
      .single()
    currentFacility = (fCur ?? null) as Snap | null
  }

  try {
    const fillDate = dataHoje()
    const snapshot = (lme.patient_snapshot ?? {}) as Snap
    // Cadastro atual (campos não-vazios) sobrepõe o snapshot — garante que peso, altura,
    // nome da mãe, telefone etc. fluam pro PDF mesmo em LMEs criadas antes deste ajuste.
    const patient: Snap = currentPatient
      ? { ...snapshot, ...Object.fromEntries(Object.entries(currentPatient).filter(([, val]) => val != null && val !== '')) }
      : snapshot
    const doctorSnap = (lme.doctor_snapshot ?? {}) as Snap
    // Cadastro atual (campos não-vazios) sobrepõe o snapshot do médico — só quando o
    // requester é o criador (currentDoctor só é buscado nesse caso).
    const doctor: Snap = currentDoctor
      ? { ...doctorSnap, ...Object.fromEntries(Object.entries(currentDoctor).filter(([, val]) => val != null && val !== '')) }
      : doctorSnap
    const facilitySnap = (lme.facility_snapshot ?? {}) as Snap
    const facility: Snap = currentFacility
      ? { ...facilitySnap, ...Object.fromEntries(Object.entries(currentFacility).filter(([, val]) => val != null && val !== '')) }
      : facilitySnap
    const raw      = (lme.lme_data          ?? {}) as Snap

    if (type === 'lme') {
      if (!lme.lme_data || Object.keys(lme.lme_data as object).length === 0) {
        return NextResponse.json({ error: 'Dados da LME ainda não preenchidos.' }, { status: 400 })
      }

      // Documento: priorizar CPF → CNS
      const cpfRaw = str(patient.cpf)
      const cnsRaw = str(patient.cns)
      const hasCpf = cpfRaw.replace(/\D/g, '').length === 11
      const docTipo = hasCpf ? 'CPF' : (cnsRaw ? 'CNS' : '')
      const docNumero = hasCpf ? formatarCPF(cpfRaw) : cnsRaw

      // Incapaz → preenchido_por padrão
      const isIncapaz = Boolean(patient.is_incapable)
      const preenchidoPorDefault = isIncapaz ? 'responsavel' : 'medico'

      const enriched: Partial<LmeCommonData> = {
        ...(raw as Partial<LmeCommonData>),
        // Médico / estabelecimento
        cnes:                 str(raw.cnes)                 || str(facility.cnes),
        estabelecimento_nome: str(raw.estabelecimento_nome) || str(facility.name),
        // Médico responsável: o CADASTRO manda (como na identificação do paciente). Quem assina
        // pode ser um preceptor escolhido no wizard — um `medico_nome` antigo em lme_data não pode
        // sobrepor o médico do processo. lme_data só entra como fallback de LMEs sem snapshot.
        medico_nome:          str(doctor.full_name)         || str(raw.medico_nome),
        medico_cns:           str(doctor.cns)               || str(raw.medico_cns),
        // Dados do paciente
        // Identificação: o CADASTRO manda. Esses campos não são editáveis na tela
        // de editar LME e já vieram errados de extrações antigas da IA (o
        // prontuário é anonimizado, então o nome voltava como "Fulana das [PACIENTE]").
        paciente_nome:        str(patient.full_name)        || str(raw.paciente_nome),
        mae_nome:             str(patient.mother_name)      || str(raw.mae_nome),
        peso_kg:              str(raw.peso_kg)              || str(patient.weight_kg),
        altura_cm:            str(raw.altura_cm)            || str(patient.height_cm),
        telefones:            formatarTelefone(str(patient.phone)) || str(raw.telefones),
        email_paciente:       str(patient.email)            || str(raw.email_paciente),
        raca_etnia:           (patient.race_ethnicity as LmeCommonData['raca_etnia']) ?? (raw.raca_etnia as LmeCommonData['raca_etnia']) ?? undefined,
        etnia_detalhe:        str(raw.etnia_detalhe)        || str(patient.ethnicity_detail),
        // Capacidade civil: sempre reflete o cadastro atual do paciente — esse campo não é
        // editável na tela de editar LME, então travar no valor gravado em lme_data faria uma
        // atualização posterior do cadastro (ex.: paciente passou a ter responsável) nunca aparecer.
        paciente_incapaz:     isIncapaz,
        responsavel_nome:     str(patient.responsible_name) || str(raw.responsavel_nome),
        // Documento
        documento_tipo:       (raw.documento_tipo as LmeCommonData['documento_tipo']) ?? (docTipo as LmeCommonData['documento_tipo']) ?? undefined,
        documento_numero:     str(raw.documento_numero)     || docNumero,
        // Tratamento prévio
        tratamento_previo:    raw.tratamento_previo != null ? Boolean(raw.tratamento_previo) : false,
        tratamento_previo_descricao: str(raw.tratamento_previo_descricao),
        // CID e diagnóstico (diagnóstico é determinado pelo CID — derivado server-side)
        cid10:                str(raw.cid10)                || lme.cid10 || '',
        diagnostico:          diagnosticoDoCid(str(raw.cid10) || lme.cid10 || '') || str(raw.diagnostico),
        // Quem preencheu
        preenchido_por:       (raw.preenchido_por as LmeCommonData['preenchido_por']) ?? preenchidoPorDefault,
        // Data
        data_solicitacao:     str(raw.data_solicitacao)     || fillDate,
      }

      // LME (SES-MG): reutiliza a MESMA geração do processo completo e extrai só a página da LME,
      // garantindo que seja idêntica à LME contida no processo.
      const specificRaw = (lme.specific_form_data ?? {}) as Snap
      const enrichedSpecific: Snap = {
        ...specificRaw,
        // Nome civil/social também seguem o cadastro (ver nota em `enriched`).
        nome_civil:      str(patient.full_name)           || str(specificRaw.nome_civil),
        nome_social:     str(patient.social_name)         || str(specificRaw.nome_social),
        idade:           str(specificRaw.idade)           || (calcularIdade(str(patient.birth_date)) != null ? String(calcularIdade(str(patient.birth_date))) : ''),
        data_nascimento: str(specificRaw.data_nascimento) || str(patient.birth_date),
        cid10:           str(specificRaw.cid10)           || lme.cid10 || '',
      }

      type MedItem = { nome: string; apresentacao: string; quantidades: { mes1?: string }; posologia?: string }
      const meds: MedItem[] = Array.isArray(raw.medicamentos) ? (raw.medicamentos as MedItem[]) : []
      const prescMeds = meds.map(m => ({ nome: m.nome, apresentacao: m.apresentacao, quantidade: m.quantidades?.mes1 ?? '1', posologia: m.posologia }))
      const reqMeds = meds.map(m => ({ nome: m.nome, apresentacao: m.apresentacao }))
      const patientNome = str(patient.full_name) || str(enriched.paciente_nome)

      const lmePdf = await gerarProcessoCompleto({
        disease: lme.disease as SupportedDisease,
        requestType: lme.request_type as 'inicial' | 'renovacao' | 'reavaliacao',
        lmeData: enriched as LmeCommonData,
        specificFormData: enrichedSpecific,
        fillDate,
        prescricaoData: {
          estabelecimento_nome: str(enriched.estabelecimento_nome), cnes: str(enriched.cnes),
          cnpj: str(facility.cnpj), endereco: str(facility.address), telefone: formatarTelefone(str(facility.phone)),
          cidade: str(facility.city), uf: str(facility.state),
          paciente_nome: patientNome, paciente_cpf: docTipo === 'CPF' ? docNumero : undefined,
          paciente_birth_date: str(patient.birth_date), cid10: str(enriched.cid10), diagnostico: str(enriched.diagnostico),
          medico_nome: str(enriched.medico_nome), medico_crm: str(doctor.crm), medico_crm_uf: str(doctor.crm_uf),
          medico_cns: str(enriched.medico_cns), medicamentos: prescMeds, data_prescricao: fillDate,
        },
        requerimentoData: {
          unidade_solicitante: str(enriched.estabelecimento_nome), paciente_nome: patientNome,
          paciente_nome_social: str(patient.social_name) || undefined, paciente_cpf: docTipo === 'CPF' ? docNumero : undefined,
          telefones: str(enriched.telefones), medicamentos: reqMeds,
        },
        termoData: {
          paciente_nome: patientNome, paciente_nome_social: str(patient.social_name) || undefined,
          data_solicitacao: fillDate, medicamentos: reqMeds,
        },
      }, true) // apenasLme

      const diseaseLabel = ({ asma: 'Asma', dpoc: 'DPOC', 'dpi-fp': 'DPI-FP', hap: 'HAP' } as Record<string, string>)[lme.disease] ?? lme.disease
      const [dd, mm, aa] = fillDate.split('/')
      const fileName = `LME_${diseaseLabel}_${lmeId}_${dd}-${mm}-${aa}.pdf`
      await auditLog(supabase, {
        workspaceId: memberData.workspace_id,
        userId: user.id,
        action: 'pdf_generate',
        resourceType: 'lme',
        resourceId: lmeId,
        ipAddress,
        userAgent,
        metadata: {
          type,
          document_type: 'lme_only',
          file_name: fileName,
          patient_id: lme.patient_id,
          disease: lme.disease,
          request_type: lme.request_type,
          created_by_user_id: lme.created_by_user_id,
        },
      })
      await alertIfHighPdfVolume({
        userId: user.id,
        workspaceId: memberData.workspace_id,
        lmeId,
        patientId: lme.patient_id,
        documentType: 'lme_only',
        ipAddress,
        userAgent,
      })
      return new NextResponse(Buffer.from(lmePdf), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${fileName}"`,
          ...PDF_SECURITY_HEADERS,
        },
      })
    }

    if (type === 'all') {
      // Build enriched LME data (same as 'lme' branch)
      const cpfRaw = str(patient.cpf)
      const cnsRaw = str(patient.cns)
      const hasCpf = cpfRaw.replace(/\D/g, '').length === 11
      const docTipo = hasCpf ? 'CPF' : (cnsRaw ? 'CNS' : '')
      const docNumero = hasCpf ? formatarCPF(cpfRaw) : cnsRaw
      const isIncapaz = Boolean(patient.is_incapable)
      const preenchidoPorDefault = isIncapaz ? 'responsavel' : 'medico'

      const enriched: Partial<LmeCommonData> = {
        ...(raw as Partial<LmeCommonData>),
        cnes:                 str(raw.cnes)                 || str(facility.cnes),
        estabelecimento_nome: str(raw.estabelecimento_nome) || str(facility.name),
        // Médico responsável: o CADASTRO manda — ver nota equivalente no bloco 'lme' acima.
        medico_nome:          str(doctor.full_name)         || str(raw.medico_nome),
        medico_cns:           str(doctor.cns)               || str(raw.medico_cns),
        // Identificação: o CADASTRO manda. Esses campos não são editáveis na tela
        // de editar LME e já vieram errados de extrações antigas da IA (o
        // prontuário é anonimizado, então o nome voltava como "Fulana das [PACIENTE]").
        paciente_nome:        str(patient.full_name)        || str(raw.paciente_nome),
        mae_nome:             str(patient.mother_name)      || str(raw.mae_nome),
        peso_kg:              str(raw.peso_kg)              || str(patient.weight_kg),
        altura_cm:            str(raw.altura_cm)            || str(patient.height_cm),
        telefones:            formatarTelefone(str(patient.phone)) || str(raw.telefones),
        email_paciente:       str(patient.email)            || str(raw.email_paciente),
        raca_etnia:           (patient.race_ethnicity as LmeCommonData['raca_etnia']) ?? (raw.raca_etnia as LmeCommonData['raca_etnia']) ?? undefined,
        etnia_detalhe:        str(raw.etnia_detalhe)        || str(patient.ethnicity_detail),
        // Capacidade civil: sempre reflete o cadastro atual do paciente (não é editável na
        // tela de editar LME) — ver comentário equivalente no bloco 'lme' acima.
        paciente_incapaz:     isIncapaz,
        responsavel_nome:     str(patient.responsible_name) || str(raw.responsavel_nome),
        documento_tipo:       (raw.documento_tipo as LmeCommonData['documento_tipo']) ?? (docTipo as LmeCommonData['documento_tipo']) ?? undefined,
        documento_numero:     str(raw.documento_numero)     || docNumero,
        tratamento_previo:    raw.tratamento_previo != null ? Boolean(raw.tratamento_previo) : false,
        tratamento_previo_descricao: str(raw.tratamento_previo_descricao),
        cid10:                str(raw.cid10)                || lme.cid10 || '',
        diagnostico:          diagnosticoDoCid(str(raw.cid10) || lme.cid10 || '') || str(raw.diagnostico),
        preenchido_por:       (raw.preenchido_por as LmeCommonData['preenchido_por']) ?? preenchidoPorDefault,
        data_solicitacao:     str(raw.data_solicitacao)     || fillDate,
      }

      // Build enriched specific form data
      const specificRaw = (lme.specific_form_data ?? {}) as Snap
      const enrichedSpecific: Snap = {
        ...specificRaw,
        // Nome civil/social também seguem o cadastro (ver nota em `enriched`).
        nome_civil:      str(patient.full_name)           || str(specificRaw.nome_civil),
        nome_social:     str(patient.social_name)         || str(specificRaw.nome_social),
        idade:           str(specificRaw.idade)           || (calcularIdade(str(patient.birth_date)) != null ? String(calcularIdade(str(patient.birth_date))) : ''),
        data_nascimento: str(specificRaw.data_nascimento) || str(patient.birth_date),
        cid10:           str(specificRaw.cid10)           || lme.cid10 || '',
      }

      // Build medication list for prescription / requerimento
      type MedItem = { nome: string; apresentacao: string; quantidades: { mes1?: string }; posologia?: string }
      const meds: MedItem[] = Array.isArray(raw.medicamentos) ? (raw.medicamentos as MedItem[]) : []

      const prescMeds = meds.map(m => ({
        nome: m.nome,
        apresentacao: m.apresentacao,
        quantidade: m.quantidades?.mes1 ?? '1',
        posologia: m.posologia,
      }))

      const reqMeds = meds.map(m => ({ nome: m.nome, apresentacao: m.apresentacao }))

      const patientNome = str(patient.full_name) || str(enriched.paciente_nome)

      const processo = await gerarProcessoCompleto({
        disease: lme.disease as SupportedDisease,
        requestType: lme.request_type as 'inicial' | 'renovacao' | 'reavaliacao',
        lmeData: enriched as LmeCommonData,
        specificFormData: enrichedSpecific,
        fillDate,
        prescricaoData: {
          estabelecimento_nome: str(enriched.estabelecimento_nome),
          cnes: str(enriched.cnes),
          cnpj: str(facility.cnpj),
          endereco: str(facility.address),
          telefone: formatarTelefone(str(facility.phone)),
          cidade: str(facility.city),
          uf: str(facility.state),
          paciente_nome: patientNome,
          paciente_cpf: docTipo === 'CPF' ? docNumero : undefined,
          paciente_birth_date: str(patient.birth_date),
          cid10: str(enriched.cid10),
          diagnostico: str(enriched.diagnostico),
          medico_nome: str(enriched.medico_nome),
          medico_crm: str(doctor.crm),
          medico_crm_uf: str(doctor.crm_uf),
          medico_cns: str(enriched.medico_cns),
          medicamentos: prescMeds,
          data_prescricao: fillDate,
        },
        requerimentoData: {
          unidade_solicitante: str(enriched.estabelecimento_nome),
          paciente_nome: patientNome,
          paciente_nome_social: str(patient.social_name) || undefined,
          paciente_cpf: docTipo === 'CPF' ? docNumero : undefined,
          telefones: str(enriched.telefones),
          medicamentos: reqMeds,
        },
        termoData: {
          paciente_nome: patientNome,
          paciente_nome_social: str(patient.social_name) || undefined,
          data_solicitacao: fillDate,
          medicamentos: reqMeds,
        },
      })

      // Auto-set status=emitida e next_renewal_date apenas se for o criador da LME.
      // Outros médicos só baixam o documento original — não alteram o estado da LME alheia.
      if (lme.created_by_user_id === user.id) {
        const { error: updateErr } = await supabase.from('lmes').update({
          status: 'emitida',
          next_renewal_date: adicionarDiasIsoBrasilia(180),
        }).eq('id', lmeId).eq('workspace_id', memberData.workspace_id)
        if (updateErr) logError('[pdf/generate] status update failed', updateErr, { lmeId, workspaceId: memberData.workspace_id })
        if (!updateErr && lme.status !== 'emitida') {
          await auditLog(supabase, {
            workspaceId: memberData.workspace_id,
            userId: user.id,
            action: 'lme_status_update',
            resourceType: 'lme',
            resourceId: lmeId,
            metadata: {
              previous_status: lme.status,
              new_status: 'emitida',
              source: 'pdf_generate',
            },
          })
        }
      }

      const diseaseLabel = ({ asma: 'Asma', dpoc: 'DPOC', 'dpi-fp': 'DPI-FP', hap: 'HAP' } as Record<string, string>)[lme.disease] ?? lme.disease
      const [dd, mm, aa] = fillDate.split('/')
      const dateName = `${dd}-${mm}-${aa}`
      const fileName = `Processo_${diseaseLabel}_${lmeId}_${dateName}.pdf`
      await auditLog(supabase, {
        workspaceId: memberData.workspace_id,
        userId: user.id,
        action: 'pdf_generate',
        resourceType: 'lme',
        resourceId: lmeId,
        ipAddress,
        userAgent,
        metadata: {
          type,
          document_type: 'full_process',
          file_name: fileName,
          patient_id: lme.patient_id,
          disease: lme.disease,
          request_type: lme.request_type,
          created_by_user_id: lme.created_by_user_id,
        },
      })
      await alertIfHighPdfVolume({
        userId: user.id,
        workspaceId: memberData.workspace_id,
        lmeId,
        patientId: lme.patient_id,
        documentType: 'full_process',
        ipAddress,
        userAgent,
      })

      return new NextResponse(Buffer.from(processo), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${fileName}"`,
          ...PDF_SECURITY_HEADERS,
        },
      })
    }

    return NextResponse.json({ error: `Tipo não suportado: ${type}` }, { status: 400 })
  } catch (err: unknown) {
    logError('[pdf/generate]', err, { lmeId, workspaceId: memberData.workspace_id })
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Erro ao gerar PDF') },
      { status: 500 }
    )
  }
}
