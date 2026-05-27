import { useState, useEffect } from 'react'
import { supabase } from './lib/supabase'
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

  useEffect(() => {
    setLoading(true)

    supabase
      .from('lists')
      .select('name')
      .eq('id', listId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setListName(data.name)
        } else {
          setListName('My List')
          supabase.from('lists').insert({ id: listId, name: 'My List' })
        }
      })

    supabase
      .from('items')
      .select('*')
      .eq('list_id', listId)
      .order('id')
      .then(({ data }) => {
        if (data) setItems(data as Item[])
        setLoading(false)
      })

    const channel = supabase
      .channel(`list-${listId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'items', filter: `list_id=eq.${listId}` },
        payload => {
          if (payload.eventType === 'INSERT') {
            setItems(prev => {
              if (prev.some(i => i.id === (payload.new as Item).id)) return prev
              return [...prev, payload.new as Item]
            })
          } else if (payload.eventType === 'UPDATE') {
            setItems(prev =>
              prev.map(item => item.id === (payload.new as Item).id ? payload.new as Item : item)
            )
          } else if (payload.eventType === 'DELETE') {
            setItems(prev => prev.filter(item => item.id !== (payload.old as Item).id))
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'lists', filter: `id=eq.${listId}` },
        payload => {
          setListName((payload.new as { name: string }).name)
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [listId])

  async function addItem() {
    const text = input.trim()
    if (!text) return
    setInput('')
    await supabase.from('items').insert({ text, checked: false, category, list_id: listId })
  }

  async function toggleItem(id: number) {
    const item = items.find(i => i.id === id)
    if (!item) return
    await supabase.from('items').update({ checked: !item.checked }).eq('id', id)
  }

  async function deleteItem(id: number) {
    await supabase.from('items').delete().eq('id', id)
  }

  async function clearChecked() {
    await supabase.from('items').delete().eq('list_id', listId).eq('checked', true)
  }

  function startEdit(id: number, text: string) {
    setEditingId(id)
    setEditingText(text)
  }

  async function saveEdit(id: number) {
    const text = editingText.trim()
    if (text) {
      await supabase.from('items').update({ text }).eq('id', id)
    }
    setEditingId(null)
  }

  function cancelEdit() {
    setEditingId(null)
  }

  async function changeCategory(id: number, cat: Category) {
    await supabase.from('items').update({ category: cat }).eq('id', id)
  }

  async function saveListName() {
    const name = editingNameText.trim() || 'My List'
    setListName(name)
    setEditingName(false)
    await supabase.from('lists').upsert({ id: listId, name })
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
        onSubmit={e => {
          e.preventDefault()
          addItem()
        }}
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
