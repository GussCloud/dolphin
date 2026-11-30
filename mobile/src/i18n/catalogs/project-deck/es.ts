import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckEs: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: 'Te necesitan',
  running: 'En curso',
  finished: 'Terminados',
  teammates: 'Compañeros',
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
  lead: 'líder'
}
