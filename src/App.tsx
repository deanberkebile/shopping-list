import { useState, useEffect, useCallback } from 'react'
import './App.css'

const CATEGORIES = ['Produce', 'Dairy', 'Meat', 'Bakery', 'Frozen', 'Pantry', 'Beverages', 'Other'] as const
type Category = typeof CATEGORIES[number]

interface Item {
  id: number
  text: string
  checked: boolean
  category: Category
}

function getOrCreateListId(): string {
  const hash = window.location.hash.slice(1)
  if (hash) return hash
  const id = crypto.randomUUID()
  window.location.hash = id
  return id
}

function App() {
  const [listId, setListId] = useState<string>(getOrCreateListId)
  const [listName, setListName] = useState('My List')
  const [editingName, setEditingName] = useState(false)
  const [editingNameText, setEditingNameText] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [input, setInput] = useState('')
  const [category, setCategory] = useState<Category>('Produce')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingText, setEditingText] = useState('')
  const [copied, setCopied] = useState(false)

  const refresh = useCallback(async () => {
    const [itemsRes, listRes] = await Promise.all([
      fetch(`/api/items?list_id=${listId}`),
      fetch(`/api/lists/${listId}`),
    ])
    const [itemsData, listData] = await Promise.all([itemsRes.json(), listRes.json()])
    setItems(itemsData)
    if (listData?.name) setListName(listData.name)
  }, [listId])

  useEffect(() => {
    let active = true
    setLoading(true)

    const load = async () => {
      await refresh()
      if (active) setLoading(false)
    }

    load()
    const interval = setInterval(() => { if (active) refresh() }, 5000)
    return () => { active = false; clearInterval(interval) }
  }, [listId, refresh])

  async function addItem() {
    const text = input.trim()
    if (!text) return
    setInput('')
    await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, checked: false, category, list_id: listId }),
    })
    await refresh()
  }

  async function toggleItem(id: number) {
    const item = items.find(i => i.id === id)
    if (!item) return
    await fetch(`/api/items/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checked: !item.checked }),
    })
    await refresh()
  }

  async function deleteItem(id: number) {
    await fetch(`/api/items/${id}`, { method: 'DELETE' })
    await refresh()
  }

  async function clearChecked() {
    await fetch(`/api/items?list_id=${listId}`, { method: 'DELETE' })
    await refresh()
  }

  function startEdit(id: number, text: string) {
    setEditingId(id)
    setEditingText(text)
  }

  async function saveEdit(id: number) {
    const text = editingText.trim()
    if (text) {
      await fetch(`/api/items/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      await refresh()
    }
    setEditingId(null)
  }

  function cancelEdit() {
    setEditingId(null)
  }

  async function changeCategory(id: number, cat: Category) {
    await fetch(`/api/items/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: cat }),
    })
    await refresh()
  }

  async function saveListName() {
    const name = editingNameText.trim() || 'My List'
    setListName(name)
    setEditingName(false)
    await fetch(`/api/lists/${listId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
  }

  function newList() {
    const id = crypto.randomUUID()
    window.location.hash = id
    setListId(id)
    setItems([])
    setListName('My List')
  }

  async function copyShareLink() {
    await navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const uncheckedCount = items.filter(i => !i.checked).length
  const checkedCount = items.filter(i => i.checked).length

  const grouped = CATEGORIES
    .map(cat => ({ cat, items: items.filter(i => i.category === cat) }))
    .filter(g => g.items.length > 0)

  if (loading) {
    return (
      <div className="app">
        <header><h1>My List</h1></header>
        <p className="empty">Loading…</p>
      </div>
    )
  }

  return (
    <div className="app">
      <header>
        {editingName ? (
          <input
            className="list-name-input"
            value={editingNameText}
            onChange={e => setEditingNameText(e.target.value)}
            onBlur={saveListName}
            onKeyDown={e => {
              if (e.key === 'Enter') saveListName()
              if (e.key === 'Escape') setEditingName(false)
            }}
            autoFocus
          />
        ) : (
          <h1
            className="list-name"
            onClick={() => { setEditingNameText(listName); setEditingName(true) }}
            title="Click to rename"
          >
            {listName}
          </h1>
        )}
        {items.length > 0 && (
          <p className="summary">
            {uncheckedCount} item{uncheckedCount !== 1 ? 's' : ''} left
          </p>
        )}
        <div className="header-actions">
          <button className="share-btn" onClick={copyShareLink}>
            {copied ? 'Copied!' : 'Share list'}
          </button>
          <button className="new-list-btn" onClick={newList}>
            New list
          </button>
        </div>
      </header>

      <form
        className="add-form"
        onSubmit={e => { e.preventDefault(); addItem() }}
      >
        <input
          type="text"
          className="add-input"
          placeholder="Add an item..."
          value={input}
          onChange={e => setInput(e.target.value)}
          autoFocus
        />
        <select
          className="cat-select"
          value={category}
          onChange={e => setCategory(e.target.value as Category)}
        >
          {CATEGORIES.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        <button type="submit" className="add-btn">Add</button>
      </form>

      {items.length === 0 ? (
        <p className="empty">Your list is empty. Add something above!</p>
      ) : (
        <div className="groups">
          {grouped.map(({ cat, items: catItems }) => (
            <div key={cat} className="group" data-category={cat}>
              <h2 className="group-header">
                <span className="group-dot" />
                {cat}
              </h2>
              <ul className="item-list">
                {catItems.map(item => (
                  <li key={item.id} className={`item${item.checked ? ' checked' : ''}`}>
                    <button
                      className="check-btn"
                      onClick={() => toggleItem(item.id)}
                      aria-label={item.checked ? 'Uncheck' : 'Check'}
                    >
                      {item.checked ? '✓' : ''}
                    </button>
                    {editingId === item.id ? (
                      <input
                        className="item-edit-input"
                        value={editingText}
                        onChange={e => setEditingText(e.target.value)}
                        onBlur={() => saveEdit(item.id)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') saveEdit(item.id)
                          if (e.key === 'Escape') cancelEdit()
                        }}
                        autoFocus
                      />
                    ) : (
                      <span
                        className="item-text"
                        onDoubleClick={() => startEdit(item.id, item.text)}
                        title="Double-click to edit"
                      >
                        {item.text}
                      </span>
                    )}
                    <select
                      className="item-cat-select"
                      value={item.category}
                      data-category={item.category}
                      onChange={e => changeCategory(item.id, e.target.value as Category)}
                    >
                      {CATEGORIES.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <button
                      className="delete-btn"
                      onClick={() => deleteItem(item.id)}
                      aria-label="Delete"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {checkedCount > 0 && (
        <button className="clear-btn" onClick={clearChecked}>
          Clear {checkedCount} checked
        </button>
      )}
    </div>
  )
}

export default App
