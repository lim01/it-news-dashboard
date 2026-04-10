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
const TRAVEL_CACHE_PATH = path.join(__dirname, 'data', 'travel-cache.json');
const AI_CACHE_PATH = path.join(__dirname, 'data', 'ai-cache.json');
const AGENCY_CACHE_PATH = path.join(__dirname, 'data', 'agency-cache.json');

const FEEDS = [
  { name: '전자신문', url: 'http://rss.etnews.com/04.xml' },
  { name: '테크레시피', url: 'https://techrecipe.co.kr/feed' },
  { name: 'AI타임스', url: 'https://www.aitimes.com/rss/allArticle.xml' },
  { name: '보안뉴스', url: 'http://www.boannews.com/media/news_rss.xml', encoding: 'euc-kr' },
  { name: 'Hacker News', url: 'https://hnrss.org/best' },
];

const AI_FEEDS = [
  { name: 'AI타임스', url: 'https://www.aitimes.com/rss/allArticle.xml' },
  { name: '인공지능신문', url: 'https://www.aitimes.kr/rss/allArticle.xml' },
  { name: '로봇신문', url: 'https://www.irobotnews.com/rss/allArticle.xml' },
  { name: '테크42', url: 'https://www.tech42.co.kr/rss/allArticle.xml' },
  { name: 'AI포스트', url: 'https://www.aipostkorea.com/rss/allArticle.xml' },
];

const TRAVEL_FEEDS = [
  { name: '여행신문', url: 'https://www.traveltimes.co.kr/rss/allArticle.xml' },
  { name: '투어코리아', url: 'https://www.tournews21.com/rss/allArticle.xml' },
  { name: '트래블데일리', url: 'https://www.traveldaily.co.kr/rss/allArticle.xml' },
  { name: 'TTL뉴스', url: 'https://www.ttlnews.com/rss/allArticle.xml' },
  { name: '트래비', url: 'https://www.travie.com/rss/allArticle.xml' },
];

const AGENCY_FEEDS = [
  { name: '여행신문', url: 'https://www.traveltimes.co.kr/rss/allArticle.xml' },
  { name: '투어코리아', url: 'https://www.tournews21.com/rss/allArticle.xml' },
  { name: '트래블데일리', url: 'https://www.traveldaily.co.kr/rss/allArticle.xml' },
  { name: 'TTL뉴스', url: 'https://www.ttlnews.com/rss/allArticle.xml' },
  { name: '트래비', url: 'https://www.travie.com/rss/allArticle.xml' },
  { name: '여행레저신문', url: 'https://thetravelnews.co.kr/feed' },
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

async function fetchAndCache(feeds, cachePath, label, count = 20, priorityKeywords = []) {
  console.log(`[${new Date().toLocaleString('ko-KR')}] ${label} 수집 시작...`);

  const results = await Promise.all(feeds.map(fetchFeed));
  const allItems = results.flat();

  allItems.sort((a, b) => {
    if (priorityKeywords.length > 0) {
      const aMatch = priorityKeywords.some(kw => (a.title + a.snippet).toLowerCase().includes(kw));
      const bMatch = priorityKeywords.some(kw => (b.title + b.snippet).toLowerCase().includes(kw));
      if (aMatch !== bMatch) return aMatch ? -1 : 1;
    }
    return new Date(b.pubDate) - new Date(a.pubDate);
  });
  const topItems = allItems.slice(0, count);

  await Promise.all(topItems.map(async (item) => {
    if (!item.image && item.link !== '#') {
      item.image = await fetchOgImage(item.link);
    }
  }));

  const cacheData = {
    lastUpdated: new Date().toISOString(),
    totalSources: feeds.length,
    successSources: results.filter(r => r.length > 0).length,
    items: topItems,
  };

  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(cacheData, null, 2), 'utf-8');

  console.log(`[${new Date().toLocaleString('ko-KR')}] ${label} 수집 완료: ${allItems.length}개 중 상위 ${count}개 저장`);
  return cacheData;
}

