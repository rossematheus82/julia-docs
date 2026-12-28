/**
 * Doenças cuja medicação depende da aprovação de um preceptor.
 *
 * Nas demais doenças o próprio médico que preenche assina a LME — é o fluxo
 * normal e o seletor de médico responsável nem aparece. Aqui ficam só os casos
 * em que o hospital libera a medicação mediante aval de um preceptor, e por
 * isso o processo precisa sair no nome dele.
 *
 * HPTEC/riociguate entra nesta lista assim que a doença for implementada
 * (liberado apenas para dispensação no Hospital Júlia Kubitschek, com
 * aprovação do preceptor responsável).
 *
 * Tipado como string[] de propósito: permite incluir 'hptec' antes de a doença
 * existir no enum `Disease`.
 */
export const DOENCAS_COM_PRECEPTOR: readonly string[] = [
  // 'hptec',
]

/** A doença exige que um médico responsável (preceptor) assine o processo? */
export function exigePreceptor(disease: string | null | undefined): boolean {
  return !!disease && DOENCAS_COM_PRECEPTOR.includes(disease)
}
