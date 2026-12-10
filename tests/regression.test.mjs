import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = ['evidence-workspace.js', 'app.js']
  .map(file => fs.readFileSync(path.join(projectRoot, file), 'utf8')).join('\n');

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
      if (selector === 'span' || (id === 'searchForm' && selector === '.search-button')) {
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

function loadApp(session = new Map()) {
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
    location: new URL('https://example.org/PaperScope/'),
    sessionStorage: {
      getItem: key => session.get(key) ?? null,
      setItem: (key, value) => session.set(key, value),
      removeItem: key => session.delete(key)
    },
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
    closeModal, normalizePaper, paperKey, restoreSharedSearch, extractDraftTopics, analyzeDraft,
    draftBody, draftSearchPlan, draftEvidence, assessClaimEvidence, checkPublicationIdentity,
    evidenceMaterialType, fetchCitationTrail, addWritingEvidence, outlineEntries, writingOutlineMarkdown,
    draftWritingTargets, analyzePaperWriting, draftRevisionPlan, scopeCitationTrail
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
  app.els.modalContent.listeners.get('input')({ target: { closest: selector => selector === '[data-note-key]' ? textarea : null } });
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
    assert.equal(new URL(url).searchParams.get('per_page'), '100');
    assert.equal(new URL(url).searchParams.get('sort'), 'publication_date:desc');
    if (page <= 5) {
      const papers = Array.from({ length: 100 }, (_, index) => rawPaper(String(page * 1000 + index), `Paper ${page}-${index}`));
      return response(papers, `cursor-${page + 1}`);
    }
    return response([rawPaper('older', 'Older paper', '2026-11-01')]);
  };
  await app.checkSubscriptions({ silent: true });
  assert.equal(subscription.lastSeenDate, '2026-12-01');
  assert.equal(subscription.pendingCursor, 'cursor-6');
  assert.equal(subscription.pendingLatestDate, '2026-12-08');
  assert.equal(subscription.newCount, 500);
  assert.deepEqual(requestedSearches, Array(5).fill('"fixture"'));
  subscription.query.topic = 'fixture';
  await app.checkSubscriptions({ silent: true });
  assert.equal(subscription.lastSeenDate, '2026-12-08');
  assert.equal(subscription.pendingCursor, undefined);
  assert.equal(subscription.newCount, 500);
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
  const cursors = [];
  context.fetch = async url => {
    const cursor = new URL(url).searchParams.get('cursor');
    cursors.push(cursor);
    return cursor === '*' ? response([known[0], delayed], 'second') : response([known[1], delayed]);
  };
  await app.checkSubscriptions({ silent: true });
  assert.equal(subscription.newCount, 1);
  assert.equal(subscription.newPapers.length, 1);
  assert.equal(subscription.newPapers[0].doi, '10.test/delayed');
  await app.checkSubscriptions({ silent: true });
  assert.equal(subscription.newCount, 1);
  assert.equal(subscription.newPapers.length, 1);
  assert.deepEqual(cursors, ['*', 'second', '*', 'second']);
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

test('OpenAlex 日额度、短时限流和订阅鉴权失败各有明确提示', async () => {
  const { app, context } = loadApp();
  app.els.topic.value = 'psychotherapy';
  context.fetch = async () => ({ ok: false, status: 429, json: async () => ({ reason: 'daily_budget' }) });
  await app.performSearch();
  assert.match(app.els.results.innerHTML, /匿名日额度已用完/);
  await app.openInsights();
  assert.match(app.els.modalContent.innerHTML, /匿名日额度已用完/);
  context.fetch = async () => ({
    ok: false, status: 429, headers: new Map([['Retry-After', '2']]),
    json: async () => ({ reason: 'requests_per_second' })
  });
  await app.performSearch();
  assert.match(app.els.results.innerHTML, /2 秒后重试/);
  const subscription = { id: 'keyless', query: query(), lastSeenDate: '2026-12-07' };
  app.state.subscriptions = [subscription];
  context.fetch = async url => new URL(url).searchParams.get('cursor') === '*'
    ? response([rawPaper('first', 'First page')], 'second')
    : { ok: false, status: 401, json: async () => ({}) };
  await app.checkSubscriptions();
  assert.match(subscription.lastError, /需要个人密钥/);
  assert.equal(subscription.lastSeenDate, '2026-12-07');
  assert.match(app.els.toast.textContent, /1 项订阅检查失败/);
});

test('会话密钥可保存、传给三个 OpenAlex 入口并清除', async () => {
  const session = new Map();
  const { app, context, document, localStorage } = loadApp(session);
  app.els.openAlexButton.listeners.get('click')();
  document.getElementById('openAlexKey').value = ' test-key ';
  app.els.modalContent.listeners.get('submit')({ target: { id: 'openAlexKeyForm' }, preventDefault() {} });
  assert.equal([...session.values()][0], 'test-key');
  assert.equal(loadApp(session).app.state.openAlexKey, 'test-key');
  assert.equal(localStorage.getItem('paperscope.openalex-key'), null);
  const requests = [];
  context.fetch = async (url, options) => {
    assert.equal(new URL(url).searchParams.has('api_key'), false);
    requests.push(options.headers.Authorization);
    return response([]);
  };
  app.els.topic.value = 'psychotherapy';
  await app.performSearch();
  await app.openInsights();
  await app.fetchSubscriptionWindow(app.state.query, '');
  assert.deepEqual(requests, Array(3).fill('Bearer test-key'));
  await app.els.modalContent.listeners.get('click')({ target: { closest: () => modalButton('clear-openalex-key') } });
  assert.equal(session.size, 0);
  await app.performSearch();
  assert.equal(requests.at(-1), undefined);
});

test('分享链接复现已执行的查询和排序，不携带密钥或遗留参数', async () => {
  const { app, context } = loadApp(new Map([['paperscope.openalex-key', 'test-key']]));
  context.location = new URL('https://example.org/PaperScope/?obsolete=1#old');
  const requests = [];
  context.fetch = async url => { requests.push(url); return response([]); };
  app.els.topic.value = 'generative AI, psychotherapy';
  app.els.perspective.value = '安全性';
  app.els.yearFrom.value = '2020';
  app.els.yearTo.value = '2025';
  app.els.language.value = 'en';
  app.els.paperType.value = 'review';
  app.els.conceptLogic.value = 'OR';
  app.els.excludeTopic.value = 'cancer';
  app.els.openAccess.checked = true;
  app.els.expandTerms.checked = true;
  app.els.sortBy.value = 'publication_date:desc';
  await app.performSearch();
  app.els.topic.value = 'unsubmitted change';
  let shared;
  context.navigator.clipboard.writeText = async text => { shared = new URL(text); };
  await app.els.shareButton.listeners.get('click')();
  assert.equal(shared.pathname, '/PaperScope/');
  assert.equal(shared.hash, '');
  assert.equal(shared.searchParams.get('topic'), 'generative AI, psychotherapy');
  assert.equal(shared.searchParams.get('perspective'), '安全性');
  assert.equal(shared.searchParams.has('obsolete'), false);
  assert.doesNotMatch(shared.href, /test-key|api_key/);
  context.location = shared;
  await app.restoreSharedSearch();
  assert.equal(requests[0], requests[1]);
});

test('初筛兼容旧收藏，保存失败保留草稿，筛选与导出使用已保存决定', async () => {
  const { app, context, localStorage } = loadApp();
  const first = app.normalizePaper(rawPaper('1', 'First paper'));
  const second = app.normalizePaper(rawPaper('2', 'Second paper'));
  app.state.library = [first, second];
  app.openLibrary();
  assert.match(app.els.modalContent.innerHTML, /待筛（2）/);
  const key = app.paperKey(first);
  const input = app.els.modalContent.listeners.get('input');
  for (const [field, value] of [['status', 'excluded'], ['reason', '  不符合研究对象  ']]) {
    const target = { dataset: { screeningKey: key, screeningField: field }, value };
    input({ target: { closest: selector => selector === '[data-screening-field]' ? target : null } });
  }
  const click = app.els.modalContent.listeners.get('click');
  const event = action => ({ target: { closest: () => modalButton(action, key) } });
  localStorage.fail = true;
  await click(event('save-screening'));
  assert.equal(app.state.library[0].screeningStatus, undefined);
  assert.equal(app.state.screeningDrafts.get(key).status, 'excluded');
  localStorage.fail = false;
  await click(event('save-screening'));
  assert.equal(JSON.parse(localStorage.getItem('paperscope.library.v1'))[0].screeningReason, '不符合研究对象');
  app.els.modalContent.listeners.get('change')({ target: { id: 'screeningFilter', value: 'excluded' } });
  assert.match(app.els.modalContent.innerHTML, /First paper/);
  assert.doesNotMatch(app.els.modalContent.innerHTML, /Second paper/);
  vm.runInContext('downloadText = (filename, text) => { globalThis.csv = text; };', context);
  await click(event('export-library-csv'));
  assert.match(context.csv, /"初筛状态","初筛理由"/);
  assert.match(context.csv, /"排除","不符合研究对象"/);
  assert.match(context.csv, /"待筛",""/);
});

test('研究助手提取中英文话题并仅发送少量主题词，展示摘要原句和来源', async () => {
  const { app, context } = loadApp();
  const chinese = '生成式人工智能能否用于心理治疗？本文比较心理治疗的临床风险和人工智能的应用。';
  assert.ok(app.extractDraftTopics(chinese).includes('心理治疗'));
  assert.ok(app.extractDraftTopics(chinese).includes('生成式人工智能'));
  const draft = 'Generative AI and psychotherapy. This draft addresses generative AI in psychotherapy. Private contact: confidential@example.org.';
  const evidence = { innerHTML: '', textContent: '' };
  const output = { innerHTML: '', querySelector: () => evidence };
  const conclusion = 'Results show that psychotherapy improves patient outcomes.';
  const limitation = 'A limitation is the small sample.';
  const raw = rawPaper('draft-1', 'Psychotherapy and generative AI');
  raw.abstract_inverted_index = {};
  `${conclusion} ${limitation}`.split(' ').forEach((word, index) => {
    (raw.abstract_inverted_index[word] ||= []).push(index);
  });
  context.fetch = async (url, options) => {
    const request = new URL(url);
    const query = request.searchParams.get('filter');
    assert.match(query, /^type:article\|review\|conference-paper\|preprint\|book-chapter,/);
    assert.match(query, /"chatbot\*"|"generative ai"/i);
    assert.match(query, /title_and_abstract\.search\.exact:\("psychotherap\*"/i);
    assert.match(query, / AND /);
    assert.doesNotMatch(query, /confidential@example\.org|This draft addresses/i);
    assert.equal(options.body, undefined);
    return response([raw, rawPaper('irrelevant', 'Unrelated fixture')]);
  };
  await app.analyzeDraft(draft, output);
  assert.match(output.innerHTML, /相关话题/);
  assert.ok(evidence.innerHTML.includes(conclusion));
  assert.ok(evidence.innerHTML.includes(limitation));
  assert.match(evidence.innerHTML, /https:\/\/openalex\.org\/Wdraft-1/);
  assert.doesNotMatch(evidence.innerHTML, /Unrelated fixture/);
});

test('研究助手综合核心主题和具体论点，排除教育结果、问答记录和重复条目', async () => {
  const { app, context } = loadApp();
  const draft = "Writer’s Memo\nEducation and language teaching.\n\n\n\nGenerative AI in psychotherapy\nAI chatbot safety, stigma, emotional dependence and treatment outcomes.\n\nReferences\nUnrelated botany references.";
  const body = app.draftBody(draft);
  assert.doesNotMatch(body, /education|botany/i);
  const plan = app.draftSearchPlan(body, app.extractDraftTopics(body), 'digital literacy');
  assert.equal(plan.queries.length, 4);
  assert.ok(plan.queries.some(query => / AND "digital literacy"/.test(query.search)));
  assert.ok(plan.queries.every(query => /psychotherap\*.* AND .*chatbot\*/.test(query.search)));
  const purpose = 'This study aims to examine the limitations of generative AI in psychotherapy.';
  const actualLimitation = 'A limitation is the lack of long-term follow-up.';
  const works = [
    rawPaper('education', 'Using generative AI for classroom instruction'),
    { ...rawPaper('qa', 'Generative AI and psychotherapy'), type: 'other' },
    rawPaper('purpose', 'Generative AI and psychotherapy: A qualitative review'),
    rawPaper('safety', 'Stigma in large language models for mental health'),
    rawPaper('duplicate', 'Stigma in large language models for mental health'),
    rawPaper('letter', 'A Letter about a generative AI psychotherapy trial')
  ];
  works[2].abstract_inverted_index = {};
  `${purpose} ${actualLimitation}`.split(' ').forEach((word, index) => {
    (works[2].abstract_inverted_index[word] ||= []).push(index);
  });
  const evidence = { innerHTML: '', textContent: '' };
  context.fetch = async url => new URL(url).searchParams.get('filter').includes('digital literacy')
    ? { ok: false, status: 429, json: async () => ({}) } : response(works);
  await app.analyzeDraft(draft, { innerHTML: '', querySelector: () => evidence }, 'digital literacy');
  assert.match(evidence.innerHTML, /部分检索未完成/);
  assert.doesNotMatch(evidence.innerHTML, /classroom|>Generative AI and psychotherapy<|This study aims|A Letter about/);
  assert.match(evidence.innerHTML, /局限与未来研究<\/strong><\/p><blockquote>A limitation is the lack/);
  assert.equal(evidence.innerHTML.match(/Stigma in large language models for mental health/g).length, 1);
});

test('研究助手在取消后不呈现旧结果，并在 API 失败时保留本地话题', async () => {
  const { app, context } = loadApp();
  let resolveRequest;
  context.fetch = () => new Promise(resolve => { resolveRequest = resolve; });
  const evidence = { innerHTML: '', textContent: '' };
  const output = { innerHTML: '', querySelector: () => evidence };
  const draft = 'Climate change and urban heat islands.';
  const pending = app.analyzeDraft(draft, output);
  app.closeModal();
  resolveRequest(response([rawPaper('draft-2', 'Climate change')]));
  await pending;
  assert.equal(evidence.innerHTML, '');
  context.fetch = async () => ({ ok: false, status: 429, json: async () => ({ reason: 'daily_budget' }) });
  await app.analyzeDraft(draft, output);
  assert.match(output.innerHTML, /climate change/);
  assert.match(evidence.textContent, /匿名日额度已用完/);
});

test('中文草稿会补查英文主题词，结果稀少时才发出单主题请求', async () => {
  const { app, context } = loadApp();
  const draft = '城市树冠覆盖和不透水地面如何影响夏季热岛效应？研究比较城区空气温度。';
  const queries = [];
  const mainPaper = rawPaper('canopy', 'Tree canopy and urban heat');
  const relatedPaper = rawPaper('heat', 'Urban heat in summer');
  context.fetch = async url => {
    const filter = new URL(url).searchParams.get('filter');
    queries.push(filter);
    if (filter.includes(' AND ')) return response([mainPaper]);
    return response([mainPaper, relatedPaper, rawPaper('unrelated', 'Rural economics')]);
  };
  const evidence = { innerHTML: '', textContent: '' };
  await app.analyzeDraft(draft, { innerHTML: '', querySelector: () => evidence });
  assert.equal(queries.length, 3);
  assert.match(queries[0], /城市热岛.* AND .*树冠覆盖/);
  assert.match(queries[1], /urban heat.* AND .*tree canopy/);
  assert.doesNotMatch(queries[2], / AND /);
  assert.ok(evidence.innerHTML.indexOf('Tree canopy and urban heat') < evidence.innerHTML.indexOf('Urban heat in summer'));
  assert.match(evidence.innerHTML, /仅匹配一个核心概念/);
  assert.doesNotMatch(evidence.innerHTML, /Rural economics/);
});

test('研究助手用 300 组固定种子候选顺序对拍完整匹配、去重和排除规则', () => {
  const { app } = loadApp();
  const scenarios = [
    ['城市树冠覆盖缓解热岛效应', 'Tree canopy and urban heat', 'Urban heat at night'],
    ['锂离子电池回收工艺', 'Lithium-ion battery recycling', 'Lithium-ion battery chemistry'],
    ['提取练习和长期记忆', 'Retrieval practice and memory retention', 'Retrieval practice in class']
  ];
  let seed = 1729;
  let checked = 0;
  for (const [text, full, partial] of scenarios) {
    const plan = app.draftSearchPlan(text, app.extractDraftTopics(text), '');
    const works = [
      rawPaper('1', full, '2025-01-01', '10.test/full'),
      rawPaper('2', full),
      rawPaper('3', partial),
      rawPaper('4', 'An unrelated economics article'),
      { ...rawPaper('5', full), type: 'other' }
    ].map(app.normalizePaper);
    for (let trial = 0; trial < 100; trial += 1) {
      const shuffled = [...works];
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const other = seed % (index + 1);
        [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
      }
      const ranked = JSON.parse(JSON.stringify(app.draftEvidence(shuffled, plan)
        .map(item => [item.paper.title, item.relatedOnly])));
      assert.deepEqual(ranked, [[full, false], [partial, true]]);
      checked += 1;
    }
  }
  assert.equal(checked, 300);
});

const associationClaim = 'Chatbot use is associated with higher emotional dependence.';
const positiveFinding = 'Results showed that chatbot use was associated with higher emotional dependence.';
const negativeFinding = 'Results showed that chatbot use was associated with lower emotional dependence.';

test('逐句证据保持摘要原句并识别方法和样本', () => {
  const { app } = loadApp();
  const paper = app.normalizePaper(rawPaper(901, 'Chatbot use and emotional dependence'));
  paper.abstract = `We conducted an online survey. The sample included 250 participants. ${positiveFinding}`;
  const result = app.assessClaimEvidence(associationClaim, { paper, excerpts: [] });
  assert.equal(result.relation, 'support');
  assert.equal(result.snippet, positiveFinding);
  assert.equal(result.sample, 'The sample included 250 participants.');
  assert.equal(result.method, 'We conducted an online survey.');
});

for (const [name, claim, abstract, expected, relatedOnly = false, type = 'article'] of [
  ['相反方向', associationClaim, negativeFinding, 'counter'],
  ['相关性不升级为因果', 'Chatbot use causes higher emotional dependence.', positiveFinding, 'insufficient'],
  ['研究人群缺失', 'Chatbot use is associated with higher emotional dependence in adolescents.', positiveFinding, 'insufficient'],
  ['不明确的工具类别', 'Generative AI chatbot use is associated with higher emotional dependence.', positiveFinding, 'insufficient'],
  ['高频使用条件缺失', 'Frequent chatbot use is associated with higher emotional dependence.', positiveFinding, 'insufficient'],
  ['长期随访条件缺失', 'Long-term chatbot use is associated with higher emotional dependence.', positiveFinding, 'insufficient'],
  ['比较对象缺失', 'Chatbot use is associated with higher emotional dependence compared with therapy.', positiveFinding, 'insufficient'],
  ['没有摘要', associationClaim, '', 'insufficient'],
  ['只匹配一个概念', associationClaim, positiveFinding, 'background', true],
  ['章节只提供背景', associationClaim, positiveFinding, 'background', false, 'book-chapter'],
  ['摘要只描述研究问题', associationClaim, 'We investigate chatbot use and emotional dependence.', 'background'],
  ['效应不显著', associationClaim, 'Results showed no higher emotional dependence with chatbot use.', 'insufficient'],
  ['互相冲突的发现', associationClaim, `${positiveFinding} ${negativeFinding}`, 'insufficient'],
  ['方向描述属于使用强度', associationClaim, 'Results showed that higher chatbot use was associated with emotional dependence.', 'insufficient'],
  ['结果句缺失对应干预', associationClaim, 'Results showed higher emotional dependence after workplace stress.', 'insufficient'],
  ['中文方向可对照', '聊天机器人使用与更高的情感依赖相关。', '结果表明，聊天机器人使用与更高的情感依赖相关。', 'support'],
  ['可提取预设话题外的暴露和结果', 'Exposure to indoor air pollution is associated with lower lung function.',
    'Results showed that indoor air pollution was associated with lower lung function.', 'support'],
  ['通用规则排除不同暴露', 'Exposure to indoor air pollution is associated with lower lung function.',
    'Results showed that outdoor pollen was associated with lower lung function.', 'insufficient']
]) {
  test(`逐句证据 · ${name}`, () => {
    const { app } = loadApp();
    const paper = app.normalizePaper({ ...rawPaper(901, 'Chatbot use and emotional dependence'), type });
    paper.abstract = abstract;
    assert.equal(app.assessClaimEvidence(claim, { paper, excerpts: [], relatedOnly }).relation, expected);
  });
}

test('身份核对区分期刊来源匹配、近似题名、刊名冲突及无 DOI 条目', async () => {
  const { app, context } = loadApp();
  const paper = app.normalizePaper({
    ...rawPaper(11, 'Chatbot use and emotional dependence', '2025-02-01', '10.1234/study'),
    primary_location: { source: { display_name: 'Journal of Research & Evidence', type: 'journal', issn: ['1234-5678'] } }
  });
  const registry = {
    title: [paper.title], 'container-title': ['J. Res. Evid.'], ISSN: ['12345678'], type: 'journal-article'
  };
  const requests = [];
  context.fetch = async url => {
    requests.push(url);
    return { ok: true, json: async () => ({ message: registry }) };
  };
  assert.equal((await app.checkPublicationIdentity(paper)).status, 'venue-match');
  assert.match(requests[0], /^https:\/\/api\.crossref\.org\/works\//);
  registry.ISSN = [];
  registry['container-title'] = ['Journal of Research &amp; Evidence'];
  const decoded = await app.checkPublicationIdentity(paper);
  assert.equal(decoded.status, 'venue-match');
  assert.equal(decoded.venue, 'Journal of Research & Evidence');
  registry['container-title'] = ['J. Res. Evid.'];
  assert.equal((await app.checkPublicationIdentity(paper)).status, 'venue-mismatch');
  registry.title = ['Chatbot use and emotional dependence in adolescents'];
  assert.equal((await app.checkPublicationIdentity(paper)).status, 'title-similar');
  registry.title = ['A different paper about weather forecasting'];
  assert.equal((await app.checkPublicationIdentity(paper)).status, 'title-mismatch');
  assert.equal((await app.checkPublicationIdentity({ ...paper, doi: '' })).status, 'missing');
  assert.equal(requests.length, 5);
  assert.equal(app.evidenceMaterialType({ ...paper, type: 'other', source: 'AskTrip' }), '疑似问答材料');
});

test('Crossref 无记录时使用 DataCite 核对存档预印本', async () => {
  const { app, context } = loadApp();
  const paper = app.normalizePaper(rawPaper(11, 'Study preprint', '2025-02-01', '10.1234/preprint'));
  const requests = [];
  context.fetch = async url => {
    requests.push(url);
    if (requests.length === 1) return { ok: false, status: 404 };
    return { ok: true, json: async () => ({ data: { attributes: {
      titles: [{ title: 'Study preprint' }], publisher: { name: 'Public Research Archive' },
      types: { resourceTypeGeneral: 'Preprint' }
    } } }) };
  };
  const result = await app.checkPublicationIdentity(paper);
  assert.equal(result.status, 'title-match');
  assert.equal(result.registry, 'DataCite');
  assert.equal(result.type, 'preprint');
  assert.equal(result.venue, '');
  assert.match(requests[1], /^https:\/\/api\.datacite\.org\/dois\//);
});

test('双向引用去重并保留已成功返回的一侧', async () => {
  const { app, context } = loadApp();
  const paper = app.normalizePaper({
    ...rawPaper(100, 'Seed'),
    referenced_works: ['https://openalex.org/W102', 'W102', 'W101', 'not a work']
  });
  const filters = [];
  let failCitations = false;
  context.fetch = async url => {
    const params = new URL(url).searchParams;
    const filter = params.get('filter');
    filters.push(filter);
    if (filter === 'ids.openalex:W102|W101') return response([rawPaper(101, 'First'), rawPaper(102, 'Second')]);
    assert.equal(filter, 'cites:W100');
    assert.equal(params.get('sort'), 'publication_date:desc');
    return failCitations ? { ...response([]), ok: false, status: 503 }
      : response([rawPaper(103, 'Follow-up'), rawPaper(103, 'Follow-up')]);
  };
  let groups = await app.fetchCitationTrail(paper);
  assert.deepEqual(filters, ['ids.openalex:W102|W101', 'cites:W100']);
  assert.deepEqual(Array.from(groups[0].records, entry => entry.title), ['Second', 'First']);
  assert.deepEqual(Array.from(groups[1].records, entry => entry.title), ['Follow-up']);
  failCitations = true;
  groups = await app.fetchCitationTrail(paper);
  assert.equal(groups[0].records.length, 2);
  assert.match(groups[1].error, /503/);
});

test('写作提纲按论点保留摘录及限制，去重参考文献和待核 DOI', () => {
  const { app, localStorage } = loadApp();
  const paper = app.normalizePaper(rawPaper(901, 'Chatbot evidence', '2025-02-01', '10.1234/evidence'));
  const assessment = { relation: 'support', snippet: positiveFinding, reason: '请核对样本与比较组。' };
  assert.equal(app.addWritingEvidence(associationClaim, paper, assessment), true);
  assert.equal(app.addWritingEvidence(associationClaim.toUpperCase(), paper, assessment), true);
  assert.equal(app.addWritingEvidence('另一条论点', paper, { relation: 'background' }, { status: 'title-mismatch' }), true);
  assert.equal(app.outlineEntries().length, 2);
  localStorage.fail = true;
  assert.equal(app.addWritingEvidence('第三个论点', paper), false);
  const rows = app.outlineEntries();
  assert.equal(rows.length, 2);
  const apa = app.writingOutlineMarkdown(rows, 'apa');
  assert.match(apa, /摘录 · Results showed/);
  assert.match(apa, /使用限制 · 请核对样本与比较组/);
  assert.match(apa, /## 另一条论点/);
  assert.match(apa, /## 参考文献\n\n1\. \(2025\)\. Chatbot evidence\./);
  assert.doesNotMatch(apa, /10\.1234\/evidence|\n2\./);
  assert.match(app.writingOutlineMarkdown(rows, 'gbt'), /Chatbot evidence\\\[J\\\]/);
});

const draftReplacement = 'Generative AI chatbots can never replace professional psychotherapy.';
const trialResult = 'Results: Chatbot users showed significantly greater reductions in symptoms of MDD (score: 6.13 versus 2.63) at follow-up.';
const trialAbstract = `Methods: We conducted a randomized trial of 210 adults. Participants were randomly assigned to a 4-week chatbot intervention or a waitlist. Participants were stratified using screening results: 210 had symptoms. ${trialResult} Conclusions: The findings support further evaluation.`;

test('整篇分析把随机试验接到替代论点，引用结果并保留对照和时长', async () => {
  const { app, context } = loadApp();
  const paper = rawPaper(801, 'Randomized trial of a generative AI chatbot for mental health treatment');
  paper.abstract_inverted_index = {};
  trialAbstract.split(' ').forEach((word, index) => {
    (paper.abstract_inverted_index[word] ||= []).push(index);
  });
  const draft = `Generative AI and psychotherapy\n\n${draftReplacement}\n\nReferences\nCaffeine improves memory retention.`;
  const evidence = { innerHTML: '', textContent: '' };
  context.fetch = async (url, options) => {
    assert.doesNotMatch(url, /never|Caffeine|professional psychotherapy/i);
    assert.equal(options.body, undefined);
    return response([paper]);
  };
  await app.analyzeDraft(draft, { innerHTML: '', querySelector: () => evidence });
  assert.match(evidence.innerHTML, /写作修改方案/);
  assert.match(evidence.innerHTML, /区分研究疗效与独立替代/);
  assert.match(evidence.innerHTML, /等待名单/);
  assert.match(evidence.innerHTML, /4-week/);
  assert.match(evidence.innerHTML, /治疗直接比较/);
  assert.match(evidence.innerHTML, /稿件第 2 段/);
  assert.ok(evidence.innerHTML.includes(trialResult));
  assert.doesNotMatch(evidence.innerHTML, /Caffeine/);
});

test('未来假设和无显著改善的试验不被当作已观察到的临床获益', () => {
  const { app } = loadApp();
  const paper = app.normalizePaper(rawPaper(802, 'Randomized trial of a generative AI chatbot for mental health'));
  const targets = app.draftWritingTargets(draftReplacement);
  const methods = 'Methods: In a randomized trial, 120 adults were assigned to the chatbot or a waitlist.';
  paper.abstract = `${methods} We investigate whether chatbot use is associated with reduced depressive symptoms.`;
  assert.notEqual(app.analyzePaperWriting({ paper }, targets).action, '区分研究疗效与独立替代');
  paper.abstract = `${methods} Results: No significant difference in depression symptoms was found between groups.`;
  const writing = app.analyzePaperWriting({ paper }, targets);
  assert.equal(writing.trial.findings, 'null');
  assert.match(writing.advice, /组间比较未达到统计显著/);
  assert.doesNotMatch(writing.advice, /干预组改善更多/);
});

test('选择因果句时定位用户所选原文并提示自行选择的使用频率', () => {
  const { app } = loadApp();
  const claim = 'Frequent chatbot use causes higher emotional dependence in the long term.';
  const paper = app.normalizePaper(rawPaper(803, 'Psychosocial effects of frequent chatbot use'));
  paper.abstract = 'Methods: We conducted a four-week randomized experiment of conversation formats. Results: Voluntary chatbot use was associated with higher emotional dependence.';
  const targets = app.draftWritingTargets(`Background.\n\n${claim}`, claim);
  const writing = app.analyzePaperWriting({ paper }, targets);
  assert.equal(writing.target.text, claim);
  assert.equal(writing.target.paragraph, 2);
  assert.equal(writing.action, '收窄因果或长期结论');
  assert.match(writing.advice, /自行选择/);
  assert.match(writing.quote, /Voluntary chatbot use was associated/);
});

test('非预设领域中文稿按词语对应研究，未提供摘要的文献不给效果结论', () => {
  const { app } = loadApp();
  const targets = app.draftWritingTargets('背景介绍\n\n城市树冠覆盖能够降低城区气温。\n\n锂电池回收可以减少材料损失。');
  const paper = app.normalizePaper(rawPaper(804, '城市树冠覆盖和城区气温的观测研究'));
  paper.abstract = '结果显示，树冠覆盖地区的城区气温下降。';
  let writing = app.analyzePaperWriting({ paper }, targets);
  assert.equal(writing.target.text, '城市树冠覆盖能够降低城区气温。');
  assert.equal(writing.target.paragraph, 2);
  assert.match(writing.quote, /城区气温下降/);
  paper.abstract = '';
  writing = app.analyzePaperWriting({ paper }, targets);
  assert.equal(writing.action, '先查原文');
  assert.equal(writing.quote, '');
  assert.equal(writing.priority, 0);
});

test('修改方案按不同稿件原句去重并优先列出较大的论证问题', () => {
  const { app } = loadApp();
  const make = (text, priority) => ({ writing: { target: { text }, priority } });
  const plan = app.draftRevisionPlan([make('疗效', 3), make('依赖', 4), make('疗效', 5), make('背景', 1)]);
  assert.deepEqual(Array.from(plan), [2, 1]);
  const ranked = app.draftRevisionPlan([{ ...make('疗效', 5), paper: { type: 'preprint' } },
    { ...make('疗效', 5), paper: { type: 'article' } }]);
  assert.deepEqual(Array.from(ranked), [1]);
});

test('整篇分析对比匹配论点的结果方向，提示补强证据或引入反方', () => {
  const { app } = loadApp();
  const targets = app.draftWritingTargets(`Study introduction.\n\n${associationClaim}\n\nTree canopy is associated with lower air temperature.`);
  const paper = app.normalizePaper(rawPaper(805, 'Chatbot use and emotional dependence'));
  paper.abstract = positiveFinding;
  const supportive = app.analyzePaperWriting({ paper }, targets);
  assert.equal(supportive.target.text, associationClaim);
  assert.equal(supportive.relation, 'support');
  assert.equal(supportive.action, '补强现有论点');
  paper.abstract = negativeFinding;
  const conflicting = app.analyzePaperWriting({ paper }, targets);
  assert.equal(conflicting.relation, 'counter');
  assert.equal(conflicting.action, '加入反方证据');
  assert.equal(conflicting.quote, negativeFinding);
});

const structuredTrialMethods = 'Methods: We conducted a national randomized controlled trial of adults (N=210). Participants were randomly assigned to a 4-week chatbot intervention (N=106) or waitlist control (N=104). Waitlisted controls gained app access after 8 weeks. Primary outcomes were depressive symptoms at postintervention (4 weeks) and follow-up (8 weeks). Secondary outcomes included therapeutic alliance.';
const structuredTrialResults = 'Results: Chatbot users showed significantly greater reductions in depressive symptoms than controls. Participants rated the therapeutic alliance as comparable to that of human therapists.';

test('分开提取样本、分组、干预时长、测量时点和次要结局', () => {
  const { app } = loadApp();
  const paper = app.normalizePaper(rawPaper(901, 'Randomized trial of a generative AI chatbot for mental health'));
  paper.abstract = `${structuredTrialMethods} ${structuredTrialResults}`;
  const writing = app.analyzePaperWriting({ paper }, app.draftWritingTargets(draftReplacement));
  assert.equal(writing.trial.sample, '210');
  assert.equal(writing.trial.population, '成人');
  assert.deepEqual(Array.from(writing.trial.comparators), ['等待名单']);
  assert.deepEqual(Array.from(writing.trial.intervention), ['4周']);
  assert.deepEqual(Array.from(writing.trial.assessment), ['4周', '8周']);
  assert.deepEqual(Array.from(writing.trial.outcomeLabels), ['抑郁症状']);
  assert.equal(writing.trial.chatbotImprovement, true);
  assert.match(writing.advice, /替代能力需另行与治疗师实施的心理治疗直接比较/);
  assert.match(writing.advice, /治疗联盟是次要结局/);
  assert.match(writing.advice, /抑郁症状在干预组改善更多/);
  assert.equal(writing.relation, '');
});

test('成果混合时保留两个结果和各自的指标', () => {
  const { app } = loadApp();
  const paper = app.normalizePaper(rawPaper(902, 'Randomized trial of a generative AI chatbot for mental health'));
  paper.abstract = `${structuredTrialMethods} ${structuredTrialResults} The groups showed no significant difference in anxiety symptoms.`;
  const writing = app.analyzePaperWriting({ paper }, app.draftWritingTargets(draftReplacement));
  assert.equal(writing.trial.findings, 'mixed');
  assert.deepEqual(Array.from(writing.trial.nullLabels), ['焦虑症状']);
  assert.match(writing.trial.nullQuote, /no significant difference in anxiety/);
  assert.match(writing.advice, /抑郁症状在干预组改善更多.*焦虑症状的组间差异未达到统计显著/);
});

test('真人对照无显著差异时提示查等效界值，不能归为相同疗效', () => {
  const { app } = loadApp();
  const paper = app.normalizePaper(rawPaper(903, 'Randomized trial of a generative AI chatbot for mental health'));
  paper.abstract = 'Methods: Adults were randomly assigned to a chatbot intervention or therapist-delivered psychotherapy. Results: Depression symptoms did not differ between groups.';
  const writing = app.analyzePaperWriting({ paper }, app.draftWritingTargets(draftReplacement));
  assert.deepEqual(Array.from(writing.trial.comparators), ['治疗师实施的心理治疗']);
  assert.match(writing.advice, /组间比较未达到统计显著/);
  assert.match(writing.advice, /预设等效或非劣效界值、效应区间/);
  assert.doesNotMatch(writing.advice, /另行与治疗师/);
});

test('弃用背景和结论中的臆测，识别对照组获益方向', () => {
  const { app } = loadApp();
  const paper = app.normalizePaper(rawPaper(904, 'Randomized trial of a generative AI chatbot for mental health'));
  const targets = app.draftWritingTargets(draftReplacement);
  paper.abstract = 'Background: A past waitlist trial showed greater reductions in depression symptoms. Methods: We randomly assigned participants to different forms of interaction. Conclusions: A chatbot might improve depression symptoms.';
  assert.equal(app.analyzePaperWriting({ paper }, targets).trial, null);
  paper.abstract = `${structuredTrialMethods} Results: The chatbot group experienced lower depression symptoms at follow-up.`;
  assert.equal(app.analyzePaperWriting({ paper }, targets).trial, null);
  paper.abstract = 'Methods: We randomly assigned patients to the chatbot intervention or therapist-delivered psychotherapy. Results: The therapist group showed greater reductions in depression symptoms than the chatbot group.';
  const writing = app.analyzePaperWriting({ paper }, targets);
  assert.equal(writing.trial.chatbotImprovement, false);
  assert.doesNotMatch(writing.advice, /干预组改善更多/);
});

test('同一句里方向不同的结果按各自指标解释', () => {
  const { app } = loadApp();
  const paper = app.normalizePaper(rawPaper(905, 'Randomized trial of a generative AI chatbot for mental health'));
  paper.abstract = `${structuredTrialMethods} Results: Chatbot users showed greater reductions in depressive symptoms than controls, whereas anxiety symptoms did not differ between groups.`;
  const writing = app.analyzePaperWriting({ paper }, app.draftWritingTargets(draftReplacement));
  assert.equal(writing.trial.findings, 'mixed');
  assert.deepEqual(Array.from(writing.trial.outcomeLabels), ['抑郁症状']);
  assert.deepEqual(Array.from(writing.trial.nullLabels), ['焦虑症状']);
});

test('比较不同试验设计时优先直接比较的证据', () => {
  const { app } = loadApp();
  const target = { text: draftReplacement, paragraph: 1 };
  const plan = app.draftRevisionPlan([
    { paper: { type: 'article' }, writing: { priority: 5, target, trial: { comparators: ['等待名单'] } } },
    { paper: { type: 'article' }, writing: { priority: 5, target, trial: { comparators: ['治疗师实施的心理治疗'] } } }
  ]);
  assert.deepEqual(Array.from(plan), [1]);
});

test('中文社科稿按政策与结果两条线检索英文文献，单主题作品作为补充', () => {
  const { app } = loadApp();
  const draft = '提高最低工资会影响低工资劳动者的就业。';
  const plan = app.draftSearchPlan(draft, app.extractDraftTopics(draft), '');
  assert.match(plan.queries[0].search, /最低工资.* AND .*就业/);
  assert.match(plan.queries[1].search, /minimum wage.* AND .*employment/);
  const papers = [
    rawPaper(1001, 'Unemployment effects of minimum wage policies'),
    { ...rawPaper(1002, 'Minimum wage and employment: a historical study'), type: 'book' },
    rawPaper(1003, 'Minimum wage policy and consumer prices'),
    rawPaper(1004, 'Employment during the Industrial Revolution')
  ].map(app.normalizePaper);
  const results = Array.from(app.draftEvidence(papers, plan), ({ paper, relatedOnly }) => [paper.title, relatedOnly]);
  assert.deepEqual(results, [
    ['Unemployment effects of minimum wage policies', false],
    ['Minimum wage and employment: a historical study', false],
    ['Minimum wage policy and consumer prices', true]
  ]);
});

test('自然科学检索同时匹配材料与测量对象，捕捉缩写以外的结果', () => {
  const { app } = loadApp();
  const draft = '钙钛矿太阳能电池在潮湿环境下的稳定性。';
  const plan = app.draftSearchPlan(draft, app.extractDraftTopics(draft), '');
  assert.ok(plan.queries.some(query => /perovskite.* AND .*stability/.test(query.search)));
  const papers = [
    rawPaper(1010, 'The history of solar technology'),
    rawPaper(1011, 'Moisture degradation of perovskite photovoltaic devices'),
    rawPaper(1012, 'Humidity stability of standard silicon cells'),
    rawPaper(1013, 'The band gap of a perovskite solar cell')
  ].map(app.normalizePaper);
  assert.deepEqual(Array.from(app.draftEvidence(papers, plan), item => [item.paper.id, item.relatedOnly]), [
    ['https://openalex.org/W1011', false], ['https://openalex.org/W1013', true]
  ]);
});

test('人文学科证据能跨语定位到对应史料问题，并给出合适使用范围', () => {
  const { app } = loadApp();
  const draft = '殖民历史地图反映边界。\n\n口述历史能揭示社群如何建构集体记忆。';
  const paper = app.normalizePaper(rawPaper(1020, 'Oral testimony and collective memory in former industrial communities'));
  paper.abstract = 'We analysed oral history interviews and archival sources. Results show that collective memory emerged from conflicting narratives.';
  const writing = app.analyzePaperWriting({ paper }, app.draftWritingTargets(draft));
  assert.equal(writing.target.paragraph, 2);
  assert.match(writing.relevance, /口述历史、集体记忆/);
  assert.equal(writing.action, '补充史料与解释');
  assert.match(writing.advice, /其他社群或时期/);
});

test('科学摘要保留小数及组间结果的完整原句', () => {
  const { app } = loadApp();
  const paper = app.normalizePaper(rawPaper(1021, 'The effects of urban tree canopy on air temperature'));
  paper.abstract = 'Methods: Measurements were taken in two cities. Results show that canopy reduced air temperature by 2.4 °C during summer.';
  const text = '城市树冠覆盖能降低城区气温。';
  const result = app.draftEvidence([paper], app.draftSearchPlan(text, app.extractDraftTopics(text), ''))[0];
  assert.match(result.excerpts[0].text, /2\.4 °C during summer\.$/);
});

test('用户限定鱼类时排除鼠类、混合对象、鱼油和对象未确认的结果', () => {
  const { app } = loadApp();
  const text = '微塑料暴露会加剧鱼类的氧化应激。';
  const plan = app.draftSearchPlan(text, app.extractDraftTopics(text), '');
  assert.ok(plan.queries.some(query => /microplastic.* AND .*oxidative stress.* AND .*fish/.test(query.search)));
  const fish = app.normalizePaper(rawPaper(1030, 'Oxidative stress in zebrafish exposed to microplastics'));
  fish.abstract = 'Results show that microplastic exposure increased oxidative stress in zebrafish.';
  const rats = app.normalizePaper(rawPaper(1031, 'Oxidative stress in rats exposed to microplastics'));
  rats.abstract = 'Results show that microplastic exposure increased oxidative stress in rats.';
  const records = [rats, ...[
    'Oxidative stress in C57BL/6 mice exposed to microplastics',
    'Oxidative stress induced by microplastics in zebrafish and mice',
    'Effect of fish oil on microplastic-related oxidative stress',
    'Assessment of Human Exposure Risk From Microplastic Contamination in Commercially Important Fish Species',
    'How to reduce human microplastic exposure risks through optimized consumption choices of fish from seawater?',
    'Oxidative stress in shellfish exposed to microplastics',
    'Microplastic exposure and oxidative stress in a laboratory model'
  ].map((title, index) => app.normalizePaper(rawPaper(1032 + index, title))), fish];
  const items = app.draftEvidence(records, plan);
  assert.equal(plan.studyScope.label, '鱼类');
  assert.equal(items.length, 1);
  assert.equal(items[0].paper.id, fish.id);
  assert.equal(items[0].relatedOnly, false);
  const writing = app.analyzePaperWriting({ paper: rats }, app.draftWritingTargets(text));
  assert.equal(writing.action, '继续查找范围内证据');
  assert.equal(writing.target, undefined);
  assert.equal(writing.quote, '');
});

test('具体物种优先，题名或摘要可用同一物种的学名确认', () => {
  const { app } = loadApp();
  const draft = '微塑料对斑马鱼氧化应激的影响。';
  const plan = app.draftSearchPlan(draft, app.extractDraftTopics(draft), '');
  const records = [
    rawPaper(1050, 'Oxidative stress and microplastics in carp'),
    rawPaper(1051, 'Microplastic toxicity in Danio rerio: oxidative stress'),
    rawPaper(1052, 'Microplastics and oxidative stress in a freshwater model'),
    rawPaper(1053, 'Microplastic toxicity across zebrafish and tilapia')
  ].map(app.normalizePaper);
  records[2].abstract = 'Methods: Danio rerio were exposed to microplastics. We measured oxidative stress.';
  assert.equal(plan.studyScope.label, '斑马鱼');
  assert.deepEqual(Array.from(app.draftEvidence(records, plan), ({ paper }) => paper.id).sort(), [records[1].id, records[2].id]);
});

test('主检索和补查都坚持对象限定，空结果不展示跨物种证据', async () => {
  const { app, context } = loadApp();
  const draft = '微塑料对鱼类氧化应激的影响。';
  const evidence = { innerHTML: '', textContent: '' };
  const requests = [];
  context.fetch = async url => {
    const query = new URL(url).searchParams.get('filter');
    requests.push(query);
    return response([rawPaper(1060, 'Microplastics and oxidative stress in mice')]);
  };
  await app.analyzeDraft(draft, { innerHTML: '', querySelector: () => evidence });
  assert.ok(requests.length > 1);
  assert.ok(requests.every(query => /fish|鱼类/.test(query) && query.includes(' AND ')));
  assert.match(evidence.innerHTML, /未找到可确认研究对象为「鱼类」/);
  assert.doesNotMatch(evidence.innerHTML, /mice|小鼠|写作修改方案/);
});

test('选句优先采用本句的研究对象，引用推荐沿用相同范围', () => {
  const { app } = loadApp();
  const claim = '鱼类微塑料氧化应激。';
  const plan = app.draftSearchPlan(`${claim}\n小鼠氧化应激的研究`, app.extractDraftTopics(claim), '', claim);
  const records = [
    rawPaper(1070, 'Oxidative stress after microplastic exposure in zebrafish'),
    rawPaper(1071, 'Oxidative stress in mice'),
    rawPaper(1072, 'Microplastics and oxidative stress')
  ].map(app.normalizePaper);
  const [group] = app.scopeCitationTrail([{ count: 8, records }], plan.studyScope);
  assert.equal(plan.studyScope.label, '鱼类');
  assert.deepEqual(Array.from(group.records, paper => paper.id), [records[0].id]);
  assert.equal(group.count, undefined);
});

test('人文社科与临床稿件限定青少年时排除成人和未区分的混合样本', () => {
  const { app } = loadApp();
  const draft = '最低工资政策对青少年就业的影响。';
  const plan = app.draftSearchPlan(draft, app.extractDraftTopics(draft), '');
  const records = [
    rawPaper(1080, 'Minimum wage and employment among adolescents'),
    rawPaper(1081, 'Minimum wage and employment among adults'),
    rawPaper(1082, 'Minimum wage and employment of adolescents and adults')
  ].map(app.normalizePaper);
  assert.equal(plan.studyScope.label, '青少年');
  assert.deepEqual(Array.from(app.draftEvidence(records, plan), item => item.paper.id), [records[0].id]);
});

test('词表外英文论点按对象和结果生成检索式', () => {
  const { app } = loadApp();
  const text = 'Riparian buffers can reduce nitrate delivery to streams.';
  const plan = app.draftSearchPlan(text, app.extractDraftTopics(text), '');
  assert.match(plan.queries[0].search, /riparian.* AND .*nitrate/);
  const papers = [
    rawPaper(1040, 'Nitrate removal in riparian buffer zones'),
    rawPaper(1041, 'Effects of nitrogen fertilizers on soybean production'),
    rawPaper(1042, 'Riparian buffers and wildlife habitat amid urban growth')
  ].map(app.normalizePaper);
  assert.equal(app.draftEvidence(papers, plan)[0].paper.id, papers[0].id);
  assert.equal(app.draftEvidence(papers, plan)[0].relatedOnly, false);
});