function fetchAllFeeds() {
  return fetchAndCache(FEEDS, CACHE_PATH, 'IT 뉴스', 20);
}

function fetchAllTravelFeeds() {
  return fetchAndCache(TRAVEL_FEEDS, TRAVEL_CACHE_PATH, '여행 뉴스', 20);
}

const CLAUDE_KEYWORDS = ['claude', '클로드', 'anthropic', '앤스로픽', '앤트로픽'];

function fetchAllAIFeeds() {
  return fetchAndCache(AI_FEEDS, AI_CACHE_PATH, 'AI 뉴스', 20, CLAUDE_KEYWORDS);
}

const AGENCY_KEYWORDS = ['여행사', '하나투어', '모두투어', '노랑풍선', '참좋은여행', '교원투어', '인터파크투어', '투어', '패키지여행'];

function fetchAllAgencyFeeds() {
  return fetchAndCache(AGENCY_FEEDS, AGENCY_CACHE_PATH, '여행사 뉴스', 20, AGENCY_KEYWORDS);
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

app.get('/api/travel', (req, res) => {
  try {
    if (fs.existsSync(TRAVEL_CACHE_PATH)) {
      const data = JSON.parse(fs.readFileSync(TRAVEL_CACHE_PATH, 'utf-8'));
      res.json(data);
    } else {
      res.json({ lastUpdated: null, items: [], message: '아직 수집된 여행 뉴스가 없습니다.' });
    }
  } catch (err) {
    res.status(500).json({ error: '여행 뉴스 데이터를 읽을 수 없습니다.' });
  }
});

app.get('/api/travel/refresh', async (req, res) => {
  try {
    const data = await fetchAllTravelFeeds();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: '여행 뉴스 수집에 실패했습니다.' });
  }
});

app.get('/api/ai', (req, res) => {
  try {
    if (fs.existsSync(AI_CACHE_PATH)) {
      const data = JSON.parse(fs.readFileSync(AI_CACHE_PATH, 'utf-8'));
      res.json(data);
    } else {
      res.json({ lastUpdated: null, items: [], message: '아직 수집된 AI 뉴스가 없습니다.' });
    }
  } catch (err) {
    res.status(500).json({ error: 'AI 뉴스 데이터를 읽을 수 없습니다.' });
  }
});

app.get('/api/ai/refresh', async (req, res) => {
  try {
    const data = await fetchAllAIFeeds();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'AI 뉴스 수집에 실패했습니다.' });
  }
});

app.get('/api/agency', (req, res) => {
  try {
    if (fs.existsSync(AGENCY_CACHE_PATH)) {
      const data = JSON.parse(fs.readFileSync(AGENCY_CACHE_PATH, 'utf-8'));
      res.json(data);
    } else {
      res.json({ lastUpdated: null, items: [], message: '아직 수집된 여행사 뉴스가 없습니다.' });
    }
  } catch (err) {
    res.status(500).json({ error: '여행사 뉴스 데이터를 읽을 수 없습니다.' });
  }
});

app.get('/api/agency/refresh', async (req, res) => {
  try {
    const data = await fetchAllAgencyFeeds();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: '여행사 뉴스 수집에 실패했습니다.' });
  }
});

// 매일 오전 7시 자동 수집
cron.schedule('0 10 * * *', () => {
  fetchAllFeeds();
  fetchAllTravelFeeds();
  fetchAllAIFeeds();
  fetchAllAgencyFeeds();
});

// 직접 실행 시에만 서버 시작 (테스트에서는 require로 사용)
if (require.main === module) {
  Promise.all([fetchAllFeeds(), fetchAllTravelFeeds(), fetchAllAIFeeds(), fetchAllAgencyFeeds()]);
  app.listen(PORT, () => {
    console.log(`뉴스 대시보드 실행 중: http://localhost:${PORT}`);
    console.log('매일 오전 10시에 자동으로 뉴스를 수집합니다.');
  });
}

module.exports = { app, fetchAllFeeds, fetchAllTravelFeeds, fetchAllAIFeeds, fetchAllAgencyFeeds };
