import type { components } from './api.generated'
export type Employee = components['schemas']['Employee']
export type EmployeeInput = components['schemas']['EmployeeInput']
export type EmployeeList = components['schemas']['EmployeeList']
export type Department = components['schemas']['Department']
export type DepartmentList = components['schemas']['DepartmentList']
export type Activity = components['schemas']['Activity']
export type ActivityList = components['schemas']['ActivityList']
export type Dashboard = components['schemas']['Dashboard']
export type Session = components['schemas']['Session']
export type Answer = components['schemas']['Answer']

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message)
  }
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      credentials: 'same-origin',
      ...init,
      headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'network_error', '暂时无法连接工作台，请检查网络后重试。')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok)
    throw new ApiError(
      response.status,
      data?.error?.code ?? 'request_failed',
      data?.error?.message ?? '请求失败，请稍后重试。',
      data?.error?.fields ?? {},
    )
  return data as T
}
export const send = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
})
