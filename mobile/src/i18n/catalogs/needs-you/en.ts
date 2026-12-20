import type { MobileCatalogSource } from '../../mobile-i18n-catalog'

export const needsYouEn = {
  title: 'Needs you',
  subtitle: 'Oldest first · all paired hosts',
  back: 'Back',
  filterAll: 'All',
  filterPermissions: 'Permissions',
  filterQuestions: 'Questions',
  filtersLabel: 'Filter by kind',
  kindPermission: 'Permission',
  kindNeedsInput: 'Needs input',
  reply: 'Reply',
  replyTo: 'Reply to {workspace}',
  emptyTitle: 'Nothing is waiting on you',
  emptyBody: 'When an agent asks for permission or asks a question, it shows up here.',
  connecting: 'Connecting to your hosts…',
  noHosts: 'Pair a desktop to see the agents that need you.',
  unreachable: 'No contact with {hosts}. Showing the last known state.',
  homeCardTitle: 'Needs you',
  homeCardOldest: 'oldest {age}',
  permissionCount: { one: '{count} permission', other: '{count} permissions' },
  questionCount: { one: '{count} question', other: '{count} questions' },
  openNeedsYou: 'Open agents that need you'
} as const satisfies MobileCatalogSource
