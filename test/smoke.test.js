const http = require('http');
const { app } = require('../server');

const PORT = 4000;
let server;

function request(path) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${path}`, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch {
          resolve({ status: res.statusCode, body });
        }
      });
    }).on('error', reject);
  });
}

async function runTests() {
  let passed = 0;
  let failed = 0;

  function assert(name, condition) {
    if (condition) {
      console.log(`  PASS: ${name}`);
      passed++;
    } else {
      console.error(`  FAIL: ${name}`);
      failed++;
    }
  }

  // 서버 시작
  await new Promise((resolve) => {
    server = app.listen(PORT, resolve);
  });
  console.log(`테스트 서버 시작 (포트 ${PORT})\n`);

  // 테스트 1: 헬스체크
  console.log('[헬스체크 API]');
  const health = await request('/api/health');
  assert('상태 코드 200', health.status === 200);
  assert('status: ok', health.body.status === 'ok');
  assert('uptime 존재', typeof health.body.uptime === 'number');

  // 테스트 2: 뉴스 API
  console.log('\n[뉴스 API]');
  const news = await request('/api/news');
  assert('상태 코드 200', news.status === 200);
  assert('items 배열 존재', Array.isArray(news.body.items));

  // 테스트 3: 여행 뉴스 API
  console.log('\n[여행 뉴스 API]');
  const travel = await request('/api/travel');
  assert('상태 코드 200', travel.status === 200);
  assert('items 배열 존재', Array.isArray(travel.body.items));

  // 테스트 4: AI 뉴스 API
  console.log('\n[AI 뉴스 API]');
  const ai = await request('/api/ai');
  assert('상태 코드 200', ai.status === 200);
  assert('items 배열 존재', Array.isArray(ai.body.items));

  // 테스트 5: 여행사 뉴스 API
  console.log('\n[여행사 뉴스 API]');
  const agency = await request('/api/agency');
  assert('상태 코드 200', agency.status === 200);
  assert('items 배열 존재', Array.isArray(agency.body.items));

  // 테스트 6: 정적 파일 서빙
  console.log('\n[정적 파일]');
  const index = await request('/');
  assert('상태 코드 200', index.status === 200);
  assert('HTML 응답', typeof index.body === 'string' && index.body.includes('<!DOCTYPE html>'));

  // 결과
  console.log(`\n결과: ${passed} passed, ${failed} failed`);

  server.close();
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('테스트 실행 실패:', err);
  if (server) server.close();
  process.exit(1);
});
