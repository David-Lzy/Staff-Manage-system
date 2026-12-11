import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Building2, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, type DepartmentList } from '../lib/api'
import { Failure, Loading, PageTitle } from '../components/common'

export default function Departments() {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api<DepartmentList>('/departments'),
  })
  return (
    <>
      <PageTitle
        eyebrow="MANY TALENTS. ONE TEAM."
        title="各有所长，一起生长"
        description="不同的角色，同一个方向。看看每个小团队的独特之处。"
      />
      {isPending ? (
        <Loading />
      ) : !data ? (
        <Failure error={error} retry={() => void refetch()} />
      ) : (
        <div className="departments-grid">
          {data.items.map((d) => (
            <article
              className="department-card"
              key={d.id}
              style={{ '--department-color': d.color } as React.CSSProperties}
            >
              <div className="department-card-top">
                <span className="department-icon">
                  <Building2 size={25} />
                </span>
                <span className="department-code">{d.id.toUpperCase()}</span>
              </div>
              <h2>{d.name}</h2>
              <p>{d.description}</p>
              <div className="department-count">
                <strong>{d.active + d.on_leave}</strong>
                <span>位在职伙伴</span>
                <UsersRound size={19} />
              </div>
              <div className="department-progress">
                <i style={{ width: `${d.total ? (d.active / d.total) * 100 : 0}%` }} />
                <i
                  className="leave"
                  style={{ width: `${d.total ? (d.on_leave / d.total) * 100 : 0}%` }}
                />
              </div>
              <div className="department-status">
                <span>
                  在职 <b>{d.active}</b>
                </span>
                <span>
                  休假 <b>{d.on_leave}</b>
                </span>
                <span>
                  离职 <b>{d.departed}</b>
                </span>
              </div>
              <div className="department-positions">
                {d.positions.map((p) => (
                  <span key={p.title}>
                    {p.title}
                    <b>{p.total}</b>
                  </span>
                ))}
              </div>
              <div className="department-contracts">
                未来 30 天到期的合同 <strong>{d.expiring} 份</strong>
              </div>
              <Link to={`/employees?department=${d.id}`}>
                认识部门伙伴
                <ArrowUpRight size={17} />
              </Link>
            </article>
          ))}
        </div>
      )}
      <div className="department-quote">
        <span>“</span>
        <p>好的团队，让每个人的不同，都成为共同的优势。</p>
        <small>BETTER TOGETHER</small>
      </div>
    </>
  )
}
