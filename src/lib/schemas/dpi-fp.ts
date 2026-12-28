import { z } from 'zod'

/**
 * Formulário específico de DPI-FP do SES-MG, versão **atualizada em 14/09/2026**.
 *
 * A revisão mudou bastante em relação à anterior:
 *  - entrou a seção 2.2 (exclusão de outras causas, só para FPI/J84.1);
 *  - a seção 2.3 (não-FPI) ganhou a lista de "piora dos sintomas";
 *  - dispneia deixou de ser radio MRC 0-4 e virou checkbox + classe mMRC digitada;
 *  - exacerbação deixou de ser SIM/NÃO e virou checkbox + "quantidade e período";
 *  - a progressão na TCAR trocou de itens (entrou "aumento da extensão da fibrose",
 *    e as duas reticulações viraram um item só);
 *  - a seção de **tratamentos prévios e atuais saiu do formulário**.
 *
 * Dados gravados no formato antigo são convertidos por `normalizarDpiFpLegado()`.
 */
export const DpiFpFormSchema = z.object({
  nome_civil: z.string().min(1, 'Nome civil obrigatório'),
  nome_social: z.string().optional(),
  idade: z.string().min(1, 'Idade obrigatória'),

  /**
   * Não existe campo de classificação no PDF — o formulário separa FPI (2.2) de
   * não-FPI (2.3) pelo CID. Guardamos para decidir qual bloco mostrar no editor.
   */
  classificacao: z.enum(['fpi', 'nao_fpi']).optional(),

  // 2.1 Características clínicas e evolução da doença
  caracteristicas_clinicas: z.string().optional(),

  // 2.2 Só para FPI (J84.1): exclusão de outras causas
  exclusao_causas: z.object({
    tecido_conjuntivo: z.boolean().default(false),
    pneumonite_hipersensibilidade: z.boolean().default(false),
    pneumoconioses: z.boolean().default(false),
    induzida_drogas: z.boolean().default(false),
    sarcoidose: z.boolean().default(false),
    outras: z.boolean().default(false),
  }),
  exclusao_outras_descricao: z.string().optional(),

  // 2.3 Só para não-FPI (J84.8, J84.9, J67, J99.0, J99.1, J99.8)
  piora_sintomas: z.object({
    dispneia: z.boolean().default(false),
    exacerbacao: z.boolean().default(false),
    tosse: z.boolean().default(false),
    tolerancia_esforco: z.boolean().default(false),
    qualidade_vida: z.boolean().default(false),
    outros: z.boolean().default(false),
  }),
  /** Classe funcional mMRC, digitada (o formulário novo não tem mais as opções 0-4). */
  mmrc_classe: z.string().optional(),
  /** "Quantidade e Período" das exacerbações respiratórias. */
  exacerbacao_qtd_periodo: z.string().optional(),
  outros_sintomas_descricao: z.string().optional(),

  // 2.3 Piora funcional em 12 meses
  piora_funcional: z.object({
    declinio_cvf_5: z.boolean().default(false),
    declinio_dlco_10: z.boolean().default(false),
  }),

  // 2.3 Progressão na TCAR
  progressao_tcar: z.object({
    aumento_extensao_fibrose: z.boolean().default(false),
    bronquiectasia_tracao: z.boolean().default(false),
    vidro_fosco: z.boolean().default(false),
    progressao_reticulacao: z.boolean().default(false),
    progressao_faveolamento: z.boolean().default(false),
    maior_perda_volume: z.boolean().default(false),
  }),

  // 5. Justificativa para troca de medicamento
  justificativa_troca: z.string().optional(),

  data_preenchimento: z.string().optional(),
})

export type DpiFpFormData = z.infer<typeof DpiFpFormSchema>

/** Formato antigo do formulário (anterior a 14/09/2026), só para conversão. */
type DpiFpLegado = {
  mrc?: string
  exacerbacoes_ultimo_ano?: boolean
  exacerbacoes_qtd?: string
  tratamentos?: string
  progressao_tcar?: {
    bronquiectasia_tracao?: boolean
    vidro_fosco_bronquiectasia?: boolean
    reticulacao_fina?: boolean
    reticulacao_grosseira?: boolean
    faveolamento?: boolean
    perda_volume_lobar?: boolean
  }
}

/**
 * Converte `specific_form_data` gravado no formulário antigo para o novo formato,
 * para que LMEs emitidas antes de 14/09/2026 ainda gerem PDF com os dados que
 * têm equivalente. Campos sem destino no formulário novo (notadamente
 * `tratamentos`, que o SES removeu) são deixados de lado — não há onde imprimi-los.
 *
 * Só preenche o que está vazio: dado já no formato novo sempre vence.
 */
