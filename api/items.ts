import { neon } from '@neondatabase/serverless'
import type { VercelRequest, VercelResponse } from '@vercel/node'

const sql = neon(process.env.POSTGRES_URL!)

let ready = false
async function setup() {
  if (ready) return
  await sql`
    CREATE TABLE IF NOT EXISTS items (
      id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
      text text NOT NULL,
      checked boolean NOT NULL DEFAULT false,
      category text NOT NULL DEFAULT 'Other',
      list_id text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS lists (
      id text PRIMARY KEY,
      name text NOT NULL DEFAULT 'My List'
    )
  `
  ready = true
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await setup()

  if (req.method === 'GET') {
    const rows = await sql`SELECT * FROM items WHERE list_id = ${req.query.list_id as string} ORDER BY id`
    return res.json(rows)
  }

  if (req.method === 'POST') {
    const { text, checked, category, list_id } = req.body
    const rows = await sql`
      INSERT INTO items (text, checked, category, list_id)
      VALUES (${text}, ${checked}, ${category}, ${list_id})
      RETURNING *
    `
    return res.json(rows[0])
  }

  if (req.method === 'DELETE') {
    await sql`DELETE FROM items WHERE list_id = ${req.query.list_id as string} AND checked = true`
    return res.json({ ok: true })
  }

  res.status(405).end()
}
