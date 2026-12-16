// Latin accents, Hebrew niqqud and Arabic harakat, after NFD splits them from their letters.
const DIACRITICS = /[̀-֑ͯ-ׇً-ٟ]/g

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/\p{P}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// "to have" and "have" are the same answer, and so are "a camp" and "camp", or "el marisco" and "marisco".
function withoutLeadingWord(normalizedText: string): string {
  return normalizedText.replace(/^(?:to|a|an|the|el|la|los|las|un|una) /, '')
}

// The saved text can hold several answers ("big, large / huge") and notes in parentheses.
function acceptedAnswers(expected: string): string[] {
  const parts = [expected, ...expected.split(/[,/;\n]/)]
  const partsWithoutNotes = parts.map((part) => part.replace(/\(.*?\)/g, ''))
  return [...parts, ...partsWithoutNotes].map(normalizeText).map(withoutLeadingWord).filter(Boolean)
}

export function isCorrectAnswer(answer: string, expected: string): boolean {
  const normalizedAnswer = withoutLeadingWord(normalizeText(answer))
  if (!normalizedAnswer) return false
  return acceptedAnswers(expected).includes(normalizedAnswer)
}
