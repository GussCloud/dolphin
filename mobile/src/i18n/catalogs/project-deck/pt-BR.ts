import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckPtBR: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: "Precisam de você",
  running: "Rodando",
  finished: "Finalizados",
  teammates: "Teammates",
  workspaces: { one: "{count} workspace", other: "{count} workspaces" },
  open: "Abrir",
  previous: "Projeto anterior",
  next: "Próximo projeto",
  counter: "{index} de {total}",
  swipeHint: "Deslize para a direita para o próximo, para a esquerda para voltar",
  noTeammates: "Nenhum agente neste projeto ainda.",
  opensChat: "Chat",
  opensTerminal: "Terminal",
  back: "Voltar",
  loading: "Carregando teammates…",
  projectGone: "Este projeto não está mais neste desktop.",
  lead: "lead"
}
