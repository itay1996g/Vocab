import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, type Lesson } from '../db'
import { lessonEntries, parseLesson, saveLesson, type EntryStatus } from '../lesson'
import { plural } from '../practice'
import { Modal } from './Modal'

const STATUS_BADGES: Record<EntryStatus, { label: string; className: string }> = {
  new: { label: 'New', className: 'badge' },
  lesson: { label: 'From lesson', className: 'badge' },
  bank: { label: 'In bank', className: 'badge muted' },
  repeated: { label: 'Repeated', className: 'badge muted' },
}

interface LessonModalProps {
  lesson: Lesson | undefined
  onClose: () => void
}

export function LessonModal({ lesson, onClose }: LessonModalProps) {
  const [text, setText] = useState(lesson?.text ?? '')
  const [errorMessage, setErrorMessage] = useState('')
  // All words, also the ones that are not in the quiz, so the preview finds every word of the bank.
  const words = useLiveQuery(() => db.words.toArray(), [])

  if (!words) return null

  const lines = parseLesson(text)
  const entries = lessonEntries(lines, words, lesson)
  const errorCount = lines.filter((line) => 'error' in line).length
  const wordCount = entries.filter((entry) => entry.status !== 'repeated').length
  const newCount = entries.filter((entry) => entry.status === 'new').length

  async function handleSave() {
    try {
      await saveLesson(text)
      onClose()
    } catch (error) {
      setErrorMessage(`Save failed: ${(error as Error).message}`)
    }
  }

  return (
    <Modal title="Last lesson" onClose={onClose}>
      <p className="modal-text">One word in each line, for example "el marisco - seafood". Save replaces your last lesson.</p>

      <textarea
        className="input lesson-text"
        dir="auto"
        rows={10}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={'el marisco - seafood\nseco(a) - dry'}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
      />

      {lines.length > 0 && (
        <p className="field-hint">
          {plural(wordCount, 'word')}, {newCount} new to your bank
          {errorCount > 0 && <span className="warn">, {plural(errorCount, 'line')} to fix</span>}
        </p>
      )}

      <ul className="lesson-preview">
        {lines.map((line) => {
          if ('error' in line) {
            return (
              <li key={line.lineNumber} className="lesson-row error">
                <span className="word-text">
                  <span dir="auto">{line.text}</span>
                  <span className="lesson-error">
                    Line {line.lineNumber}: {line.error}
                  </span>
                </span>
              </li>
            )
          }
          return entries
            .filter((entry) => entry.lineNumber === line.lineNumber)
            .map((entry) => (
              <li key={`${entry.lineNumber}:${entry.term}`} className="lesson-row">
                <span className="word-text">
                  <span className="word-term" dir="auto">
                    {entry.term}
                  </span>
                  <span className="word-translation" dir="auto">
                    {entry.status === 'bank' ? entry.word!.translation : entry.translation}
                  </span>
                </span>
                <span className={STATUS_BADGES[entry.status].className}>{STATUS_BADGES[entry.status].label}</span>
              </li>
            ))
        })}
      </ul>

      <button className="button primary block" onClick={handleSave} disabled={errorCount > 0 || entries.length === 0}>
        Save lesson
      </button>
      {errorMessage && <p className="field-hint warn">{errorMessage}</p>}
    </Modal>
  )
}
