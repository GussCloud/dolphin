import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { needsYouEn } from './en'

export const needsYouFr: MobileLocaleMessages<typeof needsYouEn> = {
  title: 'Vous concerne',
  subtitle: 'Les plus anciennes d’abord · tous les hôtes appairés',
  back: 'Retour',
  filterAll: 'Toutes',
  filterPermissions: 'Autorisations',
  filterQuestions: 'Questions',
  filtersLabel: 'Filtrer par type',
  kindPermission: 'Autorisation',
  kindNeedsInput: 'Réponse attendue',
  reply: 'Répondre',
  replyTo: 'Répondre à {workspace}',
  emptyTitle: 'Rien ne vous attend',
  emptyBody: 'Quand un agent demande une autorisation ou pose une question, il apparaît ici.',
  connecting: 'Connexion à vos hôtes…',
  noHosts: 'Appairez un ordinateur pour voir les agents qui vous attendent.',
  unreachable: 'Aucun contact avec {hosts}. Dernier état connu affiché.',
  homeCardTitle: 'Vous concerne',
  homeCardOldest: 'la plus ancienne {age}',
  permissionCount: { one: '{count} autorisation', other: '{count} autorisations' },
  questionCount: { one: '{count} question', other: '{count} questions' },
  openNeedsYou: 'Ouvrir les agents qui vous attendent'
}
