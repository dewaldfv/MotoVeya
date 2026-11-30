import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

function validCoord(lat, lng) {
  const la = Number(lat);
  const ln = Number(lng);
  return Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180 && !(la === 0 && ln === 0);
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (me.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const users = await base44.asServiceRole.entities.User.list('-created_date', 500);

    const riders = (users || [])
      .filter((u) => !u.disabled && validCoord(u.last_lat, u.last_lng))
      .map((u) => {
        const updatedAt = u.last_location_updated || u.updated_date || null;
        const ageMs = updatedAt ? Date.now() - new Date(updatedAt).getTime() : Infinity;
        return {
          user_id: u.id,
          name: u.nickname || u.full_name || u.email || 'Rider',
          lat: Number(u.last_lat),
          lng: Number(u.last_lng),
          speed_kmh: u.last_speed_kmh ?? null,
          heading: u.last_heading ?? null,
          battery_level: u.battery_level ?? null,
          last_updated: updatedAt,
          avatar_url: u.avatar_url || null,
          phone: u.phone || null,
          is_online: ageMs < ONLINE_WINDOW_MS,
        };
      })
      .sort((a, b) => new Date(b.last_updated || 0) - new Date(a.last_updated || 0));

    return Response.json({ riders, total: riders.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}