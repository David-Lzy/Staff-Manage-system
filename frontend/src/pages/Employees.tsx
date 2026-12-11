import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api, send, type DepartmentList, type Employee, type EmployeeList } from '../lib/api'
import { useWorkspace } from '../lib/context'
import { Avatar, Empty, Failure, Loading, PageTitle, Status } from '../components/common'
import { Button } from '../components/ui/button'
import { Modal } from '../components/ui/dialog'
import { cn, dateLabel } from '../lib/utils'

export default function Employees() {
  const [params, setParams] = useSearchParams()
  const { createEmployee, editEmployee } = useWorkspace()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [target, setTarget] = useState<Employee | null>(null)
  const deleted = params.get('deleted') === 'true'
  const selected = params.get('selected')
  const [debounced, setDebounced] = useState(search)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300)
    return () => clearTimeout(timer)
  }, [search])
  useEffect(() => {
    setSearch(params.get('q') ?? '')
  }, [params.get('q')])
  useEffect(() => {
    if (debounced !== (params.get('q') ?? '')) {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          debounced ? next.set('q', debounced) : next.delete('q')
          next.delete('page')
          return next
        },
        { replace: true },
      )
    }
    // Only a debounced edit should write back to the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])
  const query = new URLSearchParams(params)
  query.delete('selected')
  query.set('page_size', '12')
  const { data, error, refetch, isPending, isFetching } = useQuery({
    queryKey: ['employees', query.toString()],
    queryFn: ({ signal }) => api<EmployeeList>(`/employees?${query}`, { signal }),
    placeholderData: keepPreviousData,
  })
  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api<DepartmentList>('/departments'),
  })
  const selectedQuery = useQuery({
    queryKey: ['employee', selected],
    queryFn: () => api<Employee>(`/employees/${selected}`),
    enabled: !!selected,
    refetchInterval: false,
  })
  useEffect(() => {
    if (selectedQuery.data && selected) editEmployee(selectedQuery.data)
  }, [selectedQuery.data, selected, editEmployee])
  const mutation = useMutation({
    mutationFn: (employee: Employee) =>
      api<Employee>(
        `/employees/${employee.id}${deleted ? '/restore' : ''}`,
        send(deleted ? 'POST' : 'DELETE', { version: employee.version }),
      ),
    onSuccess: async () => {
      toast.success(deleted ? '记录已恢复，所有访客都能看到它了' : '记录已移入回收站，随时可以恢复')
      setTarget(null)
      await queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
    },
    onError: (error) => {
      toast.error(error.message)
      void refetch()
    },
  })
  function update(values: Record<string, string>) {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      for (const [key, value] of Object.entries(values))
        value ? next.set(key, value) : next.delete(key)
      if (!('page' in values)) next.delete('page')
      return next
    })
  }
  const activeFilters = !!(
    params.get('department') ||
    params.get('q') ||
    params.get('contract') ||
    params.get('contract_from') ||
    params.get('contract_to')
  )
  return (
    <>
      <PageTitle
        eyebrow="PEOPLE MAKE THE DIFFERENCE"
        title="每一位伙伴，都很重要"
        description="在这里认识团队，也一起写下新的故事。"
        action={
          <Button onClick={createEmployee}>
            <Plus size={17} />
            添加员工
          </Button>
        }
      />
      <section className="panel employee-panel">
        <div className="employee-tabs">
          <div>
            {[
              { label: '全部员工', status: '', deleted: '' },
              { label: '在职', status: 'active', deleted: '' },
              { label: '休假中', status: 'on_leave', deleted: '' },
              { label: '已离职', status: 'departed', deleted: '' },
              { label: '回收站', status: '', deleted: 'true' },
            ].map((tab) => (
              <button
                key={tab.label}
                className={cn(
                  'filter-tab',
                  (params.get('status') ?? '') === tab.status &&
                    deleted === !!tab.deleted &&
                    'active',
                )}
                onClick={() => update({ status: tab.status, deleted: tab.deleted })}
              >
                {tab.label}
                {tab.label === '回收站' && <Trash2 size={13} />}
              </button>
            ))}
          </div>
          <span className="table-live">
            <span className="live-dot" />
            共享数据
          </span>
        </div>
        <div className="employee-toolbar">
          <label className="search-input">
            <Search size={17} />
            <input
              aria-label="搜索员工"
              placeholder="搜索姓名、编号或岗位…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button onClick={() => setSearch('')} aria-label="清空搜索">
                <X size={14} />
              </button>
            )}
          </label>
          <div className="toolbar-filters">
            <Filter size={15} />
            <select
              aria-label="按部门筛选"
              value={params.get('department') ?? ''}
              onChange={(e) => update({ department: e.target.value })}
            >
              <option value="">全部部门</option>
              {departments?.items.map((d) => (
                <option value={d.id} key={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            {activeFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('')
                  setParams(deleted ? { deleted: 'true' } : {})
                }}
              >
                清除筛选
                <X size={13} />
              </Button>
            )}
          </div>
        </div>
        {params.get('contract') && (
          <div className="active-filter-hint">
            当前还包含合同筛选：
            {
              {
                soon: '未来 30 天到期',
                expired: '已到期',
                long_term: '无固定期限',
                valid: '履约中',
              }[params.get('contract') as 'soon']
            }
          </div>
        )}
        {(params.get('contract_from') || params.get('contract_to')) && (
          <div className="active-filter-hint">
            合同到期日期：{params.get('contract_from') || '不限'} —{' '}
            {params.get('contract_to') || '不限'}
          </div>
        )}
        {selectedQuery.error && (
          <div className="notice error" role="alert">
            {selectedQuery.error.message}
            <button onClick={() => update({ selected: '' })}>关闭</button>
          </div>
        )}
        {isPending ? (
          <Loading compact />
        ) : !data ? (
          <Failure error={error} retry={() => void refetch()} />
        ) : (
          <>
            {error && (
              <div className="notice warning">
                刷新失败，正在显示上次加载的列表。
                <button onClick={() => void refetch()}>重试</button>
              </div>
            )}
            {!data.items.length ? (
              <Empty
                title={deleted ? '回收站里还没有记录' : '没有找到符合条件的伙伴'}
                description={
                  deleted
                    ? '被删除的员工会留在这里，任何访客都可以将他们恢复。'
                    : '试试其他姓名或部门，也可以为共享空间添加一位新伙伴。'
                }
                action={
                  !deleted && (
                    <Button variant="outline" onClick={createEmployee}>
                      <Plus size={15} />
                      添加员工
                    </Button>
                  )
                }
              />
            ) : (
              <div className={cn('table-scroll', isFetching && 'refreshing')}>
                <table className="employee-table">
                  <thead>
                    <tr>
                      <th>员工</th>
                      <th>所属部门</th>
                      <th>岗位</th>
                      <th>入职日期</th>
                      <th>状态</th>
                      <th className="text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((employee) => (
                      <tr key={employee.id}>
                        <td>
                          <button className="person-cell" onClick={() => editEmployee(employee)}>
                            <Avatar employee={employee} />
                            <span>
                              <strong>{employee.name}</strong>
                              <small>{employee.employee_number}</small>
                            </span>
                          </button>
                        </td>
                        <td>
                          <span className="department-tag">
                            <i style={{ background: employee.department_color }} />
                            {employee.department_name}
                          </span>
                        </td>
                        <td>{employee.job_title}</td>
                        <td className="numeric">{dateLabel(employee.hire_date)}</td>
                        <td>
                          <Status status={employee.status} />
                        </td>
                        <td>
                          <div className="row-actions">
                            {!deleted && (
                              <button
                                className="icon-button"
                                aria-label={`编辑${employee.name}`}
                                title="编辑档案"
                                onClick={() => editEmployee(employee)}
                              >
                                <Pencil size={15} />
                              </button>
                            )}
                            <button
                              className={cn('icon-button', !deleted && 'danger-hover')}
                              aria-label={`${deleted ? '恢复' : '删除'}${employee.name}`}
                              title={deleted ? '恢复员工' : '移入回收站'}
                              onClick={() => {
                                mutation.reset()
                                setTarget(employee)
                              }}
                            >
                              {deleted ? <RotateCcw size={15} /> : <Trash2 size={15} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="table-footer">
              <span>
                <UsersRound size={14} />共 <strong>{data.total}</strong> 条记录
                {isFetching && <Loader2 size={13} className="spin" />}
              </span>
              <div>
                <span>
                  第 {data.page} / {Math.max(1, data.total_pages)} 页
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="上一页"
                  disabled={data.page <= 1 || isFetching}
                  onClick={() => update({ page: String(data.page - 1) })}
                >
                  <ChevronLeft size={16} />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="下一页"
                  disabled={data.page >= data.total_pages || isFetching}
                  onClick={() => update({ page: String(data.page + 1) })}
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
      <div className="page-note">
        <span className="live-dot" />
        大家共用同一份数据。记录每 10 秒自动同步，删除后可以从回收站恢复。
      </div>
      <Modal
        open={!!target}
        onOpenChange={(value) => {
          if (!value && !mutation.isPending) setTarget(null)
        }}
        title={deleted ? '让这位伙伴回到列表' : '将员工移入回收站？'}
        description={
          deleted
            ? `恢复后，所有访客都能重新看到${target?.name ?? ''}的档案。`
            : `${target?.name ?? ''}会从当前列表中移除。档案会保留在共享回收站，随时可以恢复。`
        }
        className="confirm-modal"
      >
        {mutation.error && (
          <div className="notice error" role="alert">
            {mutation.error.message}
          </div>
        )}
        <div className="modal-footer">
          <Button variant="outline" onClick={() => setTarget(null)} disabled={mutation.isPending}>
            取消
          </Button>
          <Button
            variant={deleted ? 'default' : 'danger'}
            disabled={mutation.isPending}
            onClick={() => target && mutation.mutate(target)}
          >
            {mutation.isPending && <Loader2 size={15} className="spin" />}
            {deleted ? '确认恢复' : '移入回收站'}
          </Button>
        </div>
      </Modal>
    </>
  )
}
