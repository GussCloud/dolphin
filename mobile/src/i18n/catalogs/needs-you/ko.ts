import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { needsYouEn } from './en'

export const needsYouKo: MobileLocaleMessages<typeof needsYouEn> = {
  title: '확인 필요',
  subtitle: '오래된 순 · 페어링된 모든 호스트',
  back: '뒤로',
  filterAll: '전체',
  filterPermissions: '권한',
  filterQuestions: '질문',
  filtersLabel: '종류별 필터',
  kindPermission: '권한',
  kindNeedsInput: '응답 대기',
  reply: '응답',
  replyTo: '{workspace}에 응답',
  emptyTitle: '기다리는 항목이 없습니다',
  emptyBody: '에이전트가 권한을 요청하거나 질문하면 여기에 표시됩니다.',
  connecting: '호스트에 연결하는 중…',
  noHosts: '데스크톱을 페어링하면 확인이 필요한 에이전트가 표시됩니다.',
  unreachable: '{hosts}와(과) 연결할 수 없습니다. 마지막으로 확인된 상태를 표시합니다.',
  homeCardTitle: '확인 필요',
  homeCardOldest: '가장 오래된 항목 {age}',
  permissionCount: { one: '권한 {count}개', other: '권한 {count}개' },
  questionCount: { one: '질문 {count}개', other: '질문 {count}개' },
  openNeedsYou: '확인이 필요한 에이전트 열기'
}
