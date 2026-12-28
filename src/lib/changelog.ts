/**
 * Changelog exibido em /novidades. Para registrar uma novidade, adicione um
 * objeto NO TOPO da lista (mais recente primeiro). `tipo` controla o rótulo
 * colorido de cada item.
 */
export type ChangeKind = 'novo' | 'melhoria' | 'correcao'

export interface ChangelogItem {
  tipo: ChangeKind
  texto: string
}

export interface ChangelogEntry {
  /** ISO YYYY-MM-DD */
  data: string
  titulo?: string
  itens: ChangelogItem[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    data: '2026-12-27',
    itens: [
      { tipo: 'novo', texto: 'DPI-FP: o sistema passou a usar o formulário específico atualizado pelo SES-MG em 14/09/2026. Entraram a exclusão de outras causas (para FPI) e a lista de piora dos sintomas (para não-FPI); a progressão na TCAR mudou de itens; e o campo de tratamentos prévios saiu do formulário.' },
      { tipo: 'melhoria', texto: 'Ao editar o formulário específico de uma LME de DPI-FP emitida antes dessa atualização, o sistema avisa o que mudou, já traz preenchido o que tem equivalente e lista os tópicos novos que precisam ser respondidos.' },
    ],
  },
  {
    data: '2026-12-15',
    itens: [
      { tipo: 'novo', texto: 'Nova tela "Médicos responsáveis" (nas configurações, só para administradores do ambulatório) para cadastrar os preceptores que aprovam e assinam medicações de liberação restrita. Eles não precisam ter conta no sistema.' },
      { tipo: 'novo', texto: 'Preparado o fluxo em que o residente preenche a LME e o preceptor assina: nessas doenças, o processo é emitido com o nome, CRM e CNS do médico responsável, e fica registrado quem preencheu. Por enquanto nenhuma doença usa essa regra — nas atuais (asma, DPOC, DPI-FP e HAP) nada muda, o próprio médico continua assinando.' },
      { tipo: 'melhoria', texto: 'A tela de detalhes do processo mostra quem assina como médico responsável e quem preencheu a LME.' },
      { tipo: 'correcao', texto: 'A lista de pacientes não para mais em 50. Agora mostra 100 por página, com navegação entre páginas, e o contador exibe o total real de pacientes cadastrados.' },
    ],
  },
  {
    data: '2026-08-06',
    itens: [
      { tipo: 'correcao', texto: 'DPOC: o formulário não sai mais com o grupo de gravidade "A" marcado por padrão. O modelo do SES-MG já vinha com essa opção pré-selecionada e ela aparecia no PDF mesmo sem o médico responder.' },
      { tipo: 'melhoria', texto: 'DPOC: não é mais possível emitir o processo completo sem informar o grupo de gravidade (GOLD) — o wizard avisa e leva até o campo.' },
    ],
  },
  {
    data: '2026-08-04',
    itens: [
      { tipo: 'correcao', texto: 'Posologia sugerida dos inalatórios em aerossol, spray e solução para inalação passa a indicar "via inalatória" no lugar de "via oral". Cápsulas e pós inalantes seguem como "via oral".' },
      { tipo: 'correcao', texto: 'Corrigido nome do paciente saindo incompleto na LME (ex.: "Fulana das [PACIENTE]") quando o preenchimento vinha da extração por IA. Nome, mãe, telefone e e-mail agora seguem sempre o cadastro do paciente.' },
      { tipo: 'melhoria', texto: 'A extração por IA não tenta mais ler dados de identificação do prontuário — esses campos vêm do cadastro, o que também reduz o envio de dados pessoais ao serviço de IA.' },
    ],
  },
  {
    data: '2026-07-28',
    itens: [
      { tipo: 'correcao', texto: 'A receita agora traz endereço, CNPJ e telefone do estabelecimento no cabeçalho, além do CNES — processos vinham sendo devolvidos por falta desses dados.' },
      { tipo: 'novo', texto: 'Cadastro de estabelecimento ganhou campo de CNPJ e o botão "Buscar", que preenche automaticamente nome, endereço, CNPJ, telefone, cidade e UF a partir do CNES (base do DataSUS).' },
      { tipo: 'melhoria', texto: 'Endereço e CNPJ atualizados no cadastro do estabelecimento passam a valer também nas receitas de LMEs antigas.' },
    ],
  },
  {
    data: '2026-07-22',
    itens: [
      { tipo: 'correcao', texto: 'Ao gerar o PDF, a marcação de paciente incapaz e o nome do responsável agora sempre seguem o cadastro atual do paciente, refletindo atualizações feitas após a LME já ter sido emitida.' },
    ],
  },
  {
    data: '2026-07-04',
    itens: [
      { tipo: 'melhoria', texto: 'Downloads de PDFs foram reforcados para evitar cache e armazenamento intermediario indevido.' },
      { tipo: 'melhoria', texto: 'Excluir paciente agora remove o cadastro dos fluxos normais sem apagar o historico de LMEs vinculadas.' },
      { tipo: 'melhoria', texto: 'Novo cadastro agora exige confirmacao de ciencia sobre privacidade e uso de dados antes de criar a conta.' },
      { tipo: 'melhoria', texto: 'Sessoes autenticadas agora sao encerradas automaticamente apos periodo de inatividade, com aviso antes do logout.' },
      { tipo: 'novo', texto: 'Pagina de Privacidade adicionada para explicar o uso e a protecao dos dados na plataforma.' },
      { tipo: 'melhoria', texto: 'CPF e CNS agora aparecem mascarados em listas e telas de selecao, mantendo a busca por documento e a conferencia completa apenas nos detalhes e PDFs.' },
      { tipo: 'novo', texto: 'Termos de Uso adicionados para orientar o uso seguro da plataforma.' },
    ],
  },
  {
    data: '2026-07-01',
    itens: [
      { tipo: 'correcao', texto: 'Datas, horários, idades e prazos de renovação agora usam o horário de Brasília de forma consistente nas telas e PDFs.' },
    ],
  },
  {
    data: '2026-06-24',
    itens: [
      { tipo: 'melhoria', texto: 'Na criação de uma nova LME, o item 12 (tratamento prévio ou atual) não vem mais marcado como “Não”: agora é obrigatório confirmar SIM ou NÃO antes de continuar.' },
      { tipo: 'melhoria', texto: 'O campo de anamnese da LME agora aceita até 1.000 caracteres; o texto é ajustado automaticamente dentro da caixa oficial do PDF, e a IA também respeita o novo limite.' },
      { tipo: 'novo', texto: 'DPOC: adicionadas as apresentações em pó inalante de formoterol 6 mcg + budesonida 200 mcg e formoterol 12 mcg + budesonida 400 mcg, ambas com 60 doses.' },
      { tipo: 'melhoria', texto: 'DPOC: a combinação de beclometasona + glicopirrônio + formoterol agora informa a apresentação completa: solução aerossol com 120 doses.' },
      { tipo: 'correcao', texto: 'Prescrições com nomes ou combinações longas de medicamentos agora quebram linha automaticamente e não ultrapassam a margem do PDF.' },
    ],
  },
  {
    data: '2026-06-22',
    itens: [
      { tipo: 'correcao', texto: 'DPOC: medicamento DIPROPIONATO DE BECLOMETASONA + BROMETO DE GLICOPIRRÔNIO + FUMARATO DE FORMOTEROL corrigido na ordem oficial e com apresentação de 120 doses.' },
      { tipo: 'melhoria', texto: 'Cadastro de pacientes agora avisa em pop-up quando nome ou CPF já existem; CPF repetido bloqueia duplicidade e nome igual só pede conferência dos dados.' },
    ],
  },
  {
    data: '2026-06-13',
    itens: [
      { tipo: 'melhoria', texto: 'O CID-10 não vem mais pré-selecionado na nova LME — é preciso escolher o CID, evitando emitir com o código errado por esquecimento.' },
    ],
  },
  {
    data: '2026-06-08',
    itens: [
      { tipo: 'correcao', texto: 'Geração de PDF não falha mais quando o texto tem caracteres especiais (ex.: a seta “→” vinda do “Melhorar com IA”) — são convertidos automaticamente.' },
      { tipo: 'novo', texto: 'Página “Sobre” no menu e um botão flutuante de Sugestões / Reportar erro — seu feedback chega direto ao responsável.' },
      { tipo: 'correcao', texto: 'Receituário: a posologia agora quebra linha e cabe na página — antes estourava quando o texto era longo (ex.: titulação da pirfenidona).' },
      { tipo: 'novo', texto: 'Ao escolher o medicamento, a posologia e a quantidade já vêm sugeridas (pirfenidona com titulação na 1ª LME, nintedanibe, e os demais por doença).' },
      { tipo: 'correcao', texto: 'CNS, CRM e nome do médico no PDF passam a refletir o cadastro atual do perfil — antes ficavam presos ao momento da criação.' },
      { tipo: 'melhoria', texto: 'O botão “Renovar” aparece agora em todas as LMEs do histórico do paciente, não só na mais recente.' },
      { tipo: 'novo', texto: 'Cada LME ganhou um código de identificação (ex.: DPC-220526-7909), visível na lista, no histórico e no detalhe.' },
      { tipo: 'novo', texto: '“Melhorar com IA” na anamnese: escreva livremente e a IA revisa a redação e ajusta ao limite de caracteres do campo.' },
      { tipo: 'melhoria', texto: 'Membros do ambulatório agora aparecem pelo nome, e o proprietário pode remover membros (residentes) mantendo os pacientes e LMEs deles.' },
      { tipo: 'novo', texto: 'Esta página de Novidades, para acompanhar atualizações e correções.' },
    ],
  },
  {
    data: '2026-05-30',
    itens: [
      { tipo: 'correcao', texto: 'CID-10 restrito à lista oficial do CEAF; a IA não sugere mais CID fora dela.' },
      { tipo: 'melhoria', texto: 'Asma: diagnóstico diferencial com 18 opções e rótulo corrigido.' },
      { tipo: 'melhoria', texto: 'Layout responsivo no celular: menu vira gaveta, formulários e tabelas se ajustam à tela.' },
      { tipo: 'correcao', texto: 'Dashboard passa a usar o horário de Brasília nas contagens e renovações.' },
      { tipo: 'melhoria', texto: 'CID-10 editável na tela de editar e na renovação, mesmo com a LME já emitida.' },
    ],
  },
]
