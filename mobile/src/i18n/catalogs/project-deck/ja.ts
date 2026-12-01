import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckJa: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: '対応が必要',
  running: '実行中',
  finished: '完了',
  workspaces: { one: '{count} 個のワークスペース', other: '{count} 個のワークスペース' },
  open: '開く',
  previous: '前のプロジェクト',
  next: '次のプロジェクト',
  counter: '{index} / {total}',
  swipeHint: '右にスワイプで次へ、左にスワイプで戻る',
  noTeammates: 'このプロジェクトにはまだエージェントがいません。',
  opensChat: 'チャット',
  opensTerminal: 'ターミナル',
  back: '戻る',
  loading: 'チームメイトを読み込み中…',
  projectGone: 'このプロジェクトはこのデスクトップにもうありません。',
  lead: 'リード',
  agentsLabel: 'エージェント',
  teammatesCount: { one: 'チームメイト {count} 人', other: 'チームメイト {count} 人' },
  teamOf: { one: '{count} 人のチーム', other: '{count} 人のチーム' },
  teamToggle: {
    one: 'チーム · チームメイト {count} 人',
    other: 'チーム · チームメイト {count} 人'
  },
  teamNeedYou: { one: '{count} 人が対応待ち', other: '{count} 人が対応待ち' },
  focusedView: 'このエージェントに集中',
  allTabs: 'すべてのタブを表示',
  chat: 'チャット',
  terminal: 'ターミナル',
  statNeedYou: '要対応',
  summaryNeedYou: '要対応',
  summaryRunning: '実行中',
  summaryFinished: '完了',
  agentsCount: { one: '{count} 個のエージェント', other: '{count} 個のエージェント' },
  teammatesInTeam: { one: 'チーム内のメンバー {count} 人', other: 'チーム内のメンバー {count} 人' },
  filterHideSleeping: 'スリープ中を隠す',
  filterReposAll: 'リポジトリ: すべて',
  filterReposCount: { one: 'リポジトリ: {count}', other: 'リポジトリ: {count}' },
  filterSameAsList: 'リストと同じフィルター',
  filterHiddenProjects: {
    one: 'フィルターで {count} 件のプロジェクトを非表示',
    other: 'フィルターで {count} 件のプロジェクトを非表示'
  }
}
