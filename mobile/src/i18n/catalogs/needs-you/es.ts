import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { needsYouEn } from './en'

export const needsYouEs: MobileLocaleMessages<typeof needsYouEn> = {
  title: 'Te necesitan',
  subtitle: 'Más antiguas primero · todos los hosts emparejados',
  back: 'Atrás',
  filterAll: 'Todas',
  filterPermissions: 'Permisos',
  filterQuestions: 'Preguntas',
  filtersLabel: 'Filtrar por tipo',
  kindPermission: 'Permiso',
  kindNeedsInput: 'Esperando respuesta',
  reply: 'Responder',
  replyTo: 'Responder a {workspace}',
  emptyTitle: 'Nada te está esperando',
  emptyBody: 'Cuando un agente pida permiso o haga una pregunta, aparecerá aquí.',
  connecting: 'Conectando con tus hosts…',
  noHosts: 'Empareja un escritorio para ver los agentes que te necesitan.',
  unreachable: 'Sin contacto con {hosts}. Se muestra el último estado conocido.',
  homeCardTitle: 'Te necesitan',
  homeCardOldest: 'la más antigua {age}',
  permissionCount: { one: '{count} permiso', other: '{count} permisos' },
  questionCount: { one: '{count} pregunta', other: '{count} preguntas' },
  openNeedsYou: 'Abrir los agentes que te necesitan'
}
