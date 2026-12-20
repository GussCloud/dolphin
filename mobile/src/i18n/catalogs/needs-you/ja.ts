import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { needsYouEn } from './en'

export const needsYouJa: MobileLocaleMessages<typeof needsYouEn> = {
  title: '対応が必要',
  subtitle: '古い順 · ペアリング済みのすべてのホスト',
  back: '戻る',
  filterAll: 'すべて',
  filterPermissions: '許可',
  filterQuestions: '質問',
  filtersLabel: '種類で絞り込む',
  kindPermission: '許可',
  kindNeedsInput: '回答待ち',
  reply: '返信',
  replyTo: '{workspace} に返信',
  emptyTitle: '対応待ちはありません',
  emptyBody: 'エージェントが許可を求めたり質問したりすると、ここに表示されます。',
  connecting: 'ホストに接続しています…',
  noHosts: 'デスクトップをペアリングすると、対応が必要なエージェントが表示されます。',
  unreachable: '{hosts} と通信できません。最後に確認した状態を表示しています。',
  homeCardTitle: '対応が必要',
  homeCardOldest: '最も古いもの {age}',
  permissionCount: { one: '許可 {count} 件', other: '許可 {count} 件' },
  questionCount: { one: '質問 {count} 件', other: '質問 {count} 件' },
  openNeedsYou: '対応が必要なエージェントを開く'
}