export function normalizarDpiFpLegado<T extends Record<string, unknown>>(data: T): T {
  if (!data || typeof data !== 'object') return data
  const legado = data as T & DpiFpLegado
  const out: Record<string, unknown> = { ...data }

  // Dispneia: a classe mMRC antiga era o grau MRC 0-4. O valor em si continua
  // válido, então viaja para o campo de texto. A caixa "Piora da dispneia" NÃO é
  // marcada: o formulário antigo registrava o grau, não uma piora.
  if (!out.mmrc_classe && legado.mrc) out.mmrc_classe = String(legado.mrc)

  if (!out.exacerbacao_qtd_periodo && legado.exacerbacoes_qtd) {
    out.exacerbacao_qtd_periodo = legado.exacerbacoes_qtd
  }

  const ps = (out.piora_sintomas ?? {}) as Record<string, unknown>
  if (ps.exacerbacao == null && legado.exacerbacoes_ultimo_ano) {
    out.piora_sintomas = { ...ps, exacerbacao: true }
  }

  const ptAntigo = legado.progressao_tcar
  if (ptAntigo) {
    const pt = (out.progressao_tcar ?? {}) as Record<string, unknown>
    const migrado: Record<string, unknown> = { ...pt }
    const set = (k: string, v: boolean | undefined) => {
      if (migrado[k] == null && v) migrado[k] = true
    }
    set('bronquiectasia_tracao', ptAntigo.bronquiectasia_tracao)
    set('vidro_fosco', ptAntigo.vidro_fosco_bronquiectasia)
    // As duas reticulações do formulário antigo viraram um item só.
    set('progressao_reticulacao', ptAntigo.reticulacao_fina || ptAntigo.reticulacao_grosseira)
    set('progressao_faveolamento', ptAntigo.faveolamento)
    set('maior_perda_volume', ptAntigo.perda_volume_lobar)
    out.progressao_tcar = migrado
  }

  return out as T
}

export type DpiFpMigracao = {
  /** Os dados foram gravados no formulário anterior a 14/09/2026. */
  legado: boolean
  /** Tópicos antigos que têm equivalente no formulário novo e já foram trazidos. */
  migrados: string[]
  /** Tópicos que o formulário novo passou a exigir e ainda estão em branco. */
  pendentes: string[]
  /**
   * Texto do antigo campo "Tratamentos prévios e atuais". O SES removeu esse campo
   * do formulário, então ele não tem para onde ir — devolvemos aqui para o médico
   * decidir se aproveita algo nas características clínicas.
   */
  tratamentosRemovidos?: string
}

/**
 * Diz se um `specific_form_data` de DPI-FP veio do formulário antigo e o que ficou
 * faltando responder no novo. Alimenta o aviso exibido no editor, para a migração
 * não acontecer em silêncio.
 */
export function diagnosticarDpiFpLegado(data: Record<string, unknown> | null | undefined): DpiFpMigracao {
  const vazio: DpiFpMigracao = { legado: false, migrados: [], pendentes: [] }
  if (!data || typeof data !== 'object') return vazio

  const legacy = data as DpiFpLegado & Record<string, unknown>
  const ptAntigo = legacy.progressao_tcar ?? {}
  const temChaveAntiga =
    legacy.mrc != null ||
    legacy.exacerbacoes_ultimo_ano != null ||
    legacy.exacerbacoes_qtd != null ||
    legacy.tratamentos != null ||
    ptAntigo.reticulacao_fina != null ||
    ptAntigo.reticulacao_grosseira != null ||
    ptAntigo.vidro_fosco_bronquiectasia != null ||
    ptAntigo.perda_volume_lobar != null

  if (!temChaveAntiga) return vazio

  const migrados: string[] = []
  if (legacy.mrc) migrados.push(`classe mMRC (${legacy.mrc})`)
  if (legacy.exacerbacoes_qtd) migrados.push('quantidade de exacerbações')
  if (legacy.exacerbacoes_ultimo_ano) migrados.push('exacerbação respiratória')
  if (ptAntigo.reticulacao_fina || ptAntigo.reticulacao_grosseira) {
    migrados.push('reticulação (fina e grosseira viraram um item só)')
  }
  if (ptAntigo.vidro_fosco_bronquiectasia) migrados.push('vidro fosco')
  if (ptAntigo.perda_volume_lobar) migrados.push('perda de volume pulmonar')
  if (ptAntigo.bronquiectasia_tracao) migrados.push('bronquiectasia de tração')
  if (ptAntigo.faveolamento) migrados.push('faveolamento')

  // Tópicos que não existiam no formulário antigo.
  const pendentes: string[] = []
  const ps = (data.piora_sintomas ?? {}) as Record<string, unknown>
  const ec = (data.exclusao_causas ?? {}) as Record<string, unknown>
  const pt = (data.progressao_tcar ?? {}) as Record<string, unknown>
  const classificacao = typeof data.classificacao === 'string' ? data.classificacao : ''

  if (classificacao === 'fpi' && !Object.values(ec).some(Boolean)) {
    pendentes.push('2.2 — exclusão de outras causas (seção nova, obrigatória para FPI)')
  }
  if (classificacao !== 'fpi') {
    if (!ps.tosse && !ps.tolerancia_esforco && !ps.qualidade_vida && !ps.outros) {
      pendentes.push('2.3 — piora dos sintomas: tosse, tolerância ao esforço, qualidade de vida')
    }
    if (!pt.aumento_extensao_fibrose) {
      pendentes.push('TCAR — "aumento da extensão da fibrose pulmonar" (item novo)')
    }
  }

  return {
    legado: true,
    migrados,
    pendentes,
    tratamentosRemovidos: typeof legacy.tratamentos === 'string' && legacy.tratamentos.trim()
      ? legacy.tratamentos
      : undefined,
  }
}
