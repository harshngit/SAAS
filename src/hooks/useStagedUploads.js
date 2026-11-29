import { useEffect, useState } from 'react'
import { deleteFile, toStoredFilePath } from '../api/files'

// A save counts as refused (nothing was written) only on a 4xx answer. A timeout (no status, or 408) and a 5xx leave it
// unknown: the files may already be on the record.
export const isRefusedSave = (status) => status >= 400 && status < 500 && status !== 408

// The files ONE form uploaded and no save has taken yet ("/files/{id}" -> file_id). Only these are ever deleted; a file
// that came with a saved record is never in here.
function createStagedUploads() {
  const staged = new Map()
  let formOpen = true

  // DELETE /files/{id} for values this form uploaded. Best effort: a 403 / 404 is not the person's problem, so nothing
  // is shown (deleteFile never throws).
  const discard = (...values) => {
    values.forEach((value) => {
      const path = toStoredFilePath(value)
      const match = path && [...staged].find(([key, fileId]) => key === path || fileId === value)
      if (!match) return
      staged.delete(match[0])
      deleteFile(match[1])
    })
  }

  return {
    discard,
    isOpen: () => formOpen,
    discardAll: () => discard(...staged.keys()),
    // Call with every successful upload. One that finishes after the form was closed has nowhere to go.
    remember(file) {
      const path = toStoredFilePath(file?.path || file?.url)
      if (!path || !file?.file_id) return
      if (!formOpen) deleteFile(file.file_id)
      else staged.set(path, file.file_id)
    },
    // Files named in a save may end up on the record, so from here on nothing here may delete them.
    take(payload) {
      const text = JSON.stringify(payload)
      const sent = [...staged].filter(([, fileId]) => text.includes(fileId))
      sent.forEach(([path]) => staged.delete(path))
      return sent
    },
    // Only a definite refusal hands them back; if the form is already closed they are deleted straight away.
    settle(sent, outcome) {
      if (!outcome?.rejected) return
      sent.forEach(([path, fileId]) => {
        if (formOpen) staged.set(path, fileId)
        else deleteFile(fileId)
      })
    },
    open() {
      formOpen = true
    },
    // Leaving the form without saving (Back, Cancel, another menu item) removes whatever it still holds.
    close() {
      formOpen = false
      discard(...staged.keys())
    },
  }
}

export function useStagedUploads() {
  const [uploads] = useState(createStagedUploads)

  useEffect(() => {
    uploads.open()
    return () => uploads.close()
  }, [uploads])

  return uploads
}
