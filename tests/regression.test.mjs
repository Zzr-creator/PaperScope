import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(projectRoot, 'app.js'), 'utf8');

function createElement(id = '') {
  const listeners = new Map();
  const spans = new Map();
  return {
    id,
    value: '',
    checked: false,
    hidden: true,
    disabled: false,
    textContent: '',
    innerHTML: '',
    className: '',
    dataset: {},
    style: {},
    scrollTop: 0,
    isConnected: true,
    listeners,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener(type, handler) { listeners.set(type, handler); },
    querySelector(selector) {
      if (selector === 'span') {
        if (!spans.has(selector)) spans.set(selector, createElement());
        return spans.get(selector);
      }
      return null;
    },
    querySelectorAll() { return []; },
    focus() {},
    select() {},
    setAttribute() {},
    appendChild() {},
    remove() {},
    closest() { return null; },
    scrollIntoView() {}
  };
}

function loadApp() {
  const elements = new Map();
  const noteTextareas = [];
  const storage = new Map();
  const document = {
    activeElement: null,
    body: createElement('body'),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, createElement(id));
      return elements.get(id);
    },
    querySelectorAll(selector) {
      return selector === '[data-note-key]' ? noteTextareas : [];
    },
    querySelector(selector) {
      if (selector === '.library-view') {
        return document.getElementById('modalContent').innerHTML.includes('library-view') ? {} : null;
      }
      return null;
    },
    createElement,
    addEventListener() {},
    execCommand() { return true; }
  };
  const localStorage = {
    fail: false,
    getItem(key) { return storage.get(key) ?? null; },
    setItem(key, value) {
      if (localStorage.fail) throw new Error('storage unavailable');
      storage.set(key, value);
    }
  };
  const context = vm.createContext({
    console,
    URL,
    URLSearchParams,
    AbortController,
    Blob,
    document,
    localStorage,
    navigator: { clipboard: { writeText: async () => {} } },
    performance: { now: () => 0 },
    setTimeout: () => 1,
    clearTimeout() {},
    fetch: async () => { throw new Error('unexpected fetch'); }
  });
  vm.runInContext(`${source}\nglobalThis.__app = {
    state, els, MAX_BASIC_PAGE, MAX_BASIC_RESULTS, PAGE_SIZE, SUBSCRIPTION_PAGE_SIZE,
    buildSearchClause, buildApiUrl, getCitation, bibtexKey, renderPagination, performSearch,
    fetchSubscriptionWindow, subscribeCurrent, checkSubscriptions, openLibrary, openInsights,
    closeModal, normalizePaper, paperKey
  };`, context);
  return { app: context.__app, context, document, localStorage, noteTextareas };
}

function query(topic = 'fixture') {
  return {
    topic,
    perspective: '',
    yearFrom: null,
    yearTo: null,
    language: '',
    type: '',
    openAccess: false,
    expandTerms: false,
    conceptLogic: 'AND',
    excludeTopic: '',
    expandedTerms: [topic]
  };
}

function rawPaper(id, title, date = '2026-12-08', doi = '') {
  return {
    id: `https://openalex.org/W${id}`,
    display_name: title,
    doi: doi ? `https://doi.org/${doi}` : null,
    publication_year: Number(date.slice(0, 4)),
    publication_date: date,
    authorships: [],
    biblio: {},
    open_access: { is_oa: false },
    type: 'article'
  };
}

function response(results, nextCursor = '') {
  return { ok: true, status: 200, json: async () => ({ results, meta: { next_cursor: nextCursor } }) };
}

function modalButton(action, paperKey = '') {
  return { dataset: { modalAction: action, paperKey }, disabled: false, isConnected: true };
}

test('查询提示与 API 使用同一概念解析和布尔检索式', () => {
  const { app } = loadApp();
  const chinese = app.buildSearchClause(query('人工智能 心理治疗'));
  const english = app.buildSearchClause(query('artificial intelligence, psychotherapy'));
  assert.equal(chinese.groupCount, 2);
  assert.equal(english.groupCount, 2);
  assert.match(chinese.search, /人工智能.*AND.*心理治疗/);
  assert.match(english.search, /artificial intelligence.*AND.*psychotherapy/);
  const request = query('artificial intelligence, psychotherapy');
  request.excludeTopic = 'cancer';
  const clause = app.buildSearchClause(request);
  const url = new URL(app.buildApiUrl(request, 1));
  assert.equal(url.searchParams.get('filter'), `title_and_abstract.search:${clause.search}`);
  assert.match(clause.search, /NOT \("cancer"\)/);
});

