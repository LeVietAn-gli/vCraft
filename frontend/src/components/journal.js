import { localize } from '../i18n/index.js'

export function normalizeJournalText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
}

function sourceText(value) {
  return value && typeof value === 'object' ? (value.vi ?? value.en ?? '') : (value ?? '')
}

export function stageKey(item) {
  return normalizeJournalText(item.code || sourceText(item.title))
}

export function stageAppearance(item) {
  const value = normalizeJournalText(
    [item.code, sourceText(item.title), localize(item.title)].filter(Boolean).join(' '),
  )
  if (['tao phoi', 'vuot', 'forming', 'shaping', 'throwing'].some((word) => value.includes(word)))
    return 'forming'
  if (
    ['ve hoa tiet', 've net sen', 'painting', 'decoration', 'lotus'].some((word) =>
      value.includes(word),
    )
  )
    return 'painting'
  if (
    ['phan loai', 'kiem tra', 'inspection', 'sorting', 'check'].some((word) => value.includes(word))
  )
    return 'inspection'
  return 'other'
}

export function matchesJournalSearch(item, query) {
  const values = [item.batch?.name, item.title].flatMap((value) => [
    sourceText(value),
    localize(value),
    value?.en ?? '',
  ])
  const haystack = normalizeJournalText(values.join(' '))
  return normalizeJournalText(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word))
}

export function groupJournalItems(items) {
  const groups = new Map()
  for (const item of items) {
    const key =
      item.batch?.id ?? item.batch?.batchCode ?? item.batchId ?? sourceText(item.batch?.name)
    if (!groups.has(key)) groups.set(key, { key, batch: item.batch, items: [] })
    groups.get(key).items.push(item)
  }
  return [...groups.values()]
}

export function photoCount(item) {
  const value = item.imageCount ?? item._count?.images
  return Number.isInteger(value) && value >= 0 ? value : null
}

export function journalTimestamp(item) {
  if (!item.updatedAt) return null
  const date = new Date(item.updatedAt)
  return Number.isNaN(date.getTime()) ? null : date
}
