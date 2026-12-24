import { useEffect, useRef, useState } from 'react'
import Dialog from './Dialog.jsx'
import { openDialog } from './open-dialog.js'

/** Asks before a chat is deleted. Each new `request`, { chat, from }, opens it. */
export default function DeleteChat({ request, onDelete }) {
  const [working, setWorking] = useState(false)
  const [problem, setProblem] = useState(null)
  const dialogRef = useRef(null)
  const keepRef = useRef(null)

  useEffect(() => {
    if (!request) return
    openDialog(dialogRef.current, request.from)
    keepRef.current.focus()
  }, [request])

  const remove = async () => {
    setWorking(true)
    setProblem(null)
    try {
      await onDelete(request.chat.id)
      dialogRef.current.close()
    } catch (error) {
      setProblem(`The chat was not deleted. ${error.message}`)
    }
    setWorking(false)
  }

  return (
    <Dialog ref={dialogRef} title="Delete chat?" onClose={() => setProblem(null)}>
      <p className="delete-question">
        <strong>{request?.chat.title}</strong> and all its messages will be deleted. This can’t be undone.
      </p>
      {problem && (
        <p className="note problem" role="alert">
          {problem}
        </p>
      )}
      <div className="delete-actions">
        <button type="button" ref={keepRef} className="button" disabled={working} onClick={() => dialogRef.current.close()}>
          Keep
        </button>
        <button type="button" className="button danger" disabled={working} onClick={remove}>
          {working ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </Dialog>
  )
}
