import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckKo: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: '확인 필요',
  running: '실행 중',
  finished: '완료',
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
  lead: '리드',
  agentsLabel: '에이전트',
  teammatesCount: { one: '팀원 {count}명', other: '팀원 {count}명' },
  teamOf: { one: '{count}명 팀', other: '{count}명 팀' },
  teamToggle: { one: '팀 · 팀원 {count}명', other: '팀 · 팀원 {count}명' },
  teamNeedYou: { one: '{count}명 확인 필요', other: '{count}명 확인 필요' },
  focusedView: '이 에이전트만 보기',
  allTabs: '모든 탭 보기',
  chat: '채팅',
  terminal: '터미널',
  statNeedYou: '확인 필요',
  summaryNeedYou: '확인 필요',
  summaryRunning: '실행 중',
  summaryFinished: '완료',
  agentsCount: { one: '에이전트 {count}개', other: '에이전트 {count}개' },
  teammatesInTeam: { one: '팀 내 팀원 {count}명', other: '팀 내 팀원 {count}명' },
  filterHideSleeping: '절전 중 숨기기',
  filterReposAll: '저장소: 전체',
  filterReposCount: { one: '저장소: {count}', other: '저장소: {count}' },
  filterSameAsList: '목록과 같은 필터',
  filterHiddenProjects: {
    one: '필터로 숨겨진 프로젝트 {count}개',
    other: '필터로 숨겨진 프로젝트 {count}개'
  }
}
