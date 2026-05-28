import { neon } from '@neondatabase/serverless'
import type { VercelRequest, VercelResponse } from '@vercel/node'

const sql = neon(process.env.POSTGRES_URL!)

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const id = req.query.id as string

  if (req.method === 'GET') {
    const rows = await sql`SELECT * FROM lists WHERE id = ${id}`
    if (rows.length > 0) return res.json(rows[0])
    const inserted = await sql`
      INSERT INTO lists (id, name) VALUES (${id}, 'My List')
      ON CONFLICT (id) DO NOTHING RETURNING *
    `
    return res.json(inserted[0] ?? { id, name: 'My List' })
  }

  if (req.method === 'PUT') {
    const { name } = req.body
    const rows = await sql`
      INSERT INTO lists (id, name) VALUES (${id}, ${name})
      ON CONFLICT (id) DO UPDATE SET name = ${name}
      RETURNING *
    `
    return res.json(rows[0])
  }

  res.status(405).end()
}
