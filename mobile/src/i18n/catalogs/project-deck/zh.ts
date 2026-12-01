import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { projectDeckEn } from './en'

export const projectDeckZh: MobileLocaleMessages<typeof projectDeckEn> = {
  needYou: '需要你处理',
  running: '运行中',
  finished: '已完成',
  workspaces: { one: '{count} 个工作区', other: '{count} 个工作区' },
  open: '打开',
  previous: '上一个项目',
  next: '下一个项目',
  counter: '第 {index} / {total} 个',
  swipeHint: '向右滑动查看下一个，向左滑动返回',
  noTeammates: '此项目中还没有智能体。',
  opensChat: '聊天',
  opensTerminal: '终端',
  back: '返回',
  loading: '正在加载队友…',
  projectGone: '此项目已不在这台电脑上。',
  lead: '负责人',
  agentsLabel: '智能体',
  teammatesCount: { one: '{count} 个队友', other: '{count} 个队友' },
  teamOf: { one: '{count} 人团队', other: '{count} 人团队' },
  teamToggle: { one: '团队 · {count} 个队友', other: '团队 · {count} 个队友' },
  teamNeedYou: { one: '{count} 个需要你处理', other: '{count} 个需要你处理' },
  focusedView: '专注于此智能体',
  allTabs: '显示所有标签页',
  chat: '聊天',
  terminal: '终端'
}
