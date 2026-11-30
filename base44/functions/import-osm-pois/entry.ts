import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// Public Overpass mirrors, tried in order. overpass-api.de and kumi.systems do not
// respond from this environment; maps.mail.ru is the global mirror that does.
const OVERPASS_ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

const SELECTORS = [
  'nwr[amenity=fuel]',
  'nwr[amenity~"restaurant|cafe|fast_food|food_court"]',
  'nwr[amenity~"pub|bar"]',
  'nwr[shop=motorcycle]',
  'nwr[shop=motorcycle_repair]',
  'nwr[tourism~"hotel|guest_house|hostel|motel|camp_site"]',
  'nwr[amenity~"hospital|clinic|police"]',
  'nwr[amenity~"atm|bank|parking|toilets"]',
  'nwr[tourism~"viewpoint|picnic_site"]',
];

const MAX_ELEMENTS = 400;
const MAX_RECORDS = 300;

// Only the categories the POI schema allows: fuel, food, pub, workshop, dealership, emergency, rest_stop, scenic.
function categoryFor(tags) {
  const amenity = tags.amenity;
  const tourism = tags.tourism;
  if (amenity === 'fuel') return 'fuel';
  if (amenity === 'pub' || amenity === 'bar') return 'pub';
  if (['restaurant', 'cafe', 'fast_food', 'food_court'].includes(amenity)) return 'food';
  if (tags.shop === 'motorcycle') return 'dealership';
  if (tags.shop === 'motorcycle_repair') return 'workshop';
  if (['hospital', 'clinic', 'police'].includes(amenity)) return 'emergency';
  if (['viewpoint', 'picnic_site'].includes(tourism)) return 'scenic';
  if (['hotel', 'guest_house', 'hostel', 'motel', 'camp_site'].includes(tourism)) return 'rest_stop';
  if (['atm', 'bank', 'parking', 'toilets'].includes(amenity)) return 'rest_stop';
  return null;
}

function normalizeName(tags) {
  return tags?.name || tags?.['name:en'] || tags?.brand || tags?.operator || 'Unnamed place';
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function pageItems(page) {
  if (Array.isArray(page)) return page;
  return page?.items || [];
}

async function fetchOverpass(query) {
  let lastError = null;
  let fallback = null;
  for (const url of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'User-Agent': 'MotoVeya/1.0 OSM POI importer' },
        body: query,
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok) {
        lastError = new Error(`Overpass ${response.status}`);
        continue;
      }
      const data = await response.json();
      // A runtime timeout comes back as HTTP 200 with a remark instead of elements.
      if (data?.remark) {
        lastError = new Error(String(data.remark));
        continue;
      }
      // Some mirrors only carry regional data: an empty answer is worth retrying elsewhere.
      if (!data?.elements?.length) {
        fallback = data;
        continue;
      }
      return data;
    } catch (error) {
      lastError = error;
    }
  }
  if (fallback) return fallback;
  throw lastError || new Error('Overpass unavailable');
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const radius = Math.min(Math.max(Number(body.radius || 15000), 1000), 25000);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return Response.json({ error: 'lat and lng required' }, { status: 400 });
    }

    const clauses = SELECTORS.map((selector) => `  ${selector}(around:${radius},${lat},${lng});`).join('\n');
    const query = `[out:json][timeout:25];(${clauses}\n);out center tags ${MAX_ELEMENTS};`;

    let data;
    try {
      data = await fetchOverpass(query);
    } catch (error) {
      // The OSM mirrors being busy is not an app fault: report it without a 500.
      console.warn('import-osm-pois: Overpass unavailable', error?.message || error);
      return Response.json({ ok: false, count: 0, created: 0, existing: 0, error: 'OpenStreetMap is busy right now' });
    }

    const places = [];
    const seen = new Set();
    for (const el of (data.elements || [])) {
      const p = el.lat != null ? [el.lat, el.lon] : [el.center?.lat, el.center?.lon];
      if (p[0] == null || p[1] == null) continue;
      const tags = el.tags || {};
      const category = categoryFor(tags);
      if (!category) continue;
      const sourceId = `${el.type}/${el.id}`;
      if (seen.has(sourceId)) continue;
      seen.add(sourceId);
      places.push({
        name: normalizeName(tags),
        lat: Number(p[0]),
        lng: Number(p[1]),
        category,
        address: [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'], tags['addr:city']].filter(Boolean).join(', '),
        phone: tags.phone || tags['contact:phone'] || undefined,
        website: tags.website || tags['contact:website'] || undefined,
        opening_hours: tags.opening_hours || undefined,
        is_open_24h: tags.opening_hours === '24/7',
        description: tags.description || tags['description:en'] || undefined,
        source: 'openstreetmap',
        source_id: sourceId,
        source_url: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      });
      if (places.length >= MAX_RECORDS) break;
    }

    if (!places.length) {
      return Response.json({ ok: true, count: 0, created: 0, existing: 0, categories: [] });
    }

    // POI records are admin-managed, so the organic seed writes with the service role.
    const poi = base44.asServiceRole.entities.POI;

    const existingBySource = new Map();
    for (const ids of chunk(places.map((p) => p.source_id), 100)) {
      const page = await poi.filter({ source: 'openstreetmap', source_id: { $in: ids } }, { limit: 200 });
      for (const record of pageItems(page)) {
        if (record.source_id) existingBySource.set(record.source_id, record);
      }
    }

    const toCreate = [];
    const backfill = [];
    for (const place of places) {
      const existing = existingBySource.get(place.source_id);
      if (existing) backfill.push({ id: existing.id, source: place.source, source_id: place.source_id, source_url: place.source_url });
      else toCreate.push(place);
    }

    let created = 0;
    for (const batch of chunk(toCreate, 200)) {
      const result = await poi.bulkCreate(batch);
      created += (Array.isArray(result) ? result : pageItems(result)).length || batch.length;
    }
    for (const batch of chunk(backfill, 200)) {
      await poi.bulkUpdate(batch);
    }

    return Response.json({
      ok: true,
      count: places.length,
      created,
      existing: backfill.length,
      categories: [...new Set(places.map((p) => p.category))],
    });
  } catch (error) {
    console.error('import-osm-pois:', error);
    return Response.json({ error: 'OSM POI import failed', details: String(error?.message || error) }, { status: 500 });
  }
}