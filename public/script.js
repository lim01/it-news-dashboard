const newsContainer = document.getElementById('news-container');
const loadingEl = document.getElementById('loading');
const lastUpdatedEl = document.getElementById('last-updated');
const sourceCountEl = document.getElementById('source-count');
const refreshBtn = document.getElementById('refresh-btn');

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
  endpoint = endpoint || '/api/news';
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

async function refreshNews() {
  refreshBtn.disabled = true;
  refreshBtn.textContent = '수집 중...';
  await loadNews('/api/refresh');
  refreshBtn.disabled = false;
  refreshBtn.textContent = '새로고침';
}

// 페이지 로드 시 뉴스 불러오기
loadNews();

// 1시간마다 자동 새로고침
setInterval(() => loadNews(), 3600 * 1000);
