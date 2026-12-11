import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
export function dateLabel(value?: string | null) {
  return value ? value.slice(0, 10).replaceAll('-', '.') : '无固定期限'
}
export function relativeTime(value: string) {
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小时前`
  return `${Math.floor(minutes / 1440)} 天前`
}
export const statusLabels = { active: '在职', on_leave: '休假中', departed: '已离职' } as const
export const contractLabels = {
  expired: '已到期',
  soon: '即将到期',
  valid: '履约中',
  long_term: '无固定期限',
  inactive: '已离职',
} as const
export const actionLabels = {
  created: '新增了',
  updated: '更新了',
  deleted: '移入回收站',
  restored: '恢复了',
  reset: '初始化了',
} as const
