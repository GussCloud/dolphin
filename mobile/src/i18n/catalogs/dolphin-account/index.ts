import { defineMobileCatalog } from '../../mobile-i18n-catalog'
import { dolphinAccountEn } from './en'
import { dolphinAccountEs } from './es'
import { dolphinAccountFr } from './fr'
import { dolphinAccountJa } from './ja'
import { dolphinAccountKo } from './ko'
import { dolphinAccountPtBR } from './pt-BR'
import { dolphinAccountZh } from './zh'

/** Dolphin account sign-in and account devices (`src/dolphin-account/**`). */
export const dolphinAccountCatalog = defineMobileCatalog({
  en: dolphinAccountEn,
  zh: dolphinAccountZh,
  ko: dolphinAccountKo,
  ja: dolphinAccountJa,
  es: dolphinAccountEs,
  fr: dolphinAccountFr,
  'pt-BR': dolphinAccountPtBR
})
