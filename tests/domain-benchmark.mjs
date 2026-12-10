import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [poolPath, baselineRevision, partition = 'main'] = process.argv.slice(2);
if (!poolPath || !baselineRevision || !['main', 'unseen'].includes(partition)) {
  throw new Error('Usage: node tests/domain-benchmark.mjs CANDIDATES.json BASELINE_COMMIT [main|unseen]');
}
const topicsPath = path.join(project, 'tests/domain-topics.json');
const suite = JSON.parse(fs.readFileSync(topicsPath, 'utf8')).filter(row => (row[8] || 'main') === partition);
const candidateBytes = fs.readFileSync(poolPath);
const pools = JSON.parse(candidateBytes);
const git = (...args) => execFileSync('git', args, { cwd: project, encoding: 'utf8' });

function ranker(revision) {
  const context = vm.createContext({
    URL, URLSearchParams, AbortController,
    document: { getElementById: () => ({}) },
    localStorage: { getItem: () => null },
    sessionStorage: { getItem: () => null }
  });
  const scripts = ['evidence-workspace.js', 'app.js'].map(file => revision
    ? git('show', `${revision}:${file}`) : fs.readFileSync(path.join(project, file), 'utf8'));
  const app = scripts[1].slice(0, scripts[1].indexOf("els.form.addEventListener("));
  vm.runInContext(`${scripts[0]}\n${app}\nglobalThis.ranker = { extractDraftTopics, draftSearchPlan, draftEvidence, draftWritingTargets, analyzePaperWriting };`, context);
  const { extractDraftTopics, draftSearchPlan, draftEvidence, draftWritingTargets, analyzePaperWriting } = context.ranker;
  return {
    rank(text, candidates) {
      const plan = draftSearchPlan(text, extractDraftTopics(text), '');
      return Array.from(draftEvidence(candidates, plan), entry => entry.paper.id);
    },
    align(text, paper) {
      return analyzePaperWriting({ paper, excerpts: [] }, draftWritingTargets(text)).target?.text;
    }
  };
}

const baseline = ranker(baselineRevision);
const current = ranker();
const type = value => ({
  'journal-article': 'article', 'proceedings-article': 'proceedings-article',
  'posted-content': 'preprint', 'book-chapter': 'book-chapter', book: 'book', monograph: 'book'
}[value] || 'other');
const all = new Map(Object.values(pools).flat().map(paper => [paper.id, paper]));
const sampling = (topic, id) => createHash('sha256').update(`${topic}:${id}`).digest('hex');
const discount = index => 1 / Math.log2(index + 2);
const average = values => Number((values.reduce((sum, n) => sum + n, 0) / values.length).toFixed(4));

function metrics(ids, labels) {
  const found = ids.map(id => Number(labels.has(id)));
  const topFive = found.slice(0, 5).reduce((sum, n) => sum + n, 0);
  const dcg = found.reduce((sum, n, index) => sum + n * discount(index), 0);
  const ideal = Array.from({ length: Math.min(8, labels.size) }, (_, index) => discount(index)).reduce((a, b) => a + b, 0);
  return {
    hit5: Number(topFive > 0),
    precision5: topFive / 5,
    recall8: found.reduce((sum, n) => sum + n, 0) / labels.size,
    ndcg8: dcg / ideal,
    returned: ids.length
  };
}

const cases = [];
const alignment = [];
const corpora = new Map();
const labelPatterns = suite.map(row => ({ domain: row[0], topic: row[1], en: row[4], zh: row[5],
  axes: row.slice(6, 8).map(expression => new RegExp(expression, 'iu')) }));