test('无效或题名不匹配的 DOI 不进入标准引用', () => {
  const { app } = loadApp();
  for (const doiStatus of ['unregistered', 'mismatch']) {
    const paper = app.normalizePaper(rawPaper('1', 'Fixture citation', '2026-12-08', '10.invalid/fixture'));
    paper.doiStatus = doiStatus;
    paper.url = 'https://example.org/record';
    for (const format of ['apa', 'mla', 'gbt', 'bibtex']) {
      assert.doesNotMatch(app.getCitation(paper, format), /10\.invalid\/fixture/i);
    }
  }
  const verified = app.normalizePaper(rawPaper('2', 'Fixture citation', '2026-12-08', '10.valid/fixture'));
  verified.doiStatus = 'verified';
  assert.match(app.getCitation(verified, 'apa'), /https:\/\/doi\.org\/10\.valid\/fixture/);
  assert.match(app.getCitation(verified, 'bibtex'), /doi = \{10\.valid\/fixture\}/);
});

test('中文论文 BibTeX 键稳定且可由 OpenAlex ID 区分', () => {
  const { app } = loadApp();
  const first = app.normalizePaper(rawPaper('100', '中文论文题名'));
  const second = app.normalizePaper(rawPaper('101', '中文论文题名'));
  const firstKey = app.bibtexKey(first);
  assert.equal(app.bibtexKey(first), firstKey);
  assert.notEqual(firstKey, app.bibtexKey(second));
  assert.match(firstKey, /-W100$/);
  assert.match(app.bibtexKey(second), /-W101$/);
});

test('普通分页在第 833 页停止且越界请求不访问 API', async () => {
  const { app, context } = loadApp();
  app.state.total = 50000;
  app.state.page = app.MAX_BASIC_PAGE;
  app.state.papers = Array.from({ length: app.PAGE_SIZE }, () => ({}));
  app.renderPagination();
  assert.match(app.els.pagination.innerHTML, /data-page="834" disabled/);
  assert.match(app.els.pagination.innerHTML, /9,996/);
  app.els.topic.value = 'fixture';
  app.els.conceptLogic.value = 'AND';
  app.els.sortBy.value = 'relevance';
  let requests = 0;
  context.fetch = async () => { requests += 1; return response([]); };
  await app.performSearch(app.MAX_BASIC_PAGE + 1);
  assert.equal(requests, 0);
  assert.match(app.els.toast.textContent, /普通分页/);
});

test('订阅重绘保留笔记草稿，存储失败回滚且成功后才清除草稿', async () => {
  const { app, context, localStorage, noteTextareas } = loadApp();
  const paper = app.normalizePaper(rawPaper('200', 'Note fixture'));
  paper.note = '已保存内容';
  paper.savedAt = '2026-12-08T00:00:00.000Z';
  app.state.library = [paper];
  app.state.subscriptions = [{ id: 'notes', query: query(), lastSeenDate: '2026-12-08', lastCheck: null, newPapers: [], newCount: 0 }];
  context.fetch = async () => response([]);
  app.openLibrary();
  const key = app.paperKey(paper);
  const textarea = { dataset: { noteKey: key }, value: '尚未保存的草稿' };
  noteTextareas.push(textarea);
  app.els.modalContent.listeners.get('input')({ target: { closest: () => textarea } });
  await app.checkSubscriptions({ silent: true });
  assert.match(app.els.modalContent.innerHTML, /尚未保存的草稿/);
  localStorage.fail = true;
  const click = app.els.modalContent.listeners.get('click');
  await click({ target: { closest: () => modalButton('save-note', key) } });
  assert.equal(paper.note, '已保存内容');
  assert.equal(app.state.libraryNoteDrafts.get(key), '尚未保存的草稿');
  assert.match(app.els.toast.textContent, /存储空间不可用/);
  assert.doesNotMatch(app.els.toast.textContent, /阅读笔记已保存/);
  localStorage.fail = false;
  await click({ target: { closest: () => modalButton('save-note', key) } });
  assert.equal(paper.note, '尚未保存的草稿');
  assert.equal(app.state.libraryNoteDrafts.has(key), false);
  assert.equal(app.els.toast.textContent, '阅读笔记已保存');
});

