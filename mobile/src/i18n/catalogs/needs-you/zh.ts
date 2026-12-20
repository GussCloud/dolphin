import type { MobileLocaleMessages } from '../../mobile-i18n-catalog'
import type { needsYouEn } from './en'

export const needsYouZh: MobileLocaleMessages<typeof needsYouEn> = {
  title: '需要你',
  subtitle: '最早的在前 · 所有已配对的主机',
  back: '返回',
  filterAll: '全部',
  filterPermissions: '权限',
  filterQuestions: '问题',
  filtersLabel: '按类型筛选',
  kindPermission: '权限',
  kindNeedsInput: '等待回复',
  reply: '回复',
  replyTo: '回复 {workspace}',
  emptyTitle: '没有等待你的事项',
  emptyBody: '当代理请求权限或提出问题时，会显示在这里。',
  connecting: '正在连接你的主机…',
  noHosts: '配对一台桌面设备，即可查看需要你的代理。',
  unreachable: '无法联系 {hosts}。显示的是最后已知的状态。',
  homeCardTitle: '需要你',
  homeCardOldest: '最早 {age}',
  permissionCount: { one: '{count} 个权限', other: '{count} 个权限' },
  questionCount: { one: '{count} 个问题', other: '{count} 个问题' },
  openNeedsYou: '打开需要你的代理'
}
