import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckKo: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: '확인 필요',
  running: '실행 중',
  finished: '완료',
  teammates: '팀원',
  workspaces: { one: '워크스페이스 {count}개', other: '워크스페이스 {count}개' },
  open: '열기',
  previous: '이전 프로젝트',
  next: '다음 프로젝트',
  counter: '{index} / {total}',
  swipeHint: '오른쪽으로 밀면 다음, 왼쪽으로 밀면 이전',
  noTeammates: '이 프로젝트에는 아직 에이전트가 없습니다.',
  opensChat: '채팅',
  opensTerminal: '터미널',
  back: '뒤로',
  loading: '팀원 불러오는 중…',
  projectGone: '이 프로젝트는 더 이상 이 데스크톱에 없습니다.',
  lead: '리드'
}
