const newsContainer = document.getElementById('news-container');
const loadingEl = document.getElementById('loading');
const lastUpdatedEl = document.getElementById('last-updated');
const sourceCountEl = document.getElementById('source-count');
const refreshBtn = document.getElementById('refresh-btn');

const TABS = {
  travel: {
    endpoint: '/api/travel',
    refreshEndpoint: '/api/travel/refresh',
    title: '여행뉴스',
    subtitle: '한국 여행 뉴스 최신 소식',
    footerText: '매일 오전 10시 자동 수집 | 여행신문 · 투어코리아 · 트래블데일리 · TTL뉴스 · 트래비',
  },
  it: {
    endpoint: '/api/news',
    refreshEndpoint: '/api/refresh',
    title: 'IT 뉴스 대시보드',
    subtitle: '상위 5개 IT 채널 최신 소식',
    footerText: '매일 오전 10시 자동 수집 | 전자신문 · 테크레시피 · AI타임스 · 보안뉴스 · Hacker News',
  },
  ai: {
    endpoint: '/api/ai',
    refreshEndpoint: '/api/ai/refresh',
    title: 'AI 뉴스',
    subtitle: '인공지능 · 로봇 · 딥러닝 최신 소식',
    footerText: '매일 오전 10시 자동 수집 | AI타임스 · 인공지능신문 · 로봇신문 · 테크42 · AI포스트',
  },
  agency: {
    endpoint: '/api/agency',
    refreshEndpoint: '/api/agency/refresh',
    title: '여행사 뉴스',
    subtitle: '여행사 업계 경영·사업 최신 소식',
    footerText: '매일 오전 10시 자동 수집 | 여행신문 · 투어코리아 · 트래블데일리 · TTL뉴스 · 트래비 · 여행레저신문',
  },
};

let currentTab = 'travel';

const dateFormatter = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function getSourceClass(source) {
  if (source.includes('전자신문')) return 'source-전자신문';
  if (source.includes('테크레시피')) return 'source-테크레시피';
  if (source.includes('AI타임스')) return 'source-AI타임스';
  if (source.includes('보안뉴스')) return 'source-보안뉴스';
  if (source.includes('Hacker')) return 'source-Hacker';
  if (source.includes('여행신문')) return 'source-여행신문';
  if (source.includes('투어코리아')) return 'source-투어코리아';
  if (source.includes('트래블데일리')) return 'source-트래블데일리';
  if (source.includes('TTL')) return 'source-TTL뉴스';
  if (source.includes('트래비')) return 'source-트래비';
  if (source.includes('인공지능신문')) return 'source-인공지능신문';
  if (source.includes('로봇신문')) return 'source-로봇신문';
  if (source.includes('테크42')) return 'source-테크42';
  if (source.includes('AI포스트')) return 'source-AI포스트';
  if (source.includes('여행레저신문')) return 'source-여행레저신문';
  return '';
}

function createCard(item, index) {
  const date = new Date(item.pubDate);
  const formattedDate = isNaN(date.getTime()) ? '' : dateFormatter.format(date);

  const card = document.createElement('article');
  card.className = 'news-card';

  const imageHtml = item.image
    ? `<div class="card-image" style="background-image: url('${item.image}')"></div>`
    : `<div class="card-image card-image-placeholder"></div>`;

  card.innerHTML = `
    ${imageHtml}
    <div class="card-body">
      <div class="card-header">
        <span class="source-badge ${getSourceClass(item.source)}">${item.source}</span>
        <span class="card-number">#${index + 1}</span>
      </div>
      <h2><a href="${item.link}" target="_blank" rel="noopener noreferrer">${item.title}</a></h2>
      <span class="card-date">${formattedDate}</span>
      ${item.snippet ? `<p class="snippet">${item.snippet}</p>` : ''}
    </div>
  `;
  return card;
}

async function loadNews(endpoint) {
  endpoint = endpoint || TABS[currentTab].endpoint;
  loadingEl.classList.remove('hidden');
  newsContainer.innerHTML = '';

  try {
    const res = await fetch(endpoint);
    const data = await res.json();

    if (data.lastUpdated) {
      lastUpdatedEl.textContent = '마지막 업데이트: ' + dateFormatter.format(new Date(data.lastUpdated));
    }

    if (data.successSources !== undefined) {
      sourceCountEl.textContent = `(${data.successSources}/${data.totalSources} 소스 활성)`;
    }

    if (data.items && data.items.length > 0) {
      data.items.forEach((item, i) => {
        newsContainer.appendChild(createCard(item, i));
      });
    } else {
      newsContainer.innerHTML = '<p class="loading">뉴스를 수집 중입니다. 잠시 후 새로고침해주세요.</p>';
    }
  } catch (err) {
    newsContainer.innerHTML = '<p class="loading">뉴스를 불러올 수 없습니다. 서버 상태를 확인해주세요.</p>';
  } finally {
    loadingEl.classList.add('hidden');
  }
}

function switchTab(category) {
  currentTab = category;
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.category === category);
  });
  document.querySelector('header h1').textContent = TABS[category].title;
  document.querySelector('.subtitle').textContent = TABS[category].subtitle;
  document.getElementById('footer-info').textContent = TABS[category].footerText;
  loadNews(TABS[category].endpoint);
}

async function refreshNews() {
  refreshBtn.disabled = true;
  refreshBtn.textContent = '수집 중...';
  await loadNews(TABS[currentTab].refreshEndpoint);
  refreshBtn.disabled = false;
  refreshBtn.textContent = '새로고침';
}

// 페이지 로드 시 뉴스 불러오기
loadNews();

// 1시간마다 자동 새로고침
setInterval(() => loadNews(TABS[currentTab].endpoint), 3600 * 1000);
