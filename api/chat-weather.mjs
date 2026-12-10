const cityPattern = /^[\p{L}\p{M}\p{N} ·'’.-]{1,40}$/u;

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: '仅支持 GET' });
  }
  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
  if (!cityPattern.test(city)) return res.status(400).json({ error: '请输入有效的城市名' });
  try {
    const url = new URL('https://api.xunjinlu.fun/api/weather/v2.php');
    url.searchParams.set(/^\d{9}$/.test(city) ? 'cityId' : 'city', city);
    const response = await fetch(url, { signal: AbortSignal.timeout(6500), redirect: 'error' });
    if (!response.ok) throw new Error('Weather unavailable');
    const payload = await response.json();
    const data = payload.data;
    if (Number(payload.code) !== 200 || !data) throw new Error('Weather unavailable');
    const observedAt = String(data.update_time || payload.time || '').slice(0, 24);
    const today = Array.isArray(data.forecast) && data.forecast.find(day => day.ymd === observedAt.slice(0, 10));
    const rawTemp = data.current?.temperature;
    const temp = rawTemp === null || rawTemp === undefined || rawTemp === '' ? NaN : Number(rawTemp);
    if (!Number.isFinite(temp) && !today?.type) throw new Error('Empty weather');
    res.setHeader('Cache-Control', 'public, s-maxage=1800');
    return res.status(200).json({
      city: String(data.city_info?.city || city).slice(0, 40),
      observedAt,
      temp: Number.isFinite(temp) ? temp : null,
      condition: String(today?.type || '').slice(0, 20),
      high: String(today?.high || '').slice(0, 16),
      low: String(today?.low || '').slice(0, 16)
    });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: '暂时无法查到这个城市的天气' });
  }
}
