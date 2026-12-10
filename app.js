const API_BASE = 'https://api.openalex.org/works';
const DOI_API_BASE = 'https://api.crossref.org/works/';
const DOI_RA_BASE = 'https://doi.org/ra/';
const UNRESOLVABLE_HOSTS = new Set(['ir.rcees.ac.cn']);
const PAGE_SIZE = 12;
const OPENALEX_BASIC_RESULT_LIMIT = 10000;
const MAX_BASIC_PAGE = Math.floor(OPENALEX_BASIC_RESULT_LIMIT / PAGE_SIZE);
const MAX_BASIC_RESULTS = MAX_BASIC_PAGE * PAGE_SIZE;
const SUBSCRIPTION_PAGE_SIZE = 100;
const SUBSCRIPTION_MAX_PAGES_PER_CHECK = 5;
const OPENALEX_KEY_STORAGE = 'paperscope.openalex-key';
const CURRENT_YEAR = new Date().getFullYear();
const languageNames = {
  zh: '中文', en: 'English', ja: '日本語', ko: '한국어', de: 'Deutsch',
  fr: 'Français', es: 'Español', pt: 'Português', ru: 'Русский', it: 'Italiano'
};
const typeNames = {
  article: '期刊论文', review: '综述', preprint: '预印本', 'book-chapter': '图书章节',
  book: '图书', dissertation: '学位论文', editorial: '社论', letter: '通讯', report: '报告',
  'conference-paper': '会议论文', 'proceedings-article': '会议论文', other: '研究文献'
};
const STORAGE_KEYS = {
  library: 'paperscope.library.v1',
  subscriptions: 'paperscope.subscriptions.v1'
};
const SEARCH_URL_FIELDS = {
  topic: 'topic', perspective: 'perspective', yearFrom: 'yearFrom', yearTo: 'yearTo',
  language: 'language', type: 'paperType', conceptLogic: 'conceptLogic', excludeTopic: 'excludeTopic'
};
const SEARCH_URL_FLAGS = ['openAccess', 'expandTerms'];
const SCREENING_LABELS = { pending: '待筛', included: '纳入', excluded: '排除', uncertain: '待确认' };
const DRAFT_LIMIT = 50000;
const DRAFT_STOP_WORDS = new Set(`about across after also among and are because been before being between both can could during each findings for from have however how into its may more most new nor not of on one only other our over paper research results should some study studies than that the their them then there these they this those through two under upon use used using was were what when where which while who will with within would you your mental artificial intelligence 摘要 关键词 本文 文章 论文 研究 结果 发现 表明 分析 影响 提出 通过 以及 进行 如何 可以 认为 可能 相关 不同 我们 结论 讨论`.split(' '));
const DRAFT_WORK_TYPES = ['article', 'review', 'conference-paper', 'preprint', 'book-chapter'];
const DRAFT_AI_TERMS = ['large language model*', 'chatbot*', 'generative ai', 'llm*', '生成式人工智能', '大语言模型', '聊天机器人'];
const DRAFT_MENTAL_HEALTH_TERMS = ['psychotherap*', 'mental health', 'psychological support', '心理治疗', '心理健康', '心理咨询'];
const DRAFT_MENTAL_HEALTH_FOCUSES = [
  { label: '青少年与青年', terms: ['adolescen*', 'young adult*', 'youth', '青少年', '青年'], cue: /adolescen|young adult|\byouth\b|\bteen(?:s|agers?)?\b|青少年|年轻成年人/i },
  { label: '安全、偏见与回应质量', terms: ['stigma', 'ethical standards', 'sycophan*', 'safety', '安全', '偏见', '迎合'], cue: /sycophan|flatter|bias|hallucinat|stigma|safety|ethic|crisis|迎合|偏见|幻觉|安全|伦理|危机/i },
  { label: '情感依赖与自主性', terms: ['emotional dependen*', 'problematic use', 'overreliance', '依赖', '自主性'], cue: /dependen|reliance|\bagency\b|autonomy|overuse|long.term|依赖|自主|主体性/i },
  { label: '疗效与临床比较', terms: ['randomi?ed', 'clinical trial', '随机', '临床试验'], cue: /effective|efficacy|symptom|treat|therap|疗效|效果|症状|治疗/i }
];
const DRAFT_CONCEPT_GROUPS = [
  ['emotional dependen*', 'psychosocial effect*', 'loneliness', 'problematic use', '情感依赖', '孤独感', '问题性使用'],
  ['chatbot*', 'conversational ai', 'ai companion*', '聊天机器人', '对话式人工智能'],
  ['urban heat', 'heat island', 'urban cooling', '城市热岛', '热岛效应', '城市降温', '城区空气温度'],
  ['tree canopy', 'urban trees', 'urban vegetation', '树冠覆盖', '城市树木', '城市绿地'],
  ['lithium ion batter*', 'lithium-ion batter*', 'li-ion batter*', '锂离子电池', '锂电池'],
  ['recycling', 'material recovery', 'hydrometallurgy', '回收', '湿法冶金', '火法冶金'],
  ['mathematics education', 'math tutoring', 'mathematics learning', 'high school mathematics', '高中数学', '数学学习', '数学教学'],
  ['generative ai', 'chatgpt', '生成式人工智能', '生成式ai'],
  ['retrieval practice', 'testing effect', 'repeated testing', '提取练习', '测试效应', '反复测试'],
  ['delayed recall', 'memory retention', 'long term memory', 'learning', '延迟回忆', '长期记忆', '记忆保持', '学习'],
  ['machine translation', 'neural translation', '机器翻译', '神经机器翻译'],
  ['transformer*', 'self attention', 'multi head attention', '自注意力', '多头注意力']
];
const DRAFT_DOMAIN_PAIRS = [
  [['urban heat', 'heat island', 'air temperature', 'surface temperature', 'urban cooling', 'summer temperature', '城市热岛', '城区气温', '地表温度', '城市降温', '热岛', '气温'],
    ['tree canopy', 'urban trees', 'tree cover', 'urban forest*', 'street trees', '树冠覆盖', '城区树木', '城市绿地']],
  [['lithium ion batter*', 'spent lithium batter*', 'lithium ion cathod*', '锂离子电池', '锂电池'],
    ['hydrometallurg*', 'metal recovery', 'recycling', 'leaching', '湿法冶金', '金属回收', '回收', '浸出']],
  [['perovskite solar cell*', 'perovskite photovoltaic*', 'perovskite', '钙钛矿太阳能电池', '钙钛矿'],
    ['operational stability', 'degradation', 'moisture', 'humidity', 'stability', '稳定性', '湿度', '水分', '降解']],
  [['ocean acidification', 'seawater ph', 'carbonate saturation', '海洋酸化', '海水酸碱度'],
    ['coral calcification', 'coral growth', 'coral', 'scleractinian', '珊瑚钙化', '珊瑚', '钙化']],
  [['microplastic*', 'polystyrene particle*', 'nanoplastic*', '微塑料', '纳米塑料'],
    ['oxidative stress', 'reactive oxygen species', 'antioxidant response', '氧化应激', '活性氧', '抗氧化响应']],
  [['nitrogen fertiliz*', 'nitrogen fertilis*', 'nitrogen application', 'nitrogen management', '氮肥', '施氮'],
    ['wheat yield', 'grain yield', 'wheat', 'triticum', '小麦', '籽粒产量']],
  [['agricultural intensification', 'intensive farming', 'land use intensity', 'agricultural landscape', 'land use', '集约化农业', '集约农业', '农业集约化', '土地利用'],
    ['pollinator diversity', 'pollinator richness', 'pollinator*', 'wild bees', '传粉者', '授粉昆虫', '传粉昆虫']],
  [['reforestation', 'afforestation', 'forest restoration', 'forest recovery', '重新造林', '造林', '森林恢复'],
    ['soil organic carbon', 'soil carbon', 'carbon stock*', 'carbon sequestration', '土壤有机碳', '土壤碳', '碳储量']],
  [['wastewater', 'sewage treatment', 'activated sludge', '污水处理', '废水处理', '废水'],
    ['antibiotic resistance genes', 'antimicrobial resistance', 'antibiotic resistance', 'resistome', '抗生素抗性基因', '抗生素耐药', '抗性基因']],
  [['glacier mass balance', 'glacier mass loss', 'glacier retreat', 'glacier*', '冰川质量', '冰川消融', '冰川'],
    ['climate warming', 'air temperature', 'climate change', 'temperature', '气候变暖', '全球变暖', '温度', '气温']],
  [['nickel iron', 'nife', 'nickel and iron', '镍铁催化剂', '镍铁'],
    ['oxygen evolution reaction', 'oer', 'overpotential', 'water electrolysis', '析氧反应', '过电位', '电解水']],
  [['sedimentary basin*', 'sediment*', 'site effect*', 'soft soil', '沉积盆地', '场地效应', '软土'],
    ['seismic amplification', 'ground motion amplification', 'earthquake ground motion', 'seismic ground motion', 'ground motion', '地震地面运动', '地面运动', '地震放大']]
];
const DRAFT_SOCIAL_PAIRS = [
  [['minimum wage', 'wage floor', '最低工资', '最低薪资'], ['employment', 'labor market', 'labour market', 'job loss', '就业', '劳动市场', '失业']],
  [['door to door canvassing', 'voter mobiliz*', 'voter mobilis*', 'get out the vote', 'canvass*', '竞选动员', '选民动员', '拉票'],
    ['voter turnout', 'electoral participation', 'voter participation', 'turnout', '投票率', '选举参与', '选民参与']],
  [['residential segregation', 'housing segregation', 'neighborhood segregation', 'racial segregation', '居住隔离', '住房隔离', '社区隔离'],
    ['educational inequality', 'school segregation', 'educational outcomes', 'school*', 'education', '教育机会', '教育不平等', '教育']],
  [['newspaper framing', 'news framing', 'media framing', 'news media', 'newspaper*', '新闻框架', '报纸', '新闻媒体'],
    ['immigration', 'migrant*', 'refugee*', 'asylum seeker*', '移民', '难民', '庇护申请者']],
  [['literary translation', 'translation of fiction', 'fiction translation', 'translation', '文学翻译', '小说翻译', '翻译'],
    ['postcolonial fiction', 'postcolonial literature', 'postcolonial', 'cultural identity', '后殖民小说', '后殖民', '文化身份']],
  [['oral history', 'oral histories', 'oral testimony', 'oral testimonies', '口述历史', '口述史', '口述证词'],
    ['collective memory', 'social memory', 'cultural memory', 'historical memory', '集体记忆', '社会记忆', '文化记忆']],
  [['historical corpora', 'diachronic corpora', 'historical corpus', 'corpus linguistics', 'corpus', 'corpora', '历时语料库', '历史语料库', '语料库'],
    ['semantic change', 'semantic shift', 'language change', 'diachronic', '词义演变', '语义变化', '语言演变']],
  [['industrial robot*', 'robot adoption', 'automation', '工业机器人', '机器人应用', '自动化'],
    ['wage inequality', 'wage distribution', 'wage*', 'income inequality', '工资', '薪资', '收入不平等']],
  [['digital museum*', 'virtual museum*', 'digital collection*', 'digitiz*', 'digitis*', '数字博物馆', '博物馆藏品数字化', '数字化'],
    ['cultural heritage', 'museum access', 'heritage access', 'museum', '文化遗产', '博物馆', '公共访问']],
  [['procedural justice', 'procedural equity', 'participatory justice', '程序正义', '程序公平'],
    ['climate justice', 'climate policy', 'climate change', 'environmental justice', '气候正义', '气候政策', '环境正义']],
  [['migrant remittance*', 'remittance*', 'migrant transfer*', '移民汇款', '汇款'],
    ['school enrollment', 'school enrolment', 'school attendance', 'schooling', 'education', '入学率', '入学', '教育']],
  [['colonial map*', 'colonial cartograph*', 'historical map*', 'cartograph*', 'mapping', '殖民制图', '历史地图', '制图'],
    ['territorial boundar*', 'imperial territori*', 'colonial border*', 'territorial', 'colonial', 'imperial', '领土边界', '殖民', '帝国', '领土']]
];
const DRAFT_FISH = ['fish', 'fishes', 'zebrafish', 'danio rerio', 'carp', 'teleost*', 'medaka', 'trout', 'salmon', 'tilapia',
  'goldfish', 'labeo rohita', 'cyprinus carpio', 'oryzias latipes', '鱼类', '鱼', '斑马鱼', '鲤鱼', '青鳉', '虹鳟', '罗非鱼'];
const DRAFT_RODENTS = ['mouse', 'mice', 'rat', 'rats', 'rodent*', 'murine', 'murid*', 'mus musculus', 'rattus norvegicus',
  'sprague dawley', 'wistar rats', 'c57bl/6', '啮齿动物', '鼠类', '小鼠', '大鼠'];
const DRAFT_ADOLESCENTS = ['adolescen*', 'teenager*', 'teens', '青少年'];
const DRAFT_CHILDREN = ['school children', 'children', 'pediatric', 'paediatric', '儿童'];
const DRAFT_ADULTS = ['adults', 'adult participants', 'adult patients', '成年人', '成年参与者', '成年患者'];
const DRAFT_STUDY_SCOPES = [
  { label: '鱼类', terms: DRAFT_FISH, reject: DRAFT_RODENTS,
    ignore: /\bfish (?:oil|meal|consumption|intake|products?)\b|鱼油|鱼粉|鱼肉|鱼制品/giu,
    titleExclude: /\b(?:human (?:microplastics? )?exposure|human health risks?|dietary exposure|fish for human consumption)\b|人体暴露|膳食暴露|人体健康风险/i, specific: [
    { label: '斑马鱼', terms: ['zebrafish', 'danio rerio', '斑马鱼'] },
    { label: '青鳉', terms: ['medaka', 'oryzias latipes', '青鳉'] },
    { label: '虹鳟', terms: ['rainbow trout', 'oncorhynchus mykiss', '虹鳟'] },
    { label: '鲤鱼', terms: ['common carp', 'cyprinus carpio', '鲤鱼'] },
    { label: '罗非鱼', terms: ['tilapia', 'oreochromis', '罗非鱼'] }
  ] },
  { label: '啮齿动物', terms: DRAFT_RODENTS, reject: DRAFT_FISH, specific: [
    { label: '小鼠', terms: ['mouse', 'mice', 'murine', 'mus musculus', 'c57bl/6', '小鼠'] },
    { label: '大鼠', terms: ['rat', 'rats', 'rattus norvegicus', 'sprague dawley', 'wistar rats', '大鼠'] }
  ] },
  { label: '青少年', terms: DRAFT_ADOLESCENTS, reject: DRAFT_ADULTS },
  { label: '儿童', terms: DRAFT_CHILDREN, reject: DRAFT_ADULTS },
  { label: '成人', terms: DRAFT_ADULTS, reject: [...DRAFT_ADOLESCENTS, ...DRAFT_CHILDREN], specific: [
    { label: '老年人', terms: ['older adults', 'older people', 'elderly', '老年人', '老年群体'] }
  ] }
];
const DRAFT_DOMAIN_SCOPES = {
  'glacier mass balance': ['mass loss', 'mass balance', 'ice loss', 'glacier retreat', 'glacier melt', '冰川质量', '冰川退缩', '冰川消融'],
  'literary translation': ['fiction', 'novel*', 'storytelling', '小说', '虚构作品']
};
const TOPIC_EXPANSIONS = [
  { keys: ['artificial intelligence', '人工智能', 'ai'], terms: ['artificial intelligence', '人工智能', 'AI'] },
  { keys: ['psychotherapy', 'psychological intervention', 'psychological treatment', '心理治疗', '心理干预', '心理咨询'], terms: ['psychotherapy', 'psychological intervention', 'psychological treatment', 'psychological counseling', 'psychological counselling', '心理治疗', '心理干预', '心理咨询'] },
  { keys: ['urban heat island', '城市热岛'], terms: ['urban heat island', '城市热岛', 'urban overheating', 'heat island effect'] },
  { keys: ['climate change', '气候变化'], terms: ['climate change', '气候变化', 'global warming', '全球变暖'] },
  { keys: ['machine learning', '机器学习'], terms: ['machine learning', '机器学习', 'statistical learning', '统计学习'] },
  { keys: ['deep learning', '深度学习'], terms: ['deep learning', '深度学习', 'neural network', '神经网络'] },
  { keys: ['large language model', '大语言模型'], terms: ['large language model', '大语言模型', 'generative artificial intelligence', '生成式人工智能'] },
  { keys: ['higher education', '高等教育'], terms: ['higher education', '高等教育', 'university education', '大学教育'] },
  { keys: ['lithium ion battery', '锂离子电池', '锂电池'], terms: ['lithium ion battery', '锂离子电池', 'lithium battery recycling', '锂电池回收'] },
  { keys: ['green infrastructure', '绿色基础设施'], terms: ['green infrastructure', '绿色基础设施', 'nature based solutions', '基于自然的解决方案'] },
  { keys: ['circular economy', '循环经济'], terms: ['circular economy', '循环经济', 'resource recovery', '资源回收'] },
  { keys: ['critical thinking', '批判性思维'], terms: ['critical thinking', '批判性思维', 'higher order thinking', '高阶思维'] }
];

const state = {
  openAlexKey: readOpenAlexKey(),
  papers: [],
  query: null,
  page: 1,
  sort: 'relevance',
  total: 0,
  elapsed: 0,
  loading: false,
  activeCitationFormat: 'apa',
  activePaper: null,
  requestController: null,
  verificationController: null,
  doiChecking: false,
  lastFocusedElement: null,
  comparePapers: [],
  analysisPapers: [],
  library: readStoredArray(STORAGE_KEYS.library),
  subscriptions: readStoredArray(STORAGE_KEYS.subscriptions),
  libraryNoteDrafts: new Map(),
  screeningDrafts: new Map(),
  screeningFilter: 'all',
  insightsRequestId: 0,
  draftRequestController: null,
  papersModalController: null,
  modalRevision: 0,
  checkingSubscriptions: false
};

