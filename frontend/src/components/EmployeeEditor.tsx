import { useEffect, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ArrowRight, Loader2, Save, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import {
  api,
  ApiError,
  send,
  type DepartmentList,
  type Employee,
  type EmployeeInput,
} from '../lib/api'
import { useWorkspace } from '../lib/context'
import { Modal } from './ui/dialog'
import { Button } from './ui/button'

export function EmployeeEditor({
  open,
  initial,
  onClose,
}: {
  open: boolean
  initial: Employee | null
  onClose: () => void
}) {
  const { session } = useWorkspace()
  const queryClient = useQueryClient()
  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api<DepartmentList>('/departments'),
  })
  const fresh = (): EmployeeInput => ({
    employee_number: '',
    name: '',
    department_id: 'engineering',
    job_title: '',
    hire_date: session.today,
    status: 'active',
    contract_start: session.today,
    contract_end: null,
    notes: '',
  })
  const [form, setForm] = useState<EmployeeInput>(initial ?? fresh())
  const [version, setVersion] = useState(initial?.version ?? 0)
  const [error, setError] = useState<ApiError | null>(null)
  const [latest, setLatest] = useState<Employee | null>(null)
  const [pending, setPending] = useState(false)
  const [reconfirmed, setReconfirmed] = useState(false)
  useEffect(() => {
    if (open) {
      setForm(initial ?? fresh())
      setVersion(initial?.version ?? 0)
      setError(null)
      setLatest(null)
      setReconfirmed(false)
    }
    // Polling updates must not overwrite a draft while its editor is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id])
  const change = <K extends keyof EmployeeInput>(key: K, value: EmployeeInput[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }))
  async function submit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      await api<Employee>(
        initial ? `/employees/${initial.id}` : '/employees',
        send(initial ? 'PATCH' : 'POST', { ...form, ...(initial ? { version } : {}) }),
      )
      await queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'session' })
      toast.success(initial ? `${form.name}的档案已更新` : `${form.name}已加入共享工作台`)
      onClose()
    } catch (caught) {
      const e = caught as ApiError
      setError(e)
      if (e.code === 'version_conflict' && initial) {
        try {
          setLatest(await api<Employee>(`/employees/${initial.id}`))
        } catch {
          /* original conflict remains visible */
        }
      }
    } finally {
      setPending(false)
    }
  }
  const fieldError = (key: string) =>
    error?.fields[key] && (
      <small className="field-error" role="alert">
        {error.fields[key]}
      </small>
    )
  return (
    <Modal
      open={open}
      onOpenChange={(value) => {
        if (!value && !pending) onClose()
      }}
      title={initial ? '员工档案' : '添加一位新伙伴'}
      description="这是共享演示空间，请填写虚构信息。保存后，所有访客都能看到你的修改。"
      className="employee-modal"
    >
      <form onSubmit={submit}>
        <div className="editor-body">
          <div className="editor-section-title">
            <UsersRound size={16} />
            基本信息
            <span>{initial ? `${initial.employee_number} · v${version}` : 'PERSONAL PROFILE'}</span>
          </div>
          {initial?.deleted_at && (
            <div className="notice warning">
              这条记录位于回收站。请先从员工列表的回收站中恢复，再进行编辑。
            </div>
          )}
          <div className="form-grid">
            <label>
              员工姓名<span className="required">*</span>
              <input
                autoComplete="off"
                required
                maxLength={60}
                value={form.name}
                onChange={(e) => change('name', e.target.value)}
                placeholder="例如：林知夏"
                aria-invalid={!!error?.fields.name}
              />
              {fieldError('name')}
            </label>
            <label>
              员工编号<span className="required">*</span>
              <input
                required
                maxLength={24}
                value={form.employee_number}
                onChange={(e) => change('employee_number', e.target.value)}
                placeholder="例如：ST-2026"
                aria-invalid={!!error?.fields.employee_number}
              />
              {fieldError('employee_number')}
            </label>
            <label>
              所属部门<span className="required">*</span>
              <select
                value={form.department_id}
                onChange={(e) => change('department_id', e.target.value)}
              >
                {departments?.items.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              {fieldError('department_id')}
            </label>
            <label>
              岗位名称<span className="required">*</span>
              <input
                required
                maxLength={80}
                value={form.job_title}
                onChange={(e) => change('job_title', e.target.value)}
                placeholder="例如：软件工程师"
              />
              {fieldError('job_title')}
            </label>
            <label>
              入职日期<span className="required">*</span>
              <input
                type="date"
                required
                min="1900-01-01"
                max="2200-12-31"
                value={form.hire_date}
                onChange={(e) => change('hire_date', e.target.value)}
              />
              {fieldError('hire_date')}
            </label>
            <label>
              在职状态
              <select
                value={form.status}
                onChange={(e) => change('status', e.target.value as Employee['status'])}
              >
                <option value="active">在职</option>
                <option value="on_leave">休假中</option>
                <option value="departed">已离职</option>
              </select>
              {fieldError('status')}
            </label>
          </div>
          <div className="editor-section-title">
            合同与备注<span>CONTRACT & NOTES</span>
          </div>
          <div className="form-grid">
            <label>
              合同开始日期<span className="required">*</span>
              <input
                type="date"
                required
                min="1900-01-01"
                max="2200-12-31"
                value={form.contract_start}
                onChange={(e) => change('contract_start', e.target.value)}
              />
              {fieldError('contract_start')}
            </label>
            <label>
              合同结束日期
              <input
                type="date"
                min="1900-01-01"
                max="2200-12-31"
                value={form.contract_end ?? ''}
                onChange={(e) => change('contract_end', e.target.value || null)}
              />
              <small>留空表示无固定期限</small>
              {fieldError('contract_end')}
            </label>
            <label className="span-2">
              备注
              <textarea
                rows={3}
                maxLength={1000}
                value={form.notes ?? ''}
                onChange={(e) => change('notes', e.target.value)}
                placeholder="写一点关于这位虚构伙伴的介绍吧…"
              />
              {fieldError('notes')}
              <small className="text-right">{form.notes?.length ?? 0} / 1000</small>
            </label>
          </div>
          {error && (
            <div className="notice error" role="alert">
              <AlertCircle size={17} />
              <div>{error.message}</div>
            </div>
          )}
          {latest && (
            <div className="conflict-box">
              <strong>最新版本 v{latest.version} · 你的输入仍在表单中</strong>
              <p>
                当前记录：{latest.name} / {latest.department_name} / {latest.job_title}
              </p>
              <details>
                <summary>对比其他访客保存的完整内容</summary>
                <pre>{JSON.stringify(latest, null, 2)}</pre>
              </details>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setVersion(latest.version)
                  setLatest(null)
                  setError(null)
                  setReconfirmed(true)
                }}
              >
                使用最新版本号，保留我的输入
                <ArrowRight size={14} />
              </Button>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <span>修改将同步到共享空间</span>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            取消
          </Button>
          <Button type="submit" disabled={pending || !!latest || !!initial?.deleted_at}>
            {pending ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
            {reconfirmed ? '确认保存我的修改' : initial ? '保存修改' : '添加员工'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
