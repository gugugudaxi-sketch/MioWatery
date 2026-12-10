import cities from '../server/weather-cities.mjs';

const normalize = value => value.replace(/省|壮族自治区|维吾尔自治区|回族自治区|自治区|自治區|市|区|區|县|縣|\s/g, '');
export function resolveWeatherCity(city) {
  if (/^\d{9}$/.test(city)) return [city];
  const name = normalize(city);
  if (!name) return [];
  return [...new Set(cities.filter(([province, place]) =>
    normalize(place) === name || normalize(province + place) === name
  ).map(([, , code]) => code))];
}

const cityPattern = /^[\p{L}\p{M}\p{N} ·'’.-]{1,40}$/u;

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: '仅支持 GET' });
  }
  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
  if (!cityPattern.test(city)) return res.status(400).json({ error: '请输入有效的城市名' });
  const codes = resolveWeatherCity(city);
  if (codes.length !== 1) {
    return res.status(400).json({ error: codes.length ? '有同名地点，请加上省份或直辖市' : '城市表中没有这个地名' });
  }
  try {
    const url = new URL('https://api.xunjinlu.fun/api/weather/index.php');
    url.searchParams.set('cityId', codes[0]);
    const response = await fetch(url, { signal: AbortSignal.timeout(6500), redirect: 'error' });
    if (!response.ok) throw new Error('Weather unavailable');
    const payload = await response.json();
    const data = payload.data;
    if (Number(payload.code) !== 200 || !data) throw new Error('Weather unavailable');
    const observedAt = String(data.update_time || payload.time || '').slice(0, 24);
    const forecast = Array.isArray(data.forecast) ? data.forecast.slice(0, 5) : [];
    const today = forecast.find(day => day?.ymd === observedAt.slice(0, 10));
    const compactDay = day => ({
      date: String(day.ymd || '').slice(0, 10),
      condition: String(day.type || '').slice(0, 20),
      high: String(day.high || '').slice(0, 16),
      low: String(day.low || '').slice(0, 16),
      wind: [day.fx, day.fl].filter(Boolean).join(' ').slice(0, 18)
    });
    const current = data.current || {};
    const rawTemp = data.current?.temperature;
    const temp = rawTemp === null || rawTemp === undefined || rawTemp === '' ? NaN : Number(rawTemp);
    if (!Number.isFinite(temp) && !today?.type) throw new Error('Empty weather');
    res.setHeader('Cache-Control', 'public, s-maxage=1800');
    return res.status(200).json({
      city: String(data.city_info?.city || city).slice(0, 40),
      cityId: codes[0],
      observedAt,
      humidity: String(current.humidity || '').slice(0, 12),
      air: String(current.quality || '').slice(0, 10),
      pm25: Number.isFinite(current.pm25) ? current.pm25 : null,
      pm10: Number.isFinite(current.pm10) ? current.pm10 : null,
      cold: String(current.cold_index || '').slice(0, 60),
      yesterday: data.yesterday ? compactDay(data.yesterday) : null,
      forecast: forecast.filter(Boolean).map(compactDay),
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
