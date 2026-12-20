import { defineMobileCatalog } from '../../mobile-i18n-catalog'
import { needsYouEn } from './en'
import { needsYouEs } from './es'
import { needsYouFr } from './fr'
import { needsYouJa } from './ja'
import { needsYouKo } from './ko'
import { needsYouPtBR } from './pt-BR'
import { needsYouZh } from './zh'

/** "Needs you" inbox and its home card (`src/needs-you/**`). */
export const needsYouCatalog = defineMobileCatalog({
  en: needsYouEn,
  zh: needsYouZh,
  ko: needsYouKo,
  ja: needsYouJa,
  es: needsYouEs,
  fr: needsYouFr,
  'pt-BR': needsYouPtBR
})
