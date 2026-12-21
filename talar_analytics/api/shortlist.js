import { get, put } from '@vercel/blob';

const BLOB_PATH = 'shortlist.json';

async function readStreamJson(stream) {
  const reader = stream.getReader();
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const text = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf-8');
  return JSON.parse(text);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'GET') {
    try {
      const result = await get(BLOB_PATH, { access: 'private', useCache: false });
      if (!result || result.statusCode !== 200 || !result.stream) {
        return res.status(200).json({ items: [] });
      }
      const data = await readStreamJson(result.stream);
      return res.status(200).json({ items: Array.isArray(data) ? data : [] });
    } catch (err) {
      if (err?.name === 'BlobNotFoundError' || err?.statusCode === 404) {
        return res.status(200).json({ items: [] });
      }
      return res.status(500).json({ error: err?.message || 'Error reading shortlist' });
    }
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const items = Array.isArray(body.items) ? body.items : null;
      if (!items) {
        return res.status(400).json({ error: 'Invalid payload: items array required' });
      }
      await put(BLOB_PATH, JSON.stringify(items), {
        access: 'private',
        allowOverwrite: true,
        addRandomSuffix: false,
        contentType: 'application/json',
      });
      return res.status(200).json({ ok: true, items });
    } catch (err) {
      return res.status(500).json({ error: err?.message || 'Error saving shortlist' });
    }
  }

  res.setHeader('Allow', 'GET, PUT, POST');
  return res.status(405).json({ error: 'Method not allowed' });
}
