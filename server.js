import 'dotenv/config';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { query, execute } from './d1.js';

const app = new Hono();

// CORS — allow both Vite dev servers
app.use('*', cors({ origin: '*' }));

// ═══════════════════════════════════════════════════════════
//  MENU ITEMS CRUD
// ═══════════════════════════════════════════════════════════

// GET /api/menu-items — active items only (for 3D menu frontend)
app.get('/api/menu-items', async (c) => {
  try {
    const rows = await query(
      'SELECT * FROM menu_items WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    );
    return c.json({ success: true, data: rows });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// GET /api/menu-items/all — all items (for admin)
app.get('/api/menu-items/all', async (c) => {
  try {
    const rows = await query('SELECT * FROM menu_items ORDER BY sort_order ASC, id ASC');
    return c.json({ success: true, data: rows });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// GET /api/menu-items/:id
app.get('/api/menu-items/:id', async (c) => {
  try {
    const rows = await query('SELECT * FROM menu_items WHERE id = ?', [c.req.param('id')]);
    if (rows.length === 0) return c.json({ success: false, error: 'Not found' }, 404);
    return c.json({ success: true, data: rows[0] });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// POST /api/menu-items — create
app.post('/api/menu-items', async (c) => {
  try {
    const body = await c.req.json();
    const { name, description, category, price, poster_url, model_url_android, model_url_ios, is_recommended, is_active, sort_order, annotations, annotations_enabled } = body;

    if (!name || !category || price == null) {
      return c.json({ success: false, error: 'name, category, and price are required' }, 400);
    }

    const meta = await execute(
      `INSERT INTO menu_items (name, description, category, price, poster_url, model_url_android, model_url_ios, is_recommended, is_active, sort_order, annotations, annotations_enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, description || '', category, price, poster_url || '', model_url_android || '', model_url_ios || '',
        is_recommended ? 1 : 0, is_active !== false ? 1 : 0, sort_order || 0,
        annotations ? JSON.stringify(annotations) : '[]', annotations_enabled ? 1 : 0]
    );

    return c.json({ success: true, id: meta.last_row_id });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// PUT /api/menu-items/:id — update
app.put('/api/menu-items/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const body = await c.req.json();
    const { name, description, category, price, poster_url, model_url_android, model_url_ios, is_recommended, is_active, sort_order, annotations, annotations_enabled } = body;

    await execute(
      `UPDATE menu_items SET name=?, description=?, category=?, price=?, poster_url=?, model_url_android=?, model_url_ios=?, is_recommended=?, is_active=?, sort_order=?, annotations=?, annotations_enabled=?, updated_at=datetime('now')
       WHERE id=?`,
      [name, description || '', category, price, poster_url || '', model_url_android || '', model_url_ios || '',
        is_recommended ? 1 : 0, is_active ? 1 : 0, sort_order || 0,
        annotations ? JSON.stringify(annotations) : '[]', annotations_enabled ? 1 : 0, id]
    );

    return c.json({ success: true });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// PUT /api/menu-items/:id/annotations — update just annotations
app.put('/api/menu-items/:id/annotations', async (c) => {
  try {
    const id = c.req.param('id');
    const { annotations, annotations_enabled } = await c.req.json();

    await execute(
      `UPDATE menu_items SET annotations=?, annotations_enabled=?, updated_at=datetime('now') WHERE id=?`,
      [JSON.stringify(annotations || []), annotations_enabled ? 1 : 0, id]
    );

    return c.json({ success: true });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// DELETE /api/menu-items/:id
app.delete('/api/menu-items/:id', async (c) => {
  try {
    await execute('DELETE FROM menu_items WHERE id = ?', [c.req.param('id')]);
    return c.json({ success: true });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// ═══════════════════════════════════════════════════════════
//  ANALYTICS
// ═══════════════════════════════════════════════════════════

// POST /api/analytics/track — store an event
app.post('/api/analytics/track', async (c) => {
  try {
    const body = await c.req.json();
    const { event_type, item_id, item_name, item_category, item_price, properties, device_type, browser, session_id, search_query } = body;

    if (!event_type) return c.json({ success: false, error: 'event_type is required' }, 400);

    await execute(
      `INSERT INTO analytics_events (event_type, item_id, item_name, item_category, item_price, properties, device_type, browser, session_id, search_query)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [event_type, item_id || null, item_name || null, item_category || null, item_price || null,
        properties ? JSON.stringify(properties) : null, device_type || null, browser || null,
        session_id || null, search_query || null]
    );

    return c.json({ success: true });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// POST /api/analytics/track-batch — store multiple events
app.post('/api/analytics/track-batch', async (c) => {
  try {
    const { events } = await c.req.json();
    if (!Array.isArray(events) || events.length === 0) {
      return c.json({ success: false, error: 'events array required' }, 400);
    }

    for (const ev of events) {
      await execute(
        `INSERT INTO analytics_events (event_type, item_id, item_name, item_category, item_price, properties, device_type, browser, session_id, search_query)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [ev.event_type, ev.item_id || null, ev.item_name || null, ev.item_category || null, ev.item_price || null,
        ev.properties ? JSON.stringify(ev.properties) : null, ev.device_type || null, ev.browser || null,
        ev.session_id || null, ev.search_query || null]
      );
    }

    return c.json({ success: true, count: events.length });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// GET /api/analytics/summary?days=7
app.get('/api/analytics/summary', async (c) => {
  try {
    const days = parseInt(c.req.query('days') || '7');
    const since = `datetime('now', '-${days} days')`;

    const [totals] = await query(
      `SELECT
        COUNT(*) AS total_events,
        COUNT(DISTINCT session_id) AS unique_sessions,
        COUNT(CASE WHEN event_type='menu_opened' THEN 1 END) AS menu_opens,
        COUNT(CASE WHEN event_type='item_viewed' THEN 1 END) AS item_views,
        COUNT(CASE WHEN event_type='3d_model_toggled' THEN 1 END) AS model_3d_views,
        COUNT(CASE WHEN event_type='ar_view_started' THEN 1 END) AS ar_starts,
        COUNT(CASE WHEN event_type='ar_view_completed' THEN 1 END) AS ar_completions,
        COUNT(CASE WHEN event_type='add_to_cart' THEN 1 END) AS cart_adds,
        COUNT(CASE WHEN event_type='search_performed' THEN 1 END) AS searches
       FROM analytics_events WHERE created_at >= ${since}`
    );

    const revenue = await query(
      `SELECT COALESCE(SUM(item_price), 0) AS total_revenue
       FROM analytics_events WHERE event_type='add_to_cart' AND created_at >= ${since}`
    );

    return c.json({
      success: true,
      data: { ...totals, total_revenue: revenue[0]?.total_revenue || 0 }
    });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// GET /api/analytics/items?days=7 — per-item breakdown
app.get('/api/analytics/items', async (c) => {
  try {
    const days = parseInt(c.req.query('days') || '7');
    const since = `datetime('now', '-${days} days')`;

    const rows = await query(
      `SELECT
        item_id, item_name, item_category,
        COUNT(CASE WHEN event_type='item_viewed' THEN 1 END) AS views,
        COUNT(CASE WHEN event_type='3d_model_toggled' THEN 1 END) AS views_3d,
        COUNT(CASE WHEN event_type='ar_view_started' THEN 1 END) AS views_ar,
        COUNT(CASE WHEN event_type='add_to_cart' THEN 1 END) AS cart_adds,
        COALESCE(SUM(CASE WHEN event_type='add_to_cart' THEN item_price ELSE 0 END), 0) AS revenue
       FROM analytics_events
       WHERE item_id IS NOT NULL AND created_at >= ${since}
       GROUP BY item_id
       ORDER BY cart_adds DESC`
    );

    return c.json({ success: true, data: rows });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// GET /api/analytics/funnel?days=7
app.get('/api/analytics/funnel', async (c) => {
  try {
    const days = parseInt(c.req.query('days') || '7');
    const since = `datetime('now', '-${days} days')`;

    const [counts] = await query(
      `SELECT
        COUNT(CASE WHEN event_type='menu_opened' THEN 1 END) AS menu_opens,
        COUNT(CASE WHEN event_type='item_viewed' THEN 1 END) AS item_views,
        COUNT(CASE WHEN event_type='3d_model_toggled' THEN 1 END) AS model_3d,
        COUNT(CASE WHEN event_type='ar_view_started' THEN 1 END) AS ar_views,
        COUNT(CASE WHEN event_type='add_to_cart' THEN 1 END) AS cart_adds
       FROM analytics_events WHERE created_at >= ${since}`
    );

    const top = counts.menu_opens || 1;
    const funnel = [
      { stage: 'Menu Opened', count: counts.menu_opens, pct: 100 },
      { stage: 'Item Viewed', count: counts.item_views, pct: Math.round((counts.item_views / top) * 100) },
      { stage: '3D Model Viewed', count: counts.model_3d, pct: Math.round((counts.model_3d / top) * 100) },
      { stage: 'AR Activated', count: counts.ar_views, pct: Math.round((counts.ar_views / top) * 100) },
      { stage: 'Added to Cart', count: counts.cart_adds, pct: Math.round((counts.cart_adds / top) * 100) },
    ];

    return c.json({ success: true, data: funnel });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// GET /api/analytics/searches?days=7
app.get('/api/analytics/searches', async (c) => {
  try {
    const days = parseInt(c.req.query('days') || '7');
    const since = `datetime('now', '-${days} days')`;

    const rows = await query(
      `SELECT search_query AS query, COUNT(*) AS count
       FROM analytics_events
       WHERE event_type='search_performed' AND search_query IS NOT NULL AND created_at >= ${since}
       GROUP BY search_query
       ORDER BY count DESC
       LIMIT 20`
    );

    return c.json({ success: true, data: rows });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// GET /api/analytics/hourly?days=7
app.get('/api/analytics/hourly', async (c) => {
  try {
    const days = parseInt(c.req.query('days') || '7');
    const since = `datetime('now', '-${days} days')`;

    const rows = await query(
      `SELECT
        CAST(strftime('%H', created_at) AS INTEGER) AS hour,
        COUNT(*) AS events,
        COUNT(CASE WHEN event_type='add_to_cart' THEN 1 END) AS orders
       FROM analytics_events WHERE created_at >= ${since}
       GROUP BY hour ORDER BY hour`
    );

    return c.json({ success: true, data: rows });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// GET /api/analytics/daily?days=30
app.get('/api/analytics/daily', async (c) => {
  try {
    const days = parseInt(c.req.query('days') || '30');
    const since = `datetime('now', '-${days} days')`;

    const rows = await query(
      `SELECT
        strftime('%w', created_at) AS day_num,
        CASE CAST(strftime('%w', created_at) AS INTEGER)
          WHEN 0 THEN 'Sun' WHEN 1 THEN 'Mon' WHEN 2 THEN 'Tue'
          WHEN 3 THEN 'Wed' WHEN 4 THEN 'Thu' WHEN 5 THEN 'Fri'
          WHEN 6 THEN 'Sat' END AS day,
        COUNT(*) AS events,
        COUNT(CASE WHEN event_type='add_to_cart' THEN 1 END) AS orders
       FROM analytics_events WHERE created_at >= ${since}
       GROUP BY day_num ORDER BY day_num`
    );

    return c.json({ success: true, data: rows });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// GET /api/analytics/events?days=7&item_id=1 — raw events (with optional item filter)
app.get('/api/analytics/events', async (c) => {
  try {
    const days = parseInt(c.req.query('days') || '7');
    const itemId = c.req.query('item_id');
    const since = `datetime('now', '-${days} days')`;

    let sql = `SELECT * FROM analytics_events WHERE created_at >= ${since}`;
    const params = [];

    if (itemId) {
      sql += ' AND item_id = ?';
      params.push(itemId);
    }

    sql += ' ORDER BY created_at DESC LIMIT 200';

    const rows = await query(sql, params);
    return c.json({ success: true, data: rows });
  } catch (e) {
    return c.json({ success: false, error: e.message }, 500);
  }
});

// Health check
app.get('/api/health', (c) => c.json({ status: 'ok', time: new Date().toISOString() }));

// ═══════════════════════════════════════════════════════════
//  START SERVER
// ═══════════════════════════════════════════════════════════
const port = parseInt(process.env.PORT || '3001');
serve({ fetch: app.fetch, port }, () => {
  console.log(`🚀 3DMenu API running at http://localhost:${port}`);
});
