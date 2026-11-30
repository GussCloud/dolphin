import type { MobileCatalogSource } from '../../mobile-i18n-catalog'

export const projectDeckEn = {
  needYou: 'Need you',
  running: 'Running',
  finished: 'Finished',
  teammates: 'Teammates',
  workspaces: { one: '{count} workspace', other: '{count} workspaces' },
  open: 'Open',
  previous: 'Previous project',
  next: 'Next project',
  counter: '{index} of {total}',
  swipeHint: 'Swipe right for the next project, left to go back',
  noTeammates: 'No agents in this project yet.',
  opensChat: 'Chat',
  opensTerminal: 'Terminal',
  back: 'Back',
  loading: 'Loading teammates…',
  projectGone: 'This project is no longer on this desktop.',
  lead: 'lead'
} as const satisfies MobileCatalogSource
