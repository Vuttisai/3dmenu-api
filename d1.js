import 'dotenv/config';

const { CF_ACCOUNT_ID, CF_API_TOKEN, CF_D1_DATABASE_ID } = process.env;
const D1_URL = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/d1/database/${CF_D1_DATABASE_ID}/query`;

/**
 * Execute SQL against Cloudflare D1 via REST API.
 * @param {string} sql 
 * @param {any[]} params 
 * @returns {Promise<any[]>}
 */
export async function query(sql, params = []) {
  const res = await fetch(D1_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${CF_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ sql, params }),
  });

  const data = await res.json();

  if (!data.success) {
    const errMsg = data.errors?.map(e => e.message).join(', ') || 'D1 query failed';
    throw new Error(errMsg);
  }

  return data.result?.[0]?.results ?? [];
}

/**
 * Execute SQL and return the meta (changes, last_row_id).
 */
export async function execute(sql, params = []) {
  const res = await fetch(D1_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${CF_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ sql, params }),
  });

  const data = await res.json();

  if (!data.success) {
    const errMsg = data.errors?.map(e => e.message).join(', ') || 'D1 execute failed';
    throw new Error(errMsg);
  }

  return data.result?.[0]?.meta ?? {};
}
