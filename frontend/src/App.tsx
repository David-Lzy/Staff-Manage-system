import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Activity as ActivityIcon,
  ArrowUpRight,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronRight,
  GitFork as Github,
  LayoutDashboard,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from 'lucide-react'
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'
import { api, type Employee, type Session, type Dashboard as DashboardData } from './lib/api'
import { WorkspaceContext } from './lib/context'
import { cn, dateLabel } from './lib/utils'
import { Button } from './components/ui/button'
import { EmployeeEditor } from './components/EmployeeEditor'
import { Assistant } from './components/Assistant'
import { Failure, Loading } from './components/common'
import Dashboard from './pages/Dashboard'
import Employees from './pages/Employees'
import Departments from './pages/Departments'
import Contracts from './pages/Contracts'
import Activity from './pages/Activity'
import About from './pages/About'

const navigation = [
  { path: '/', label: '总览', icon: LayoutDashboard },
  { path: '/employees', label: '员工档案', icon: UsersRound },
  { path: '/departments', label: '部门空间', icon: Building2 },
  { path: '/contracts', label: '合同看板', icon: CalendarDays },
  { path: '/activity', label: '协作动态', icon: ActivityIcon },
]
function Workspace({ session }: { session: Session }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [editor, setEditor] = useState<Employee | 'new' | null>(null)
  const [globalSearch, setGlobalSearch] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const [, setParams] = useSearchParams()
  const createEmployee = useCallback(() => setEditor('new'), [])
  const editEmployee = useCallback((employee: Employee) => setEditor(employee), [])
  const openAssistant = useCallback(() => setAssistantOpen(true), [])
  const context = useMemo(
    () => ({ session, createEmployee, editEmployee, openAssistant }),
    [session, createEmployee, editEmployee, openAssistant],
  )
  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<DashboardData>('/dashboard'),
  })
  const current =
    navigation.find((n) => n.path === location.pathname)?.label ??
    (location.pathname === '/about' ? '项目故事' : '工作空间')
  useEffect(() => {
    setMobileOpen(false)
    document.title = `${current} · Staff Studio`
    window.scrollTo({ top: 0 })
  }, [location.pathname, current])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        document.getElementById('global-search')?.focus()
      }
      if (event.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  function search(event: FormEvent) {
    event.preventDefault()
    navigate(`/employees?q=${encodeURIComponent(globalSearch.trim())}`)
    setGlobalSearch('')
  }
  function closeEditor() {
    setEditor(null)
    if (new URLSearchParams(location.search).has('selected'))
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          next.delete('selected')
          return next
        },
        { replace: true },
      )
  }
  return (
    <WorkspaceContext.Provider value={context}>
      <a className="skip-link" href="#main-content">
        跳转到主要内容
      </a>
      {mobileOpen && (
        <button
          className="mobile-backdrop"
          aria-label="关闭导航"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside className={cn('sidebar', mobileOpen && 'mobile-open')}>
        <Link to="/" className="brand" aria-label="Staff Studio 首页">
          <span className="brand-symbol">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>
            Staff<span className="brand-light">Studio</span>
            <small>让协作，更有温度</small>
          </span>
        </Link>
        <div className="workspace-chip">
          <span className="workspace-letter">S</span>
          <span>
            <strong>共享数字办公室</strong>
            <small>PUBLIC WORKSPACE</small>
          </span>
          <span className="live-dot" />
        </div>
        <div className="nav-label">
          工作空间<span>WORKSPACE</span>
        </div>
        <nav aria-label="主要导航">
          {navigation.map(({ path, label, icon: Icon }) => (
            <NavLink
              to={path}
              end={path === '/'}
              key={path}
              className={({ isActive }) => cn('nav-item', isActive && 'active')}
            >
              <Icon size={18} />
              <span>{label}</span>
              {path === '/employees' && dashboard.data && (
                <b className="nav-counter">{dashboard.data.stats.total}</b>
              )}
              {path === '/contracts' && !!dashboard.data?.contracts.soon && (
                <b className="nav-counter amber-counter">{dashboard.data.contracts.soon}</b>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="nav-label second">
          更多可能<span>EXPLORE</span>
        </div>
        <button className="nav-item ai-nav" onClick={openAssistant}>
          <Sparkles size={18} />
          <span>AI 助手</span>
          <b className="nav-ai">AI</b>
        </button>
        <NavLink to="/about" className={({ isActive }) => cn('nav-item', isActive && 'active')}>
          <BookOpen size={18} />
          <span>项目故事</span>
          <ArrowUpRight size={14} />
        </NavLink>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span>一间大家的办公室。</span>
            <p>
              你的每一次修改，
              <br />
              都能被下一位访客看见。
            </p>
            <button onClick={createEmployee}>
              留下你的第一笔
              <Plus size={15} />
            </button>
            <span className="note-flower" aria-hidden="true">
              ✳
            </span>
          </div>
          <div className="visitor-profile">
            <span className="visitor-icon">访</span>
            <span>
              <strong>{session.visitor}</strong>
              <small>
                <span className="live-dot" />
                正在参与共享演示
              </small>
            </span>
            <ShieldCheck size={17} />
          </div>
        </div>
      </aside>
      <div className="workspace-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              aria-label="打开导航"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={21} />
            </button>
            <span className="desktop-only">工作空间</span>
            <ChevronRight size={13} className="desktop-only" />
            <strong>{current}</strong>
          </div>
          <div className="topbar-actions">
            <form className="global-search" onSubmit={search}>
              <Search size={16} />
              <input
                id="global-search"
                aria-label="全局搜索员工"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="搜索伙伴…"
              />
              <kbd>⌘ K</kbd>
            </form>
            <button
              className="icon-button notification-button"
              title="查看合同提醒"
              aria-label="查看合同提醒"
              onClick={() => navigate('/contracts')}
            >
              <Bell size={19} />
              {!!dashboard.data?.contracts.soon && <i />}
            </button>
            <span className="topbar-divider" />
            <button className="topbar-ai" onClick={openAssistant}>
              <Sparkles size={16} />
              <span>问问 AI</span>
            </button>
          </div>
        </header>
        <div className="demo-notice">
          <span>
            <GlobeNotice />
            你正在体验一间共享办公室。所有修改公开可见，请使用虚构信息。
          </span>
          <Link to="/about">
            关于这个项目
            <ArrowUpRight size={13} />
          </Link>
        </div>
        <main id="main-content" className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/employees" element={<Employees />} />
            <Route path="/departments" element={<Departments />} />
            <Route path="/contracts" element={<Contracts />} />
            <Route path="/activity" element={<Activity />} />
            <Route path="/about" element={<About />} />
            <Route
              path="*"
              element={
                <div className="not-found">
                  <span>404</span>
                  <h1>这间办公室还没有这个房间</h1>
                  <p>回到总览，继续探索团队。</p>
                  <Button asChild>
                    <Link to="/">返回总览</Link>
                  </Button>
                </div>
              }
            />
            <Route path="/index.html" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <footer className="workspace-footer">
          <span>
            STAFF STUDIO<span className="footer-dot">·</span>从一份练习，到新的可能
          </span>
          <a
            href="https://github.com/David-Lzy/Staff-Manage-system"
            target="_blank"
            rel="noreferrer"
          >
            <Github size={14} />
            Made with C++ & curiosity
            <ArrowUpRight size={12} />
          </a>
        </footer>
      </div>
      <EmployeeEditor
        open={editor !== null}
        initial={editor === 'new' ? null : editor}
        onClose={closeEditor}
      />
      <Assistant open={assistantOpen} onClose={() => setAssistantOpen(false)} />
      <span className="sr-only">
        当前业务日期 {dateLabel(session.today)}，时区 {session.timezone}
      </span>
    </WorkspaceContext.Provider>
  )
}
function GlobeNotice() {
  return (
    <span className="notice-globe">
      <UsersRound size={13} />
    </span>
  )
}
export default function App() {
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['session'],
    queryFn: () => api<Session>('/session'),
    refetchInterval: false,
  })
  if (isPending)
    return (
      <div className="bootstrap">
        <Loading />
      </div>
    )
  if (!data)
    return (
      <div className="bootstrap">
        <div className="bootstrap-brand">
          Staff<span>Studio</span>
        </div>
        <Failure error={error} retry={() => void refetch()} />
        <p>首次启动可能需要一点时间，我们正在准备共享办公室。</p>
      </div>
    )
  return <Workspace session={data} />
}
