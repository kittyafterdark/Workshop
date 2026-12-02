/** Scoped pointer/keyboard separators. Cleanup also ends an in-flight drag. */
export function agentResizer(handle: HTMLElement, options: {
  read: () => number; write: (value: number) => void; enabled: () => boolean
}): () => void {
  let finish = () => {}
  const down = (event: PointerEvent) => {
    if (event.button !== 0 || !options.enabled()) return
    event.preventDefault(); finish()
    const start = event.clientX, size = options.read()
    handle.setPointerCapture(event.pointerId); handle.classList.add('is-dragging')
    const move = (e: PointerEvent) => { if (e.pointerId === event.pointerId) options.write(size + e.clientX - start) }
    const up = (e: PointerEvent) => { if (e.pointerId === event.pointerId) finish() }
    finish = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      handle.classList.remove('is-dragging')
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  const key = (event: KeyboardEvent) => {
    if (!options.enabled() || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault(); options.write(options.read() + (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 50 : 10))
  }
  handle.addEventListener('pointerdown', down); handle.addEventListener('keydown', key)
  return () => { finish(); handle.removeEventListener('pointerdown', down); handle.removeEventListener('keydown', key) }
}
