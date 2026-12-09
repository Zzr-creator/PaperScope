const fixtureAbstractIndex = text => {
  const index = {};
  text.split(/\s+/).forEach((word, position) => {
    index[word] ||= [];
    index[word].push(position);
  });
  return index;
};

const fixturePapers = Array.from({ length: 24 }, (_, index) => {
  const number = index + 1;
  const id = `https://openalex.org/W9${String(number).padStart(6, '0')}`;
  const date = new Date(Date.UTC(2026 - Math.floor(index / 4), (index * 2) % 12, index % 27 + 1)).toISOString().slice(0, 10);
  const abstract = index % 5 === 0
    ? `This review aims to evaluate digital learning evidence. We searched Scopus and Web of Science and applied inclusion criteria. The review included ${20 + number} studies. The findings suggest consistent benefits across educational settings. A limitation is the heterogeneity of the included evidence.`
    : `This study aims to evaluate student outcomes in fixture study ${number}. We conducted a survey of ${100 + number} students. Results showed significant improvement in learning outcomes. Future research should include more institutions.`;
  return {
    id,
    display_name: `Fixture Paper ${number}: Digital Learning Evidence`,
    publication_year: Number(date.slice(0, 4)),
    publication_date: date,
    cited_by_count: (24 - index) * 10,
    referenced_works: index ? [`https://openalex.org/W9${String(number - 1).padStart(6, '0')}`] : [],
    abstract_inverted_index: fixtureAbstractIndex(abstract),
    authorships: [{ author: { display_name: `Author ${number}` } }],
    primary_location: {
      landing_page_url: `https://example.org/articles/${number}`,
      is_oa: true,
      source: { display_name: 'Fixture Journal', type: 'journal' }
    },
    biblio: { volume: '10', issue: '2', first_page: String(number), last_page: String(number + 10) },
    open_access: { is_oa: true },
    language: 'en',
    type: index % 5 === 0 ? 'review' : 'article'
  };
});

window.__fixtureRequests = [];
window.fetch = async input => {
  const url = new URL(String(input));
  window.__fixtureRequests.push(url.href);
  await new Promise(resolve => setTimeout(resolve, 20));
  if (!url.hostname.endsWith('openalex.org')) {
    return { ok: false, status: 404, json: async () => ({}) };
  }
  const topic = `${url.searchParams.get('search') || ''} ${url.searchParams.get('filter') || ''}`;
  const filtered = topic.includes('no results') ? [] : [...fixturePapers];
  const sort = url.searchParams.get('sort');
  if (sort === 'cited_by_count:desc') filtered.sort((a, b) => b.cited_by_count - a.cited_by_count);
  if (sort === 'publication_date:desc') filtered.sort((a, b) => b.publication_date.localeCompare(a.publication_date));
  const perPage = Number(url.searchParams.get('per_page') || 12);
  const page = Number(url.searchParams.get('page') || 1);
  const cursor = url.searchParams.get('cursor');
  const results = cursor ? filtered : filtered.slice((page - 1) * perPage, page * perPage);
  return {
    ok: true,
    status: 200,
    json: async () => ({ results, meta: { count: filtered.length, next_cursor: null } })
  };
};
