import { toArray } from './util.js';

function normalizeList(value) {
  return toArray(value)
    .flatMap((item) => (typeof item === 'string' ? item.split(',') : []))
    .map((item) => item.trim())
    .filter(Boolean);
}

export function criteriaFromFlags(flags = {}) {
  return {
    types: normalizeList(flags.type ?? flags['asset-type']),
    tags: normalizeList(flags.tag),
    lifecycles: normalizeList(flags.lifecycle ?? flags.status),
    risks: normalizeList(flags.risk),
    maturities: normalizeList(flags.maturity),
    components: normalizeList(flags.component),
    query: typeof flags.q === 'string' ? flags.q.trim().toLowerCase() : '',
  };
}

export function criteriaFromSearchParams(searchParams) {
  return {
    types: normalizeList([...searchParams.getAll('type'), ...searchParams.getAll('asset_type')]),
    tags: normalizeList([
      ...searchParams.getAll('tag'),
      ...searchParams.getAll('tags'),
    ]),
    lifecycles: normalizeList([
      ...searchParams.getAll('lifecycle'),
      ...searchParams.getAll('status'),
    ]),
    risks: normalizeList(searchParams.getAll('risk')),
    maturities: normalizeList(searchParams.getAll('maturity')),
    components: normalizeList(searchParams.getAll('component')),
    query: (searchParams.get('q') ?? '').trim().toLowerCase(),
  };
}

/** Filter assets by tag intersection, type/status/maturity/risk/component and free text. */
export function filterAssets(store, criteria = {}) {
  const {
    types = [],
    tags = [],
    lifecycles = [],
    risks = [],
    maturities = [],
    components = [],
    query = '',
  } = criteria;
  return store.assets.filter((asset) => {
    if (types.length && !types.includes(asset.asset_type)) return false;
    if (tags.length && !tags.every((tag) => Array.isArray(asset.tags) && asset.tags.includes(tag))) {
      return false;
    }
    if (lifecycles.length && !lifecycles.includes(asset.lifecycle_status)) return false;
    if (risks.length && !risks.includes(asset.risk_level)) return false;
    if (maturities.length && !maturities.includes(asset.maturity_level)) return false;
    if (components.length && !components.includes(asset.related_component)) return false;
    if (query) {
      const haystack = [
        asset.id,
        asset.name,
        asset.description,
        asset.related_component,
        asset.owner,
        ...(Array.isArray(asset.tags) ? asset.tags : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}
