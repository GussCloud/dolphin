import { defineMobileCatalog } from '../../mobile-i18n-catalog'
import { projectDeckEn } from './en'
import { projectDeckEs } from './es'
import { projectDeckFr } from './fr'
import { projectDeckJa } from './ja'
import { projectDeckKo } from './ko'
import { projectDeckPtBR } from './pt-BR'
import { projectDeckZh } from './zh'

/** Project card deck and teammates (`src/project-deck/**`). */
export const projectDeckCatalog = defineMobileCatalog({
  en: projectDeckEn,
  zh: projectDeckZh,
  ko: projectDeckKo,
  ja: projectDeckJa,
  es: projectDeckEs,
  fr: projectDeckFr,
  'pt-BR': projectDeckPtBR
})
