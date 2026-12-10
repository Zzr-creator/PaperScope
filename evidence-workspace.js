const OUTLINE_KEY = 'paperscope.writing-outline.v1';
const EVIDENCE_RELATIONS = {
  support: '可能支持',
  counter: '可能反驳',
  background: '仅提供背景',
  insufficient: '证据不足',
  unassessed: '待评估'
};
const EVIDENCE_OUTCOMES = [
  { terms: ['emotional dependence', 'emotional dependency', 'emotional reliance', '情感依赖', '情绪依赖'], query: 'emotional dependence' },
  { terms: ['loneliness', '孤独感'], query: 'loneliness' },
  { terms: ['depressive symptoms', 'depression symptoms', '抑郁症状'], query: 'depression symptoms' },
  { terms: ['anxiety symptoms', '焦虑症状'], query: 'anxiety symptoms' },
  { terms: ['therapeutic alliance', 'working alliance', '治疗联盟'], query: 'therapeutic alliance' },
  { terms: ['air temperature', 'urban temperatures', '空气温度', '城区气温'], query: 'air temperature' },
  { terms: ['memory retention', 'delayed recall', '记忆保持', '延迟回忆'], query: 'memory retention' }
];
const EVIDENCE_CONTEXTS = [
  ['chatbot', 'large language model', 'generative ai', 'llm', 'ai companion', '聊天机器人', '大语言模型', '人工智能'],
  ['tree canopy', 'urban trees', '树冠', '城市树木'],
  ['retrieval practice', 'repeated testing', '提取练习', '反复测试']
];
const EVIDENCE_POPULATIONS = [
  /\badolescen\w*|\bteen\w*|青少年/i,
  /\bchildren\b|儿童/i,
  /\bolder adults\b|老年人/i,
  /\badults\b|成年人/i
];
const EVIDENCE_INCREASE = /\b(?:increas\w*|higher|greater|worsen\w*|elevat\w*|rais\w*)\b|增加|升高|更高|加剧|加重/i;
const EVIDENCE_DECREASE = /\b(?:reduc\w*|decreas\w*|lower\w*|fewer|alleviat\w*)\b|下降|减少|降低|缓解/i;
const EVIDENCE_UNCERTAIN = /\b(?:not|no|without|may|might|could|expect\w*|hypothesi\w*|nonsignificant|non-significant)\b|无显著|不显著|未发现|可能|未能|没有|并未/i;
const EVIDENCE_COMPARISON = /\b(?:vs\.?|versus|compared (?:with|to)|relative to|than)\b|相比|相较|比起/i;
const EXPLICIT_CAUSATION = /\b(?:caus\w*|lead\w* to|result\w* in|prevent\w*)\b|导致|造成|引发|防止/i;
const CLAIM_CAUSAL = /\b(?:caus\w*|lead\w* to|result\w* in|prevent\w*|rais\w*|lower\w*|reduc\w*|increas\w*|decreas\w*|improv\w*|worsen\w*|alleviat\w*)\b|导致|造成|引发|防止|提高|降低|缓解|减少|加剧/i;
const ASSOCIATION_WORDING = /\b(?:associat\w*|correlat\w*|linked)\b|相关|关联/i;
const STUDY_ASSOCIATION = /\b(?:associat\w*|correlat\w*|observational|self-report\w*|voluntar\w*|cross-sectional)\b|相关|自报|自述|观察性|横断面|自愿/i;
const LONG_TERM_CUE = /\blong[ -]term\b|\b(?:several|multiple|many) months\b|长期|每月|多年/i;
const USE_INTENSITY_CUE = /\b(?:heav\w*|frequen\w*|more use|more time|usage time|duration of use)\b|使用更多|使用时长|频繁使用|更频繁|高频/i;
const GENERATIVE_CUE = /\b(?:generative ai|large language models?|llms?|chatgpt)\b|生成式|大语言模型/i;
const PUBLICATION_TYPES = {
  'journal-article': '期刊论文',
  'proceedings-article': '会议论文',
  'book-chapter': '图书章节',
  'posted-content': '预印本或存档',
  journalarticle: '期刊论文',
  conferencepaper: '会议论文',
  bookchapter: '图书章节',
  preprint: '预印本',
  report: '报告',
  text: '存档文本',
  other: '其他材料'
};

