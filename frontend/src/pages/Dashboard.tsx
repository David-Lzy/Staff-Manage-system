import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarClock,
  Plus,
  Sparkles,
  UserPlus,
  UsersRound,
  Radio,
  ArrowDownRight,
} from 'lucide-react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Link } from 'react-router-dom'
import { api, type Dashboard as DashboardData } from '../lib/api'
import { useWorkspace } from '../lib/context'
import { Button } from '../components/ui/button'
import {
  ActivityFeed,
  AiMark,
  Avatar,
  ContractBadge,
  Empty,
  Failure,
  Loading,
  PanelHeading,
  PageTitle,
} from '../components/common'
import { dateLabel } from '../lib/utils'

export default function Dashboard() {
  const { createEmployee, editEmployee, openAssistant } = useWorkspace()
  const { data, error, refetch, isPending } = useQuery({
    queryKey: ['dashboard'],
    queryFn: ({ signal }) => api<DashboardData>('/dashboard', { signal }),
  })
  if (isPending) return <Loading />
  if (!data) return <Failure error={error} retry={() => void refetch()} />
  const distribution = data.departments.map((d) => ({ ...d, headcount: d.active + d.on_leave }))
  const metrics = [
    {
      title: '在职伙伴',
      value: data.stats.headcount,
      unit: '位',
      icon: UsersRound,
      color: 'teal',
      detail: `其中 ${data.stats.on_leave} 位正在休假`,
      link: '/employees',
    },
    {
      title: '协作部门',
      value: data.departments.length,
      unit: '个',
      icon: Building2,
      color: 'blue',
      detail: '每一种专长，都不可或缺',
      link: '/departments',
    },
    {
      title: '合同即将到期',
      value: data.contracts.soon,
      unit: '份',
      icon: CalendarClock,
      color: 'amber',
      detail: '未来 30 天内 · 含今日到期',
      link: '/contracts',
    },
    {
      title: '近期新伙伴',
      value: data.stats.new_hires,
      unit: '位',
      icon: UserPlus,
      color: 'purple',
      detail: '最近 30 天内入职',
      link: '/employees',
    },
  ]
  return (
    <>
      <PageTitle
        eyebrow="YOUR TEAM, AT A GLANCE"
        title="团队的每一面，都在这里"
        description="从一份档案，到一整个团队。让协作更从容一点。"
        action={
          <Button onClick={createEmployee}>
            <Plus size={17} />
            添加员工
          </Button>
        }
      />
      <div className="welcome-banner">
        <div className="welcome-banner-copy">
          <span className="banner-label">
            <span className="live-dot" />
            共享工作空间
          </span>
          <h2>今天，也一起把事情做好。</h2>
          <p>这里的每一次修改，都会成为大家的下一次发现。</p>
          <div className="banner-meta">
            <span className="visitor-avatars">
              <i>你</i>
              <i>我</i>
              <i>他</i>
            </span>
            <span>{data.visitors} 位访客最近在线</span>
            <span className="meta-divider" />
            <span>{dateLabel(data.clock.today)}</span>
          </div>
        </div>
        <div className="banner-art" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="floating-card card-back">
            <Building2 />
            <span>Better, together.</span>
          </div>
          <div className="floating-card card-front">
            <div className="mini-icon">
              <UsersRound size={26} />
            </div>
            <div>
              <strong>Every person matters.</strong>
              <small>连接每一份独特的力量</small>
            </div>
            <ArrowUpRight size={17} />
          </div>
          <span className="art-spark spark-one">✦</span>
          <span className="art-spark spark-two">✳</span>
        </div>
      </div>
      {error && (
        <div className="notice warning">自动刷新暂时失败，正在显示上次成功加载的数据。</div>
      )}
      <div className="metrics-grid">
        {metrics.map(({ title, value, unit, icon: Icon, color, detail, link }) => (
          <Link to={link} className={`metric-card ${color}`} key={title}>
            <div className="metric-top">
              <span>{title}</span>
              <span className="metric-icon">
                <Icon size={19} />
              </span>
            </div>
            <div className="metric-value">
              {value}
              <span>{unit}</span>
            </div>
            <div className="metric-bottom">
              <span>{detail}</span>
              <ArrowUpRight size={14} />
            </div>
          </Link>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel department-panel">
          <PanelHeading
            title="不同专长，同一个团队"
            subtitle="在职伙伴的部门分布"
            to="/departments"
          />
          <div className="distribution-layout">
            <div className="donut-chart" aria-label={`共 ${data.stats.headcount} 位在职员工`}>
              <ResponsiveContainer width="100%" height={236}>
                <PieChart>
                  <Pie
                    data={distribution}
                    dataKey="headcount"
                    nameKey="name"
                    innerRadius="60%"
                    outerRadius="82%"
                    paddingAngle={3}
                    cornerRadius={5}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {distribution.map((d) => (
                      <Cell key={d.id} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => [`${value} 位`, '在职人数']}
                    contentStyle={{ borderRadius: 12, border: '1px solid #e7ecef', fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center">
                <strong>{data.stats.headcount}</strong>
                <span>位伙伴，各有所长</span>
              </div>
            </div>
            <div className="chart-legend">
              {distribution.map((d) => (
                <Link key={d.id} to={`/employees?department=${d.id}`}>
                  <i style={{ background: d.color }} />
                  <span>{d.name}</span>
                  <b>{d.headcount}</b>
                  <small>位</small>
                </Link>
              ))}
            </div>
          </div>
          <div className="panel-footnote">
            <span className="live-dot" />
            包含在职及休假员工，每 10 秒同步
          </div>
        </section>
        <section className="ai-promo">
          <div className="ai-promo-top">
            <AiMark />
            <span className="beta-badge">POWERED BY AI</span>
          </div>
          <h2>
            好问题，
            <br />
            值得一个有依据的回答。
          </h2>
          <p>
            「下个月谁的合同到期？」
            <br />
            把问题交给 AI，把时间留给更重要的事。
          </p>
          <button className="ai-example" onClick={openAssistant}>
            <Sparkles size={15} />
            <span>了解团队，从一个问题开始</span>
            <ArrowUpRight size={16} />
          </button>
          <Button variant="outline" className="ai-promo-button" onClick={openAssistant}>
            与 Staff AI 对话
            <ArrowRight size={16} />
          </Button>
          <span className="ai-promo-decoration" aria-hidden="true">
            ✳
          </span>
        </section>
      </div>
      <div className="dashboard-grid lower">
        <section className="panel">
          <PanelHeading
            title="提前一步，从容安排"
            subtitle="未来 30 天内到期的合同"
            to="/contracts"
            linkLabel="合同看板"
          />
          {data.expiring.length ? (
            <div className="upcoming-list">
              {data.expiring.map((e) => (
                <button key={e.id} onClick={() => editEmployee(e)} className="upcoming-person">
                  <Avatar employee={e} />
                  <div>
                    <strong>{e.name}</strong>
                    <small>
                      {e.department_name} · {e.job_title}
                    </small>
                  </div>
                  <ContractBadge employee={e} />
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          ) : (
            <Empty
              title="近期没有待到期合同"
              description="所有安排井井有条，给团队一个安心的今天。"
            />
          )}
        </section>
        <section className="panel">
          <PanelHeading
            title="协作正在发生"
            subtitle="每一次小小的改变，都有迹可循"
            to="/activity"
          />
          <ActivityFeed items={data.activity.slice(0, 5)} />
          <div className="activity-footer">
            <Radio size={13} />
            来自所有访客的真实操作
          </div>
        </section>
      </div>
      <div className="origin-strip">
        <span>从 2015 的第一行 C++，到今天的共同创作。</span>
        <Link to="/about">
          读读这个项目的故事
          <ArrowDownRight size={15} />
        </Link>
      </div>
    </>
  )
}