const els = {
  form: document.getElementById('searchForm'),
  topic: document.getElementById('topic'),
  perspective: document.getElementById('perspective'),
  yearFrom: document.getElementById('yearFrom'),
  yearTo: document.getElementById('yearTo'),
  language: document.getElementById('language'),
  paperType: document.getElementById('paperType'),
  openAccess: document.getElementById('openAccess'),
  expandTerms: document.getElementById('expandTerms'),
  expansionHint: document.getElementById('expansionHint'),
  conceptLogic: document.getElementById('conceptLogic'),
  excludeTopic: document.getElementById('excludeTopic'),
  results: document.getElementById('results'),
  resultCount: document.getElementById('resultCount'),
  resultContext: document.getElementById('resultContext'),
  resultsActions: document.getElementById('resultsActions'),
  activeFilters: document.getElementById('activeFilters'),
  sortBy: document.getElementById('sortBy'),
  exportButton: document.getElementById('exportButton'),
  shareButton: document.getElementById('shareButton'),
  insightsButton: document.getElementById('insightsButton'),
  compareButton: document.getElementById('compareButton'),
  subscribeButton: document.getElementById('subscribeButton'),
  libraryButton: document.getElementById('libraryButton'),
  libraryCount: document.getElementById('libraryCount'),
  pagination: document.getElementById('pagination'),
  guideButton: document.getElementById('guideButton'),
  openAlexButton: document.getElementById('openAlexButton'),
  draftAssistantButton: document.getElementById('draftAssistantButton'),
  modalOverlay: document.getElementById('modalOverlay'),
  modal: document.getElementById('modal'),
  modalContent: document.getElementById('modalContent'),
  modalClose: document.getElementById('modalClose'),
  toast: document.getElementById('toast')
};

els.yearFrom.max = CURRENT_YEAR + 1;
els.yearTo.max = CURRENT_YEAR + 1;

