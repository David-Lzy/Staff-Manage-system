import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  CalendarCheck2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Infinity,
  Pencil,
} from 'lucide-react'
import { api, type Dashboard, type EmployeeList } from '../lib/api'
import { useWorkspace } from '../lib/context'
import { Avatar, ContractBadge, Empty, Failure, Loading, PageTitle } from '../components/common'
import { Button } from '../components/ui/button'
import { cn, dateLabel } from '../lib/utils'
export default function Contracts() {
  const [bucket, setBucket] = useState('soon')
  const [page, setPage] = useState(1)
  const { editEmployee } = useWorkspace()
  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<Dashboard>('/dashboard'),
  })
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: ['employees', 'contracts', bucket, page],
    queryFn: () => api<EmployeeList>(`/employees?contract=${bucket}&page=${page}&page_size=12`),
    placeholderData: keepPreviousData,
  })
  const buckets = [
    {
      id: 'soon',
      label: '即将到期',
      detail: '未来 30 天，含今日',
      icon: CalendarClock,
      color: 'amber',
    },
    { id: 'expired', label: '已到期', detail: '需要留意并更新', icon: CircleAlert, color: 'rose' },
    {
      id: 'valid',
      label: '履约中',
      detail: '距离到期超过 30 天',
      icon: CalendarCheck2,
      color: 'teal',
    },
    {
      id: 'long_term',
      label: '无固定期限',
      detail: '长期的信任与陪伴',
      icon: Infinity,
      color: 'blue',
    },
  ]
  return (
    <>
      <PageTitle
        eyebrow="A LITTLE EARLIER. A LOT CALMER."
        title="提前一步，安排得更从容"
        description="关注每一份约定。合同到期提醒仅统计在职及休假员工，到期日当天仍有效。"
      />
      <div className="metrics-grid contract-metrics">
        {buckets.map(({ id, label, detail, icon: Icon, color }) => (
          <button
            key={id}
            className={cn('metric-card', color, bucket === id && 'selected')}
            onClick={() => {
              setBucket(id)
              setPage(1)
            }}
          >
            <div className="metric-top">
              <span>{label}</span>
              <span className="metric-icon">
                <Icon size={20} />
              </span>
            </div>
            <div className="metric-value">
              {dashboard.data?.contracts[id as keyof Dashboard['contracts']] ?? '—'}
              <span>份</span>
            </div>
            <div className="metric-bottom">
              <span>{detail}</span>
            </div>
          </button>
        ))}
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{buckets.find((b) => b.id === bucket)?.label}的合同</h2>
            <p>点击员工查看约定，或更新合同日期</p>
          </div>
          <span className="table-live">
            <span className="live-dot" />
            实时同步
          </span>
        </div>
        {isPending ? (
          <Loading compact />
        ) : !data ? (
          <Failure error={error} retry={() => void refetch()} />
        ) : (
          <>
            {!data.items.length ? (
              <Empty title="这个分类里暂无合同" description="切换上方分类，查看其他合同安排。" />
            ) : (
              <div className="table-scroll">
                <table className="employee-table">
                  <thead>
                    <tr>
                      <th>员工</th>
                      <th>部门</th>
                      <th>开始日期</th>
                      <th>结束日期</th>
                      <th>合同状态</th>
                      <th className="text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((e) => (
                      <tr key={e.id}>
                        <td>
                          <button className="person-cell" onClick={() => editEmployee(e)}>
                            <Avatar employee={e} />
                            <span>
                              <strong>{e.name}</strong>
                              <small>{e.employee_number}</small>
                            </span>
                          </button>
                        </td>
                        <td>{e.department_name}</td>
                        <td className="numeric">{dateLabel(e.contract_start)}</td>
                        <td className="numeric">{dateLabel(e.contract_end)}</td>
                        <td>
                          <ContractBadge employee={e} />
                        </td>
                        <td className="text-right">
                          <button
                            className="icon-button"
                            aria-label={`编辑${e.name}的合同`}
                            onClick={() => editEmployee(e)}
                          >
                            <Pencil size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="table-footer">
              <span>共 {data.total} 份合同</span>
              <div>
                <span>
                  第 {data.page} / {Math.max(1, data.total_pages)} 页
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="上一页"
                  disabled={page <= 1 || isFetching}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft size={16} />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="下一页"
                  disabled={page >= data.total_pages || isFetching}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
      <div className="page-note">
        日期按工作空间时区计算。这里的提醒会随业务日期自动更新，无需手动维护。
      </div>
    </>
  )
}
