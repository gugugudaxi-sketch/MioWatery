const regions = new Set(['cn', 'hk', 'jp', 'kr']);

function appleUrl(value, host) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && host(url.hostname) ? url.href : '';
  } catch {
    return '';
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: '仅支持 GET' });
  }
  const region = req.query.region ?? 'cn';
  if (!regions.has(region)) return res.status(400).json({ error: '不支持的地区' });

  try {
    const url = `https://rss.marketingtools.apple.com/api/v2/${region}/music/most-played/50/songs.json`;
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Apple RSS ' + response.status);
    const { feed } = await response.json();
    if (!Array.isArray(feed?.results) || !feed.results.length) throw new Error('Empty chart');

    const songs = feed.results.slice(0, 50).flatMap((song, index) => {
      if (!song?.id || typeof song.name !== 'string' || !song.name.trim()) return [];
      return [{
        id: String(song.id),
        rank: index + 1,
        title: song.name,
        artist: String(song.artistName || ''),
        art: appleUrl(song.artworkUrl100, host => host.endsWith('.mzstatic.com')),
        url: appleUrl(song.url, host => host === 'music.apple.com')
      }];
    });
    if (!songs.length) throw new Error('Empty chart');
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
    return res.status(200).json({ songs });
  } catch {
    return res.status(502).json({ error: '榜单暂时加载失败' });
  }
}
