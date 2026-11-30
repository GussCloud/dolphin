import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckFr: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: "Ont besoin de vous",
  running: "En cours",
  finished: "Terminés",
  teammates: "Coéquipiers",
  workspaces: { one: "{count} espace de travail", other: "{count} espaces de travail" },
  open: "Ouvrir",
  previous: "Projet précédent",
  next: "Projet suivant",
  counter: "{index} sur {total}",
  swipeHint: "Glissez à droite pour le suivant, à gauche pour revenir",
  noTeammates: "Aucun agent dans ce projet pour l’instant.",
  opensChat: "Chat",
  opensTerminal: "Terminal",
  back: "Retour",
  loading: "Chargement des coéquipiers…",
  projectGone: "Ce projet n’est plus sur cet ordinateur.",
  lead: "chef"
}
