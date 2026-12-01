import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckEs: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: 'Te necesitan',
  running: 'En curso',
  finished: 'Terminados',
  workspaces: { one: '{count} espacio de trabajo', other: '{count} espacios de trabajo' },
  open: 'Abrir',
  previous: 'Proyecto anterior',
  next: 'Proyecto siguiente',
  counter: '{index} de {total}',
  swipeHint: 'Desliza a la derecha para el siguiente, a la izquierda para volver',
  noTeammates: 'Aún no hay agentes en este proyecto.',
  opensChat: 'Chat',
  opensTerminal: 'Terminal',
  back: 'Atrás',
  loading: 'Cargando compañeros…',
  projectGone: 'Este proyecto ya no está en este equipo.',
  lead: 'líder',
  agentsLabel: 'Agentes',
  teammatesCount: { one: '{count} compañero', other: '{count} compañeros' },
  teamOf: { one: 'equipo de {count}', other: 'equipo de {count}' },
  teamToggle: { one: 'Equipo · {count} compañero', other: 'Equipo · {count} compañeros' },
  teamNeedYou: { one: '{count} te necesita', other: '{count} te necesitan' },
  focusedView: 'Vista centrada en este agente',
  allTabs: 'Ver todas las pestañas',
  chat: 'Chat',
  terminal: 'Terminal'
}