function studyIndicators(paper) {
  const text = `${paper.title}\n${paper.abstract}`;
  if (/\bmeta-analysis\b|荟萃分析|网状meta/i.test(text)) return '荟萃分析';
  if (/\bsystematic review\b|系统综述/i.test(text)) return '系统综述';
  if (/\bscoping review\b|范围综述/i.test(text)) return '范围综述';
  if (/\brandomi[sz]ed (?:controlled )?(?:trial|experiment)\b|随机对照试验/i.test(text)) return '随机试验线索';
  if (/\bqualitative (?:study|analysis|research)\b|\bgrounded theory\b|质性研究|扎根理论/i.test(text)) return '质性研究线索';
  if (/\bcross-sectional\b|横断面/i.test(text)) return '横断面研究线索';
  if (/\blongitudinal\b|纵向研究/i.test(text)) return '纵向研究线索';
  if (/\b(?:replication (?:study|attempt)|reproduction study|direct replication)\b|复现研究/i.test(paper.title)) return '复现研究线索';
  if (/\b(?:critical appraisal|reappraisal|methodological critique|commentary on|comment on|reanalysis)\b|方法学批评|再分析|评议|评注/i.test(paper.title)) return '评议或再分析线索';
  if (/\b(?:we conducted|we recruited|we randomly assigned|we collected data)\b|本研究采用|研究共纳入/i.test(text)) return '原始研究线索';
  return '';
}

function evidenceMaterialType(paper) {
  if (paper.type === 'other' && (/\b(?:tripdatabase|asktrip)\b/i.test(`${paper.source} ${paper.authors?.join(' ')}`)
    || /^(?:how can|what is|what are|can you|如何|能否|何为).+[?？]$/i.test(paper.title))) return '疑似问答材料';
  return typeNames[paper.type] || '来源类型未明确';
}

function inferredAssociation(claim) {
  const match = /^(.{3,150}?)\s+(?:(?:is|are|was|were)\s+)?(?:associated|correlated|linked) with\s+(?:(?:significantly\s+)?(?:higher|lower|greater|reduced|increased))\s+(.{3,100}?)(?:[.!?]|$)/i.exec(claim);
  if (!match) return null;
  const exposure = match[1].replace(/^(?:(?:the )?(?:use|effects?) of|exposure to)\s+/i, '')
    .replace(/\s+(?:use|exposure)$/i, '').trim().toLowerCase();
  const outcome = match[2].split(/\s+(?:in|among|after|during|for|over|compared|than|at)\s+|[,;:]/i)[0].trim().toLowerCase();
  const isPhrase = term => /^[a-z][a-z-]+(?: [a-z][a-z-]+){1,5}$/.test(term) && term.length <= 60;
  return isPhrase(outcome) && isPhrase(exposure) ? { context: [exposure], terms: [outcome], query: outcome } : null;
}

function claimFocusHint(claim) {
  return (EVIDENCE_OUTCOMES.find(outcome => draftMatchesGroup(claim, outcome.terms)) || inferredAssociation(claim))?.query || '';
}

function claimDirection(text) {
  if (EVIDENCE_UNCERTAIN.test(text)) return 0;
  const increase = EVIDENCE_INCREASE.test(text);
  const decrease = EVIDENCE_DECREASE.test(text);
  return increase === decrease ? 0 : increase ? 1 : -1;
}

function findingDirection(sentence, outcome) {
  const text = sentence.toLowerCase();
  if (EVIDENCE_UNCERTAIN.test(text)) return 0;
  const term = outcome.terms.find(value => textIncludesTerm(text, value));
  if (!term) return 0;
  const index = text.indexOf(term);
  const before = text.slice(0, index);
  const after = text.slice(index + term.length);
  const prefix = before.match(/(?:[a-z]+(?:\s+(?:levels?|rates?|scores?|risk|odds|means?|severity|symptoms))?(?:\s+(?:of|in))?\s+|[\u3400-\u9fff]{1,5})$/i)?.[0] || '';
  const suffix = after.match(/^(?:\s+(?:(?:levels?|rates?|scores?|risk|odds)\s+)?(?:(?:was|were|is|are|became|had|showed|significantly)\s+)*[a-z]+\b|[\u3400-\u9fff]{1,5})/i)?.[0] || '';
  return claimDirection(`${prefix} ${suffix}`);
}

