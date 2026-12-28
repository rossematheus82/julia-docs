import { normalizarDpiFpLegado, type DpiFpFormData } from '@/lib/schemas/dpi-fp'

// ── Mapa de campos — formulário DPI-FP do SES-MG atualizado em 14/09/2026 ──
// (confirmado inspecionando o AcroForm do template editável)
//
// PÁGINA 1
//   Text1   = nome civil                      (x=214, y=711)
//   Text4   = idade                           (x=495, y=711)
//   Text57  = nome social                     (x=216, y=694)
//   Text58  = 2.1 características clínicas     (x=69,  y=525, 485x122 — wrappedText)
//   2.2 Exclusão de outras causas (só FPI/J84.1), checkboxes x=67:
//   Button14 = doenças do tecido conjuntivo            (y=475)
//   Button15 = pneumonite por hipersensibilidade       (y=460)
//   Button16 = pneumoconioses / exposições             (y=444)
//   Button17 = induzida por drogas                     (y=428)
//   Button18 = sarcoidose                              (y=412)
//   Button19 = outras causas identificáveis            (y=397)
//   Text41   = descrição das outras causas             (x=251, y=404)
//   2.3 Piora dos sintomas (só não-FPI), checkboxes x=83:
//   Button20 = piora da dispneia                       (y=310) → Text42 = classe mMRC (x=352)
//   Button21 = exacerbação respiratória                (y=292) → Text43 = qtd e período (x=107, y=281)
//   Button22 = aumento da frequência/intensidade da tosse (y=263)
//   Button23 = redução da tolerância ao esforço        (y=247)
//   Button24 = piora da qualidade de vida              (y=232)
//   Button25 = outros sintomas relevantes              (y=216) → Text59 = descrição (x=100, y=160, wrappedText)
//   2.3 Piora funcional em 12 meses, checkboxes x=83:
//   Button26 = declínio absoluto >= 5% CVF             (y=129)
//   Button27 = declínio absoluto >= 10% DLCO           (y=115)
//
// PÁGINA 2
//   Progressão na TCAR, checkboxes x=86:
//   Button32 = aumento da extensão da fibrose pulmonar (y=751)
//   Button36 = nova/agravamento de bronquiectasia de tração (y=735)
//   Button37 = novas opacidades em vidro fosco         (y=718)
//   Button38 = progressão de reticulação               (y=703)
//   Button39 = progressão de faveolamento              (y=689)
//   Button40 = maior perda de volume pulmonar          (y=672)
//   Text60  = 5. justificativa da troca de medicamento (x=69, y=570, 481x71 — wrappedText)
//   Text51/Text54/Text55 = data de preenchimento dia/mês/ano (y=523)
//   Text56  = assinatura e carimbo — fica em branco (assinado à mão)
//
// Diferente do formulário antigo, esta versão NÃO tem nenhum RadioGroup: todos os
// campos de marcação são checkbox independente. Por isso não há radios/radiosMulti.
export function buildDpiFpMappings(data: DpiFpFormData, fillDate: string) {
  const [dia, mes, ano] = fillDate.split('/')
  // LMEs emitidas antes de 14/09/2026 têm os campos no formato antigo.
  const d = normalizarDpiFpLegado(data as unknown as Record<string, unknown>) as unknown as DpiFpFormData

  const ex = d.exclusao_causas ?? ({} as NonNullable<DpiFpFormData['exclusao_causas']>)
  const ps = d.piora_sintomas ?? ({} as NonNullable<DpiFpFormData['piora_sintomas']>)
  const pf = d.piora_funcional ?? ({} as NonNullable<DpiFpFormData['piora_funcional']>)
  const pt = d.progressao_tcar ?? ({} as NonNullable<DpiFpFormData['progressao_tcar']>)

  return {
    text: {
      // 1. Identificação
      Text1: d.nome_civil ?? '',
      Text4: d.idade ?? '',
      Text57: d.nome_social ?? '',
      // 2.2 Outras causas identificáveis de DPI
      Text41: d.exclusao_outras_descricao ?? '',
      // 2.3 Classe funcional mMRC e exacerbações
      Text42: d.mmrc_classe ?? '',
      Text43: d.exacerbacao_qtd_periodo ?? '',
      // 6. Data de preenchimento
      Text51: dia ?? '',
      Text54: mes ?? '',
      Text55: ano ?? '',
    },
    // Caixas longas: o flatten do pdf-lib não quebra linha, então são desenhadas à mão.
    wrappedText: {
      Text58: d.caracteristicas_clinicas ?? '',
      Text59: d.outros_sintomas_descricao ?? '',
      Text60: d.justificativa_troca ?? '',
    },
    checkboxes: {
      // 2.2 Exclusão de outras causas (FPI)
      Button14: Boolean(ex.tecido_conjuntivo),
      Button15: Boolean(ex.pneumonite_hipersensibilidade),
      Button16: Boolean(ex.pneumoconioses),
      Button17: Boolean(ex.induzida_drogas),
      Button18: Boolean(ex.sarcoidose),
      Button19: Boolean(ex.outras),
      // 2.3 Piora dos sintomas (não-FPI)
      Button20: Boolean(ps.dispneia),
      Button21: Boolean(ps.exacerbacao),
      Button22: Boolean(ps.tosse),
      Button23: Boolean(ps.tolerancia_esforco),
      Button24: Boolean(ps.qualidade_vida),
      Button25: Boolean(ps.outros),
      // 2.3 Piora funcional em 12 meses
      Button26: Boolean(pf.declinio_cvf_5),
      Button27: Boolean(pf.declinio_dlco_10),
      // Progressão na TCAR (p2)
      Button32: Boolean(pt.aumento_extensao_fibrose),
      Button36: Boolean(pt.bronquiectasia_tracao),
      Button37: Boolean(pt.vidro_fosco),
      Button38: Boolean(pt.progressao_reticulacao),
      Button39: Boolean(pt.progressao_faveolamento),
      Button40: Boolean(pt.maior_perda_volume),
    },
    radios: {},
  }
}
