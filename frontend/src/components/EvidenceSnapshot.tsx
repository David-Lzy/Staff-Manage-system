const labels: Record<string, string> = {
  name: '名称',
  employee_number: '员工编号',
  department_name: '所属部门',
  job_title: '岗位',
  status: '在职状态',
  hire_date: '入职日期',
  contract_start: '合同开始',
  contract_end: '合同结束',
  contract_state: '合同状态',
  days_remaining: '距合同到期（天）',
  version: '记录版本',
  total: '匹配总数',
  shown: '本次展示',
  active: '在职',
  on_leave: '休假',
  departed: '离职',
  expired: '已到期',
  soon: '30 天内到期',
  valid: '履约中',
  long_term: '无固定期限',
  expiring: '30 天内到期',
  description: '部门介绍',
  positions: '岗位构成',
  filters: '查询条件',
  q: '关键词',
  department: '部门',
  contract: '合同状态',
  contract_from: '到期日期从',
  contract_to: '到期日期至',
}
const values: Record<string, string> = {
  active: '在职',
  on_leave: '休假',
  departed: '离职',
  expired: '已到期',
  soon: '30 天内到期',
  valid: '履约中',
  long_term: '无固定期限',
  inactive: '已离职',
  engineering: '研发部',
  product: '产品部',
  design: '设计部',
  marketing: '市场部',
  operations: '运营部',
  people: '人力资源部',
}

function display(value: unknown, key: string): string {
  if (value === null) return key === 'contract_end' ? '无固定期限' : '—'
  if (typeof value === 'string') {
    return (
      (['status', 'contract_state', 'contract', 'department'].includes(key) && values[value]) ||
      value
    )
  }
  if (typeof value === 'number') return String(value)
  if (Array.isArray(value)) {
    return value.map((item) => `${item.title} ${item.total} 人`).join(' · ') || '暂无记录'
  }
  if (typeof value === 'object' && value) {
    const entries = Object.entries(value).filter(([field]) => labels[field])
    return (
      entries
        .map(([field, content]) => `${labels[field]}：${display(content, field)}`)
        .join('；') || '全部当前记录'
    )
  }
  return '—'
}

export function EvidenceSnapshot({ snapshot }: { snapshot: Record<string, unknown> }) {
  return (
    <dl className="evidence-snapshot">
      {Object.entries(snapshot)
        .filter(([key]) => labels[key])
        .map(([key, value]) => (
          <div key={key}>
            <dt>{labels[key]}</dt>
            <dd>{display(value, key)}</dd>
          </div>
        ))}
    </dl>
  )
}