function assessClaimEvidence(claim, item) {
  const { paper, excerpts, relatedOnly } = item;
  const abstract = paper.abstract || '';
  const resultSentences = abstractSentences(paper).filter(sentence =>
    EVIDENCE_PATTERNS.conclusion.test(sentence) || /\b(?:result[s]?|finding[s]?|conclusion[s]?)\s*[:：]|\b(?:significantly|was associated|were associated|was linked|were linked|showed|reported|relative to)\b|结果表明|研究发现|显著|结果显示/i.test(sentence));
  const inferred = inferredAssociation(claim);
  const outcome = EVIDENCE_OUTCOMES.find(entry => draftMatchesGroup(claim, entry.terms)) || inferred;
  const direction = outcome ? findingDirection(claim, outcome) : 0;
  const outcomeFindings = outcome ? resultSentences.filter(sentence => draftMatchesGroup(sentence, outcome.terms)) : [];
  const snippet = outcomeFindings[0] || excerpts.find(entry => entry.label !== EVIDENCE_LABELS.limitation)?.text || excerpts[0]?.text || '';
  const limitation = excerpts.find(entry => entry.label === EVIDENCE_LABELS.limitation)?.text || '';
  const detail = extractAbstractEvidence(paper);
  const method = detail.reviewMethod?.text || detail.method?.text || '';
  const sample = detail.corpus?.text || detail.sample?.text || '';
  const base = { snippet, limitation, method, sample, study: studyIndicators(paper) };
  const result = (relation, reason, extra = {}) => ({ ...base, relation, reason, ...extra });

  if (!abstract) return result('insufficient', '条目没有公开摘要，需查正文确认。');
  if (['book', 'book-chapter', 'editorial', 'letter', 'other', 'paratext'].includes(paper.type)) {
    return result('background', '该条目的材料类型适合作为背景线索，需另查原始研究或综述。');
  }
  if (relatedOnly) return result('background', '只匹配了部分主题，适合作为延伸阅读。');
  if (!outcome || !direction) return result('insufficient', '未识别到可对照的明确结果方向，请结合原文判断。');
  if (!outcomeFindings.length) return result('background', '论文有主题关联，摘要未提供针对该结果的明确发现。');

  const context = inferred?.context || EVIDENCE_CONTEXTS.find(group => draftMatchesGroup(claim, group));
  if (!context || !draftMatchesGroup(`${paper.title}\n${abstract}`, context)) {
    return result('insufficient', '无法确认论点和论文讨论的是同一工具、干预或暴露。');
  }
  const scope = EVIDENCE_POPULATIONS.find(pattern => pattern.test(claim));
  if (scope && !scope.test(`${method}\n${sample}\n${outcomeFindings.join('\n')}`)) {
    return result('insufficient', '摘要没有交代与你的论点相同的研究人群。');
  }
  if (GENERATIVE_CUE.test(claim) && !GENERATIVE_CUE.test(`${paper.title}\n${abstract}`)) {
    return result('insufficient', '摘要无法确认论文研究的是生成式 AI 或大语言模型。');
  }
  if (EVIDENCE_COMPARISON.test(claim)) {
    return result('insufficient', '论点指定了比较对象，请核实该研究使用了相同的对照条件。');
  }
  const observed = outcomeFindings.filter(sentence => draftMatchesGroup(sentence, context))
    .map(sentence => ({ sentence, direction: findingDirection(sentence, outcome) }))
    .filter(finding => finding.direction);
  if (!observed.length || new Set(observed.map(finding => finding.direction)).size > 1) {
    return result('insufficient', '摘要中的结果方向不明确，或不同结果方向不一致。');
  }
  const match = observed[0];
  if ((LONG_TERM_CUE.test(claim) && !LONG_TERM_CUE.test(`${method}\n${match.sentence}`))
    || (USE_INTENSITY_CUE.test(claim) && !USE_INTENSITY_CUE.test(match.sentence))) {
    return result('insufficient', '摘要结果未覆盖论点中的使用频率或观察时长。', { snippet: match.sentence });
  }
  if (EXPLICIT_CAUSATION.test(claim) || (!ASSOCIATION_WORDING.test(claim) && CLAIM_CAUSAL.test(claim))) {
    const reason = STUDY_ASSOCIATION.test(match.sentence) || STUDY_ASSOCIATION.test(abstract)
      ? '原句或摘要包含相关性、观察性或自愿使用线索，不能据此写成因果。'
      : '摘要线索不足以核实该暴露或干预的分配方式及因果范围。';
    return result('insufficient', reason, { snippet: match.sentence });
  }
  return result(match.direction === direction ? 'support' : 'counter',
    '摘要结果的方向可与论点对照。引用前请核对比较组、适用人群和研究条件。', { snippet: match.sentence });
}

