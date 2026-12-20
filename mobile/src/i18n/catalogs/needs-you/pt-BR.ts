import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { needsYouEn } from './en'

export const needsYouPtBR: MobileLocaleMessages<typeof needsYouEn> = {
  title: 'Precisa de você',
  subtitle: 'Mais antigas primeiro · todos os hosts pareados',
  back: 'Voltar',
  filterAll: 'Todas',
  filterPermissions: 'Permissões',
  filterQuestions: 'Perguntas',
  filtersLabel: 'Filtrar por tipo',
  kindPermission: 'Permissão',
  kindNeedsInput: 'Aguardando resposta',
  reply: 'Responder',
  replyTo: 'Responder a {workspace}',
  emptyTitle: 'Nada esperando por você',
  emptyBody: 'Quando um agente pedir permissão ou fizer uma pergunta, ele aparece aqui.',
  connecting: 'Conectando aos seus hosts…',
  noHosts: 'Pareie um desktop para ver os agentes que precisam de você.',
  unreachable: 'Sem contato com {hosts}. Mostrando o último estado conhecido.',
  homeCardTitle: 'Precisa de você',
  homeCardOldest: 'a mais antiga {age}',
  permissionCount: { one: '{count} permissão', other: '{count} permissões' },
  questionCount: { one: '{count} pergunta', other: '{count} perguntas' },
  openNeedsYou: 'Abrir agentes que precisam de você'
}
