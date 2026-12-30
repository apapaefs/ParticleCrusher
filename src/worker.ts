/** Run one embedded script offline and release its memory on completion or cancellation. */
export async function runWorker<T>(script: string, input: unknown, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted()
  const url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }))
  let worker: Worker | undefined
  let cancel: () => void = () => {}
  try {
    return await new Promise<T>((resolve, reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, { once: true })
      worker = new Worker(url)
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data))
      worker.onerror = (error) => {
        error.preventDefault()
        reject(new Error('The background worker could not run in this browser.'))
      }
      worker.postMessage(input)
    })
  } finally {
    worker?.terminate()
    URL.revokeObjectURL(url)
    signal.removeEventListener('abort', cancel)
  }
}
