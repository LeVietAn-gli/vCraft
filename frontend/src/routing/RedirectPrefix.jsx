import { Navigate, useLocation } from 'react-router-dom'
import { replacePathPrefix } from './legacyArtisan.js'

export function RedirectPrefix({ from, to }) {
  const { pathname, search, hash, state } = useLocation()
  return (
    <Navigate replace state={state} to={replacePathPrefix(pathname, from, to) + search + hash} />
  )
}
