import { eq } from 'drizzle-orm';
import { getDb } from '../../../db';
import { inquiries } from '../../../db/schema';
import { contactMethods, referenceUrl } from '../../../lib/package-model';
import { selectedOffer } from '../../../lib/packages-server';
import { ApiError, catalog, error, json, readBody, runtime, textField } from '../../../lib/server';

export async function POST(request: Request) {
  try {
    const body = await readBody(request);
    const db = getDb();
    const d1 = runtime().DB;
    if (!d1) throw new ApiError(503, 'Inquiry storage unavailable.');
    const requestId = textField(body.requestId, 36, true);
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(requestId)) throw new ApiError(400, 'Please reopen the inquiry form.');
    const id = 'K9Q-' + requestId;
    const existing = await db.select({ id: inquiries.id }).from(inquiries).where(eq(inquiries.id, id)).get();
    if (existing) return json({ id }, 201);
    const service = (await catalog()).find(item => item.id === body.serviceId);
    if (!service) throw new ApiError(400, 'This service is not available.');
    const name = textField(body.customer, 100, true);
    const contact = textField(body.contact, 150, true);
    const method = textField(body.method, 30, true) as typeof contactMethods[number];
    if (!contactMethods.includes(method)) throw new ApiError(400, 'Select a contact method.');
    if (method === 'Email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) throw new ApiError(400, 'Enter a valid email address.');
    const brief = textField(body.details, 5000, true);
    if (brief.length < 10) throw new ApiError(400, 'Please add more detail to the brief.');
    const reference = referenceUrl(textField(body.reference, 1500));
    if (reference == null) throw new ApiError(400, 'Use a valid website or reference link.');
    const snapshot = await selectedOffer(body.selection, service.id);
    const now = new Date();
    const cutoff = new Date(now.getTime() - 10 * 60_000).toISOString();
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unavailable';
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(runtime().TELEGRAM_WEBHOOK_SECRET || 'local-inquiry-rate'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip));
    const rateKey = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const row = await d1.prepare(`INSERT INTO inquiries (id, rate_key, service_name, name, contact, method, brief, deadline, reference, snapshot, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM inquiries WHERE rate_key = ? AND created_at >= ?) < 5
      ON CONFLICT(id) DO NOTHING RETURNING id`)
      .bind(id, rateKey, service.name, name, contact, method, brief, textField(body.deadline, 100), reference, snapshot ? JSON.stringify(snapshot) : null, now.toISOString(), rateKey, cutoff)
      .first<{ id: string }>();
    if (!row && !(await db.select({ id: inquiries.id }).from(inquiries).where(eq(inquiries.id, id)).get())) throw new ApiError(429, 'Please wait before sending another inquiry.');
    return json({ id }, 201);
  } catch (cause) { return error(cause); }
}
