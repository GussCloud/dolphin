import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckFr: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: 'Ont besoin de vous',
  running: 'En cours',
  finished: 'Terminés',
  workspaces: { one: '{count} espace de travail', other: '{count} espaces de travail' },
  open: 'Ouvrir',
  previous: 'Projet précédent',
  next: 'Projet suivant',
  counter: '{index} sur {total}',
  swipeHint: 'Glissez à droite pour le suivant, à gauche pour revenir',
  noTeammates: 'Aucun agent dans ce projet pour l’instant.',
  opensChat: 'Chat',
  opensTerminal: 'Terminal',
  back: 'Retour',
  loading: 'Chargement des coéquipiers…',
  projectGone: 'Ce projet n’est plus sur cet ordinateur.',
  lead: 'chef',
  agentsLabel: 'Agents',
  teammatesCount: { one: '{count} coéquipier', other: '{count} coéquipiers' },
  teamOf: { one: 'équipe de {count}', other: 'équipe de {count}' },
  teamToggle: { one: 'Équipe · {count} coéquipier', other: 'Équipe · {count} coéquipiers' },
  teamNeedYou: { one: '{count} a besoin de vous', other: '{count} ont besoin de vous' },
  focusedView: 'Vue centrée sur cet agent',
  allTabs: 'Voir tous les onglets',
  chat: 'Chat',
  terminal: 'Terminal',
  statNeedYou: 'Vous attendent',
  summaryNeedYou: 'vous attendent',
  summaryRunning: 'en cours',
  summaryFinished: 'terminés',
  agentsCount: { one: '{count} agent', other: '{count} agents' },
  teammatesInTeam: { one: '{count} coéquipier en équipe', other: '{count} coéquipiers en équipe' },
  filterHideSleeping: 'Masquer en veille',
  filterReposAll: 'Dépôts : tous',
  filterReposCount: { one: 'Dépôts : {count}', other: 'Dépôts : {count}' },
  filterSameAsList: 'Mêmes filtres que la liste',
  filterHiddenProjects: {
    one: '{count} projet masqué par les filtres',
    other: '{count} projets masqués par les filtres'
  }
}
