import { createContext, useContext } from 'react'
import type { Employee, Session } from './api'
export const WorkspaceContext = createContext<{
  session: Session
  createEmployee: () => void
  editEmployee: (employee: Employee) => void
  openAssistant: () => void
} | null>(null)
export function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) throw new Error('Workspace context is unavailable')
  return context
}
