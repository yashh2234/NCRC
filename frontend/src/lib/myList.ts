/** The user's own day planner list (private) */
import { request } from './api'

export interface MyListItem {
  id: number
  /** YYYY-MM-DD */
  day: string
  text: string
  /** "HH:mm" or null */
  time: string | null
  starred: boolean
  note: string
  done: boolean
  /** First planned for this day, when it was moved on unticked */
  fromDay: string | null
}

export type MyListChange = Partial<Pick<MyListItem, 'text' | 'done' | 'day' | 'time' | 'starred' | 'note'>>

export const myListApi = {
  list: (day: string) => request<{ data: MyListItem[]; today: string }>(`/my-list?day=${day}`),
  month: (month: string) => request<{ data: Record<string, { total: number; done: number }> }>(`/my-list/month?month=${month}`).then((r) => r.data),
  add: (day: string, item: { text: string; time?: string | null; starred?: boolean; note?: string }) =>
    request<{ data: MyListItem }>('/my-list', { method: 'POST', body: JSON.stringify({ day, ...item }) }).then((r) => r.data),
  update: (id: number, changes: MyListChange) =>
    request<{ data: MyListItem }>(`/my-list/${id}`, { method: 'PUT', body: JSON.stringify(changes) }).then((r) => r.data),
  reorder: (day: string, ids: number[]) => request<{ message: string }>('/my-list/reorder', { method: 'POST', body: JSON.stringify({ day, ids }) }),
  remove: (id: number) => request<{ message: string }>(`/my-list/${id}`, { method: 'DELETE' }),
}

/** The order the server keeps: not done first; starred; with a time by time; then the user's order */
export function sortItems(list: MyListItem[]): MyListItem[] {
  const rank = (i: MyListItem) => [i.done ? 1 : 0, i.starred ? 0 : 1, i.time ? 0 : 1] as const
  return list.map((item, index) => ({ item, index })).sort((a, b) => {
    const [x, y] = [rank(a.item), rank(b.item)]
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || (a.item.time ?? '').localeCompare(b.item.time ?? '') || a.index - b.index
  }).map((e) => e.item)
}
