import { useRef } from 'react'

// Guards a list that is searched / filtered on the server against out-of-order answers: start() before the request,
// isLatest(token) after it. An older, slower response (the previous search text) is then dropped instead of
// overwriting the answer to the newest search.
export function useLatestRequest() {
  const sequence = useRef(0)
  return useRef({
    start: () => ++sequence.current,
    isLatest: (token) => token === sequence.current,
  }).current
}
