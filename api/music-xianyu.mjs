const endpoints = {
  qq: 'https://apii.xianyuw.cn/api/v1/qq-music-search',
  netease: 'https://apii.xianyuw.cn/api/v1/163-music-search'
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: '请求方式不支持' });
  }
  const { source, q, id } = req.query;
  if ((source !== 'qq' && source !== 'netease') ||
      (id === undefined ? typeof q !== 'string' || !q.trim() || q.length > 160 : typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id))) {
    return res.status(400).json({ error: '搜索参数无效' });
  }
  const auth = req.headers.authorization || '';
  if (!/^Bearer [^\s]{1,512}$/.test(auth)) {
    return res.status(401).json({ error: '请在资料库填写咸鱼音乐 Key' });
  }
  const url = new URL(endpoints[source]);
  url.search = new URLSearchParams(id ? { id, br: 'standard' } : { msg: q.trim(), no_url: '1' });
  try {
    const upstream = await fetch(url, {
      headers: { Authorization: auth, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8000)
    });
    const payload = await upstream.json().catch(() => null);
    const code = Number(payload?.code);
    if (upstream.status === 401 || code === 401 || upstream.status === 403 || code === 403) {
      return res.status(401).json({ error: '咸鱼拒绝了这把 Key，请检查有效期和接口权限' });
    }
    if (upstream.status === 429 || code === 429) {
      return res.status(429).json({ error: '咸鱼音乐请求太频繁，请稍后再试' });
    }
    if ((upstream.status === 404 || code === 404) && !id) return res.status(200).json({ data: [] });
    if (!upstream.ok || code !== 200) return res.status(502).json({ error: '咸鱼音乐接口暂时不可用' });
    return res.status(200).json({ data: payload.data });
  } catch {
    return res.status(502).json({ error: '暂时无法连接咸鱼音乐' });
  }
}