function escapeHTML(value = '') {
  return String(value).replace(/[&<>'"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  })[char]);
}

function safeUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function readStoredArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeStoredArray(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    showToast('浏览器存储空间不可用，请导出数据后重试', true);
    return false;
  }
}

function readOpenAlexKey() {
  try {
    return sessionStorage.getItem(OPENALEX_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

function setOpenAlexKey(key) {
  try {
    if (key) sessionStorage.setItem(OPENALEX_KEY_STORAGE, key);
    else sessionStorage.removeItem(OPENALEX_KEY_STORAGE);
  } catch {
    showToast('浏览器无法更新会话存储。请检查浏览器设置后重试。', true);
    return;
  }
  state.openAlexKey = key;
  closeModal();
  showToast(key ? 'OpenAlex 密钥已保存到当前会话' : 'OpenAlex 密钥已清除');
}

function showToast(message, isError = false) {
  clearTimeout(showToast.timer);
  els.toast.textContent = message;
  els.toast.className = `toast show${isError ? ' error' : ''}`;
  showToast.timer = setTimeout(() => { els.toast.className = 'toast'; }, 3200);
}

function reconstructAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words = [];
  Object.entries(invertedIndex).forEach(([word, positions]) => {
    if (!Array.isArray(positions)) return;
    positions.forEach(position => {
      if (Number.isInteger(position) && position >= 0) words[position] = word;
    });
  });
  return words.filter(Boolean).join(' ').replace(/\s+([,.;:!?，。；：！？])/g, '$1').trim();
}

function makeSummary(abstract) {
  if (!abstract) return '该条目未提供公开摘要。可根据题名、来源与主题词初步判断相关性，并前往原文页面获取完整内容。';
  const clean = abstract.replace(/\s+/g, ' ').trim();
  if (clean.length <= 290) return clean;
  const sentences = clean.match(/[^.!?。！？]+[.!?。！？]?/g) || [clean];
  let summary = '';
  for (const sentence of sentences) {
    if (summary && (summary + sentence).length > 290) break;
    summary += sentence;
    if (summary.length >= 145) break;
  }
  if (!summary) summary = clean.slice(0, 285);
  if (summary.length < clean.length) summary = summary.trimEnd() + (summary.length >= 285 ? '…' : '');
  return summary;
}

function getTopicSegments(topic) {
  return topic.split(/[，,、；;|+]+/).flatMap(part => {
    const trimmed = part.trim();
    if (!/[\u3400-\u9fff]/.test(trimmed)) return [trimmed];
    return trimmed.split(/\s+/).reduce((segments, token) => {
      const previous = segments[segments.length - 1];
      if (/^[a-z0-9-]+$/i.test(token) && previous && /^[a-z0-9 -]+$/i.test(previous)) {
        segments[segments.length - 1] = `${previous} ${token}`;
      } else {
        segments.push(token);
      }
      return segments;
    }, []);
  }).filter(Boolean);
}

function groupMatchesSegment(group, segment) {
  const normalized = segment.toLocaleLowerCase();
  return group.keys.some(key => {
    const normalizedKey = key.toLocaleLowerCase();
    if (normalizedKey === 'ai') return normalized === 'ai' || /\bai\b/i.test(normalized);
    return normalized.includes(normalizedKey) || (normalized.length >= 4 && normalizedKey.includes(normalized));
  });
}

function getTopicGroups(topic) {
  const groups = [];
  getTopicSegments(topic).forEach(segment => {
    const matches = TOPIC_EXPANSIONS.filter(group => groupMatchesSegment(group, segment));
    if (!matches.length) {
      groups.push([segment]);
      return;
    }
    matches.forEach((group, index) => {
      const terms = matches.length === 1 && index === 0 ? [segment, ...group.terms] : group.terms;
      groups.push([...new Map(terms.map(term => [term.toLocaleLowerCase(), term])).values()]);
    });
  });
  return [...new Map(groups.map(group => [group.map(term => term.toLocaleLowerCase()).join('|'), group])).values()];
}

function getExpandedTerms(topic) {
  if (!topic.trim()) return [];
  const terms = [topic.trim(), ...getTopicGroups(topic).flat()];
  return [...new Map(terms.map(term => [term.toLocaleLowerCase(), term])).values()];
}

function updateExpansionHint() {
  const terms = getExpandedTerms(els.topic.value);
  const groups = getTopicGroups(els.topic.value);
  const excludeGroups = getTopicGroups(els.excludeTopic.value);
  const operator = els.conceptLogic.value;
  let hint;
  if (groups.length > 1) {
    hint = `已识别 ${groups.length} 个概念，将用 ${operator} ${operator === 'AND' ? '同时' : '任一'}匹配：${groups.map(group => group[0]).join(` ${operator} `)}`;
  } else if (!els.expandTerms.checked) {
    hint = '开启后将扩展内置中英文主题词，并按题名、摘要和主题匹配排序';
  } else {
    hint = terms.length > 1 ? `将扩展：${terms.slice(1).join(' · ')}` : '此主题暂无内置扩展词，将保留原主题检索';
  }
  if (excludeGroups.length) hint += `；NOT 排除：${excludeGroups.map(group => group[0]).join('、')}`;
  els.expansionHint.textContent = hint;
}

function updateLibraryCount() {
  els.libraryCount.textContent = String(state.library.length);
  els.libraryCount.hidden = !state.library.length;
}

function isPmcArticle(option) {
  const url = new URL(option.url);
  return (url.hostname === 'pmc.ncbi.nlm.nih.gov' && /^\/articles\/PMC\d+/i.test(url.pathname)) ||
    (url.hostname === 'www.ncbi.nlm.nih.gov' && /^\/pmc\/articles\/(PMC)?\d+/i.test(url.pathname));
}

function isMetadataOnlyUrl(option) {
  const path = new URL(option.url).pathname.toLocaleLowerCase();
  return /\/(oai|oai2|oai_pmh|export|exportcitation|citation|cite)(\/|$)/.test(path);
}

function isHandle(option) {
  return new URL(option.url).hostname === 'hdl.handle.net';
}

function hasUnresolvableHost(option) {
  return UNRESOLVABLE_HOSTS.has(new URL(option.url).hostname.toLocaleLowerCase());
}

function isSpecificPaperPage(option) {
  if (option.isDOI || isPmcArticle(option) || option.kind === 'pdf') return true;
  if (isMetadataOnlyUrl(option)) return false;
  const url = new URL(option.url);
  const path = url.pathname.toLocaleLowerCase();
  if (!path || path === '/') return false;
  if (/(search|defaultresult|browse|catalog|collection)/.test(path) && !/(article|record|handle|item)/.test(path)) return false;
  const segments = path.split('/').filter(Boolean);
  return /(article|articles|handle|item|record|publication|view|content|abs|full|work|preprint|paper|\d{4,})/.test(path) ||
    (segments.length >= 3 && /\d/.test(segments[segments.length - 1]));
}

function accessScore(option, paper) {
  if (option.isOpenAlex) return -100;
  if (hasUnresolvableHost(option)) return -120;
  if (option.kind === 'page' && isPmcArticle(option)) return 140;
  if (option.isDOI) {
    if (paper.doiStatus === 'verified') return 130;
    if (paper.doiStatus === 'registered') return 120;
    if (paper.doiStatus === 'unregistered' || paper.doiStatus === 'mismatch') return -40;
    return 115;
  }
  if (isHandle(option)) return 10;
  const specific = isSpecificPaperPage(option);
  const metadataOnly = isMetadataOnlyUrl(option);
  if (option.kind === 'page' && specific && !metadataOnly) {
    if (option.isOA && !option.isRepository) return 105;
    if (option.isOA && option.isRepository) return 90;
    return 70;
  }
  if (option.kind === 'pdf' && option.isOA && specific) return 80;
  if (option.kind === 'pdf') return 55;
  if (metadataOnly) return 20;
  return option.isOA ? 45 : 30;
}

function applyPrimaryAccess(paper) {
  const pages = paper.accessOptions.filter(option => option.kind === 'page' && !hasUnresolvableHost(option));
  const primaryAccess = [...pages].sort((a, b) => accessScore(b, paper) - accessScore(a, paper))[0];
  const primaryPdf = [...paper.accessOptions]
    .filter(option => option.kind === 'pdf' && !hasUnresolvableHost(option))
    .sort((a, b) => accessScore(b, paper) - accessScore(a, paper))[0];
  paper.url = primaryAccess?.url || paper.openalexUrl;
  paper.primarySource = primaryAccess?.sourceName || 'OpenAlex 条目';
  paper.isRepositoryAccess = Boolean(primaryAccess?.isRepository);
  paper.primaryKind = !primaryAccess ? 'openalex' :
    isPmcArticle(primaryAccess) ? 'fulltext' :
      primaryAccess.isDOI ? 'publisher' :
        isMetadataOnlyUrl(primaryAccess) ? 'record' :
          primaryAccess.isRepository ? 'repository' : 'publisher';
  paper.pdf = primaryPdf?.url || '';
}

function normalizePaper(raw) {
  const abstract = reconstructAbstract(raw.abstract_inverted_index);
  const source = raw.primary_location?.source || raw.best_oa_location?.source || {};
  const authors = (raw.authorships || []).map(item => item.author?.display_name).filter(Boolean);
  const concepts = (raw.topics?.length ? raw.topics : raw.concepts || [])
    .map(item => item.display_name)
    .filter(Boolean)
    .slice(0, 4);
  const isConference = source.type === 'conference' || ['conference-paper', 'proceedings-article'].includes(raw.type);
  const doi = raw.doi ? raw.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : '';
  const accessOptions = [];
  const seenUrls = new Set();
  const addAccess = (rawUrl, location = {}, kind = 'page') => {
    const url = safeUrl(rawUrl);
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    accessOptions.push({
      url,
      kind,
      sourceName: location.source?.display_name || (kind === 'pdf' ? '开放 PDF' : '论文来源'),
      sourceType: location.source?.type || '',
      isOA: Boolean(location.is_oa),
      isRepository: location.source?.type === 'repository',
      isDOI: /^https?:\/\/(dx\.)?doi\.org\//i.test(url),
      isOpenAlex: false
    });
  };

  const locations = Array.isArray(raw.locations) ? raw.locations : [];
  [raw.best_oa_location, raw.primary_location, ...locations].filter(Boolean).forEach(location => {
    addAccess(location.landing_page_url, location, 'page');
    addAccess(location.pdf_url, location, 'pdf');
  });
  if (doi && !seenUrls.has(`https://doi.org/${doi}`)) {
    addAccess(`https://doi.org/${doi}`, { source: { display_name: 'DOI 出版商页面' }, is_oa: raw.open_access?.is_oa }, 'page');
  }
  const openalexUrl = safeUrl(raw.id);

  const paper = {
    id: raw.id || raw.doi || raw.display_name,
    title: raw.display_name || '题名未提供',
    authors,
    abstract,
    summary: makeSummary(abstract),
    year: raw.publication_year || '',
    date: raw.publication_date || '',
    source: source.display_name || '来源信息未提供',
    sourceType: source.type || '',
    sourceIssns: Array.isArray(source.issn) ? source.issn : [],
    type: isConference ? 'proceedings-article' : (raw.type || 'other'),
    language: raw.language || '',
    doi,
    doiStatus: 'unknown',
    url: '',
    primarySource: '',
    primaryKind: 'openalex',
    isRepositoryAccess: false,
    pdf: '',
    openalexUrl,
    accessOptions,
    citedBy: raw.cited_by_count || 0,
    isOA: Boolean(raw.open_access?.is_oa),
    biblio: raw.biblio || {},
    concepts,
    referencedWorks: Array.isArray(raw.referenced_works) ? raw.referenced_works.filter(Boolean) : [],
    matchTerms: [],
    matchScore: 0
  };
  applyPrimaryAccess(paper);
  return paper;
}

function normalizeTitle(title) {
  return String(title || '').normalize('NFKC').toLocaleLowerCase()
    .replace(/<[^>]*>/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function titleMatchesRegistration(title, registeredTitle) {
  const expected = normalizeTitle(title);
  const registered = normalizeTitle(registeredTitle);
  if (!expected || !registered) return false;
  if (expected === registered) return true;
  if (Math.min(expected.length, registered.length) >= 24 && (expected.includes(registered) || registered.includes(expected))) return true;
  const expectedTokens = new Set(expected.split(' ').filter(token => token.length > 2));
  const registeredTokens = new Set(registered.split(' ').filter(token => token.length > 2));
  if (!expectedTokens.size || !registeredTokens.size) return false;
  const overlap = [...expectedTokens].filter(token => registeredTokens.has(token)).length;
  return overlap / Math.max(expectedTokens.size, registeredTokens.size) >= 0.75;
}

async function verifyDoiRegistration(paper, signal) {
  const response = await fetch(`${DOI_API_BASE}${encodeURIComponent(paper.doi)}`, {
    signal,
    headers: { Accept: 'application/json' }
  });
  if (response.status === 404) {
    const raResponse = await fetch(`${DOI_RA_BASE}${encodeURIComponent(paper.doi)}`, {
      signal,
      headers: { Accept: 'application/json' }
    });
    if (!raResponse.ok) return;
    const registration = (await raResponse.json())?.[0];
    if (registration?.RA) paper.doiStatus = 'registered';
    else if (registration?.status === 'DOI does not exist') paper.doiStatus = 'unregistered';
    return;
  }
  if (!response.ok) return;
  const data = await response.json();
  const registeredTitle = data.message?.title?.[0] || '';
  if (!registeredTitle) return;
  paper.doiStatus = titleMatchesRegistration(paper.title, registeredTitle) ? 'verified' : 'mismatch';
}

function startDoiVerification(papers) {
  state.verificationController?.abort();
  const candidates = papers.filter(paper => paper.doi);
  state.doiChecking = Boolean(candidates.length);
  if (!candidates.length) return;
  const controller = new AbortController();
  state.verificationController = controller;
  const timeout = setTimeout(() => controller.abort(), 15000);
  (async () => {
    try {
      for (const paper of candidates) {
        if (controller.signal.aborted) break;
        await verifyDoiRegistration(paper, controller.signal);
        applyPrimaryAccess(paper);
        await new Promise(resolve => setTimeout(resolve, 240));
      }
    } catch {
      // DOI 核验是增强步骤；网络或限流失败时保留原检索结果。
    } finally {
      clearTimeout(timeout);
      if (state.verificationController !== controller) return;
      state.verificationController = null;
      state.doiChecking = false;
      if (state.papers === papers && !state.loading) renderResults();
    }
  })();
}

function readQuery() {
  const topic = els.topic.value.trim();
  const yearFrom = els.yearFrom.value ? Number(els.yearFrom.value) : null;
  const yearTo = els.yearTo.value ? Number(els.yearTo.value) : null;
  els.topic.classList.toggle('invalid', !topic);
  if (!topic) {
    els.topic.focus();
    showToast('请先输入一个研究主题', true);
    return null;
  }
  if ((yearFrom !== null && (yearFrom < 1000 || yearFrom > CURRENT_YEAR + 1)) ||
      (yearTo !== null && (yearTo < 1000 || yearTo > CURRENT_YEAR + 1))) {
    showToast(`请输入 1000 至 ${CURRENT_YEAR + 1} 之间的年份`, true);
    return null;
  }
  if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) {
    showToast('起始年份不能晚于结束年份', true);
    els.yearFrom.focus();
    return null;
  }
  return {
    topic,
    perspective: els.perspective.value.trim(),
    yearFrom,
    yearTo,
    language: els.language.value,
    type: els.paperType.value,
    openAccess: els.openAccess.checked,
    expandTerms: els.expandTerms.checked,
    conceptLogic: els.conceptLogic.value === 'OR' ? 'OR' : 'AND',
    excludeTopic: els.excludeTopic.value.trim(),
    expandedTerms: els.expandTerms.checked ? getExpandedTerms(topic) : [topic]
  };
}

function buildSearchLink(query, sort) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  for (const field of Object.keys(SEARCH_URL_FIELDS)) {
    if (query[field]) url.searchParams.set(field, query[field]);
  }
  for (const flag of SEARCH_URL_FLAGS) {
    if (query[flag]) url.searchParams.set(flag, '1');
  }
  if (sort !== 'relevance') url.searchParams.set('sort', sort);
  return url.href;
}

function restoreSharedSearch() {
  const params = new URLSearchParams(location.search);
  if (!params.get('topic')?.trim()) return;
  for (const [field, element] of Object.entries(SEARCH_URL_FIELDS)) {
    els[element].value = params.get(field) || (field === 'conceptLogic' ? 'AND' : '');
  }
  for (const flag of SEARCH_URL_FLAGS) {
    els[flag].checked = params.get(flag) === '1';
  }
  if (['cited_by_count:desc', 'publication_date:desc'].includes(params.get('sort'))) {
    els.sortBy.value = params.get('sort');
  }
  updateExpansionHint();
  return performSearch(1);
}

function buildGroupClause(group) {
  const hasPhrase = group.some(term => term.trim().includes(' '));
  const searchTerms = group.filter(term => !(hasPhrase && /^[a-z0-9]{1,3}$/i.test(term)));
  const clauses = searchTerms.map(term => `"${term.replace(/"/g, '')}"`);
  return clauses.length > 1 ? `(${clauses.join(' OR ')})` : clauses[0];
}

function buildSearchClause(query) {
  const groups = getTopicGroups(query.topic).map(group => query.expandTerms ? group : [group[0]]);
  const excludeGroups = query.excludeTopic
    ? getTopicGroups(query.excludeTopic).map(group => query.expandTerms ? group : [group[0]])
    : [];
  const operator = query.conceptLogic === 'OR' ? 'OR' : 'AND';
  const positiveSearch = groups.map(buildGroupClause).join(` ${operator} `);
  return {
    groupCount: groups.length,
    search: excludeGroups.length
      ? `(${positiveSearch}) NOT (${excludeGroups.map(buildGroupClause).join(' OR ')})`
      : positiveSearch
  };
}

function buildApiUrl(query, page, perPage = PAGE_SIZE, sort = els.sortBy.value) {
  const { groupCount, search } = buildSearchClause(query);
  const params = new URLSearchParams({
    page: String(page),
    per_page: String(perPage)
  });
  const filters = [];
  if (groupCount > 1 || query.excludeTopic) filters.push(`title_and_abstract.search:${search}`);
  else params.set('search', search);
  if (query.yearFrom) filters.push(`from_publication_date:${query.yearFrom}-01-01`);
  if (query.yearTo) filters.push(`to_publication_date:${query.yearTo}-12-31`);
  if (query.language) filters.push(`language:${query.language}`);
  if (query.openAccess) filters.push('is_oa:true');
  if (query.type === 'conference') filters.push('primary_location.source.type:conference');
  else if (query.type) filters.push(`type:${query.type}`);
  if (filters.length) params.set('filter', filters.join(','));
  if (sort && sort !== 'relevance') params.set('sort', sort);
  return `${API_BASE}?${params.toString()}`;
}

async function requestOpenAlex(url, { signal } = {}) {
  const key = state.openAlexKey;
  const headers = { Accept: 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  const response = await fetch(url, { signal, headers });
  if (response.ok) return response.json();

  const body = await response.json().catch(() => null);
  if (response.status === 429) {
    if (body?.reason === 'daily_budget') {
      throw new Error(key
        ? 'OpenAlex 今日额度已用完。额度每天北京时间 08:00 重置。'
        : '当前网络的 OpenAlex 匿名日额度已用完。可在 OpenAlex 设置中添加个人密钥，或等到北京时间 08:00 重置。');
    }
    const waitSeconds = Math.ceil(Number(response.headers?.get('Retry-After') || body?.retryAfter));
    const retry = Number.isFinite(waitSeconds) && waitSeconds > 0 ? `${waitSeconds} 秒后` : '稍后';
    throw new Error(`OpenAlex 暂时限制了请求速率，请${retry}重试。`);
  }
  if (response.status === 401) {
    throw new Error(key ? 'OpenAlex 未接受当前密钥，请在 OpenAlex 设置中检查或更换密钥。'
      : '此 OpenAlex 请求需要个人密钥，请先打开 OpenAlex 设置。');
  }
  if (response.status === 403 && (body?.code === 'key_not_activated' || body?.error === 'key_not_activated')) {
    throw new Error('此 OpenAlex 密钥尚未激活，请通过 OpenAlex 邮件完成验证后重试。');
  }
  if (response.status === 403) throw new Error('OpenAlex 拒绝了此请求，请检查当前密钥或访问权限。');
  if (response.status === 400) throw new Error('OpenAlex 无法解析检索条件，请检查关键词和筛选项。');
  throw new Error(`OpenAlex 请求失败（HTTP ${response.status}），请稍后重试。`);
}

function textIncludesTerm(text, term) {
  const needle = term.toLocaleLowerCase();
  if (/^[a-z0-9]{1,3}$/.test(needle)) {
    return new RegExp(`\\b${needle}\\b`, 'i').test(text);
  }
  return text.includes(needle);
}

function rankByPerspective(papers, perspective, semanticTerms = [], topicGroups = []) {
  const focusTerms = perspective.split(/[，,、；;|]+/).map(term => term.trim()).filter(Boolean);
  const terms = [...new Map([...focusTerms, ...semanticTerms].map(term => [term.toLocaleLowerCase(), term])).values()];
  if (!terms.length) return papers;
  papers.forEach(paper => {
    const title = paper.title.toLocaleLowerCase();
    const body = `${paper.abstract} ${paper.concepts.join(' ')}`.toLocaleLowerCase();
    paper.topicCoverage = topicGroups.filter(group => group.some(term =>
      textIncludesTerm(title, term) || textIncludesTerm(body, term)
    )).length;
    paper.matchTerms = terms.filter(term => textIncludesTerm(title, term) || textIncludesTerm(body, term));
    const textScore = paper.matchTerms.reduce((score, term) => {
      const needle = term.toLocaleLowerCase();
      const focusBonus = focusTerms.some(item => item.toLocaleLowerCase() === needle) ? 2 : 0;
      return score + (textIncludesTerm(title, term) ? 3 : 1) + focusBonus;
    }, 0);
    const coverageBonus = paper.topicCoverage * 4 + (topicGroups.length > 1 && paper.topicCoverage === topicGroups.length ? 12 : 0);
    paper.matchScore = textScore + coverageBonus;
  });
  if (els.sortBy.value === 'relevance') {
    papers.sort((a, b) => (b.topicCoverage || 0) - (a.topicCoverage || 0) || b.matchScore - a.matchScore || b.citedBy - a.citedBy);
  }
  return papers;
}

async function performSearch(page = 1) {
  const query = readQuery();
  if (!query) return;
  if (page > MAX_BASIC_PAGE) {
    showToast(`OpenAlex 普通分页仅支持当前每页 12 篇下的前 ${formatNumber(MAX_BASIC_RESULTS)} 条，请缩小检索范围`, true);
    return;
  }
  clearTimeout(showToast.timer);
  els.toast.className = 'toast';
  els.toast.textContent = '';
  state.requestController?.abort();
  state.verificationController?.abort();
  state.doiChecking = false;
  state.requestController = new AbortController();
  state.query = query;
  state.page = page;
  state.sort = els.sortBy.value;
  state.loading = true;
  renderLoading();
  const startedAt = performance.now();

  try {
    const data = await requestOpenAlex(buildApiUrl(query, page, PAGE_SIZE, state.sort), { signal: state.requestController.signal });
    state.papers = rankByPerspective(
      (data.results || []).map(normalizePaper),
      query.perspective,
      query.expandTerms ? query.expandedTerms : [],
      getTopicGroups(query.topic)
    );
    state.total = data.meta?.count || 0;
    state.elapsed = ((performance.now() - startedAt) / 1000).toFixed(1);
    state.loading = false;
    startDoiVerification(state.papers);
    renderResults();
  } catch (error) {
    if (error.name === 'AbortError') return;
    state.loading = false;
    state.papers = [];
    state.total = 0;
    renderError(error.message || '网络连接失败，请检查网络后重试。');
  }
}

function renderLoading() {
  els.resultCount.textContent = '';
  els.resultContext.textContent = '正在连接全球开放文献数据库…';
  els.resultsActions.hidden = true;
  els.activeFilters.hidden = true;
  els.pagination.hidden = true;
  els.results.innerHTML = `<div class="loading-state" aria-label="正在检索">
    ${Array.from({ length: 3 }, () => `<div class="skeleton-card">
      <div class="skeleton short"></div><div class="skeleton title"></div>
      <div class="skeleton title-second"></div><div class="skeleton lines"></div>
      <div class="skeleton paragraph"></div></div>`).join('')}
  </div>`;
  const button = els.form.querySelector('.search-button');
  button.disabled = true;
  button.querySelector('span').textContent = '检索中…';
}

function restoreSearchButton() {
  const button = els.form.querySelector('.search-button');
  button.disabled = false;
  button.querySelector('span').textContent = '查找论文';
}

function formatNumber(number) {
  return new Intl.NumberFormat('zh-CN').format(number || 0);
}

function authorPreview(authors) {
  if (!authors.length) return '作者信息未提供';
  const preview = authors.slice(0, 3).join(', ');
  return authors.length > 3 ? `${preview} 等 ${authors.length} 位作者` : preview;
}

function renderActiveFilters() {
  const query = state.query;
  const filters = [];
  if (query.perspective) filters.push(`关注维度（仅排序）：${query.perspective}`);
  if (query.yearFrom || query.yearTo) filters.push(`年份：${query.yearFrom || '最早'} — ${query.yearTo || '至今'}`);
  if (query.language) filters.push(languageNames[query.language] || query.language);
  if (query.type) filters.push(typeNames[query.type] || query.type);
  if (query.openAccess) filters.push('开放获取');
  if (getTopicGroups(query.topic).length > 1) filters.push(`逻辑：${query.conceptLogic === 'OR' ? 'OR 任一包含' : 'AND 同时包含'}`);
  if (query.excludeTopic) filters.push(`NOT 排除：${query.excludeTopic}`);
  if (query.expandTerms && query.expandedTerms.length > 1) filters.push(`扩展词：${query.expandedTerms.slice(1).join('、')}`);
  const { groupCount, search } = buildSearchClause(query);
  const searchField = groupCount > 1 || query.excludeTopic ? '题名与摘要' : 'OpenAlex 全文索引';
  els.activeFilters.innerHTML = `${filters.map(filter => `<span class="filter-chip">${escapeHTML(filter)}</span>`).join('')}
    <details class="actual-query"><summary>实际检索式 · ${searchField}</summary><code>${escapeHTML(search)}</code></details>`;
  els.activeFilters.hidden = false;
}

function primaryActionLabel(paper) {
  if (paper.primaryKind === 'record') return '查看论文记录';
  if (paper.primaryKind === 'openalex') return '查看文献条目';
  if (paper.primaryKind === 'publisher') return '前往出版商论文页';
  if (paper.primaryKind === 'repository') return '查看知识库论文页';
  return paper.isOA ? '阅读开放全文' : '查看论文';
}

function paperCard(paper, index) {
  const badges = [
    `<span class="badge">${escapeHTML(typeNames[paper.type] || '研究文献')}</span>`,
    paper.isOA ? '<span class="badge oa">开放获取</span>' : '',
    paper.doiStatus === 'verified' ? '<span class="badge oa">DOI 题名已核验</span>' : '',
    paper.doiStatus === 'registered' ? '<span class="badge oa">DOI 已登记</span>' : '',
    paper.doiStatus === 'unregistered' ? '<span class="badge">DOI 未登记</span>' : '',
    paper.doiStatus === 'mismatch' ? '<span class="badge">DOI 题名不匹配</span>' : '',
    paper.language ? `<span class="badge lang">${escapeHTML(languageNames[paper.language] || paper.language.toUpperCase())}</span>` : '',
    paper.matchTerms.length ? `<span class="badge match">语义匹配 · ${escapeHTML(paper.matchTerms.slice(0, 2).join('、'))}</span>` : ''
  ].join('');
  const concepts = paper.concepts.map(concept => `<span class="concept">${escapeHTML(concept)}</span>`).join('');
  const paperLink = paper.url ? `<a class="card-button primary" href="${escapeHTML(paper.url)}" target="_blank" rel="noopener noreferrer" title="首选来源：${escapeHTML(paper.primarySource)}">
    ${primaryActionLabel(paper)}<svg viewBox="0 0 16 16" fill="none"><path d="M5 11 11 5M5 5h6v6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>` : '';

  return `<article class="paper-card" style="animation-delay:${Math.min(index * 35, 280)}ms">
    <div class="card-topline">
      <div class="card-badges">${badges}</div>
      <label class="compare-check"><input type="checkbox" data-compare-id="${escapeHTML(paper.id)}" ${isPaperCompared(paper) ? 'checked' : ''}> 加入对比</label>
    </div>
    <h3 class="paper-title"><button type="button" data-action="detail" data-paper-id="${escapeHTML(paper.id)}">${escapeHTML(paper.title)}</button></h3>
    <p class="paper-authors">${escapeHTML(authorPreview(paper.authors))}</p>
    <p class="paper-source">${escapeHTML(paper.source)}<i>·</i>${escapeHTML(paper.year || '年份未知')}</p>
    <div class="summary-box">
      <div class="summary-label"><svg viewBox="0 0 16 16" fill="none"><path d="M3 2.5h10v11H3zM5.5 5.5h5M5.5 8h5M5.5 10.5h3" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/></svg>内容速览</div>
      <p>${escapeHTML(paper.summary)}</p>
    </div>
    ${concepts ? `<div class="concepts">${concepts}</div>` : ''}
    <div class="card-footer">
      <div class="paper-metrics">
        <span><svg viewBox="0 0 16 16" fill="none"><path d="m3 11 3-3 2 2 4-5 1 1M3 2v11h10" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>被引 ${formatNumber(paper.citedBy)} 次</span>
        ${paper.doi ? `<span title="DOI">DOI ${escapeHTML(paper.doi)}</span>` : '<span>开放文献条目</span>'}
      </div>
      <div class="card-actions">
        <button class="card-button save-button${isPaperSaved(paper) ? ' saved' : ''}" type="button" data-action="save" data-paper-id="${escapeHTML(paper.id)}">${isPaperSaved(paper) ? '已收藏' : '收藏'}</button>
        <button class="card-button" type="button" data-action="trail" data-paper-id="${escapeHTML(paper.id)}">查引用</button>
        <button class="card-button cite" type="button" data-action="cite" data-paper-id="${escapeHTML(paper.id)}">
          <svg viewBox="0 0 16 16" fill="none"><path d="M6.5 4C4 4.7 3 6.1 3 8.7V12h3.8V8.3H5.2c.1-1.5.8-2.3 2.2-2.8L6.5 4Zm6 0c-2.5.7-3.5 2.1-3.5 4.7V12h3.8V8.3h-1.6c.1-1.5.8-2.3 2.2-2.8l-.9-1.5Z" fill="currentColor"/></svg>引用</button>
        <button class="card-button" type="button" data-action="sources" data-paper-id="${escapeHTML(paper.id)}" title="查看出版商、开放知识库与其他备用入口">备用来源</button>
        ${paper.pdf ? `<a class="card-button" href="${escapeHTML(paper.pdf)}" target="_blank" rel="noopener noreferrer">PDF</a>` : ''}
        ${paperLink}
      </div>
    </div>
  </article>`;
}

function searchRecoveryActions() {
  const canUseOr = getTopicGroups(state.query.topic).length > 1 && state.query.conceptLogic === 'AND';
  return `<div class="recovery-actions">
    ${canUseOr ? '<button class="state-button" type="button" data-action="use-or">改用 OR 扩大检索</button>' : ''}
    <button class="state-button secondary" type="button" data-action="relax">移除部分限制并重试</button>
  </div>`;
}

function renderResults() {
  restoreSearchButton();
  renderActiveFilters();
  els.resultsActions.hidden = false;
  els.resultCount.textContent = `${formatNumber(state.total)} 篇`;
  const checkedDois = state.papers.filter(paper => ['verified', 'registered', 'unregistered', 'mismatch'].includes(paper.doiStatus)).length;
  const verificationText = state.doiChecking ? ' · 正在核验 DOI 入口' : (checkedDois ? ` · 已复核 ${checkedDois} 个 DOI` : '');
  els.resultContext.textContent = `${state.query.topic} · ${state.elapsed} 秒${verificationText}`;
  updateCompareButton();
  updateSubscribeButton();
  if (!state.papers.length) {
    els.results.innerHTML = `<div class="state-panel">
      <div class="state-icon"><svg viewBox="0 0 28 28" fill="none"><circle cx="12" cy="12" r="7" stroke="currentColor" stroke-width="1.6"/><path d="m17 17 5 5M8.5 12h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></div>
      <h3>暂时没有找到匹配的论文</h3>
      <p>可改用 OR 保留任一概念，或移除年份、语言、文献类型、开放获取与 NOT 限制。</p>
      ${searchRecoveryActions()}
    </div>`;
    els.pagination.hidden = true;
    return;
  }
  const recovery = state.total <= 5 ? `<div class="search-recovery"><div><strong>检索结果较少</strong><span>可扩大概念关系或移除部分限制，当前结果会保留到下次检索完成。</span></div>${searchRecoveryActions()}</div>` : '';
  els.results.innerHTML = recovery + state.papers.map(paperCard).join('');
  renderPagination();
}

function renderError(message) {
  restoreSearchButton();
  els.resultCount.textContent = '';
  els.resultContext.textContent = '检索未完成';
  els.resultsActions.hidden = true;
  els.pagination.hidden = true;
  els.results.innerHTML = `<div class="state-panel">
    <div class="state-icon"><svg viewBox="0 0 28 28" fill="none"><path d="M14 4 25 23H3L14 4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 10v6M14 20h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div>
    <h3>检索未完成</h3><p>${escapeHTML(message)}</p>
    <div class="recovery-actions">
      <button class="state-button" type="button" data-action="retry">重新检索</button>
      <button class="state-button secondary" type="button" data-action="openalex-settings">OpenAlex 设置</button>
    </div>
  </div>`;
}

function renderPagination() {
  const totalPages = Math.ceil(state.total / PAGE_SIZE);
  const accessiblePages = Math.min(totalPages, MAX_BASIC_PAGE);
  const hasPrevious = state.page > 1;
  const hasNext = state.papers.length === PAGE_SIZE && state.page < accessiblePages;
  const pageSummary = state.total > MAX_BASIC_RESULTS
    ? `可浏览 ${accessiblePages} 页 · 普通分页上限 ${formatNumber(MAX_BASIC_RESULTS)} 条`
    : `约 ${totalPages} 页`;
  els.pagination.hidden = !(hasPrevious || hasNext);
  els.pagination.innerHTML = `
    <button class="page-button" type="button" data-action="page" data-page="${state.page - 1}" ${hasPrevious ? '' : 'disabled'}>上一页</button>
    <span class="page-indicator">第 ${state.page} 页${state.total ? ` · ${pageSummary}` : ''}</span>
    <button class="page-button" type="button" data-action="page" data-page="${state.page + 1}" ${hasNext ? '' : 'disabled'}>下一页</button>`;
}

function findPaper(id) {
  return state.papers.find(paper => String(paper.id) === id);
}

function openModal(content, wide = false) {
  state.draftRequestController?.abort();
  state.draftRequestController = null;
  state.papersModalController?.abort();
  state.papersModalController = new AbortController();
  state.modalRevision += 1;
  state.lastFocusedElement = document.activeElement;
  els.modal.classList.toggle('modal-wide', wide);
  els.modalContent.innerHTML = content;
  els.modalOverlay.hidden = false;
  document.body.style.overflow = 'hidden';
  els.modal.scrollTop = 0;
  els.modalClose.focus();
}

function closeModal() {
  state.draftRequestController?.abort();
  state.draftRequestController = null;
  state.papersModalController?.abort();
  if (els.modalContent.querySelector('#draftAssistantForm')) els.modalContent.replaceChildren();
  state.modalRevision += 1;
  els.modalOverlay.hidden = true;
  document.body.style.overflow = '';
  state.lastFocusedElement?.focus();
}

function openDetail(paper, toolsView = '') {
  state.activePaper = paper;
  const concepts = paper.concepts.map(concept => `<span class="concept">${escapeHTML(concept)}</span>`).join('');
  const doiLink = paper.doi ? `<a href="https://doi.org/${encodeURIComponent(paper.doi)}" target="_blank" rel="noopener noreferrer" title="${escapeHTML(paper.doi)}">${escapeHTML(paper.doi)}</a>` : '<strong>未提供</strong>';
  openModal(`<div class="modal-body">
    <p class="modal-eyebrow">PAPER DETAILS · 论文详情</p>
    <h2 id="modalTitle">${escapeHTML(paper.title)}</h2>
    <p class="modal-meta">${escapeHTML(paper.authors.join(', ') || '作者信息未提供')}<br>${escapeHTML(paper.source)} · ${escapeHTML(paper.year || '年份未知')}</p>
    <div class="modal-stats">
      <span class="badge">${escapeHTML(typeNames[paper.type] || '研究文献')}</span>
      ${paper.isOA ? '<span class="badge oa">开放获取</span>' : ''}
      <span class="badge">被引 ${formatNumber(paper.citedBy)} 次</span>
    </div>
    <section class="modal-section"><h3>公开摘要</h3><p>${escapeHTML(paper.abstract || '数据库未提供该论文的公开摘要。请通过下方来源链接阅读原文，以免遗漏研究方法与结论。')}</p></section>
    ${concepts ? `<section class="modal-section"><h3>研究主题</h3><div class="concepts">${concepts}</div></section>` : ''}
    <section class="modal-section"><div class="detail-grid">
      <div><span>发表日期</span><strong>${escapeHTML(paper.date || '未提供')}</strong></div>
      <div><span>语言</span><strong>${escapeHTML(languageNames[paper.language] || paper.language || '未提供')}</strong></div>
      <div><span>DOI</span>${doiLink}</div>
      <div><span>开放获取</span><strong>${paper.isOA ? '是，可查找公开全文' : '未标记为开放获取'}</strong></div>
    </div></section>
    <div class="modal-actions">
      ${paper.url ? `<a class="card-button primary" href="${escapeHTML(paper.url)}" target="_blank" rel="noopener noreferrer">${primaryActionLabel(paper)} <span>↗</span></a>` : ''}
      <button class="card-button" type="button" data-modal-action="sources">全部访问方式</button>
      <button class="card-button" type="button" data-modal-action="cite">生成完整引用</button>
    </div>
    <div class="paper-tools" data-detail-paper-tools></div>
  </div>`);
  mountPaperTools(els.modalContent.querySelector('[data-detail-paper-tools]'), paper, { initial: toolsView });
}

function orderedAccessOptions(paper) {
  const options = [...paper.accessOptions];
  if (paper.openalexUrl && !options.some(option => option.url === paper.openalexUrl)) {
    options.push({ url: paper.openalexUrl, kind: 'page', sourceName: 'OpenAlex 文献条目', isOA: true, isRepository: false, isDOI: false, isOpenAlex: true });
  }
  const score = option => (option.url === paper.url ? 1000 : 0) + accessScore(option, paper);
  return options.sort((a, b) => score(b) - score(a));
}

function cnkiSearchUrl(paper) {
  const query = encodeURIComponent(paper.title);
  return `https://kns.cnki.net/kns8s/defaultresult/index?kw=${query}&korder=TI`;
}

function openSources(paper) {
  state.activePaper = paper;
  const options = orderedAccessOptions(paper);
  const rows = options.map(option => {
    const hostname = new URL(option.url).hostname.replace(/^www\./, '');
    const recommended = option.url === paper.url;
    const flags = [
      recommended ? '<span class="access-recommended">首选</span>' : '',
      hasUnresolvableHost(option) ? '<span>域名不可解析</span>' : '',
      option.isRepository ? '<span>开放知识库</span>' : '',
      option.kind === 'pdf' ? '<span>PDF</span>' : '',
      option.isOA && !option.isOpenAlex ? '<span>开放获取</span>' : '',
      option.isDOI ? '<span>DOI</span>' : '',
      option.isDOI && paper.doiStatus === 'verified' ? '<span>题名已核验</span>' : '',
      option.isDOI && paper.doiStatus === 'registered' ? '<span>已登记</span>' : '',
      option.isDOI && paper.doiStatus === 'unregistered' ? '<span>未登记</span>' : '',
      option.isDOI && paper.doiStatus === 'mismatch' ? '<span>题名不匹配</span>' : ''
    ].join('');
    return `<a class="access-option" href="${escapeHTML(option.url)}" target="_blank" rel="noopener noreferrer">
      <span class="access-icon">${option.kind === 'pdf' ? 'PDF' : '↗'}</span>
      <span class="access-info"><strong>${escapeHTML(option.sourceName)}</strong><small>${escapeHTML(hostname)}</small></span>
      <span class="access-flags">${flags}</span>
      <span class="access-go">打开 ↗</span>
    </a>`;
  }).join('');
  const cnkiUrl = cnkiSearchUrl(paper);
  openModal(`<div class="modal-body">
    <p class="modal-eyebrow">ACCESS OPTIONS · 真实来源</p>
    <h2 id="modalTitle">选择论文访问入口</h2>
    <p class="citation-intro">${escapeHTML(paper.title)}</p>
    <div class="access-tip">首选入口优先使用 PMC 正文、已登记 DOI 的出版商论文页和具体知识库论文页；OAI、导出、检索页及已确认不可解析的域名不会作为首选。标有“题名已核验”的 DOI 已核对登记题名。403 或人机验证不代表论文不存在，可在浏览器中完成验证。</div>
    <div class="access-list">${rows}</div>
    <section class="cnki-search">
      <h3>中国知网检索</h3>
      <p>上方 PDF 无法打开时，可在中国知网按本篇论文题名检索。部分全文可能需要机构权限或付费，并可能出现人机验证。</p>
      <div class="access-list">
        <a class="access-option cnki-search-option" href="${escapeHTML(cnkiUrl)}" target="_blank" rel="noopener noreferrer">
          <span class="access-icon">知</span>
          <span class="access-info"><strong>中国知网（CNKI）</strong><small>按论文题名检索知网收录结果</small></span>
          <span class="access-go">搜索 ↗</span>
        </a>
      </div>
    </section>
    <p class="access-footnote">论文入口来自 OpenAlex 位置元数据，DOI 核验使用 Crossref 与 DOI 注册机构数据；核验服务不可用时会保留原入口。知网链接为站外题名检索，收录与下载权限以知网页面为准。全程不经过代理或第三方转链。</p>
  </div>`);
}

function paperKey(paper) {
  return paper.doi ? `doi:${paper.doi.toLocaleLowerCase()}` : `id:${paper.id || paper.title}`;
}

function isPaperCompared(paper) {
  return state.comparePapers.some(item => paperKey(item) === paperKey(paper));
}

function isPaperSaved(paper) {
  return state.library.some(item => paperKey(item) === paperKey(paper));
}

function updateCompareButton() {
  els.compareButton.querySelector('span').textContent = `对比 ${state.comparePapers.length}`;
  els.compareButton.disabled = state.comparePapers.length < 2;
}

function toggleCompare(paperId, checked) {
  const paper = findPaper(paperId);
  if (!paper) return;
  if (checked && !isPaperCompared(paper)) {
    if (state.comparePapers.length >= 6) {
      showToast('一次最多对比 6 篇论文', true);
      const input = [...document.querySelectorAll('[data-compare-id]')].find(item => item.dataset.compareId === String(paper.id));
      if (input) input.checked = false;
      return;
    }
    state.comparePapers.push(paper);
  } else if (!checked) {
    state.comparePapers = state.comparePapers.filter(item => paperKey(item) !== paperKey(paper));
  }
  updateCompareButton();
}

function abstractSentences(paper) {
  return writingSentences(paper.abstract);
}

const EVIDENCE_LABELS = {
  question: '研究问题 / 范围',
  method: '实证研究方法',
  reviewMethod: '综述检索与筛选',
  sample: '样本 / 数据',
  corpus: '纳入文献',
  conclusion: '主要结论',
  limitation: '局限与未来研究'
};
const EVIDENCE_ORDER = ['question', 'method', 'reviewMethod', 'sample', 'corpus', 'conclusion', 'limitation'];
const EVIDENCE_PATTERNS = {
  question: /\b(?:aim|objective|purpose)(?: of (?:this|the) (?:study|review|paper))? (?:is|was|were)\b|\bwe (?:aim|sought|investigate|examine)\b|\bthis (?:study|review|paper) (?:aims|investigates|examines|seeks|addresses)\b|\bresearch questions?\b|旨在|目的在于|研究问题|本研究(?:旨在|探讨|考察|调查)/i,
  method: /\b(?:we|the (?:study|authors)) (?:used|employed|conducted|performed|applied|developed|validated|collected|analy[sz]ed)\b|\b(?:using|employing) (?:a |an |the )?(?:experiment|survey|interview|simulation|regression|questionnaire|dataset|model)\b|\bmethods?[:：]|\b(?:randomized controlled trial|cross-sectional study|cohort study|case-control study)\b|采用|运用|进行了?.{0,16}(?:实验|调查|访谈|仿真|回归)|研究方法[:：]/i,
  reviewMethod: /\bwe (?:searched|screened|reviewed)\b|\b(?:PRISMA|inclusion criteria|exclusion criteria|systematic search)\b|\b(?:databases?|PubMed|Scopus|Web of Science|CNKI)\b.{0,80}\b(?:searched|search)\b|检索了|纳入标准|排除标准|系统检索|数据库检索/i,
  sample: /\b\d[\d,]*\s+(?:participants|respondents|patients|students|teachers|participants|observations|datasets)\b|\b(?:sample|dataset) (?:consisted|included|comprised|was|were)\b|\bdata (?:were|was) collected from\b|\bdata from\b|样本(?:量|为|包括)|数据来自|数据集(?:包含|包括)|\d[\d,]*\s*(?:名|个)(?:受试者|参与者|学生|患者|受访者)/i,
  corpus: /\b\d[\d,]*\s+(?:studies|articles|papers|publications|records)\b|\b(?:included|analy[sz]ed)\s+\d[\d,]*\s+(?:studies|articles|papers)\b|纳入.{0,12}\d[\d,]*\s*篇|\d[\d,]*\s*篇(?:文献|论文|研究)/i,
  conclusion: /\b(?:results|findings) (?:show|showed|indicate|indicated|suggest|suggested|demonstrate|demonstrated)\b|\bwe (?:found|find|conclude|demonstrate)\b|\b(?:in conclusion|these findings suggest)\b|结果表明|研究发现|结果显示|结论(?:是|表明|指出)|本文认为/i,
  limitation: /\b(?:limitations?|limited by|future research|future work|shortcomings?)\b|局限|未来研究|研究不足|不足之处/i
};

function isReviewPaper(paper) {
  return paper.type === 'review' || /\b(?:systematic|scoping|literature) review\b|\bmeta-analysis\b|系统综述|范围综述|文献综述|荟萃分析/i.test(paper.title);
}

function comparisonFields(paper) {
  return isReviewPaper(paper)
    ? ['question', 'reviewMethod', 'corpus', 'conclusion', 'limitation']
    : ['question', 'method', 'sample', 'conclusion', 'limitation'];
}

function extractAbstractEvidence(paper) {
  const sentences = abstractSentences(paper);
  const evidence = {};
  const usedSentences = new Set();
  const fields = comparisonFields(paper);
  ['limitation', 'conclusion', 'question', 'reviewMethod', 'method', 'corpus', 'sample']
    .filter(field => fields.includes(field))
    .forEach(field => {
      const index = sentences.findIndex((sentence, sentenceIndex) => !usedSentences.has(sentenceIndex) && EVIDENCE_PATTERNS[field].test(sentence));
      if (index >= 0) {
        evidence[field] = { text: sentences[index], index };
        usedSentences.add(index);
      }
    });
  return evidence;
}

function extractDraftTopics(draft) {
  const text = draft.normalize('NFKC').toLocaleLowerCase()
    .replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}/g, ' ');
  const candidates = new Map();
  const add = (term, position, weight) => {
    if (term.length > 42) return;
    const candidate = candidates.get(term) || { count: 0, weight, position };
    candidate.count += 1;
    candidate.weight = Math.max(candidate.weight, weight);
    candidates.set(term, candidate);
  };
  const dictionary = new Set(TOPIC_EXPANSIONS.flatMap(group => [...group.keys, ...group.terms])
    .map(term => term.toLocaleLowerCase()).filter(term => term.length > 2));
  dictionary.add('generative ai');
  const recognized = [...dictionary].filter(term => textIncludesTerm(text, term));
  for (const term of recognized) {
    if (!recognized.some(other => other !== term && textIncludesTerm(other, term))) {
      add(term, text.indexOf(term), 6);
    }
  }

  const hanWords = new Intl.Segmenter('zh', { granularity: 'word' });
  for (const match of text.matchAll(/[a-z]+(?:[ -][a-z]+)*|\p{Script=Han}+/gu)) {
    const chinese = /^\p{Script=Han}/u.test(match[0]);
    const tokens = chinese ? Array.from(hanWords.segment(match[0]), item => item.segment) : match[0].split(' ');
    tokens.forEach((token, i) => {
      if (token.length < 2 || DRAFT_STOP_WORDS.has(token)) return;
      if (token.length > 2 || chinese) add(token, match.index, 0);
      const next = tokens[i + 1];
      if (next?.length >= 2 && !DRAFT_STOP_WORDS.has(next)) {
        add(chinese ? token + next : `${token} ${next}`, match.index, 1.5);
      }
    });
  }
  const score = candidate => candidate.weight + Math.log2(1 + candidate.count) * 2 + (candidate.position < 180 ? 1 : 0);
  const ordered = [...candidates].sort((a, b) => score(b[1]) - score(a[1]));
  const reliable = ordered.filter(([, candidate]) => candidate.count > 1 || candidate.weight >= 6);
  const topics = [];
  for (const [term] of reliable.length > 1 ? reliable : ordered) {
    if (topics.some(topic => textIncludesTerm(topic, term) || textIncludesTerm(term, topic))) continue;
    topics.push(term);
    if (topics.length === 4) break;
  }
  return topics;
}

function draftBody(draft) {
  const beforeReferences = draft.split(/^\s*(?:#{1,6}\s*)?(?:references|works cited|bibliography|参考文献)\s*[:：]?\s*$/im)[0];
  const memo = beforeReferences.match(/^\s*(?:#{1,6}\s*)?(?:writer[’']s memo|写作备忘录)\s*$/im);
  if (!memo) return beforeReferences;
  const afterMemo = beforeReferences.slice(memo.index + memo[0].length);
  const body = afterMemo.split(/(?:\r?\n[ \t]*){4,}(?=\S)/);
  return body.length > 1 ? body.slice(1).join('\n\n') : beforeReferences;
}

function draftMatchesGroup(text, terms) {
  const normalized = text.normalize('NFKC').toLowerCase().replace(/[-‐‑–]/g, ' ');
  return terms.some(term => {
    if (term === 'randomi?ed') return /\brandomi[sz]ed\b/.test(normalized);
    const normalizedTerm = term.replace(/-/g, ' ');
    if (!term.endsWith('*')) return textIncludesTerm(normalized, normalizedTerm);
    const prefix = normalizedTerm.slice(0, -1);
    return new RegExp(`\\b${prefix}`).test(normalized);
  });
}

function draftScopeMatches(text, terms) {
  const normalized = (text || '').normalize('NFKC').toLowerCase().replace(/[-‐‑–]/g, ' ');
  return terms.some(term => {
    if (/\p{Script=Han}/u.test(term)) return normalized.includes(term);
    const expression = term.replace(/\*$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${expression}${term.endsWith('*') ? '' : '\\b'}`).test(normalized);
  });
}

function draftStudyScope(text) {
  const firstLine = text.trim().split(/\r?\n/, 1)[0];
  const candidates = source => DRAFT_STUDY_SCOPES.filter(scope => [scope.terms, ...(scope.specific || []).map(option => option.terms)]
    .some(terms => draftScopeMatches(scope.ignore ? source.replace(scope.ignore, '') : source, terms)));
  const positive = source => source.split(/(?:[，,；;]?\s*(?:不看|不要|不考虑|排除)|\b(?:excluding|except for|exclude)\b)/i, 1)[0];
  const first = candidates(positive(firstLine));
  const matches = first.length ? first : candidates(positive(text));
  if (matches.length !== 1) return null;
  const scope = matches[0];
  const input = first.length ? positive(firstLine) : positive(text);
  const specific = scope.specific?.filter(option => draftScopeMatches(input, option.terms)) || [];
  if (specific.length !== 1) return scope;
  const reject = [...(scope.reject || []), ...scope.specific.filter(option => option !== specific[0]).flatMap(option => option.terms)];
  return { ...scope, ...specific[0], reject };
}

function matchesDraftStudyScope(paper, scope) {
  if (!scope) return true;
  const text = `${paper.title}\n${paper.abstract || ''}`;
  if (scope.titleExclude?.test(paper.title)) return false;
  if (scope.reject && draftScopeMatches(text, scope.reject)) return false;
  const matches = value => draftScopeMatches(scope.ignore ? value.replace(scope.ignore, '') : value, scope.terms);
  if (matches(paper.title)) return true;
  return abstractSentences(paper).some(sentence => matches(sentence)
    && /\b(?:methods?|results?|were exposed|we (?:studied|investigated|examined|collected|sampled|assessed|measured|analy[sz]ed)|samples?|specimens?|participants?|exposure|measured|treated|showed|found|increased|reduced)\b|方法|结果|选取|纳入|暴露|测定|样本|发现|研究对象/i.test(sentence));
}

function draftDomainConceptPair(text, heading = text) {
  const pairs = [...DRAFT_DOMAIN_PAIRS, ...DRAFT_SOCIAL_PAIRS]
    .filter(pair => pair.every(group => draftMatchesGroup(text, group)));
  const pair = pairs.sort((a, b) => b.filter(group => draftMatchesGroup(heading, group)).length
    - a.filter(group => draftMatchesGroup(heading, group)).length)[0];
  if (!pair) return null;
  const scope = DRAFT_DOMAIN_SCOPES[pair[0][0]];
  return scope && draftMatchesGroup(text, scope) ? [...pair, scope] : pair;
}

function draftEnglishClaimGroups(heading) {
  const clauses = /^(.{5,105}?)\s+(?:(?:can|may|might|could)\s+)?(?:increas\w*|reduc\w*|chang\w*|affect\w*|alter\w*|improv\w*|influenc\w*|predict\w*|caus\w*)\s+(.{5,145})$/i.exec(heading);
  if (!clauses || /\p{Script=Han}/u.test(heading)) return null;
  const words = clause => (clause.toLowerCase().match(/[a-z]{3,}/g) || []).filter(word => !DRAFT_STOP_WORDS.has(word));
  const subject = words(clauses[1]);
  const outcome = words(clauses[2]);
  if (!subject.length || subject.length > 5 || !outcome.length) return null;
  const plural = word => word.length >= 5 && /s$/.test(word) && !/(?:ss|us|is|ics)$/.test(word) ? `${word.slice(0, -1)}*` : word;
  const subjectTerms = [subject.join(' '), ...subject.slice(0, -1).map((word, index) => `${word} ${plural(subject[index + 1])}`),
    ...(subject.length <= 2 ? subject.map(plural) : [])];
  const outcomeTerms = [...outcome.slice(0, -1).map((word, index) => `${word} ${plural(outcome[index + 1])}`), ...outcome.map(plural)];
  return [[...new Set(subjectTerms)], [...new Set(outcomeTerms)]];
}

function draftSearchPlan(text, topics, focusText, scopeText = text) {
  const focusTerms = getTopicSegments(focusText).map(term => term.normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '').trim()).filter(term => term.length > 1 && term.length <= 42).slice(0, 2);
  const mentalHealth = draftMatchesGroup(text, DRAFT_MENTAL_HEALTH_TERMS)
    && (draftMatchesGroup(text, DRAFT_AI_TERMS) || /\bartificial intelligence\b|人工智能/.test(text.toLowerCase()));
  const heading = text.trim().split(/[\r\n]+/, 1)[0].slice(0, 190);
  const concepts = DRAFT_CONCEPT_GROUPS.filter(group => draftMatchesGroup(text, group))
    .sort((a, b) => Number(draftMatchesGroup(heading, b)) - Number(draftMatchesGroup(heading, a)));
  const domainPair = mentalHealth ? null : draftDomainConceptPair(text, heading);
  const claimGroups = !mentalHealth && !domainPair && concepts.length < 2 ? draftEnglishClaimGroups(heading) : null;
  const topicGroups = mentalHealth
    ? [DRAFT_MENTAL_HEALTH_TERMS, DRAFT_AI_TERMS]
    : domainPair || claimGroups || (concepts.length >= 2 ? concepts.slice(0, 2) : [topics.slice(0, 1), topics.slice(1)].filter(group => group.length));
  const studyScope = draftStudyScope(scopeText);
  const requiredGroups = [...(domainPair?.slice(2) || []), ...(studyScope ? [studyScope.terms] : [])];
  const groups = [...topicGroups, ...(studyScope ? [studyScope.terms] : [])];
  const generative = mentalHealth && /generative\s+ai|large language models?|\bllms?\b|生成式|大语言模型/i.test(text);
  const workTypes = DRAFT_SOCIAL_PAIRS.some(pair => pair[0] === domainPair?.[0]) ? [...DRAFT_WORK_TYPES, 'book'] : DRAFT_WORK_TYPES;
  const focuses = mentalHealth ? DRAFT_MENTAL_HEALTH_FOCUSES.filter(item => item.cue.test(text)) : [];
  if (focusTerms.length) focuses.unshift({ label: '你指定的论点', terms: focusTerms });
  const selectedFocuses = focuses.slice(0, 3);
  const usesChinese = /\p{Script=Han}/u.test(text);
  const queryTerms = (terms, limit, includeChinese) => {
    const english = terms.filter(term => !/\p{Script=Han}/u.test(term));
    const chinese = terms.filter(term => /\p{Script=Han}/u.test(term));
    return (usesChinese && includeChinese ? [...chinese.slice(0, 1), ...english, ...chinese.slice(1)] : [...english, ...chinese])
      .slice(0, terms === studyScope?.terms && studyScope.reject ? Math.max(limit, 10) : limit);
  };
  const makeQuery = (label, searchGroups, perPage) => {
    const search = searchGroups.map(group => buildGroupClause(group)).join(' AND ');
    const field = /[*?]/.test(search) ? 'title_and_abstract.search.exact' : 'title_and_abstract.search';
    const filters = [`type:${workTypes.join('|')}`, `${field}:${search}`];
    if (generative) filters.push('from_publication_date:2022-11-30');
    const params = new URLSearchParams({ per_page: String(perPage), filter: filters.join(',') });
    return { label, search, url: `${API_BASE}?${params}` };
  };
  const queries = [makeQuery('核心主题', groups.map(group => queryTerms(group, domainPair || claimGroups ? 5 : 3, true)), 30)];
  if (!mentalHealth && (domainPair || concepts.length >= 2) && usesChinese) {
    const translated = makeQuery('英文主题词补查', groups.map(group => queryTerms(group, domainPair ? 5 : 3, false)), 24);
    if (translated.url !== queries[0].url) queries.push(translated);
  }
  selectedFocuses.forEach(focus => {
    const core = groups.map(group => queryTerms(group, 2, true));
    queries.push(makeQuery(focus.label, [...core, queryTerms(focus.terms, 2, false)], 18));
  });
  const allowRelated = !mentalHealth && (Boolean(domainPair || claimGroups) || concepts.length >= 2);
  const relatedQuery = allowRelated ? makeQuery('结果较少时补查', [...new Set([groups[0], ...requiredGroups])]
    .map(group => queryTerms(group, 3, true)), 18) : null;
  return { groups, focuses: selectedFocuses, queries, generative, allowRelated, relatedQuery, workTypes, studyScope,
    requiredGroups, domainSpecific: Boolean(domainPair || claimGroups) };
}

function draftExcerpts(paper, terms) {
  const sentences = abstractSentences(paper);
  const isPurpose = sentence => /\b(?:aims?|objectives?|purpose)\s+(?:(?:of this (?:study|review|paper)|was|is|were|are)\s+)*to\b|^(?:objective[s]?|aim[s]?)\s*:|研究(?:目的|旨在)|本文旨在/i.test(sentence);
  const isLimitation = sentence => /\b(?:limitations? (?:of (?:this|our)|is|are|was|were|include)|limited by|future (?:research|work)|larger (?:clinical )?samples (?:are|is) needed)\b|(?:本研究|该研究).{0,8}局限|未来研究/i.test(sentence);
  const score = sentence => terms.filter(group => draftMatchesGroup(sentence, group)).length;
  const ranked = [...sentences].sort((a, b) => score(b) - score(a));
  const conclusion = ranked.find(sentence => !isPurpose(sentence)
    && (EVIDENCE_PATTERNS.conclusion.test(sentence) || /^(?:results|findings|conclusions?)\s*[:：]/i.test(sentence)));
  const limitation = ranked.find(sentence => sentence !== conclusion && !isPurpose(sentence) && isLimitation(sentence));
  const excerpts = [];
  if (conclusion) excerpts.push({ text: conclusion, label: EVIDENCE_LABELS.conclusion });
  if (limitation) excerpts.push({ text: limitation, label: EVIDENCE_LABELS.limitation });
  if (!excerpts.length && ranked.length && score(ranked[0])) {
    excerpts.push({ text: ranked[0], label: '相关摘要原句' });
  }
  return excerpts;
}

function draftEvidence(papers, plan) {
  const ranked = [];
  for (const paper of papers) {
    const text = `${paper.title}\n${paper.abstract}`;
    const type = paper.type === 'proceedings-article' ? 'conference-paper' : paper.type;
    if (!matchesDraftStudyScope(paper, plan.studyScope)
      || plan.requiredGroups?.some(group => group !== plan.studyScope?.terms && !draftMatchesGroup(text, group))) continue;
    const groupMatches = plan.groups.map(group => draftMatchesGroup(text, group));
    const exact = groupMatches.every(Boolean);
    if (!(plan.workTypes || DRAFT_WORK_TYPES).includes(type) || (!exact && !(plan.allowRelated && groupMatches[0]))) continue;
    if (/^(?:(?:a |an )?letter (?:to the editor|about|regarding|in response to)|response to (?:the |a )?letters?\b|(?:editorial|correction|erratum|retraction)\s*:)/i.test(paper.title)) continue;
    const focuses = plan.focuses.filter(focus => draftMatchesGroup(text, focus.terms));
    const titleFocuses = focuses.filter(focus => draftMatchesGroup(paper.title, focus.terms));
    const titleHits = plan.groups.filter(group => draftMatchesGroup(paper.title, group)).length;
    const excerpts = draftExcerpts(paper, [...plan.groups, ...focuses.map(focus => focus.terms)]);
    const studyDesign = /\brandomi[sz]ed\b|\bsystematic review\b|\bmeta-analysis\b|随机对照|系统综述|荟萃分析/i.test(text);
    const sourceScore = ['journal', 'conference'].includes(paper.sourceType) ? 2 : 0;
    const generativeMatch = plan.generative && /generative\s+ai|large language models?|\bllms?\b|chatgpt|生成式|大语言模型/i.test(text);
    const directExcerpt = plan.domainSpecific && excerpts.some(entry => plan.groups.every(group => draftMatchesGroup(entry.text, group)));
    const score = titleHits * (plan.domainSpecific ? 8 : 4) + focuses.length * 3 + titleFocuses.length * 5 + excerpts.length * 2
      + sourceScore + (!plan.domainSpecific && studyDesign ? 3 : 0) + (generativeMatch ? 6 : 0) + (directExcerpt ? 3 : 0);
    ranked.push({ paper, focuses, excerpts, score, relatedOnly: !exact });
  }
  ranked.sort((a, b) => Number(a.relatedOnly) - Number(b.relatedOnly) || b.score - a.score);
  const ids = new Set();
  const titles = new Set();
  const unique = ranked.filter(({ paper }) => {
    const key = paperKey(paper);
    const title = normalizeTitle(paper.title);
    if (ids.has(key) || titles.has(title)) return false;
    ids.add(key);
    titles.add(title);
    return true;
  });
  const byFocus = plan.focuses.map(focus => unique.filter(item => !item.relatedOnly && item.focuses.includes(focus) && item.excerpts.length).slice(0, 2));
  const matchingFocus = [0, 1].flatMap(index => byFocus.map(items => items[index]).filter(Boolean));
  return [...new Set([...matchingFocus, ...unique])].slice(0, 8);
}

function renderDraftEvidence(items, studyScope) {
  if (!items.length && studyScope) return `<p>当前题名和公开摘要中未找到可确认研究对象为「${escapeHTML(studyScope.label)}」的文献。可补充具体物种或研究对象名称后重试。</p>`;
  if (!items.length) return '<p>未找到文本明确匹配这些主题的论文。可试试中英文关键词，或只粘贴标题和摘要重新分析。</p>';
  return `<p class="field-hint">以下摘录来自公开摘要。它们提供可核查的线索，请结合研究对象、方法和原文判断是否支持你的论点。</p>
    ${draftRevisionPlanMarkup(items)}
    <div class="draft-evidence-list">${items.map(({ paper, focuses, excerpts, relatedOnly, assessment, writing }, index) => {
      const source = paper.url || paper.openalexUrl;
      const snippet = ['support', 'counter'].includes(assessment?.relation) ? assessment.snippet : writing?.quote || assessment?.snippet;
      const moreExcerpts = excerpts.filter(({ text }) => text !== snippet);
      return `<article class="draft-evidence" data-draft-paper="${index}" tabindex="-1">
        <h4>${escapeHTML(paper.title)}</h4>
        <p class="modal-meta">${escapeHTML(authorPreview(paper.authors))} · ${escapeHTML(paper.source)} · ${escapeHTML(paper.year || '年份未知')}</p>
        <p>${escapeHTML([typeNames[paper.type], ...focuses.map(focus => focus.label)].filter(Boolean).join(' · '))}</p>
        ${relatedOnly ? `<p class="field-hint">相关线索 · ${studyScope ? '符合研究对象，部分主题匹配' : '仅匹配一个核心概念'}</p>` : ''}
        ${assessment ? claimEvidenceMarkup(assessment) : ''}
        ${paperWritingMarkup(writing, index)}
        ${snippet ? `<p><strong>可核对的摘要原句</strong></p><blockquote>${escapeHTML(snippet)}</blockquote>` : ''}
        ${moreExcerpts.map(({ text, label }) => `<p><strong>${label}</strong></p><blockquote>${escapeHTML(text)}</blockquote>`).join('')}
        ${!snippet && !moreExcerpts.length ? '<p>这一条目可作为检索线索，暂无可摘录的匹配摘要。</p>' : ''}
        ${source ? `<a class="card-button" href="${escapeHTML(source)}" target="_blank" rel="noopener noreferrer">查看论文来源</a>` : ''}
        <div class="paper-tools" data-draft-paper-tools></div>
      </article>`;
    }).join('')}</div>`;
}

async function analyzeDraft(draft, output, focusText = '', claim = '') {
  state.draftRequestController?.abort();
  const text = draft.trim();
  if (text.length > DRAFT_LIMIT) {
    output.textContent = '正文超过 50,000 字符。请粘贴标题、摘要或要补充证据的章节。';
    return;
  }
  const body = draftBody(text);
  const topics = extractDraftTopics(claim || body);
  if (!topics.length) {
    output.textContent = '没有识别到可检索的主题。请粘贴中文或英文标题、摘要或正文。';
    return;
  }
  const controller = new AbortController();
  state.draftRequestController = controller;
  const searchContext = claim ? `${claim}\n${body.split(/\r?\n/, 1)[0].slice(0, 190)}` : body;
  const plan = draftSearchPlan(searchContext, topics, focusText || claimFocusHint(claim), claim || body);
  const listedQueries = plan.relatedQuery ? [...plan.queries, plan.relatedQuery] : plan.queries;
  output.innerHTML = `${claim ? `<section class="draft-claim-preview"><h3>正在核查的论点</h3><blockquote>${escapeHTML(claim)}</blockquote><p class="field-hint">证据关系是按公开摘要和可识别的结果方向初判的。</p></section>` : ''}
    <section class="draft-topics"><h3>相关话题</h3>
    <ul>${topics.map(topic => `<li>${escapeHTML(topic)}</li>`).join('')}</ul>
    ${plan.studyScope ? `<p class="field-hint">研究对象限定为「${escapeHTML(plan.studyScope.label)}」</p>` : ''}</section>
    <details class="actual-query"><summary>查看检索式</summary>${listedQueries.map(query => `<p>${query.label}<br><code>${escapeHTML(query.search)}</code></p>`).join('')}</details>
    <section><h3>研究观点与证据线索</h3><div data-draft-evidence aria-live="polite">正在按主题和论点检索…</div></section>`;
  const evidence = output.querySelector('[data-draft-evidence]');
  try {
    const responses = await Promise.allSettled(plan.queries.map(query => requestOpenAlex(query.url, { signal: controller.signal })));
    if (controller.signal.aborted) return;
    const completed = responses.filter(response => response.status === 'fulfilled');
    if (!completed.length) throw responses[0].reason;
    const papers = completed.flatMap(response => response.value.results || []).map(normalizePaper);
    let items = draftEvidence(papers, plan);
    let partial = completed.length < responses.length || completed.some(response => response.value.meta?.timed_out);
    if (items.length < 3 && plan.relatedQuery) {
      try {
        const broader = await requestOpenAlex(plan.relatedQuery.url, { signal: controller.signal });
        if (controller.signal.aborted) return;
        items = draftEvidence([...papers, ...(broader.results || []).map(normalizePaper)], plan);
        partial ||= Boolean(broader.meta?.timed_out);
      } catch {
        if (controller.signal.aborted) return;
        partial = true;
      }
    }
    const writingTargets = draftWritingTargets(body, claim);
    items = items.map(item => {
      const assessment = claim ? assessClaimEvidence(claim, item) : null;
      return { ...item, assessment, writing: analyzePaperWriting({ ...item, assessment }, writingTargets) };
    });
    if (claim) {
      const order = { support: 0, counter: 0, insufficient: 1, background: 2 };
      items.sort((a, b) => order[a.assessment.relation] - order[b.assessment.relation] || b.writing.priority - a.writing.priority);
    }
    evidence.innerHTML = (partial ? '<p>部分检索未完成，目前展示已返回的结果。</p>' : '')
      + renderDraftEvidence(items, plan.studyScope);
    evidence.querySelectorAll?.('[data-draft-paper-tools]').forEach((host, index) => {
      const { paper, assessment, writing } = items[index];
      mountPaperTools(host, paper, { claim: claim || writing.target?.text || '', studyScope: plan.studyScope, assessment: {
        ...assessment, relation: assessment?.relation || writing.relation,
        snippet: ['support', 'counter'].includes(assessment?.relation) ? assessment.snippet
          : writing.quote || assessment?.snippet || items[index].excerpts[0]?.text,
        reason: [assessment?.reason, writing.advice].filter(Boolean).join(' ')
      } });
    });
    evidence.querySelectorAll?.('[data-revision-paper]').forEach(button => {
      button.addEventListener('click', () => {
        const card = evidence.querySelector(`[data-draft-paper="${button.dataset.revisionPaper}"]`);
        card?.focus();
        card?.scrollIntoView({ block: 'nearest' });
      });
    });
    evidence.querySelectorAll?.('[data-revision-target]').forEach(button => {
      button.addEventListener('click', () => {
        const input = document.getElementById('draftText');
        const sentence = items[Number(button.dataset.revisionTarget)].writing.target.text;
        const start = input.value.indexOf(sentence);
        if (start < 0) return;
        input.focus();
        input.setSelectionRange(start, start + sentence.length);
        input.scrollIntoView({ block: 'nearest' });
      });
    });
  } catch (error) {
    if (!controller.signal.aborted) evidence.textContent = error.message || '暂时无法检索，请稍后再试。';
  } finally {
    if (state.draftRequestController === controller) state.draftRequestController = null;
  }
}

function openDraftAssistant() {
  openModal(`<div class="modal-body draft-assistant">
    <h2 id="modalTitle">论文研究助手</h2>
    <p class="citation-intro" id="draftPrivacy">正文仅在浏览器中分析。点击分析时，提取出的少量主题词会发送给 OpenAlex，用于检索公开论文。</p>
    <form id="draftAssistantForm" class="field">
      <label for="draftText">论文标题、摘要或正文</label>
      <textarea id="draftText" maxlength="${DRAFT_LIMIT}" placeholder="粘贴中文或英文论文，建议先试标题和摘要" aria-describedby="draftPrivacy" required></textarea>
      <div class="evidence-actions">
        <button class="card-button" type="button" id="findSelectedClaim">选中一句查证据</button>
        <span class="field-hint" id="draftClaimStatus" role="status">在原文中选中要核查的论点。</span>
      </div>
      <div class="input-wrap key-input-wrap modal-section">
        <input id="draftFocus" type="text" maxlength="100" aria-label="优先查找的论点或关键词" placeholder="选填 · 优先查找的关键词，如 emotional dependence">
      </div>
      <div class="draft-toolbar">
        <label for="draftFile">或导入 TXT / Markdown <input type="file" id="draftFile" accept=".txt,.md,.markdown,text/plain,text/markdown"></label>
        <button class="card-button primary" type="submit">分析并检索</button>
      </div>
      <p class="field-hint" id="draftFileStatus" role="status"></p>
    </form>
    <details class="draft-outline" id="draftOutline"><summary>写作提纲</summary><div class="writing-outline"></div></details>
    <div id="draftOutput" class="draft-output" aria-live="polite"></div>
  </div>`, true);
  const input = document.getElementById('draftText');
  const output = document.getElementById('draftOutput');
  const fileStatus = document.getElementById('draftFileStatus');
  const claimStatus = document.getElementById('draftClaimStatus');
  const draftOutline = document.getElementById('draftOutline');
  const revision = state.modalRevision;
  let fileRead = 0;
  const clearResults = () => {
    state.draftRequestController?.abort();
    output.replaceChildren();
    fileStatus.textContent = '';
  };
  input.addEventListener('input', () => {
    fileRead += 1;
    clearResults();
  });
  document.getElementById('draftFocus').addEventListener('input', clearResults);
  document.getElementById('findSelectedClaim').addEventListener('click', async () => {
    const claim = input.value.slice(input.selectionStart, input.selectionEnd).trim();
    if (claim.length < 6 || claim.length > 600) {
      claimStatus.textContent = '请选中一条完整论点，长度为 6 至 600 字符。';
      input.focus();
      return;
    }
    claimStatus.textContent = '已选中论点。';
    await analyzeDraft(input.value, output, document.getElementById('draftFocus').value, claim);
  });
  draftOutline.addEventListener('toggle', () => {
    if (draftOutline.open) renderWritingOutline(draftOutline.querySelector('.writing-outline'));
  });
  document.getElementById('draftFile').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const read = ++fileRead;
    if (!/\.(txt|md|markdown)$/i.test(file.name) || file.size > DRAFT_LIMIT * 4) {
      fileStatus.textContent = '请选择 TXT 或 Markdown 文本文件，或直接粘贴摘要。';
      return;
    }
    try {
      const text = await file.text();
      if (read !== fileRead || revision !== state.modalRevision) return;
      if (text.length > DRAFT_LIMIT) {
        fileStatus.textContent = '文件超过 50,000 字符，请粘贴摘要或选定章节。';
        return;
      }
      input.value = text;
      clearResults();
      fileStatus.textContent = `已载入 ${file.name}`;
    } catch {
      fileStatus.textContent = '无法读取此文件，请直接粘贴论文文本。';
    }
  });
  document.getElementById('draftAssistantForm').addEventListener('submit', event => {
    event.preventDefault();
    analyzeDraft(input.value, output, document.getElementById('draftFocus').value);
  });
  input.focus();
}

function activeComparisonFields() {
  return EVIDENCE_ORDER.filter(field => state.comparePapers.some(paper => comparisonFields(paper).includes(field)));
}

function evidenceCell(paper, field) {
  if (!comparisonFields(paper).includes(field)) return '<span class="evidence-empty">—</span><small>该维度不适用</small>';
  const evidence = extractAbstractEvidence(paper)[field];
  if (!evidence) return `<span class="evidence-empty">—</span><small>${paper.abstract ? '公开摘要未明确说明' : '未提供公开摘要'}</small>`;
  return `<button class="evidence-excerpt" type="button" data-modal-action="show-evidence" data-paper-key="${escapeHTML(paperKey(paper))}" data-sentence-index="${evidence.index}" title="在完整摘要中定位此句"><span>${escapeHTML(evidence.text)}</span><small>定位完整摘要 · 第 ${evidence.index + 1} 句</small></button>`;
}

function openAbstractEvidence(paper, sentenceIndex) {
  const sentences = abstractSentences(paper);
  openModal(`<div class="modal-body abstract-evidence-view">
    <p class="modal-eyebrow">SOURCE ABSTRACT · 摘要证据定位</p>
    <h2 id="modalTitle">${escapeHTML(paper.title)}</h2>
    <p class="citation-intro">高亮内容为对比矩阵选取的公开摘要原句，请结合上下文判断。</p>
    <section class="modal-section full-abstract"><h3>完整公开摘要</h3><p>${sentences.map((sentence, index) => index === sentenceIndex ? `<mark>${escapeHTML(sentence)}</mark>` : escapeHTML(sentence)).join(' ')}</p></section>
    <div class="modal-actions"><button class="card-button primary" type="button" data-modal-action="back-comparison">返回对比矩阵</button></div>
  </div>`, true);
  requestAnimationFrame(() => els.modalContent.querySelector('mark')?.scrollIntoView({ block: 'center' }));
}

function openComparison() {
  if (state.comparePapers.length < 2) {
    showToast('请先在论文卡片上选择至少 2 篇论文', true);
    return;
  }
  const fields = activeComparisonFields();
  openModal(`<div class="modal-body comparison-view">
    <p class="modal-eyebrow">EVIDENCE MATRIX · 文献对比矩阵</p>
    <h2 id="modalTitle">并排比较 ${state.comparePapers.length} 篇论文</h2>
    <p class="citation-intro">仅在有明确语言线索时提取公开摘要原句；每句最多归入一个维度，无法判断时留空。点击摘录可定位完整摘要。</p>
    <div class="comparison-wrap"><table class="comparison-table">
      <thead><tr><th>对比维度</th>${state.comparePapers.map(paper => `<th>${escapeHTML(paper.title)}<small>${isReviewPaper(paper) ? '综述维度' : '实证研究维度'} · ${escapeHTML(paper.year || '年份未知')} · 被引 ${formatNumber(paper.citedBy)}</small><button type="button" data-modal-action="remove-compare" data-paper-key="${escapeHTML(paperKey(paper))}">移出对比</button></th>`).join('')}</tr></thead>
      <tbody>${fields.map(field => `<tr><th>${EVIDENCE_LABELS[field]}</th>${state.comparePapers.map(paper => `<td>${evidenceCell(paper, field)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="insight-note">“公开摘要未明确说明”不代表原文没有相关内容；CSV 中未识别或不适用的字段同样留空。</p>
    <div class="modal-actions"><button class="card-button primary" type="button" data-modal-action="export-comparison">导出对比矩阵 CSV</button></div>
  </div>`, true);
}

function exportComparison() {
  const fields = activeComparisonFields();
  const rows = [['维度', ...state.comparePapers.map(paper => paper.title)]];
  fields.forEach(field => rows.push([EVIDENCE_LABELS[field], ...state.comparePapers.map(paper => comparisonFields(paper).includes(field) ? (extractAbstractEvidence(paper)[field]?.text || '') : '')]));
  const csv = '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  downloadText('PaperScope_文献对比矩阵.csv', csv, 'text/csv;charset=utf-8');
  showToast('文献对比矩阵已导出');
}

async function openInsights() {
  if (!state.query) return;
  const requestId = ++state.insightsRequestId;
  const query = cloneQuery(state.query);
  const sort = els.sortBy.value;
  openModal(`<div class="modal-body"><p class="modal-eyebrow">RESEARCH LANDSCAPE · 研究图谱</p><h2 id="modalTitle">正在分析引用关系…</h2><p class="citation-intro">将读取当前检索条件下最多 50 篇论文及其 OpenAlex 引用元数据。</p></div>`, true);
  const modalRevision = state.modalRevision;
  try {
    const data = await requestOpenAlex(buildApiUrl(query, 1, 50, sort));
    if (requestId !== state.insightsRequestId || modalRevision !== state.modalRevision || els.modalOverlay.hidden) return;
    state.analysisPapers = (data.results || []).map(normalizePaper);
    renderInsights(query);
  } catch (error) {
    if (requestId !== state.insightsRequestId || modalRevision !== state.modalRevision || els.modalOverlay.hidden) return;
    openModal(`<div class="modal-body"><h2 id="modalTitle">研究图谱暂时无法生成</h2><p class="citation-intro">${escapeHTML(error.message)}</p><div class="modal-actions"><button class="card-button primary" type="button" data-modal-action="retry-insights">重试</button><button class="card-button" type="button" data-modal-action="openalex-settings">OpenAlex 设置</button></div></div>`, true);
  }
}

function clearNetworkSelection() {
  const svg = els.modalContent.querySelector('.citation-network');
  if (!svg) return;
  svg.classList.remove('has-selection');
  svg.querySelectorAll('.network-node').forEach(node => node.classList.remove('selected', 'related'));
  svg.querySelectorAll('.network-edges line').forEach(line => {
    line.classList.remove('outgoing', 'incoming');
    line.setAttribute('marker-end', 'url(#citationArrow)');
  });
  const selection = document.getElementById('networkSelection');
  if (selection) selection.hidden = true;
}

function selectNetworkNode(paperId) {
  const paper = state.analysisPapers.find(item => String(item.id) === paperId);
  const svg = els.modalContent.querySelector('.citation-network');
  if (!paper || !svg) return;
  clearNetworkSelection();
  svg.classList.add('has-selection');
  let outgoing = 0;
  let incoming = 0;
  const relatedIds = new Set();
  svg.querySelectorAll('.network-edges line').forEach(line => {
    if (line.dataset.source === paperId) {
      outgoing += 1;
      relatedIds.add(line.dataset.target);
      line.classList.add('outgoing');
      line.setAttribute('marker-end', 'url(#citationArrowOut)');
    } else if (line.dataset.target === paperId) {
      incoming += 1;
      relatedIds.add(line.dataset.source);
      line.classList.add('incoming');
      line.setAttribute('marker-end', 'url(#citationArrowIn)');
    }
  });
  svg.querySelectorAll('.network-node').forEach(node => {
    if (node.dataset.paperId === paperId) node.classList.add('selected');
    else if (relatedIds.has(node.dataset.paperId)) node.classList.add('related');
  });
  const selection = document.getElementById('networkSelection');
  selection.innerHTML = `<div><strong>${escapeHTML(paper.title)}</strong><span>引用 ${outgoing} 篇 · 被 ${incoming} 篇引用（样本内）</span></div><div class="network-selection-actions"><button class="card-button primary" type="button" data-modal-action="network-detail" data-paper-id="${escapeHTML(paper.id)}">论文详情</button><button class="card-button" type="button" data-modal-action="clear-network">取消选中</button></div>`;
  selection.hidden = false;
}

function renderInsights(query) {
  const papers = state.analysisPapers;
  if (!papers.length) {
    openModal('<div class="modal-body"><h2 id="modalTitle">没有可分析的论文</h2><p class="citation-intro">请调整检索条件后重试。</p></div>', true);
    return;
  }
  const byId = new Map(papers.map(paper => [paper.id, paper]));
  const edges = [];
  papers.forEach(paper => (paper.referencedWorks || []).forEach(reference => {
    if (byId.has(reference)) edges.push({ source: paper.id, target: reference });
  }));
  const degree = new Map(papers.map(paper => [paper.id, 0]));
  edges.forEach(edge => {
    degree.set(edge.source, (degree.get(edge.source) || 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) || 0) + 1);
  });
  const nodes = [...papers].sort((a, b) => ((degree.get(b.id) || 0) - (degree.get(a.id) || 0)) || b.citedBy - a.citedBy).slice(0, 20);
  const nodeIds = new Set(nodes.map(paper => paper.id));
  const positions = new Map();
  nodes.forEach((paper, index) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / nodes.length;
    positions.set(paper.id, { x: 450 + Math.cos(angle) * 340, y: 220 + Math.sin(angle) * 165 });
  });
  const visibleEdges = edges.filter(edge => nodeIds.has(edge.source) && nodeIds.has(edge.target));
  const edgeSvg = visibleEdges.map(edge => {
    const source = positions.get(edge.source);
    const target = positions.get(edge.target);
    return `<line data-source="${escapeHTML(edge.source)}" data-target="${escapeHTML(edge.target)}" x1="${source.x.toFixed(1)}" y1="${source.y.toFixed(1)}" x2="${target.x.toFixed(1)}" y2="${target.y.toFixed(1)}" marker-end="url(#citationArrow)"/>`;
  }).join('');
  const nodeSvg = nodes.map(paper => {
    const point = positions.get(paper.id);
    const radius = 6 + Math.min(10, Math.log10(paper.citedBy + 1) * 3);
    const frontier = Number(paper.year) >= CURRENT_YEAR - 2;
    return `<g class="network-node${frontier ? ' frontier' : ''}" data-modal-action="network-select" data-paper-id="${escapeHTML(paper.id)}" role="button" tabindex="0" aria-label="选择 ${escapeHTML(paper.title)}"><title>${escapeHTML(`${paper.title} · ${paper.year} · 被引 ${paper.citedBy}`)}</title><circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="${radius.toFixed(1)}"/><text x="${point.x.toFixed(1)}" y="${(point.y + radius + 13).toFixed(1)}" text-anchor="middle">${escapeHTML(paper.year || '未知')}</text></g>`;
  }).join('');
  const yearCounts = new Map();
  papers.forEach(paper => {
    if (paper.year) yearCounts.set(paper.year, (yearCounts.get(paper.year) || 0) + 1);
  });
  const years = [...yearCounts.entries()].sort((a, b) => Number(a[0]) - Number(b[0]));
  const maxCount = Math.max(...years.map(([, count]) => count), 1);
  const oldPapers = papers.filter(paper => Number(paper.year) <= CURRENT_YEAR - 2);
  const classics = [...(oldPapers.length ? oldPapers : papers)].sort((a, b) => b.citedBy - a.citedBy).slice(0, 5);
  const frontier = [...papers].filter(paper => Number(paper.year) >= CURRENT_YEAR - 2).sort((a, b) => b.date.localeCompare(a.date) || b.citedBy - a.citedBy).slice(0, 5);
  const paperList = items => items.map(paper => `<li><button type="button" data-modal-action="analysis-detail" data-paper-id="${escapeHTML(paper.id)}"><strong>${escapeHTML(paper.title)}</strong><span>${escapeHTML(paper.year || '年份未知')} · 被引 ${formatNumber(paper.citedBy)}</span></button></li>`).join('');
  openModal(`<div class="modal-body insights-view">
    <p class="modal-eyebrow">RESEARCH LANDSCAPE · 研究图谱</p>
    <h2 id="modalTitle">${escapeHTML(query.topic)}</h2>
    <p class="citation-intro">分析当前检索的前 ${papers.length} 篇结果，发现 ${edges.length} 条样本内引用关系。节点大小表示被引次数，绿色节点为近三年发表论文。</p>
    <section class="insight-section"><div class="insight-heading"><h3>引用网络</h3><span>${visibleEdges.length} 条可见关系</span></div>
      <p class="insight-note">悬停查看题名；点击节点突出引用与被引关系，再打开论文详情。绿色连线为“引用了”，橙色连线为“被引用”。</p>
      <div class="network-selection" id="networkSelection" hidden></div>
      <div class="network-wrap"><svg class="citation-network" viewBox="0 0 900 440" role="group" aria-label="当前论文样本的可交互引用网络"><defs><marker id="citationArrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0 7 3 0 6Z"/></marker><marker id="citationArrowOut" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path class="arrow-out" d="M0 0 7 3 0 6Z"/></marker><marker id="citationArrowIn" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path class="arrow-in" d="M0 0 7 3 0 6Z"/></marker></defs><g class="network-edges">${edgeSvg}</g>${nodeSvg}</svg></div>
      ${edges.length ? '' : '<p class="insight-note">当前样本内没有直接引用关系，可扩大检索范围或按被引次数排序后重试。</p>'}
    </section>
    <div class="insight-grid">
      <section class="insight-section"><div class="insight-heading"><h3>研究时间线</h3><span>按发表年份</span></div><div class="timeline-bars">${years.map(([year, count]) => `<div class="timeline-row"><span>${escapeHTML(year)}</span><div><i style="width:${(count / maxCount * 100).toFixed(1)}%"></i></div><strong>${count}</strong></div>`).join('')}</div></section>
      <section class="insight-section"><div class="insight-heading"><h3>样本内高被引论文</h3><span>按当前样本被引次数排序</span></div><ol class="insight-paper-list">${paperList(classics)}</ol></section>
      <section class="insight-section"><div class="insight-heading"><h3>近三年发表论文</h3><span>${CURRENT_YEAR - 2}—${CURRENT_YEAR}</span></div>${frontier.length ? `<ol class="insight-paper-list">${paperList(frontier)}</ol>` : '<p class="insight-note">当前样本没有近三年论文。</p>'}</section>
    </div>
    <p class="access-footnote">图谱只反映当前 OpenAlex 分析样本，不代表整个研究领域；被引次数会随数据库更新。</p>
  </div>`, true);
}

function splitName(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1 || /[\u3400-\u9fff]/.test(name)) return { given: '', family: name, original: name, cjk: true };
  return { given: parts.slice(0, -1).join(' '), family: parts.at(-1), original: name, cjk: false };
}

function initials(given) {
  return given.split(/\s+/).filter(Boolean).map(part => `${part.charAt(0).toUpperCase()}.`).join(' ');
}

function apaName(name) {
  const person = splitName(name);
  return person.cjk ? name : `${person.family}, ${initials(person.given)}`;
}

function apaAuthors(authors) {
  if (!authors.length) return '';
  if (authors.length === 1) return apaName(authors[0]);
  if (authors.length === 2) return `${apaName(authors[0])} & ${apaName(authors[1])}`;
  if (authors.length <= 20) return `${authors.slice(0, -1).map(apaName).join(', ')}, & ${apaName(authors.at(-1))}`;
  return `${authors.slice(0, 19).map(apaName).join(', ')}, … ${apaName(authors.at(-1))}`;
}

function mlaAuthors(authors) {
  if (!authors.length) return '';
  if (authors.length > 2) return `${splitName(authors[0]).cjk ? authors[0] : `${splitName(authors[0]).family}, ${splitName(authors[0]).given}`}, et al`;
  const formatted = authors.map((name, index) => {
    const person = splitName(name);
    if (person.cjk || index > 0) return name;
    return `${person.family}, ${person.given}`;
  });
  return formatted.length === 2 ? `${formatted[0]}, and ${formatted[1]}` : formatted[0];
}

function gbName(name) {
  const person = splitName(name);
  if (person.cjk) return name;
  const letters = person.given.split(/\s+/).filter(Boolean).map(part => part.charAt(0).toUpperCase()).join(' ');
  return `${person.family.toUpperCase()} ${letters}`.trim();
}

function gbAuthors(authors) {
  if (!authors.length) return '';
  const shown = authors.slice(0, 3).map(gbName).join(', ');
  return authors.length > 3 ? `${shown}, 等` : shown;
}

function bibtexName(name) {
  const person = splitName(name);
  return person.cjk ? `{${name}}` : `${person.family}, ${person.given}`;
}

function bibtexEscape(value = '') {
  return String(value).replace(/([&%$#_])/g, '\\$1').replace(/[{}]/g, '');
}

function sourceDetails(paper, style) {
  const { volume, issue, first_page: firstPage, last_page: lastPage } = paper.biblio;
  const pages = firstPage ? `${firstPage}${lastPage && lastPage !== firstPage ? `–${lastPage}` : ''}` : '';
  const volIssue = `${volume || ''}${issue ? `(${issue})` : ''}`;
  if (style === 'apa') {
    const journal = paper.source !== '来源信息未提供' ? paper.source : '';
    return [journal, volIssue, pages].filter(Boolean).join(', ');
  }
  if (style === 'mla') {
    return [paper.source !== '来源信息未提供' ? paper.source : '', volume ? `vol. ${volume}` : '', issue ? `no. ${issue}` : '', paper.year, pages ? `pp. ${pages}` : ''].filter(Boolean).join(', ');
  }
  return '';
}

function citationDoi(paper) {
  return paper.doi && !['unregistered', 'mismatch'].includes(paper.doiStatus) ? `https://doi.org/${paper.doi}` : '';
}

function bibtexKey(paper) {
  const firstAuthor = paper.authors.length ? splitName(paper.authors[0]).family.toLowerCase().replace(/[^a-z0-9]/g, '') : 'paper';
  const titleWord = paper.title.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).find(word => word.length > 2) || 'work';
  const openAlexId = /\/(W\d+)$/i.exec(paper.id || '')?.[1];
  const identity = paper.doi || paper.id || `${paper.title}|${paper.authors.join('|')}`;
  let hash = 2166136261;
  for (let index = 0; index < identity.length; index += 1) hash = Math.imul(hash ^ identity.charCodeAt(index), 16777619);
  const uniqueToken = openAlexId || (hash >>> 0).toString(36);
  return `${firstAuthor || 'paper'}${paper.year || 'nd'}${titleWord}-${uniqueToken}`;
}

function getCitation(paper, format) {
  const year = paper.year || 'n.d.';
  const doi = citationDoi(paper);
  if (format === 'apa') {
    const authors = apaAuthors(paper.authors);
    const details = sourceDetails(paper, 'apa');
    return `${authors ? `${authors} ` : ''}(${year}). ${paper.title}.${details ? ` ${details}.` : ''}${doi ? ` ${doi}` : ''}`;
  }
  if (format === 'mla') {
    const authors = mlaAuthors(paper.authors);
    const details = sourceDetails(paper, 'mla');
    return `${authors ? `${authors}. ` : ''}“${paper.title}.”${details ? ` ${details}.` : ''}${doi ? ` ${doi}.` : ''}`;
  }
  if (format === 'gbt') {
    const docType = paper.type === 'proceedings-article' ? 'C' : paper.type === 'book' || paper.type === 'book-chapter' ? 'M' : paper.type === 'dissertation' ? 'D' : paper.type === 'preprint' ? 'EB/OL' : ['article', 'review'].includes(paper.type) ? 'J' : 'Z';
    const authors = gbAuthors(paper.authors);
    const { volume, issue, first_page: firstPage, last_page: lastPage } = paper.biblio;
    const pages = firstPage ? `${firstPage}${lastPage && lastPage !== firstPage ? `-${lastPage}` : ''}` : '';
    const publication = `${paper.year || ''}${volume ? `, ${volume}` : ''}${issue ? `(${issue})` : ''}`;
    const details = `${publication}${pages ? `: ${pages}` : ''}`;
    return `${authors ? `${authors}. ` : ''}${paper.title}[${docType}]. ${paper.source !== '来源信息未提供' ? `${paper.source}, ` : ''}${details}.${doi ? ` DOI: ${paper.doi}.` : ''}`;
  }
  const key = bibtexKey(paper);
  const entryType = paper.type === 'proceedings-article' ? 'inproceedings' : paper.type === 'book' ? 'book' : paper.type === 'book-chapter' ? 'incollection' : paper.type === 'preprint' ? 'misc' : 'article';
  const fields = [
    ['author', paper.authors.map(bibtexName).join(' and ')],
    ['title', `{${paper.title}}`],
    [entryType === 'inproceedings' || entryType === 'incollection' ? 'booktitle' : 'journal', paper.source],
    ['year', paper.year],
    ['volume', paper.biblio.volume],
    ['number', paper.biblio.issue],
    ['pages', paper.biblio.first_page ? `${paper.biblio.first_page}${paper.biblio.last_page ? `--${paper.biblio.last_page}` : ''}` : ''],
    ['doi', doi ? paper.doi : ''],
    ['url', paper.url]
  ].filter(([, value]) => value && value !== '来源信息未提供');
  return `@${entryType}{${key},\n${fields.map(([field, value]) => `  ${field} = {${bibtexEscape(value)}}`).join(',\n')}\n}`;
}

function openCitation(paper, format = state.activeCitationFormat) {
  state.activePaper = paper;
  state.activeCitationFormat = format;
  const formats = [['apa', 'APA 7'], ['mla', 'MLA 9'], ['gbt', 'GB/T 7714'], ['bibtex', 'BibTeX']];
  const citation = getCitation(paper, format);
  openModal(`<div class="modal-body">
    <p class="modal-eyebrow">CITATION GENERATOR · 引用生成</p>
    <h2 id="modalTitle">完整文献引用</h2>
    <p class="citation-intro">${escapeHTML(paper.title)}<br>选择所需格式，然后复制到论文或参考文献管理工具中。</p>
    <div class="citation-tabs" role="tablist" aria-label="引用格式">
      ${formats.map(([key, label]) => `<button class="citation-tab${key === format ? ' active' : ''}" type="button" role="tab" aria-selected="${key === format}" data-modal-action="format" data-format="${key}">${label}</button>`).join('')}
    </div>
    <div class="citation-text${format === 'bibtex' ? ' bibtex' : ''}" id="citationText">${escapeHTML(citation)}</div>
    <div class="citation-bottom">
      <span class="citation-note">引用依据公开元数据自动生成。<br>提交前请按目标期刊要求核对作者、卷期与页码。</span>
      <button class="copy-button" type="button" data-modal-action="copy"><svg viewBox="0 0 16 16" fill="none"><rect x="5" y="5" width="8" height="8" rx="1" stroke="currentColor" stroke-width="1.2"/><path d="M3 10V3h7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>复制引用</button>
    </div>
  </div>`);
}

function openGuide() {
  openModal(`<div class="modal-body">
    <p class="modal-eyebrow">QUICK GUIDE · 使用指南</p>
    <h2 id="modalTitle">从研究问题到规范引用</h2>
    <ol class="guide-list">
      <li><span>1</span><div><strong>组合研究概念</strong><p>用逗号分隔多个概念（中文也可用空格），选择 AND 同时包含或 OR 任一包含；在 NOT 栏填写需要排除的概念。多概念检索匹配题名与摘要。</p></div></li>
      <li><span>2</span><div><strong>按关注维度排序</strong><p>可填写多个维度，用逗号分隔，例如「学术诚信，批判性思维」。系统只重排当前页 12 篇结果，不减少结果，也不会把后续页面的论文提前。</p></div></li>
      <li><span>3</span><div><strong>设置时间、语言和文献类型</strong><p>「开放获取」可筛选出具有公开阅读渠道的论文；点击题名可查看完整公开摘要和 DOI 等元数据。</p></div></li>
      <li><span>4</span><div><strong>阅读原文并生成引用</strong><p>点击「开放全文」前往优先推荐的真实来源；若页面受限，可在「备用来源」中选择开放知识库、PDF 或中国知网。点击「引用」可复制 APA 7、MLA 9、GB/T 7714 或 BibTeX。</p></div></li>
      <li><span>5</span><div><strong>比较论文并查看研究图谱</strong><p>勾选论文上的「加入对比」可生成摘要证据矩阵；「研究图谱」最多分析当前检索的 50 篇样本，展示样本内引用网络、年份分布、高被引论文与近三年发表论文。</p></div></li>
      <li><span>6</span><div><strong>建立个人文献库</strong><p>收藏论文后可记录初筛决定、理由和笔记，并批量导出。「订阅」会保存检索条件，在网页打开时检查新论文；跨页检查需要 OpenAlex 密钥。</p></div></li>
    </ol>
    <div class="guide-disclaimer">内容速览来自论文公开摘要的自动摘录，不是 AI 对原文的完整解读，也不能替代阅读原文。主题词扩展基于内置词典和文本匹配，不是语义向量模型。普通分页在每页 12 篇时最多浏览前 9,996 条，超出后请缩小检索范围。</div>
  </div>`);
}

function openAlexSettings() {
  openModal(`<div class="modal-body">
    <h2 id="modalTitle">OpenAlex 设置</h2>
    <p class="citation-intro">匿名检索使用当前网络的共享额度。使用个人密钥可获得独立额度，并继续读取多页订阅。</p>
    <form id="openAlexKeyForm" class="field">
      <label for="openAlexKey">个人 API 密钥</label>
      <div class="input-wrap key-input-wrap"><input id="openAlexKey" type="password" autocomplete="off" spellcheck="false" required></div>
      <p class="field-hint">${state.openAlexKey ? '当前会话已保存密钥。输入新密钥可替换。' : '当前使用匿名额度。密钥仅保存在当前标签页会话中。'}</p>
      <div class="modal-actions"><button class="card-button primary" type="submit">保存密钥</button>
        ${state.openAlexKey ? '<button class="card-button" type="button" data-modal-action="clear-openalex-key">清除密钥</button>' : ''}
        <a class="card-button" href="https://openalex.org/settings/api" target="_blank" rel="noopener noreferrer">获取个人密钥</a>
      </div>
    </form>
  </div>`);
  document.getElementById('openAlexKey')?.focus();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    if (!copied) throw new Error('copy failed');
  }
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function exportResults() {
  if (!state.papers.length) {
    showToast('当前没有可导出的论文', true);
    return;
  }
  const headers = ['题名', '作者', '年份', '来源', '类型', '语言', 'DOI', '首选阅读链接', '首选平台', '全部备用入口', '被引次数', '公开摘要', 'APA 7 引用', 'GB/T 7714 引用'];
  const rows = state.papers.map(paper => [
    paper.title, paper.authors.join('; '), paper.year, paper.source, typeNames[paper.type] || paper.type,
    languageNames[paper.language] || paper.language, paper.doi, paper.url, paper.primarySource,
    orderedAccessOptions(paper).map(option => option.url).join('; '), paper.citedBy, paper.abstract,
    getCitation(paper, 'apa'), getCitation(paper, 'gbt')
  ]);
  const csv = '\ufeff' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `PaperScope_${state.query.topic.slice(0, 24).replace(/[\\/:*?"<>|]/g, '_')}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`已导出当前页 ${state.papers.length} 篇论文及引用`);
}

function downloadText(filename, text, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function persistLibrary() {
  const persisted = writeStoredArray(STORAGE_KEYS.library, state.library);
  if (persisted) updateLibraryCount();
  return persisted;
}

function savedScreening(paper) {
  return {
    status: Object.hasOwn(SCREENING_LABELS, paper.screeningStatus) ? paper.screeningStatus : 'pending',
    reason: paper.screeningReason || ''
  };
}

function updateSaveButtons() {
  document.querySelectorAll('[data-action="save"]').forEach(button => {
    const paper = findPaper(button.dataset.paperId);
    if (!paper) return;
    const saved = isPaperSaved(paper);
    button.textContent = saved ? '已收藏' : '收藏';
    button.classList.toggle('saved', saved);
  });
}

function toggleLibrary(paper) {
  const previousLibrary = state.library;
  const removing = isPaperSaved(paper);
  if (removing) {
    state.library = state.library.filter(item => paperKey(item) !== paperKey(paper));
  } else {
    state.library = [{ ...paper, note: '', savedAt: new Date().toISOString() }, ...state.library];
  }
  if (persistLibrary()) {
    if (removing) {
      state.libraryNoteDrafts.delete(paperKey(paper));
      state.screeningDrafts.delete(paperKey(paper));
    }
    showToast(removing ? '已从文献库移除' : '已收藏到文献库');
    updateSaveButtons();
  } else {
    state.library = previousLibrary;
  }
}

function cloneQuery(query) {
  return { ...query, expandedTerms: [...(query.expandedTerms || [])] };
}

function querySignature(query) {
  return JSON.stringify([
    query.topic, query.perspective, query.yearFrom, query.yearTo, query.language, query.type,
    query.openAccess, query.expandTerms, query.conceptLogic || 'AND', query.excludeTopic || '', query.expandedTerms || []
  ]);
}

function updateSubscribeButton() {
  const subscribed = state.query && state.subscriptions.some(item => querySignature(item.query) === querySignature(state.query));
  els.subscribeButton.querySelector('span').textContent = subscribed ? '已订阅' : '订阅';
  els.subscribeButton.classList.toggle('active', Boolean(subscribed));
}

function persistSubscriptions() {
  const persisted = writeStoredArray(STORAGE_KEYS.subscriptions, state.subscriptions);
  if (persisted) updateSubscribeButton();
  return persisted;
}

function buildSubscriptionApiUrl(query, cursor) {
  const url = new URL(buildApiUrl(query, 1, SUBSCRIPTION_PAGE_SIZE, 'publication_date:desc'));
  url.searchParams.delete('page');
  url.searchParams.set('cursor', cursor);
  return url.href;
}

function subscriptionOverlapDate(date) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return '1970-01-01';
  parsed.setUTCDate(parsed.getUTCDate() - 1);
  return parsed.toISOString().slice(0, 10);
}

async function fetchSubscriptionWindow(query, sinceDate, { cursor = '*', latestDate = '' } = {}) {
  const papers = [];
  let nextCursor = cursor;
  let newestDate = latestDate;
  let boundary = sinceDate;
  let complete = false;
  let pageCount = 0;
  while (nextCursor && pageCount < SUBSCRIPTION_MAX_PAGES_PER_CHECK) {
    const data = await requestOpenAlex(buildSubscriptionApiUrl(query, nextCursor));
    const batch = (data.results || []).map(normalizePaper);
    if (!newestDate) newestDate = batch.find(paper => paper.date)?.date || '';
    if (!boundary) boundary = newestDate;
    papers.push(...batch);
    const allResultsRead = cursor === '*' && data.meta?.count === papers.length;
    pageCount += 1;
    nextCursor = data.meta?.next_cursor || '';
    const oldestDate = batch.at(-1)?.date || '';
    if (!batch.length || allResultsRead || !nextCursor || (boundary && (!oldestDate || oldestDate < boundary))) {
      complete = true;
      break;
    }
  }
  return { papers, sinceDate: boundary, newestDate, nextCursor: complete ? '' : nextCursor, complete };
}

async function subscribeCurrent() {
  if (!state.query) return;
  const query = cloneQuery(state.query);
  if (state.subscriptions.some(item => querySignature(item.query) === querySignature(query))) {
    showToast('当前检索已经订阅');
    return;
  }
  els.subscribeButton.disabled = true;
  try {
    const baseline = await fetchSubscriptionWindow(query, '');
    if (!baseline.complete) throw new Error(`读取 ${SUBSCRIPTION_PAGE_SIZE * SUBSCRIPTION_MAX_PAGES_PER_CHECK} 篇后仍未完成同日基准检查，请缩小检索范围后重试订阅。`);
    const lastSeenDate = baseline.newestDate || new Date().toISOString().slice(0, 10);
    const seenPaperKeys = [...new Set(baseline.papers.filter(paper => paper.date === lastSeenDate).map(paperKey))];
    const subscription = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      query,
      createdAt: new Date().toISOString(), lastSeenDate, lastCheck: null, newCount: 0, newPapers: [], seenPaperKeys
    };
    state.subscriptions.unshift(subscription);
    if (persistSubscriptions()) showToast(`已订阅「${query.topic}」，打开网页时会检查更新`);
    else state.subscriptions = state.subscriptions.filter(item => item !== subscription);
  } catch (error) {
    showToast(error.message || '订阅失败，请稍后重试', true);
  } finally {
    els.subscribeButton.disabled = false;
  }
}

async function checkSubscriptions({ silent = false } = {}) {
  if (!state.subscriptions.length || state.checkingSubscriptions) return;
  state.checkingSubscriptions = true;
  let added = 0;
  let failed = 0;
  for (const subscription of [...state.subscriptions]) {
    if (!state.subscriptions.includes(subscription)) continue;
    try {
      const query = cloneQuery(subscription.query);
      const previousDate = subscription.lastSeenDate || '1970-01-01';
      const overlapDate = subscription.pendingOverlapDate || (subscription.lastCheck ? subscriptionOverlapDate(previousDate) : previousDate);
      const result = await fetchSubscriptionWindow(query, overlapDate, {
        cursor: subscription.pendingCursor || '*',
        latestDate: subscription.pendingLatestDate || ''
      });
      const recent = result.papers.filter(paper => paper.date && paper.date >= result.sinceDate);
      const uniqueRecent = [...new Map(recent.map(paper => [paperKey(paper), paper])).values()];
      const seen = new Set([...(subscription.seenPaperKeys || []), ...(subscription.newPapers || []).map(paperKey)]);
      const fresh = uniqueRecent.filter(paper => !seen.has(paperKey(paper)));
      uniqueRecent.forEach(paper => seen.add(paperKey(paper)));
      subscription.seenPaperKeys = [...seen].slice(-5000);
      if (fresh.length) {
        const combined = [...fresh, ...(subscription.newPapers || [])];
        const unread = [...new Map(combined.map(paper => [paperKey(paper), paper])).values()];
        subscription.newPapers = unread.slice(0, 50);
        subscription.newCount = unread.length;
        added += fresh.length;
      }
      if (result.complete) {
        subscription.lastSeenDate = result.newestDate && result.newestDate > previousDate ? result.newestDate : previousDate;
        delete subscription.pendingCursor;
        delete subscription.pendingOverlapDate;
        delete subscription.pendingLatestDate;
      } else {
        subscription.pendingCursor = result.nextCursor;
        subscription.pendingOverlapDate = result.sinceDate;
        subscription.pendingLatestDate = result.newestDate;
      }
      subscription.lastCheck = new Date().toISOString();
      delete subscription.lastError;
    } catch (error) {
      subscription.lastError = error.message;
      failed += 1;
    }
  }
  const persisted = persistSubscriptions();
  state.checkingSubscriptions = false;
  if (!els.modalOverlay.hidden && document.querySelector('.library-view')) openLibrary();
  if (!persisted) return;
  if (failed && !silent) showToast(`${failed} 项订阅检查失败${added ? `，已发现 ${added} 篇新论文` : ''}，详情见文献库。`, true);
  else if (added) showToast(`订阅检索发现 ${added} 篇新论文，请在文献库查看`);
  else if (!silent) showToast('订阅检索已检查，暂无新论文');
}

function openLibrary() {
  const entries = [...state.library].sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
  const counts = { pending: 0, included: 0, excluded: 0, uncertain: 0 };
  for (const paper of entries) counts[savedScreening(paper).status] += 1;
  const visibleEntries = entries.filter(paper =>
    state.screeningFilter === 'all' || state.screeningFilter === savedScreening(paper).status);
  const libraryHtml = visibleEntries.length ? visibleEntries.map(paper => {
    const key = paperKey(paper);
    const note = state.libraryNoteDrafts.has(key) ? state.libraryNoteDrafts.get(key) : paper.note || '';
    const screening = state.screeningDrafts.get(key) || savedScreening(paper);
    const options = Object.entries(SCREENING_LABELS).map(([value, label]) =>
      `<option value="${value}" ${screening.status === value ? 'selected' : ''}>${label}</option>`).join('');
    return `<article class="library-item">
    <div class="library-item-main"><h3>${escapeHTML(paper.title)}</h3><p>${escapeHTML(authorPreview(paper.authors))}</p><span>${escapeHTML(paper.source)} · ${escapeHTML(paper.year || '年份未知')}</span>
      ${paper.abstract ? `<details class="screening-abstract"><summary>公开摘要</summary><p>${escapeHTML(paper.abstract)}</p></details>` : '<p class="screening-abstract">暂无公开摘要</p>'}
    </div>
    <textarea class="library-note" data-note-key="${escapeHTML(key)}" placeholder="写下阅读笔记、可引用观点或待核验问题…" aria-label="${escapeHTML(paper.title)}的笔记">${escapeHTML(note)}</textarea>
    <div class="screening-controls">
      <label>初筛状态<select data-screening-key="${escapeHTML(key)}" data-screening-field="status">${options}</select></label>
      <label class="screening-reason">理由<input data-screening-key="${escapeHTML(key)}" data-screening-field="reason" value="${escapeHTML(screening.reason)}" placeholder="例如：不符合研究对象"></label>
      <button class="card-button" type="button" data-modal-action="save-screening" data-paper-key="${escapeHTML(key)}">保存初筛</button>
    </div>
    <div class="library-item-actions">
      <button class="card-button" type="button" data-modal-action="save-note" data-paper-key="${escapeHTML(key)}">保存笔记</button>
      <button class="card-button" type="button" data-modal-action="library-cite" data-paper-key="${escapeHTML(key)}">引用</button>
      <button class="card-button" type="button" data-modal-action="library-sources" data-paper-key="${escapeHTML(key)}">来源</button>
      <button class="card-button danger" type="button" data-modal-action="remove-library" data-paper-key="${escapeHTML(key)}">移除</button>
    </div>
  </article>`;
  }).join('') : (entries.length
    ? '<div class="library-empty"><h3>此状态下没有论文</h3></div>'
    : '<div class="library-empty"><h3>文献库还是空的</h3><p>在检索结果中点击“收藏”，论文会按 DOI 或 OpenAlex ID 自动去重。</p></div>');
  const filterOptions = Object.entries({ all: '全部', ...SCREENING_LABELS }).map(([value, label]) =>
    `<option value="${value}" ${state.screeningFilter === value ? 'selected' : ''}>${label}（${value === 'all' ? entries.length : counts[value]}）</option>`).join('');
  const subscriptionsHtml = state.subscriptions.length ? state.subscriptions.map(subscription => `<article class="subscription-item">
    <div class="subscription-main"><strong>${escapeHTML(subscription.query.topic)}</strong><span>基准日期 ${escapeHTML(subscription.lastSeenDate || '未设置')} · ${subscription.lastCheck ? `检查于 ${escapeHTML(subscription.lastCheck.slice(0, 10))}` : '尚未检查更新'}</span>
      ${subscription.lastError ? `<small class="subscription-error">上次检查失败：${escapeHTML(subscription.lastError)}</small>` : ''}
      ${(subscription.newPapers || []).length ? `<ul class="new-paper-list">${subscription.newPapers.slice(0, 5).map(paper => `<li><button type="button" data-modal-action="subscription-detail" data-subscription-id="${escapeHTML(subscription.id)}" data-paper-key="${escapeHTML(paperKey(paper))}">${escapeHTML(paper.title)}<span>${escapeHTML(paper.date)}</span></button></li>`).join('')}</ul>` : ''}
    </div>
    <div class="subscription-actions">${subscription.newCount ? `<span class="new-count">${subscription.newCount} 篇新论文</span><button class="card-button" type="button" data-modal-action="read-subscription" data-subscription-id="${escapeHTML(subscription.id)}">标为已读</button>` : ''}<button class="card-button danger" type="button" data-modal-action="remove-subscription" data-subscription-id="${escapeHTML(subscription.id)}">取消订阅</button></div>
  </article>`).join('') : '<p class="insight-note">在检索结果工具栏点击“订阅”，即可保存当前条件。</p>';
  openModal(`<div class="modal-body library-view">
    <p class="modal-eyebrow">MY RESEARCH · 个人研究空间</p>
    <h2 id="modalTitle">文献库与检索提醒</h2>
    <p class="citation-intro">论文、笔记和订阅仅保存在当前浏览器。提醒在网页打开或手动检查时更新，不是邮件或后台推送。</p>
    <div class="library-toolbar"><button class="card-button" type="button" data-modal-action="writing-outline">写作提纲</button><label class="screening-filter" for="screeningFilter">初筛筛选 <select id="screeningFilter">${filterOptions}</select></label><div><button class="card-button" type="button" data-modal-action="export-library-csv">初筛 CSV</button><button class="card-button" type="button" data-modal-action="export-library-bibtex">批量 BibTeX</button><button class="card-button" type="button" data-modal-action="export-library-gbt">批量 GB/T</button></div></div>
    <div class="library-list">${libraryHtml}</div>
    <section class="subscriptions"><div class="insight-heading"><h3>订阅与新论文</h3><button class="card-button" type="button" data-modal-action="check-subscriptions">立即检查</button></div>${subscriptionsHtml}</section>
  </div>`, true);
}

function exportLibrary(format) {
  if (!state.library.length) {
    showToast('文献库中没有可导出的论文', true);
    return;
  }
  if (format === 'bibtex') {
    downloadText('PaperScope_文献库.bib', state.library.map(paper => getCitation(paper, 'bibtex')).join('\n\n'));
  } else if (format === 'gbt') {
    downloadText('PaperScope_GBT7714.txt', state.library.map((paper, index) => `${index + 1}. ${getCitation(paper, 'gbt')}`).join('\r\n'));
  } else {
    const headers = ['题名', '作者', '年份', '来源', 'DOI', '阅读链接', '笔记', 'APA 7', 'MLA 9', 'GB/T 7714', 'BibTeX', '初筛状态', '初筛理由'];
    const rows = state.library.map(paper => {
      const screening = savedScreening(paper);
      return [paper.title, paper.authors.join('; '), paper.year, paper.source, paper.doi, paper.url, paper.note || '',
        getCitation(paper, 'apa'), getCitation(paper, 'mla'), getCitation(paper, 'gbt'), getCitation(paper, 'bibtex'),
        SCREENING_LABELS[screening.status], screening.reason];
    });
    const csv = '\ufeff' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
    downloadText('PaperScope_文献库.csv', csv, 'text/csv;charset=utf-8');
  }
  showToast(`已导出文献库 ${state.library.length} 篇论文`);
}

els.form.addEventListener('submit', event => {
  event.preventDefault();
  performSearch(1);
});

els.topic.addEventListener('input', () => {
  els.topic.classList.remove('invalid');
  updateExpansionHint();
});
els.expandTerms.addEventListener('change', updateExpansionHint);
els.conceptLogic.addEventListener('change', updateExpansionHint);
els.excludeTopic.addEventListener('input', updateExpansionHint);

els.sortBy.addEventListener('change', () => {
  if (state.query) performSearch(1);
});

els.exportButton.addEventListener('click', exportResults);
els.shareButton.addEventListener('click', async () => {
  if (!state.query || state.loading) return;
  const url = buildSearchLink(state.query, state.sort);
  try {
    await copyText(url);
    showToast('检索链接已复制');
  } catch {
    openModal(`<div class="modal-body field"><h2 id="modalTitle">分享检索</h2>
      <label for="sharedSearchLink">复制此链接以复现关键词、筛选和排序</label>
      <div class="input-wrap key-input-wrap"><input id="sharedSearchLink" value="${escapeHTML(url)}" readonly></div>
    </div>`);
    const input = document.getElementById('sharedSearchLink');
    input.focus();
    input.select();
  }
});
els.insightsButton.addEventListener('click', openInsights);
els.compareButton.addEventListener('click', openComparison);
els.subscribeButton.addEventListener('click', subscribeCurrent);
els.libraryButton.addEventListener('click', openLibrary);

document.querySelectorAll('[data-query]').forEach(button => {
  button.addEventListener('click', () => {
    els.topic.value = button.dataset.query;
    els.perspective.value = button.dataset.perspective || '';
    updateExpansionHint();
    performSearch(1);
  });
});

els.results.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (['detail', 'trail', 'cite', 'sources', 'save'].includes(action)) {
    const paper = findPaper(button.dataset.paperId);
    if (!paper) return;
    if (action === 'detail' || action === 'trail') openDetail(paper, action);
    else if (action === 'cite') openCitation(paper);
    else if (action === 'save') toggleLibrary(paper);
    else openSources(paper);
  } else if (action === 'retry') {
    performSearch(state.page);
  } else if (action === 'openalex-settings') {
    openAlexSettings();
  } else if (action === 'use-or') {
    els.conceptLogic.value = 'OR';
    updateExpansionHint();
    performSearch(1);
  } else if (action === 'relax') {
    els.yearFrom.value = '';
    els.yearTo.value = '';
    els.language.value = '';
    els.paperType.value = '';
    els.openAccess.checked = false;
    els.excludeTopic.value = '';
    updateExpansionHint();
    performSearch(1);
  }
});

els.results.addEventListener('change', event => {
  const input = event.target.closest('[data-compare-id]');
  if (input) toggleCompare(input.dataset.compareId, input.checked);
});

els.pagination.addEventListener('click', event => {
  const button = event.target.closest('[data-action="page"]');
  if (!button || button.disabled) return;
  performSearch(Number(button.dataset.page));
  document.querySelector('.results-toolbar').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

els.guideButton.addEventListener('click', openGuide);
els.openAlexButton.addEventListener('click', openAlexSettings);
els.draftAssistantButton.addEventListener('click', openDraftAssistant);
els.modalClose.addEventListener('click', closeModal);
els.modalOverlay.addEventListener('click', event => {
  if (event.target === els.modalOverlay) closeModal();
});

els.modalContent.addEventListener('input', event => {
  const textarea = event.target.closest('[data-note-key]');
  if (textarea) state.libraryNoteDrafts.set(textarea.dataset.noteKey, textarea.value);
  const field = event.target.closest('[data-screening-field]');
  if (!field) return;
  const { screeningKey, screeningField } = field.dataset;
  const paper = state.library.find(item => paperKey(item) === screeningKey);
  if (paper) {
    const draft = state.screeningDrafts.get(screeningKey) || savedScreening(paper);
    state.screeningDrafts.set(screeningKey, { ...draft, [screeningField]: field.value });
  }
});

els.modalContent.addEventListener('change', event => {
  if (event.target.id !== 'screeningFilter') return;
  state.screeningFilter = event.target.value;
  openLibrary();
  document.getElementById('screeningFilter')?.focus();
});

els.modalContent.addEventListener('submit', event => {
  if (event.target.id !== 'openAlexKeyForm') return;
  event.preventDefault();
  const key = document.getElementById('openAlexKey').value.trim();
  if (!key) {
    showToast('请输入 OpenAlex 密钥', true);
    return;
  }
  setOpenAlexKey(key);
});

els.modalContent.addEventListener('click', async event => {
  const button = event.target.closest('[data-modal-action]');
  if (!button) return;
  const action = button.dataset.modalAction;
  const libraryPaper = key => state.library.find(paper => paperKey(paper) === key);
  switch (action) {
    case 'writing-outline':
      openWritingOutline();
      break;
    case 'openalex-settings':
      openAlexSettings();
      break;
    case 'clear-openalex-key':
      setOpenAlexKey('');
      break;
    case 'cite':
      if (state.activePaper) openCitation(state.activePaper);
      break;
    case 'sources':
      if (state.activePaper) openSources(state.activePaper);
      break;
    case 'format':
      if (state.activePaper) openCitation(state.activePaper, button.dataset.format);
      break;
    case 'copy':
      try {
        await copyText(document.getElementById('citationText').textContent);
        showToast('引用已复制到剪贴板');
        button.textContent = '已复制';
        setTimeout(() => { if (button.isConnected) button.textContent = '复制引用'; }, 1600);
      } catch {
        showToast('复制失败，请手动选择引用文本复制', true);
      }
      break;
    case 'remove-compare': {
      const removed = state.comparePapers.find(paper => paperKey(paper) === button.dataset.paperKey);
      state.comparePapers = state.comparePapers.filter(paper => paperKey(paper) !== button.dataset.paperKey);
      updateCompareButton();
      if (removed) {
        const input = [...document.querySelectorAll('[data-compare-id]')].find(item => item.dataset.compareId === String(removed.id));
        if (input) input.checked = false;
      }
      if (state.comparePapers.length >= 2) openComparison();
      else closeModal();
      break;
    }
    case 'export-comparison':
      exportComparison();
      break;
    case 'show-evidence': {
      const paper = state.comparePapers.find(item => paperKey(item) === button.dataset.paperKey);
      if (paper) openAbstractEvidence(paper, Number(button.dataset.sentenceIndex));
      break;
    }
    case 'back-comparison':
      openComparison();
      break;
    case 'retry-insights':
      openInsights();
      break;
    case 'network-select':
      if (button.classList.contains('selected')) clearNetworkSelection();
      else selectNetworkNode(button.dataset.paperId);
      break;
    case 'clear-network':
      clearNetworkSelection();
      break;
    case 'network-detail':
    case 'analysis-detail': {
      const paper = state.analysisPapers.find(item => String(item.id) === button.dataset.paperId);
      if (paper) openDetail(paper);
      break;
    }
    case 'library-cite': {
      const paper = libraryPaper(button.dataset.paperKey);
      if (paper) openCitation(paper);
      break;
    }
    case 'library-sources': {
      const paper = libraryPaper(button.dataset.paperKey);
      if (paper) openSources(paper);
      break;
    }
    case 'save-note': {
      const key = button.dataset.paperKey;
      const paper = libraryPaper(key);
      const textarea = [...document.querySelectorAll('[data-note-key]')].find(item => item.dataset.noteKey === key);
      if (paper && textarea) {
        const previousNote = paper.note || '';
        paper.note = textarea.value;
        state.libraryNoteDrafts.set(key, textarea.value);
        if (persistLibrary()) {
          state.libraryNoteDrafts.delete(key);
          showToast('阅读笔记已保存');
        } else {
          paper.note = previousNote;
        }
      }
      break;
    }
    case 'save-screening': {
      const key = button.dataset.paperKey;
      const draft = state.screeningDrafts.get(key);
      if (!draft) break;
      const previousLibrary = state.library;
      state.library = state.library.map(paper => paperKey(paper) === key
        ? { ...paper, screeningStatus: draft.status, screeningReason: draft.reason.trim() }
        : paper);
      if (persistLibrary()) {
        state.screeningDrafts.delete(key);
        openLibrary();
        document.getElementById('screeningFilter')?.focus();
        showToast('初筛决定已保存');
      } else {
        state.library = previousLibrary;
      }
      break;
    }
    case 'remove-library': {
      const key = button.dataset.paperKey;
      const previousLibrary = state.library;
      state.library = state.library.filter(paper => paperKey(paper) !== key);
      if (persistLibrary()) {
        state.libraryNoteDrafts.delete(key);
        state.screeningDrafts.delete(key);
        updateSaveButtons();
        openLibrary();
      } else {
        state.library = previousLibrary;
      }
      break;
    }
    case 'export-library-csv':
      exportLibrary('csv');
      break;
    case 'export-library-bibtex':
      exportLibrary('bibtex');
      break;
    case 'export-library-gbt':
      exportLibrary('gbt');
      break;
    case 'check-subscriptions':
      button.disabled = true;
      await checkSubscriptions();
      if (button.isConnected) button.disabled = false;
      break;
    case 'remove-subscription':
      state.subscriptions = state.subscriptions.filter(item => item.id !== button.dataset.subscriptionId);
      persistSubscriptions();
      openLibrary();
      break;
    case 'read-subscription': {
      const subscription = state.subscriptions.find(item => item.id === button.dataset.subscriptionId);
      if (subscription) {
        subscription.newCount = 0;
        subscription.newPapers = [];
        persistSubscriptions();
        openLibrary();
      }
      break;
    }
    case 'subscription-detail': {
      const subscription = state.subscriptions.find(item => item.id === button.dataset.subscriptionId);
      const paper = subscription?.newPapers?.find(item => paperKey(item) === button.dataset.paperKey);
      if (paper) openDetail(paper);
      break;
    }
  }
});

els.modalContent.addEventListener('keydown', event => {
  const node = event.target.closest('[data-modal-action="network-select"]');
  if (node && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    selectNetworkNode(node.dataset.paperId);
  }
});

document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (!els.modalOverlay.hidden) closeModal();
    els.topic.focus();
    els.topic.select();
  }
  if (event.key === 'Escape' && !els.modalOverlay.hidden) closeModal();
  if (event.key === 'Tab' && !els.modalOverlay.hidden) {
    const focusable = [...els.modal.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(item => !item.disabled);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

updateLibraryCount();
updateExpansionHint();
updateCompareButton();
updateSubscribeButton();
restoreSharedSearch();
if (state.subscriptions.length) checkSubscriptions({ silent: true });
