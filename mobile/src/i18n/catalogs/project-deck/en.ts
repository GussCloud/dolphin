import type { MobileCatalogSource } from '../../mobile-i18n-catalog'

export const projectDeckEn = {
  needYou: 'Need you',
  running: 'Running',
  finished: 'Finished',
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
  lead: 'lead',
  agentsLabel: 'Agents',
  teammatesCount: { one: '{count} teammate', other: '{count} teammates' },
  teamOf: { one: 'team of {count}', other: 'team of {count}' },
  teamToggle: { one: 'Team · {count} teammate', other: 'Team · {count} teammates' },
  teamNeedYou: { one: '{count} needs you', other: '{count} need you' },
  focusedView: 'Focused on this agent',
  allTabs: 'Show all tabs',
  chat: 'Chat',
  terminal: 'Terminal'
} as const satisfies MobileCatalogSource