test('订阅跨游标续读，未读完时不推进基准日期', async () => {
  const { app, context } = loadApp();
  const subscription = {
    id: 'cursor', query: query(), lastSeenDate: '2026-12-01', lastCheck: '2026-12-01T00:00:00.000Z',
    newPapers: [], newCount: 0, seenPaperKeys: []
  };
  app.state.subscriptions = [subscription];
  const requestedSearches = [];
  context.fetch = async url => {
    const requestUrl = new URL(url);
    requestedSearches.push(requestUrl.searchParams.get('search'));
    const cursor = requestUrl.searchParams.get('cursor');
    const page = cursor === '*' ? 1 : Number(cursor.split('-')[1]);
    if (cursor === '*') subscription.query.topic = 'changed after first page';
    assert.equal(new URL(url).searchParams.get('page'), null);
    assert.equal(new URL(url).searchParams.get('per-page'), '200');
    assert.equal(new URL(url).searchParams.get('sort'), 'publication_date:desc');
    if (page <= 5) {
      const papers = Array.from({ length: 200 }, (_, index) => rawPaper(String(page * 1000 + index), `Paper ${page}-${index}`));
      return response(papers, `cursor-${page + 1}`);
    }
    return response([rawPaper('older', 'Older paper', '2026-11-01')]);
  };
  await app.checkSubscriptions({ silent: true });
  assert.equal(subscription.lastSeenDate, '2026-12-01');
  assert.equal(subscription.pendingCursor, 'cursor-6');
  assert.equal(subscription.pendingLatestDate, '2026-12-08');
  assert.equal(subscription.newCount, 1000);
  assert.deepEqual(requestedSearches, Array(5).fill('"fixture"'));
  subscription.query.topic = 'fixture';
  await app.checkSubscriptions({ silent: true });
  assert.equal(subscription.lastSeenDate, '2026-12-08');
  assert.equal(subscription.pendingCursor, undefined);
  assert.equal(subscription.newCount, 1000);
  assert.deepEqual([...new Set(requestedSearches)], ['"fixture"']);
});

test('同日延迟收录会提醒，跨页重复 DOI 只计一次', async () => {
  const { app, context } = loadApp();
  app.state.query = query('same day');
  const known = [rawPaper('300', 'Known A', '2026-12-08', '10.test/a'), rawPaper('301', 'Known B', '2026-12-08', '10.test/b')];
  context.fetch = async () => response(known);
  await app.subscribeCurrent();
  const subscription = app.state.subscriptions[0];
  assert.equal(subscription.lastSeenDate, '2026-12-08');
  assert.equal(subscription.seenPaperKeys.length, 2);
  const delayed = rawPaper('302', 'Delayed', '2026-12-08', '10.test/delayed');
  context.fetch = async () => response([known[0], delayed, known[1], delayed]);
  await app.checkSubscriptions({ silent: true });
  assert.equal(subscription.newCount, 1);
  assert.equal(subscription.newPapers.length, 1);
  assert.equal(subscription.newPapers[0].doi, '10.test/delayed');
  await app.checkSubscriptions({ silent: true });
  assert.equal(subscription.newCount, 1);
  assert.equal(subscription.newPapers.length, 1);
});

test('旧图谱响应不能覆盖新查询，并固定每次请求的查询快照', async () => {
  const { app, context } = loadApp();
  const pending = [];
  const urls = [];
  context.fetch = url => {
    urls.push(url);
    return new Promise(resolve => pending.push(resolve));
  };
  app.els.sortBy.value = 'relevance';
  app.state.query = query('old topic');
  const oldRequest = app.openInsights();
  app.state.query = query('new topic');
  const newRequest = app.openInsights();
  pending[1](response([rawPaper('new', 'New graph result')]));
  await newRequest;
  assert.match(app.els.modalContent.innerHTML, /New graph result/);
  pending[0](response([rawPaper('old', 'Old graph result')]));
  await oldRequest;
  assert.match(app.els.modalContent.innerHTML, /New graph result/);
  assert.doesNotMatch(app.els.modalContent.innerHTML, /Old graph result/);
  assert.equal(new URL(urls[0]).searchParams.get('search'), '"old topic"');
  assert.equal(new URL(urls[1]).searchParams.get('search'), '"new topic"');
});
