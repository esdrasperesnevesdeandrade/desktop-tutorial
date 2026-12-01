import * as React from "react"

const TOAST_LIMIT = 3
const TOAST_REMOVE_DELAY = 4000

let count = 0
function genId() {
  count = (count + 1) % Number.MAX_SAFE_INTEGER
  return count.toString()
}

const listeners = []
let memoryState = { toasts: [] }

function dispatch(action) {
  switch (action.type) {
    case "ADD":
      memoryState = { toasts: [action.toast, ...memoryState.toasts].slice(0, TOAST_LIMIT) }
      break
    case "DISMISS":
      memoryState = {
        toasts: memoryState.toasts.map((t) =>
          action.toastId === undefined || t.id === action.toastId ? { ...t, open: false } : t
        ),
      }
      break
    case "REMOVE":
      memoryState = {
        toasts: action.toastId === undefined ? [] : memoryState.toasts.filter((t) => t.id !== action.toastId),
      }
      break
  }
  listeners.forEach((l) => l(memoryState))
}

function toast(props) {
  const id = genId()
  const dismiss = () => dispatch({ type: "DISMISS", toastId: id })
  dispatch({
    type: "ADD",
    toast: { ...props, id, open: true, onOpenChange: (open) => { if (!open) dismiss() } },
  })
  setTimeout(() => dispatch({ type: "REMOVE", toastId: id }), TOAST_REMOVE_DELAY)
  return { id, dismiss }
}

function useToast() {
  const [state, setState] = React.useState(memoryState)
  React.useEffect(() => {
    listeners.push(setState)
    return () => {
      const i = listeners.indexOf(setState)
      if (i > -1) listeners.splice(i, 1)
    }
  }, [])
  return { ...state, toast, dismiss: (toastId) => dispatch({ type: "DISMISS", toastId }) }
}

export { useToast, toast }
