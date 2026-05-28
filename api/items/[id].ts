import { neon } from '@neondatabase/serverless'
import type { VercelRequest, VercelResponse } from '@vercel/node'

const sql = neon(process.env.POSTGRES_URL!)

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const id = Number(req.query.id)

  if (req.method === 'PATCH') {
    const { text, checked, category } = req.body
    if (typeof checked !== 'undefined') {
      await sql`UPDATE items SET checked = ${checked} WHERE id = ${id}`
    }
    if (typeof text !== 'undefined') {
      await sql`UPDATE items SET text = ${text} WHERE id = ${id}`
    }
    if (typeof category !== 'undefined') {
      await sql`UPDATE items SET category = ${category} WHERE id = ${id}`
    }
    const rows = await sql`SELECT * FROM items WHERE id = ${id}`
    return res.json(rows[0])
  }

  if (req.method === 'DELETE') {
    await sql`DELETE FROM items WHERE id = ${id}`
    return res.json({ ok: true })
  }

  res.status(405).end()
}
