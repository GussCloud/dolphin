import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckJa: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: "対応が必要",
  running: "実行中",
  finished: "完了",
  teammates: "チームメイト",
  workspaces: { one: "{count} 個のワークスペース", other: "{count} 個のワークスペース" },
  open: "開く",
  previous: "前のプロジェクト",
  next: "次のプロジェクト",
  counter: "{index} / {total}",
  swipeHint: "右にスワイプで次へ、左にスワイプで戻る",
  noTeammates: "このプロジェクトにはまだエージェントがいません。",
  opensChat: "チャット",
  opensTerminal: "ターミナル",
  back: "戻る",
  loading: "チームメイトを読み込み中…",
  projectGone: "このプロジェクトはこのデスクトップにもうありません。",
  lead: "リード"
}
