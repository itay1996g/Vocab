import type { EntityTable } from 'dexie'
import { LAST_LESSON_ID, db, termKey, type Lesson, type Word } from './db'

// A hyphen or a dash with a space on each side: "el marisco - seafood".
const SEPARATOR = /\s+[-–—]\s+/
const SPANISH_ARTICLE = /^(?:el|la|los|las|un|una|unos|unas|un\/a|una\/o)\s+/i
// A feminine or plural ending of a word: seco(a), hermano/a, hermanos/as.
const GENDER_ENDING = /(?:\((?:a|as|o|os)\)|\/(?:a|as|o|os))$/i

export type LessonLine =
  | { lineNumber: number; text: string; error: string }
  | { lineNumber: number; text: string; terms: string[]; translation: string; comment: string }

export type EntryStatus = 'new' | 'bank' | 'lesson' | 'repeated'

export interface LessonEntry {
  lineNumber: number
  term: string
  translation: string
  comment: string
  status: EntryStatus
  // The word in the bank, for the status 'bank' and 'lesson'.
  word?: Word
}

export function parseLesson(text: string): LessonLine[] {
  return text
    .split('\n')
    .map((line, index) => ({ text: line.trim(), lineNumber: index + 1 }))
    .filter((line) => line.text !== '')
    .map(({ text, lineNumber }) => parseLine(text, lineNumber))
}

function parseLine(text: string, lineNumber: number): LessonLine {
  const parts = text.split(SEPARATOR).map((part) => part.trim())
  if (parts.length < 2) return { lineNumber, text, error: 'Write " - " between the word and the translation.' }
  if (parts.length > 2) return { lineNumber, text, error: 'Write only one " - " in a line.' }

  const [spanish, translation] = parts
  if (!spanish || !translation) return { lineNumber, text, error: 'The word or the translation is missing.' }

  const withoutEndings = spanish
    .replace(SPANISH_ARTICLE, '')
    .split(/\s+/)
    .map((token) => token.replace(GENDER_ENDING, ''))
    .filter(Boolean)
    .join(' ')
  // "aprobar/suspender" is two words. The gender endings are gone, so each slash now divides words.
  const terms = withoutEndings.split('/').map((term) => term.trim())
  if (terms.some((term) => term === '')) return { lineNumber, text, error: 'A word is missing next to the "/".' }

  // The hint keeps the article and the endings that the word lost: "el marisco", "hermano/a".
  const comment = spanish === terms.join('/') ? '' : spanish
  return { lineNumber, text, terms, translation, comment }
}

export function lessonEntries(lines: LessonLine[], words: Word[], lesson: Lesson | undefined): LessonEntry[] {
  const wordsByKey = new Map(words.map((word) => [termKey(word.term), word]))
  const createdWordIds = new Set(lesson?.createdWordIds)
  const seenKeys = new Set<string>()
  const entries: LessonEntry[] = []

  for (const line of lines) {
    if ('error' in line) continue
    for (const term of line.terms) {
      const entry = { lineNumber: line.lineNumber, term, translation: line.translation, comment: line.comment }
      const key = termKey(term)
      const word = wordsByKey.get(key)
      if (seenKeys.has(key)) {
        entries.push({ ...entry, status: 'repeated', word })
        continue
      }
      seenKeys.add(key)
      if (!word) {
        entries.push({ ...entry, status: 'new' })
        continue
      }
      entries.push({ ...entry, status: createdWordIds.has(word.id) ? 'lesson' : 'bank', word })
    }
  }
  return entries
}

export function saveLesson(text: string) {
  return db.transaction('rw', db.words, db.lessons, () => writeLesson(text, db.words, db.lessons))
}

// Replaces the last lesson. A word that is already in the bank keeps its translation, unless this lesson added it.
export async function writeLesson(text: string, words: EntityTable<Word, 'id'>, lessons: EntityTable<Lesson, 'id'>) {
  const lines = parseLesson(text)
  if (lines.some((line) => 'error' in line)) throw new Error('Fix the lines with an error first.')

  const lesson = await lessons.get(LAST_LESSON_ID)
  const wordIds: number[] = []
  const createdWordIds: number[] = []

  for (const entry of lessonEntries(lines, await words.toArray(), lesson)) {
    const fields = { term: entry.term, translation: entry.translation, comment: entry.comment }
    if (entry.status === 'repeated') continue
    if (entry.status === 'bank') {
      wordIds.push(entry.word!.id)
      continue
    }
    if (entry.status === 'lesson') {
      await words.update(entry.word!.id, fields)
      wordIds.push(entry.word!.id)
      createdWordIds.push(entry.word!.id)
      continue
    }
    const wordId = await words.add({
      ...fields,
      deckId: null,
      createdAt: Date.now(),
      correctCount: 0,
      wrongCount: 0,
      strength: 0,
      lastReviewedAt: null,
    })
    wordIds.push(wordId)
    createdWordIds.push(wordId)
  }

  await lessons.put({ id: LAST_LESSON_ID, text, wordIds, createdWordIds })
}
