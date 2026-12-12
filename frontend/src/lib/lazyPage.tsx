import { lazy, type ComponentType } from 'react'
import { LoadingScreen } from '../components/LoadingScreen'

const RELOADED = 'lazy_page_reloaded'

/**
 * A page that is downloaded when it is first opened. After a deploy an open tab may ask for a file that is no longer
 * on the server: then the page reloads once to get the new version, instead of showing an error.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() => load().then((page) => {
    sessionStorage.removeItem(RELOADED)
    return page
  }).catch((error: unknown) => {
    if (!sessionStorage.getItem(RELOADED)) {
      sessionStorage.setItem(RELOADED, '1')
      window.location.reload()
      return new Promise<{ default: T }>(() => undefined)
    }
    throw error
  }))
}

export function PageLoading() {
  return <LoadingScreen inline />
}
