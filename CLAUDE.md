# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

IT 뉴스 대시보드 — 한국 IT 뉴스 5개 소스에서 RSS 피드를 수집하여 최신 12개 기사를 카드 UI로 보여주는 Node.js 웹 앱. 한국어 인터페이스. Render.com에 배포.

## Commands

```bash
npm start       # 서버 실행 (http://localhost:3000)
npm test        # 스모크 테스트 (헬스체크, 뉴스 API, 정적 파일 검증)
npm install     # 의존성 설치
```

## Architecture

**server.js** — 단일 백엔드 파일. 세 가지 역할:
1. RSS 수집: 5개 피드를 `rss-parser`로 파싱 → 기사별 이미지 추출 (content 내 `<img>` 또는 og:image fallback) → `data/news-cache.json`에 캐시
2. 스케줄링: `node-cron`으로 매일 오전 7시 자동 수집 + 서버 시작 시 즉시 1회 수집
3. Express API: `GET /api/news` (캐시 반환), `GET /api/health` (헬스체크), `GET /api/refresh` (즉시 재수집), 정적 파일 서빙

`require.main === module` 가드로 직접 실행과 테스트 import를 분리. `module.exports = { app, fetchAllFeeds }`.

**public/** — 순수 HTML/CSS/JS 프론트엔드. `fetch('/api/news')`로 데이터를 받아 카드 렌더링. 1시간마다 자동 새로고침.

## CI/CD

GitHub Actions (`.github/workflows/ci.yml`):
- main 브랜치 push/PR 시 `npm test` 실행
- 테스트 통과 후 Render Deploy Hook으로 배포 트리거 (시크릿: `RENDER_DEPLOY_HOOK_URL`)

## Key Implementation Details

- 보안뉴스 피드는 EUC-KR 인코딩이므로 `iconv-lite`로 변환 후 `parser.parseString()`으로 파싱. FEEDS 배열의 `encoding` 속성으로 구분.
- 이미지 추출은 2단계: RSS content에서 `<img>` 태그 추출 → 실패 시 기사 URL의 og:image 메타태그 스크래핑.
- 각 피드는 개별 try/catch로 감싸져 있어 하나가 실패해도 나머지 소스는 정상 동작.
- 프론트엔드 날짜 포맷은 `Intl.DateTimeFormat('ko-KR')` 사용.
- 소스별 배지 색상은 CSS 클래스(`.source-전자신문`, `.source-AI타임스` 등)로 구분.
