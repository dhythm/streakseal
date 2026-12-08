export async function readJson(request, { allowEmpty = false, limit = 65536 } = {}) {
  const chunks = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      size += chunk.byteLength;
      if (size > limit) throw Object.assign(new Error('入力が長すぎます。'), { status: 413 });
      chunks.push(chunk);
    }
  }
  if (allowEmpty && !size) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString());
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  throw Object.assign(new Error('JSONオブジェクトを指定してください。'), { status: 400 });
}

export async function handle(operation) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    return Response.json(await operation(), { headers });
  } catch (err) {
    const status = err?.status || 500;
    return Response.json({ error: err?.status ? err.message : 'サーバーエラーです。' }, { status, headers });
  }
}
