import { useSyncExternalStore } from 'react'
import vi from './vi.json'
import en from './en.json'
import lookup from './lookup.json'
import content from './content.json'

const dictionaries = { vi, en }
const read = (key) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
let language = read('vcraft-lang') || read('vcraft-language') || 'vi'
if (!dictionaries[language]) language = 'vi'
const listeners = new Set()
export const getLanguage = () => language
export const locale = () => (language === 'en' ? 'en-US' : 'vi-VN')
export function setLanguage(value) {
  if (!dictionaries[value]) return
  language = value
  document.documentElement.lang = value
  try {
    localStorage.setItem('vcraft-lang', value)
  } catch {
    /* Storage may be disabled. */
  }
  listeners.forEach((listener) => listener())
}
export function useLanguage() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getLanguage,
    () => 'vi',
  )
}
export function t(key, values = {}) {
  const [section, name] = key.split('.')
  const text = dictionaries[language][section]?.[name] ?? vi[section]?.[name] ?? key
  return text.replace(/\{(\w+)\}/g, (match, name) =>
    values[name] === undefined ? match : String(values[name]),
  )
}
const reverse = new Map()
for (const dictionary of [vi, en]) {
  for (const [section, messages] of Object.entries(dictionary)) {
    for (const [name, message] of Object.entries(messages))
      reverse.set(message, section + '.' + name)
  }
}
for (const [source, key] of Object.entries(lookup)) reverse.set(source, key)
const contentReverse = new Map()
for (const pair of Object.values(content)) {
  contentReverse.set(pair.vi, pair)
  contentReverse.set(pair.en, pair)
}
// Known catalog names may occur inside generated labels, such as image captions.
const embeddedContent = new Map()
for (const pair of Object.values(content)) {
  if (pair.vi.length >= 10 && pair.vi !== pair.en) {
    embeddedContent.set(pair.vi, pair)
    embeddedContent.set(pair.en, pair)
  }
}
const regexSyntax = new Set([...('.*+?^$' + '{}()|[]'), String.fromCharCode(92)])
const escaped = (value) =>
  [...value]
    .map((character) =>
      regexSyntax.has(character) ? String.fromCharCode(92) + character : character,
    )
    .join('')
const embeddedPattern = new RegExp(
  [...embeddedContent.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escaped)
    .join('|'),
  'g',
)
export function localize(value) {
  if (Array.isArray(value)) return value.map(localize)
  if (value && typeof value === 'object') {
    if (typeof value.vi === 'string' && typeof value.en === 'string') return value[language]
    return value
  }
  if (typeof value === 'number') return new Intl.NumberFormat(locale()).format(value)
  if (typeof value !== 'string') return value
  const key = reverse.get(value)
  if (key) return t(key)
  const pair = contentReverse.get(value)
  if (pair) return pair[language]
  // Preserve line breaks in articles composed from translated paragraphs.
  if (value.includes('\n')) return value.split('\n').map(localize).join('\n')
  for (const entry of Object.values(content)) {
    for (const from of ['vi', 'en']) {
      const prefix = entry[from]
      if (prefix.length > 8 && /[ (]$/.test(prefix) && value.startsWith(prefix)) {
        return entry[language] + value.slice(prefix.length)
      }
    }
  }
  return value.replace(embeddedPattern, (match) => embeddedContent.get(match)[language])
}
window.addEventListener('storage', (event) => {
  if (event.key === 'vcraft-lang' && dictionaries[event.newValue]) setLanguage(event.newValue)
})
