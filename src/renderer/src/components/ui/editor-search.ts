import { ViewPlugin } from '@codemirror/view'
import { getSearchQuery, SearchQuery, setSearchQuery } from '@codemirror/search'

// CodeMirror's default panel commits text on change/keyup. Paste followed by
// Enter can therefore replace using the previous value. Commit input immediately
// while retaining native search commands, focus handling and undo behavior.
export const immediateSearchInput = ViewPlugin.define(view => {
  const input = (event: Event): void => {
    const field = event.target
    if (!(field instanceof HTMLInputElement) || !field.closest('.cm-search') || !['search', 'replace'].includes(field.name)) return
    const current = getSearchQuery(view.state)
    const query = new SearchQuery({
      search: field.name === 'search' ? field.value : current.search,
      replace: field.name === 'replace' ? field.value : current.replace,
      caseSensitive: current.caseSensitive, regexp: current.regexp,
      wholeWord: current.wholeWord, literal: current.literal
    })
    if (!query.eq(current)) view.dispatch({ effects: setSearchQuery.of(query) })
  }
  view.dom.addEventListener('input', input)
  return { destroy() { view.dom.removeEventListener('input', input) } }
})