for (const [domain, topic, , , en, zh, axisOne, axisTwo] of suite) {
  const owned = pools[topic];
  if (!owned?.length) throw new Error(`缺少候选池：${topic}`);
  const ordered = [...all.values()].map(paper => ({ paper, key: sampling(topic, paper.id) }))
    .sort((a, b) => a.key.localeCompare(b.key));
  const rows = new Map([...owned, ...ordered.slice(0, 130).map(item => item.paper)].map(paper => [paper.id, paper]));
  const unchangedOrder = ordered.map(item => item.paper).filter(paper => rows.has(paper.id));
  const papers = unchangedOrder.map(paper => ({ ...paper, type: type(paper.type), doi: paper.id,
    sourceType: paper.source && paper.type === 'journal-article' ? 'journal' : '' }));
  const relevance = [axisOne, axisTwo].map(expression => new RegExp(expression, 'iu'));
  const labels = new Set(papers.filter(paper => {
    if (!['article', 'review', 'book', 'book-chapter', 'proceedings-article', 'preprint'].includes(paper.type)) return false;
    const content = `${paper.title} ${paper.abstract}`.normalize('NFKC').replace(/[‐‑–−]/g, '-');
    return relevance.every(pattern => pattern.test(content));
  }).map(paper => paper.id));
  if (!labels.size) throw new Error(`无自动标注的相关文献：${topic}`);
  corpora.set(topic, { size: papers.length, labels: labels.size });
  const variants = [
    ['en-short', en], ['zh-short', zh],
    ['en-context', `${en}\n\nThis paper examines evidence from different populations and settings. I discuss research design and competing explanations.`],
    ['zh-context', `${zh}\n\n本文还将讨论已有研究的局限、研究设计和可能存在的其他解释。`]
  ];
  for (const [variant, text] of variants) {
    const oldIds = baseline.rank(text, papers);
    const newIds = current.rank(text, papers);
    cases.push({ domain, topic, variant, old: metrics(oldIds, labels), new: metrics(newIds, labels), oldIds, newIds });
  }
  const decoys = labelPatterns.filter(row => row.domain === domain && row.topic !== topic);
  const examples = papers.filter(paper => labels.has(paper.id)).slice(0, 8);
  for (const [i, paper] of examples.entries()) {
    const content = `${paper.title} ${paper.abstract}`.normalize('NFKC').replace(/[‐‑–−]/g, '-');
    const unrelated = decoys.filter(row => !row.axes.every(axis => axis.test(content))).slice(i % 4, i % 4 + 3);
    for (const [lang, claim] of [['en', en], ['zh', zh]]) {
      const statements = unrelated.map(row => row[lang]);
      statements.splice(i % (statements.length + 1), 0, claim);
      const draft = statements.join('\n\n');
      const classify = result => result === claim ? 'correct' : result ? 'incorrect' : 'abstained';
      alignment.push({ domain, lang, topic, doi: paper.id, baseline: classify(baseline.align(draft, paper)),
        current: classify(current.align(draft, paper)) });
    }
  }
}

const groups = {};
for (const domain of ['natural', 'social']) {
  const subset = cases.filter(row => row.domain === domain);
  const fields = Object.keys(subset[0].old);
  const stats = trials => Object.fromEntries(fields.map(key => [key, average(trials.map(row => row[key]))]));
  const summaries = rows => ({
    cases: rows.length,
    before: stats(rows.map(row => row.old)),
    after: stats(rows.map(row => row.new)),
    ndcgWins: rows.filter(row => row.new.ndcg8 - row.old.ndcg8 > 1e-9).length,
    ndcgTies: rows.filter(row => Math.abs(row.new.ndcg8 - row.old.ndcg8) <= 1e-9).length,
    ndcgLosses: rows.filter(row => row.old.ndcg8 - row.new.ndcg8 > 1e-9).length,
  });
  groups[domain] = {
    ...summaries(subset),
    paperComparisonsPerVersion: subset.reduce((sum, row) => sum + corpora.get(row.topic).size, 0),
    perLanguage: Object.fromEntries(['en','zh'].map(lang => [lang, summaries(subset.filter(row => row.variant.startsWith(lang)))])),
    paragraphAlignment: Object.fromEntries(['all','en','zh'].map(lang => {
      const rows = alignment.filter(row => row.domain === domain && (lang === 'all' || row.lang === lang));
      const tally = version => Object.fromEntries(['correct','incorrect','abstained'].map(label =>
        [label, rows.filter(row => row[version] === label).length]));
      return [lang, { cases: rows.length, before: tally('baseline'), after: tally('current') }];
    })),
    perTopic: [...new Set(subset.map(row => row.topic))].map(topic => ({ topic, ...corpora.get(topic),
      ...summaries(subset.filter(row => row.topic === topic)) }))
  };
}

console.log(JSON.stringify({
  partition,
  baseline: git('rev-parse', baselineRevision).trim(),
  candidateSha256: createHash('sha256').update(candidateBytes).digest('hex'),
  uniquePapers: all.size,
  queryCases: cases.length,
  groups,
  cases,
  alignment
}, null, 2));
