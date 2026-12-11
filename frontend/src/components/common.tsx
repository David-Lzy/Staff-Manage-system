import {
  ArrowUpRight,
  AlertCircle,
  RefreshCw,
  UsersRound,
  FileSearch,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from './ui/button'
import { cn, statusLabels, contractLabels, relativeTime, actionLabels } from '../lib/utils'
import type { Employee, Activity } from '../lib/api'
import type { ReactNode } from 'react'

export function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>
          {title}
          <span className="heading-dot">.</span>
        </h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  )
}
export function Avatar({
  employee,
  size = '',
}: {
  employee: Pick<Employee, 'name' | 'department_color'>
  size?: string
}) {
  return (
    <span
      className={cn('avatar', size)}
      style={{ '--avatar-color': employee.department_color } as React.CSSProperties}
    >
      {employee.name.slice(-2)}
    </span>
  )
}
export function Status({ status }: { status: Employee['status'] }) {
  return (
    <span className={cn('status-badge', status)}>
      <i />
      {statusLabels[status]}
    </span>
  )
}
export function ContractBadge({ employee }: { employee: Employee }) {
  return (
    <span className={cn('contract-badge', employee.contract_state)}>
      {employee.contract_state === 'soon'
        ? employee.days_remaining === 0
          ? '今日到期'
          : `${employee.days_remaining} 天后到期`
        : contractLabels[employee.contract_state]}
    </span>
  )
}
export function Empty({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <FileSearch size={25} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  )
}
export function Loading({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn('loading-state', compact && 'compact')} role="status" aria-label="正在加载">
      <div className="loading-mark">
        <UsersRound size={24} />
      </div>
      <span>正在整理你的工作空间…</span>
      <div className="loading-line" />
    </div>
  )
}
export function Failure({ error, retry }: { error: Error | null; retry: () => void }) {
  return (
    <div className="error-state" role="alert">
      <AlertCircle size={24} />
      <h3>暂时没能加载数据</h3>
      <p>{error?.message || '请稍后重试。'}</p>
      <Button variant="outline" onClick={retry}>
        <RefreshCw size={15} />
        重新加载
      </Button>
    </div>
  )
}
export function PanelHeading({
  title,
  subtitle,
  to,
  linkLabel = '查看全部',
}: {
  title: string
  subtitle?: string
  to?: string
  linkLabel?: string
}) {
  return (
    <div className="panel-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {to && (
        <Link className="text-link" to={to}>
          {linkLabel}
          <ArrowUpRight size={15} />
        </Link>
      )}
    </div>
  )
}
export function ActivityFeed({ items, full = false }: { items: Activity[]; full?: boolean }) {
  if (!items.length)
    return (
      <Empty
        title="下一笔协作，等你开启"
        description="试着更新一位员工，这里就会出现真实的操作记录。"
      />
    )
  return (
    <div className={cn('activity-feed', full && 'full')}>
      {items.map((item) => (
        <div className="activity-item" key={item.id}>
          <span className={cn('activity-dot', item.action)} />
          <div className="activity-main">
            <p>
              <strong>{item.actor}</strong>
              <span>{actionLabels[item.action]}</span>
              {item.employee_id ? (
                <Link to={`/employees?selected=${item.employee_id}`}>{item.employee_name}</Link>
              ) : (
                <b>{item.employee_name}</b>
              )}
            </p>
            <time dateTime={item.created_at}>{relativeTime(item.created_at)}</time>
          </div>
          <span className="activity-action">
            {
              {
                created: '新增',
                updated: '编辑',
                deleted: '删除',
                restored: '恢复',
                reset: '初始化',
              }[item.action]
            }
          </span>
        </div>
      ))}
    </div>
  )
}
export function AiMark({ small = false }: { small?: boolean }) {
  return (
    <span className={cn('ai-mark', small && 'small')}>
      <Sparkles size={small ? 16 : 24} />
    </span>
  )
}
