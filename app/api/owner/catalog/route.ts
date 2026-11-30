import { desc, eq } from 'drizzle-orm';
import { getDb } from '../../../../db';
import { inquiries } from '../../../../db/schema';
import { activityList, contactSettings, offerCatalog, saveContacts, saveOffer } from '../../../../lib/packages-server';
import { ApiError, error, json, owner, readBody, textField } from '../../../../lib/server';

export async function GET(request: Request) {
  try {
    await owner(request);
    const [{ packages, addOns }, contacts, activity, inbox] = await Promise.all([
      offerCatalog(true), contactSettings(), activityList(),
      getDb().select().from(inquiries).orderBy(desc(inquiries.createdAt)).limit(100)
    ]);
    return json({ packages, addOns, contacts, activity, inquiries: inbox.map(({ id, serviceName, name, contact, method, brief, deadline, reference, snapshot, state, createdAt }) => ({
      id, serviceName, name, contact, method, brief, deadline, reference, snapshot, state, createdAt
    })) });
  } catch (cause) { return error(cause); }
}
export async function POST(request: Request) {
  try {
    const actor = await owner(request);
    const body = await readBody(request);
    if (body.kind === 'contacts') return json({ contacts: await saveContacts(body) });
    if (body.kind === 'inquiry') {
      const id = textField(body.id, 60, true);
      if (body.state !== 'reviewed' && body.state !== 'new') throw new ApiError(400, 'Invalid inquiry status.');
      const rows = await getDb().update(inquiries).set({ state: body.state }).where(eq(inquiries.id, id)).returning({ id: inquiries.id });
      if (!rows.length) throw new ApiError(404, 'Inquiry not found.');
      return json({ id });
    }
    return json(await saveOffer(actor, body));
  } catch (cause) { return error(cause); }
}
