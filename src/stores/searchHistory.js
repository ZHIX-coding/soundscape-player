import { ref } from 'vue'
import { defineStore } from 'pinia'
import { read, save } from '../persistence'

export const useSearchHistory = defineStore('searchHistory', () => {
  const stored = read('librarySearches', [])
  const entries = ref(
    Array.isArray(stored) ? stored.filter((s) => typeof s === 'string').slice(0, 10) : [],
  )
  function update(items) {
    entries.value = items
    save('librarySearches', items)
  }
  function remember(value) {
    const text = value.trim()
    if (!text || text.length > 160) return
    update(
      [text, ...entries.value.filter((s) => s.toLowerCase() !== text.toLowerCase())].slice(0, 10),
    )
  }
  return {
    entries,
    remember,
    clear: () => update([]),
    remove: (text) => update(entries.value.filter((s) => s !== text)),
  }
})
