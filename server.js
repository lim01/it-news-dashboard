const express = require('express');
const RSSParser = require('rss-parser');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const iconv = require('iconv-lite');

const app = express();
const parser = new RSSParser({ timeout: 10000 });
const PORT = 3000;
const CACHE_PATH = path.join(__dirname, 'data', 'news-cache.json');

const FEEDS = [
  { name: '전자신문', url: 'http://rss.etnews.com/04.xml' },
  { name: '테크레시피', url: 'https://techrecipe.co.kr/feed' },
  { name: 'AI타임스', url: 'https://www.aitimes.com/rss/allArticle.xml' },
  { name: '보안뉴스', url: 'http://www.boannews.com/media/news_rss.xml', encoding: 'euc-kr' },
  { name: 'Hacker News', url: 'https://hnrss.org/best' },
];

function fetchRaw(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    const req = client.get(url, { timeout: 10000 }, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });
  });
}

function extractImageFromContent(content) {
  if (!content) return null;
  const match = content.match(/<img[^>]+src=["']([^"']+)["']/);
  return match ? match[1] : null;
}

async function fetchOgImage(url) {
  try {
    const raw = await fetchRaw(url);
    const html = raw.toString('utf-8');
    const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    return ogMatch ? ogMatch[1] : null;
  } catch {
    return null;
  }
}

async function fetchFeed(feed) {
  try {
    let data;
    if (feed.encoding) {
      const raw = await fetchRaw(feed.url);
      const decoded = iconv.decode(raw, feed.encoding);
      const utf8Xml = decoded.replace(/encoding="euc-kr"/i, 'encoding="utf-8"');
      data = await parser.parseString(utf8Xml);
    } else {
      data = await parser.parseURL(feed.url);
    }
    return data.items.map(item => {
      const content = item['content:encoded'] || item.content || '';
      return {
        title: item.title || '제목 없음',
        link: item.link || '#',
        pubDate: item.pubDate || item.isoDate || new Date().toISOString(),
        source: feed.name,
        snippet: (item.contentSnippet || content)
          .replace(/<[^>]*>/g, '')
          .substring(0, 150),
        image: extractImageFromContent(content),
      };
    });
  } catch (err) {
    console.error(`[${feed.name}] RSS 수집 실패:`, err.message);
    return [];
  }
}

async function fetchAllFeeds() {
  console.log(`[${new Date().toLocaleString('ko-KR')}] 뉴스 수집 시작...`);

  const results = await Promise.all(FEEDS.map(fetchFeed));
  const allItems = results.flat();

  allItems.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
  const top10 = allItems.slice(0, 20);

  // 이미지가 없는 항목은 og:image 가져오기
  await Promise.all(top10.map(async (item) => {
    if (!item.image && item.link !== '#') {
      item.image = await fetchOgImage(item.link);
    }
  }));

  const cacheData = {
    lastUpdated: new Date().toISOString(),
    totalSources: FEEDS.length,
    successSources: results.filter(r => r.length > 0).length,
    items: top10,
  };

  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cacheData, null, 2), 'utf-8');

  console.log(`[${new Date().toLocaleString('ko-KR')}] 수집 완료: ${allItems.length}개 중 상위 20개 저장`);
  return cacheData;
}

// API
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/news', (req, res) => {
  try {
    if (fs.existsSync(CACHE_PATH)) {
      const data = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf-8'));
      res.json(data);
    } else {
      res.json({ lastUpdated: null, items: [], message: '아직 수집된 뉴스가 없습니다.' });
    }
  } catch (err) {
    res.status(500).json({ error: '뉴스 데이터를 읽을 수 없습니다.' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.get('/api/refresh', async (req, res) => {
  try {
    const data = await fetchAllFeeds();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: '뉴스 수집에 실패했습니다.' });
  }
});

// 매일 오전 7시 자동 수집
cron.schedule('0 10 * * *', () => {
  fetchAllFeeds();
});

// 직접 실행 시에만 서버 시작 (테스트에서는 require로 사용)
if (require.main === module) {
  fetchAllFeeds();
  app.listen(PORT, () => {
    console.log(`IT 뉴스 대시보드 실행 중: http://localhost:${PORT}`);
    console.log('매일 오전 7시에 자동으로 뉴스를 수집합니다.');
  });
}

module.exports = { app, fetchAllFeeds };
