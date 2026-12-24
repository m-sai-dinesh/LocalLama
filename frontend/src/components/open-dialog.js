/**
 * Opens a dialog out of the element that was pressed, and lets it return there
 * when it closes. CSS moves it, so it can turn round at any moment.
 */
export const openDialog = (dialog, from) => {
  const box = from?.getBoundingClientRect()
  const known = Boolean(box?.width)
  const x = known ? box.left + box.width / 2 - window.innerWidth / 2 : 0
  const y = known ? box.top + box.height / 2 - window.innerHeight / 2 : 0
  dialog.style.setProperty('--from-x', `${x}px`)
  dialog.style.setProperty('--from-y', `${y}px`)
  dialog.style.setProperty('--from-scale', known ? Math.min(0.7, Math.max(0.12, box.width / 540)) : 0.94)
  dialog.showModal()
}