function claimEvidenceMarkup(assessment) {
  const { relation, reason, method, sample, study, limitation } = assessment;
  return `<div class="evidence-assessment">
    <p><strong>${EVIDENCE_RELATIONS[relation]}</strong> · ${escapeHTML(reason)}</p>
    <p><strong>研究方法</strong> · ${escapeHTML(method || study || '摘要未明确识别')}</p>
    <p><strong>研究对象或样本</strong> · ${escapeHTML(sample || '摘要未明确识别')}</p>
    ${limitation ? `<p><strong>作者报告的局限</strong> · ${escapeHTML(limitation)}</p>` : ''}
  </div>`;
}

function evidencePaperLink(paper) {
  return safeUrl(paper.url) || safeUrl(paper.openalexUrl);
}

function registrationLabel(value) {
  return String(value || '').replace(/&(?:amp|#38|#x26);/gi, '&');
}

async function checkPublicationIdentity(paper, signal) {
  if (!paper.doi) return { status: 'missing' };
  const options = { signal, headers: { Accept: 'application/json' } };
  const doi = encodeURIComponent(paper.doi);
  const crossref = await fetch(`${DOI_API_BASE}${doi}`, options);
  if (crossref.ok) {
    const record = (await crossref.json()).message || {};
    return publicationIdentity(paper, {
      registry: 'Crossref', title: record.title?.[0] || '', venue: record['container-title']?.[0] || '',
      type: record.type || '', issns: record.ISSN || [], publisher: record.publisher || ''
    });
  }
  if (crossref.status !== 404) return { status: 'unavailable' };
  const datacite = await fetch(`https://api.datacite.org/dois/${doi}`, options);
  if (datacite.ok) {
    const record = (await datacite.json()).data?.attributes || {};
    return publicationIdentity(paper, {
      registry: 'DataCite', title: record.titles?.[0]?.title || '', venue: record.container?.title || '',
      type: record.types?.resourceTypeGeneral?.toLowerCase() || '', issns: [],
      publisher: typeof record.publisher === 'string' ? record.publisher : record.publisher?.name || ''
    });
  }
  if (datacite.status !== 404) return { status: 'unavailable' };
  const agency = await fetch(`${DOI_RA_BASE}${doi}`, options);
  if (!agency.ok) return { status: 'unavailable' };
  const record = (await agency.json())?.[0] || {};
  if (record.RA) return { status: 'registered', registry: record.RA };
  return { status: record.status === 'DOI does not exist' ? 'unregistered' : 'unavailable' };
}

function publicationIdentity(paper, record) {
  record = { ...record, title: registrationLabel(record.title), venue: registrationLabel(record.venue),
    publisher: registrationLabel(record.publisher) };
  if (!record.title) return { ...record, status: 'registered' };
  if (!titleMatchesRegistration(paper.title, record.title)) return { ...record, status: 'title-mismatch' };
  if (normalizeTitle(paper.title) !== normalizeTitle(record.title)) return { ...record, status: 'title-similar' };
  const comparable = record.venue && paper.source && paper.source !== '来源信息未提供' && paper.sourceType !== 'repository';
  const issn = new Set((paper.sourceIssns || []).map(value => value.replace(/-/g, '').toLowerCase()));
  const sameIssn = record.issns.some(value => issn.has(value.replace(/-/g, '').toLowerCase()));
  const sameVenue = comparable && (sameIssn || normalizeTitle(paper.source) === normalizeTitle(record.venue));
  return { ...record, status: comparable ? (sameVenue ? 'venue-match' : 'venue-mismatch') : 'title-match' };
}

function publicationIdentityMarkup(paper, identity) {
  const messages = {
    missing: '缺少 DOI，请用来源页面核对题名与刊载信息。',
    unavailable: '登记服务暂不可用，可稍后重试。',
    unregistered: 'DOI 未查到登记。',
    registered: 'DOI 有登记，题名或刊载信息待核。',
    'title-mismatch': 'DOI 登记题名与 OpenAlex 题名不一致，引用前需核实。',
    'title-similar': 'DOI 登记题名近似，需核对论文版本及刊载信息。',
    'venue-mismatch': '发表信息待核 · DOI 登记刊载来源与 OpenAlex 不一致。',
    'title-match': '题名匹配，刊载归属待核。存档登记与正式发表需分别确认。',
    'venue-match': 'DOI 登记的题名与刊载来源匹配。'
  };
  return `<p><strong>${messages[identity.status] || messages.unavailable}</strong></p>
    <dl class="evidence-identity">
      <dt>OpenAlex 记录</dt><dd>${escapeHTML(paper.title)} · ${escapeHTML(paper.source)}</dd>
      ${identity.registry ? `<dt>DOI 登记机构</dt><dd>${escapeHTML(identity.registry)}</dd>` : ''}
      ${identity.title ? `<dt>登记题名</dt><dd>${escapeHTML(identity.title)}</dd>` : ''}
      ${identity.venue ? `<dt>登记刊载来源</dt><dd>${escapeHTML(identity.venue)}</dd>` : ''}
      ${identity.publisher ? `<dt>登记出版方</dt><dd>${escapeHTML(identity.publisher)}</dd>` : ''}
      ${identity.type ? `<dt>登记类型</dt><dd>${escapeHTML(PUBLICATION_TYPES[identity.type] || identity.type)}</dd>` : ''}
    </dl><p class="field-hint">登记核对覆盖公开元数据。审稿情况和是否正式刊载以期刊官网为准。</p>`;
}

function openAlexEvidenceId(id) {
  return /^(?:https:\/\/openalex\.org\/)?(W\d+)$/i.exec(String(id || ''))?.[1].toUpperCase() || '';
}

async function fetchCitationTrail(paper, signal) {
  let workId = openAlexEvidenceId(paper.id) || openAlexEvidenceId(paper.openalexUrl);
  let references = paper.referencedWorks;
  if (!workId || !Array.isArray(references)) {
    const lookup = workId || (paper.doi ? `doi:${encodeURIComponent(paper.doi)}` : '');
    if (!lookup) throw new Error('缺少可识别的 OpenAlex ID 或 DOI。');
    const work = await requestOpenAlex(`${API_BASE}/${lookup}`, { signal });
    workId = openAlexEvidenceId(work.id);
    references = work.referenced_works;
  }
  if (!workId) throw new Error('OpenAlex 未返回可追踪的论文条目。');
  const referenceIds = [...new Set((references || []).map(openAlexEvidenceId).filter(id => id && id !== workId))];
  const refBatch = referenceIds.slice(0, 12);
  const fetchList = params => requestOpenAlex(`${API_BASE}?${new URLSearchParams(params)}`, { signal });
  const [earlier, later] = await Promise.allSettled([
    refBatch.length ? fetchList({ filter: `ids.openalex:${refBatch.join('|')}`, per_page: String(refBatch.length) })
      : Promise.resolve({ results: [] }),
    fetchList({ filter: `cites:${workId}`, sort: 'publication_date:desc', per_page: '12' })
  ]);
  return [earlier, later].map((response, index) => {
    const rows = response.status === 'fulfilled' ? response.value.results || [] : [];
    const entries = new Map(rows.map(raw => [openAlexEvidenceId(raw.id), raw])
      .filter(([id]) => id && id !== workId).map(([id, raw]) => [id, normalizePaper(raw)]));
    const matched = index === 0 ? refBatch.map(id => entries.get(id)).filter(Boolean) : [...entries.values()];
    const unique = [...new Map(matched.map(entry => [paperKey(entry), entry])).values()];
    return {
      label: index === 0 ? '该论文的参考文献' : '引用该论文的后续文献',
      count: index === 0 ? referenceIds.length : response.value?.meta?.count,
      records: unique,
      error: response.status === 'rejected' ? (response.reason?.message || '请求失败') : '',
      incomplete: Boolean(response.value?.meta?.timed_out) || (index === 0 && entries.size < refBatch.length)
    };
  });
}

function citationTrailMarkup(groups) {
  return `<p class="field-hint">OpenAlex 已建立引用关系的记录，每组最多显示 12 篇。引用关系可用于追踪观点、复现和批评。</p>
    <div class="evidence-trail">${groups.map(({ label, count, records, error, incomplete }, groupIndex) => `<section>
      <h4>${label}${Number.isFinite(count) ? `（${formatNumber(count)}）` : ''}</h4>
      ${error ? `<p>${escapeHTML(error)}</p>` : ''}
      ${incomplete ? '<p class="field-hint">只返回了当前样本的一部分。</p>' : ''}
      ${records.length ? `<ul>${records.map((paper, index) => {
        const url = evidencePaperLink(paper);
        const kind = [evidenceMaterialType(paper), studyIndicators(paper)].filter(Boolean).join(' · ');
        return `<li><strong>${escapeHTML(paper.title)}</strong>
          <small>${escapeHTML([paper.year, kind].filter(Boolean).join(' · '))}</small>
          ${url ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">查看来源</a>` : ''}
          <button class="card-button" type="button" data-trail-group="${groupIndex}" data-trail-index="${index}">收藏论文</button>
        </li>`;
      }).join('')}</ul>` : (error ? '' : '<p>暂未取得该方向的文献。</p>')}
    </section>`).join('')}</div>`;
}

function mountPaperTools(host, paper, { claim = '', assessment = null, initial = '' } = {}) {
  if (!host) return;
  host.innerHTML = `<p class="field-hint">${escapeHTML([evidenceMaterialType(paper), studyIndicators(paper)].filter(Boolean).join(' · '))}</p>
    <div class="evidence-actions">
      <button class="card-button" type="button" data-paper-check aria-expanded="false">核对文献身份</button>
      <button class="card-button" type="button" data-paper-trail aria-expanded="false">查找后续研究</button>
      ${claim ? '<button class="card-button primary" type="button" data-paper-outline>加入写作提纲</button>' : ''}
    </div>
    <div class="evidence-panel" data-paper-identity hidden aria-live="polite"></div>
    <div class="evidence-panel" data-paper-citations hidden aria-live="polite"></div>`;
  const scope = state.papersModalController.signal;
  const visible = () => host.isConnected && !scope.aborted;
  const identityButton = host.querySelector('[data-paper-check]');
  const identityPanel = host.querySelector('[data-paper-identity]');
  let identity = null;
  identityButton.addEventListener('click', async () => {
    if (!identityPanel.hidden) {
      identityPanel.hidden = true;
      identityButton.setAttribute('aria-expanded', 'false');
      return;
    }
    identityPanel.hidden = false;
    identityButton.setAttribute('aria-expanded', 'true');
    identityButton.disabled = true;
    identityPanel.textContent = '正在核对 DOI 登记…';
    try {
      identity ||= await checkPublicationIdentity(paper, scope);
      if (!visible()) return;
      identityPanel.innerHTML = publicationIdentityMarkup(paper, identity);
      if (identity.status === 'unavailable') identity = null;
    } catch {
      if (visible()) identityPanel.textContent = '登记服务暂不可用，可关闭并重新打开此卡片再试。';
    } finally {
      if (visible()) identityButton.disabled = false;
    }
  });

  const trailButton = host.querySelector('[data-paper-trail]');
  const trailPanel = host.querySelector('[data-paper-citations]');
  let trail = null;
  trailButton.addEventListener('click', async () => {
    if (!trailPanel.hidden) {
      trailPanel.hidden = true;
      trailButton.setAttribute('aria-expanded', 'false');
      return;
    }
    trailPanel.hidden = false;
    trailButton.setAttribute('aria-expanded', 'true');
    trailButton.disabled = true;
    trailPanel.textContent = '正在查询引用关系…';
    try {
      trail ||= await fetchCitationTrail(paper, scope);
      if (!visible()) return;
      trailPanel.innerHTML = citationTrailMarkup(trail);
      trailPanel.querySelectorAll('[data-trail-group]').forEach(button => {
        const entry = trail[Number(button.dataset.trailGroup)].records[Number(button.dataset.trailIndex)];
        const refresh = () => { button.textContent = isPaperSaved(entry) ? '已收藏' : '收藏论文'; };
        refresh();
        button.addEventListener('click', () => { toggleLibrary(entry); refresh(); });
      });
      if (trail.some(section => section.error)) trail = null;
    } catch (error) {
      if (visible()) trailPanel.textContent = error.message || '引用网络暂不可用。';
    } finally {
      if (visible()) trailButton.disabled = false;
    }
  });
  host.querySelector('[data-paper-outline]')?.addEventListener('click', event => {
    if (addWritingEvidence(claim, paper, assessment, identity)) {
      event.currentTarget.textContent = '已加入写作提纲';
      const editor = host.closest('.draft-assistant')?.querySelector('#draftOutline[open] .writing-outline');
      if (editor) renderWritingOutline(editor);
    }
  });
  if (initial === 'trail') trailButton.click();
}

function outlineEntries() {
  return readStoredArray(OUTLINE_KEY).filter(entry => entry && typeof entry.claim === 'string' && entry.paper?.title && entry.key);
}

function addWritingEvidence(claim, paper, assessment, identity) {
  const rows = outlineEntries();
  const clean = claim.trim().replace(/\s+/g, ' ').slice(0, 600);
  if (!clean) {
    showToast('请先填写要关联的论点', true);
    return false;
  }
  const key = JSON.stringify([clean.toLowerCase(), paperKey(paper)]);
  if (rows.some(entry => entry.key === key)) {
    showToast('此论文已关联到这条论点');
    return true;
  }
  const { id, title, authors, year, source, biblio, type, doi, doiStatus, openalexUrl } = paper;
  const knownMismatch = ['title-mismatch', 'unregistered'].includes(identity?.status);
  const snapshot = {
    id, title, authors: authors || [], year, source, biblio: biblio || {}, type, doi,
    doiStatus: knownMismatch ? (identity.status === 'title-mismatch' ? 'mismatch' : 'unregistered') : doiStatus,
    url: knownMismatch ? safeUrl(openalexUrl) : evidencePaperLink(paper)
  };
  const entry = {
    key, claim: clean, paper: snapshot, relation: assessment?.relation || 'unassessed',
    excerpt: assessment?.snippet || '', limits: [assessment?.reason, assessment?.limitation,
      identity?.status === 'venue-mismatch' ? 'DOI 登记刊载来源待核。' : '',
      knownMismatch ? 'DOI 登记待核，请通过 OpenAlex 记录确认原文。' : ''].filter(Boolean).join(' ')
  };
  if (!writeStoredArray(OUTLINE_KEY, [...rows, entry])) return false;
  showToast('已加入写作提纲');
  return true;
}

function writingOutlineMarkdown(rows, format) {
  const markdown = value => String(value || '').replace(/[\r\n]+/g, ' ').replace(/[\\\[\]<>*`_]/g, '\\$&');
  const groups = new Map();
  const references = new Map();
  for (const row of rows) {
    const claim = row.claim.toLowerCase();
    const group = groups.get(claim) || [];
    group.push(row);
    groups.set(claim, group);
    const key = paperKey(row.paper);
    const previous = references.get(key);
    if (!previous) references.set(key, { number: references.size + 1, paper: row.paper });
    else if (['unregistered', 'mismatch'].includes(row.paper.doiStatus)) previous.paper = row.paper;
  }
  const lines = ['# 写作提纲', ''];
  for (const entries of groups.values()) {
    lines.push(`## ${markdown(entries[0].claim)}`, '');
    for (const row of entries) {
      const reference = references.get(paperKey(row.paper));
      lines.push(`- [${reference.number}] ${markdown(row.paper.title)} · ${EVIDENCE_RELATIONS[row.relation] || EVIDENCE_RELATIONS.unassessed}`);
      if (row.excerpt) lines.push(`  - 摘录 · ${markdown(row.excerpt)}`);
      lines.push(`  - 使用限制 · ${markdown(row.limits || '待核对原文与研究范围')}`);
      const url = safeUrl(reference.paper.url);
      if (url) lines.push(`  - 来源 · <${url.replace(/>/g, '%3E')}>`);
    }
    lines.push('');
  }
  lines.push('## 参考文献', '');
  for (const { number, paper } of references.values()) lines.push(`${number}. ${markdown(getCitation(paper, format))}`);
  return `${lines.join('\n')}\n`;
}

function renderWritingOutline(host) {
  const rows = outlineEntries();
  const format = host.querySelector('[data-outline-format]')?.value || 'apa';
  const edits = new Map([...host.querySelectorAll('[data-outline-key]')].map(form => [form.dataset.outlineKey,
    Object.fromEntries(['claim', 'relation', 'excerpt', 'limits'].map(name => [name, form.elements[name].value]))]));
  const draftClaim = host.querySelector('[data-outline-new] textarea')?.value || '';
  host.innerHTML = `<div class="evidence-actions">
    <label>引用格式 <select data-outline-format><option value="apa">APA 7</option><option value="gbt">GB/T 7714</option></select></label>
    <button class="card-button primary" type="button" data-outline-export ${rows.length ? '' : 'disabled'}>导出 Markdown</button>
  </div>
  <p class="field-hint">提纲保存在当前浏览器。可从证据卡片添加，也可手动关联收藏的论文。</p>
  ${state.library.length ? `<form class="outline-add field" data-outline-new>
    <label>论点<textarea name="claim" maxlength="600" required>${escapeHTML(draftClaim)}</textarea></label>
    <label>选择收藏论文<select name="paper" required><option value="">请选择</option>
      ${state.library.map(paper => `<option value="${escapeHTML(paperKey(paper))}">${escapeHTML(paper.title)}</option>`).join('')}</select></label>
    <button class="card-button" type="submit">关联论文</button>
  </form>` : ''}
  ${rows.length ? rows.map((row, index) => `<form class="outline-entry field" data-outline-row="${index}" data-outline-key="${escapeHTML(row.key)}">
    <h4>${escapeHTML(row.paper.title)}</h4>
    <label>论点<textarea name="claim" maxlength="600" required>${escapeHTML(row.claim)}</textarea></label>
    <label>证据关系<select name="relation">
      ${Object.entries(EVIDENCE_RELATIONS).map(([value, label]) => `<option value="${value}" ${row.relation === value ? 'selected' : ''}>${label}</option>`).join('')}
    </select></label>
    <label>证据摘录<textarea name="excerpt" maxlength="2000">${escapeHTML(row.excerpt)}</textarea></label>
    <label>使用限制<textarea name="limits" maxlength="1800">${escapeHTML(row.limits)}</textarea></label>
    <div class="evidence-actions"><button class="card-button" type="submit">保存修改</button>
      <button class="card-button danger" type="button" data-outline-remove>移除</button></div>
  </form>`).join('') : '<p>你的提纲还没有证据条目。</p>'}`;
  host.querySelector('[data-outline-format]').value = format;
  host.querySelector('[data-outline-export]').addEventListener('click', () => {
    const format = host.querySelector('[data-outline-format]').value === 'gbt' ? 'gbt' : 'apa';
    downloadText('PaperScope_写作提纲.md', writingOutlineMarkdown(outlineEntries(), format), 'text/markdown;charset=utf-8');
  });
  host.querySelector('[data-outline-new]')?.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    const paper = state.library.find(item => paperKey(item) === form.elements.paper.value);
    if (paper && addWritingEvidence(form.elements.claim.value, paper)) {
      form.reset();
      renderWritingOutline(host);
    }
  });
  host.querySelectorAll('[data-outline-row]').forEach(form => {
    const original = rows[Number(form.dataset.outlineRow)];
    for (const [field, value] of Object.entries(edits.get(original.key) || {})) form.elements[field].value = value;
    form.addEventListener('submit', event => {
      event.preventDefault();
      const current = outlineEntries();
      const claim = form.elements.claim.value.trim().replace(/\s+/g, ' ');
      const key = JSON.stringify([claim.toLowerCase(), paperKey(original.paper)]);
      if (!claim || (key !== original.key && current.some(entry => entry.key === key))) {
        showToast(claim ? '此论点已关联同一篇论文' : '请填写论点', true);
        return;
      }
      const relation = form.elements.relation.value;
      const edited = {
        ...original, key, claim, relation: Object.hasOwn(EVIDENCE_RELATIONS, relation) ? relation : 'unassessed',
        excerpt: form.elements.excerpt.value.trim(), limits: form.elements.limits.value.trim()
      };
      if (writeStoredArray(OUTLINE_KEY, current.map(entry => entry.key === original.key ? edited : entry))) {
        original.key = key;
        form.dataset.outlineKey = key;
        showToast('提纲已保存');
      }
    });
    form.querySelector('[data-outline-remove]').addEventListener('click', () => {
      if (writeStoredArray(OUTLINE_KEY, outlineEntries().filter(entry => entry.key !== original.key))) renderWritingOutline(host);
    });
  });
}

function openWritingOutline() {
  openModal('<div class="modal-body"><h2 id="modalTitle">写作提纲</h2><div id="writingOutline" class="writing-outline"></div></div>', true);
  renderWritingOutline(document.getElementById('writingOutline'));
}
