import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { addOns, catalogActivity, packageAddOns, packages, settings } from '../db/schema';
import { ApiError, catalog, runtime, textField, type Actor } from './server';
import { validateAmount } from './order-policy';
import {
  emptyContacts, packageSnapshot, publicationStates, referenceUrl,
  type ContactSettings, type OfferAddOn, type OfferContent, type OfferPackage, type PublicationState
} from './package-model';

const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400, 'Invalid catalog information.');
  return value as Record<string, unknown>;
};
const label = (value: unknown, max: number, required = false) => {
  const fields = record(value);
  return { en: textField(fields.en, max, required), my: textField(fields.my, max) };
};
function content(input: unknown): OfferContent {
  const fields = record(input);
  return {
    title: label(fields.title, 100, true),
    description: label(fields.description, 450, true),
    details: label(fields.details, 1800),
    includes: label(fields.includes, 1200),
    excludes: label(fields.excludes, 1200),
    turnaround: label(fields.turnaround, 150)
  };
}
function state(input: unknown): PublicationState {
  if (typeof input !== 'string' || !publicationStates.includes(input as PublicationState)) throw new ApiError(400, 'Invalid publication state.');
  return input as PublicationState;
}
function whole(input: unknown, min: number, max: number) {
  if (!Number.isInteger(input) || Number(input) < min || Number(input) > max) throw new ApiError(400, 'Invalid quantity or sort order.');
  return Number(input);
}
function amount(input: unknown) {
  if (input === null) return null;
  try {
    if (typeof input !== 'number') throw new Error('Use a whole MMK price or select Quote required.');
    return validateAmount(input);
  } catch (error) {
    throw new ApiError(400, (error as Error).message);
  }
}
function readAddOn(row: typeof addOns.$inferSelect): OfferAddOn {
  return { ...row, content: JSON.parse(row.content) as OfferContent, state: state(row.state) };
}
export async function offerCatalog(all = false) {
  const db = getDb();
  const [[offers, addons, links], services] = await Promise.all([
    db.batch([
      db.select().from(packages).orderBy(packages.position, packages.slug),
      db.select().from(addOns),
      db.select().from(packageAddOns).orderBy(packageAddOns.position)
    ]),
    catalog(all)
  ]);
  const publicIds = new Set(services.filter(service => service.active).map(service => service.id));
  const addOnById = new Map(addons.filter(row => all || row.state === 'published').map(row => [row.id, readAddOn(row)]));
  const connections = new Map<string, OfferAddOn[]>();
  for (const link of links) {
    const addOn = addOnById.get(link.addOnId);
    if (!addOn) continue;
    const list = connections.get(link.packageId) ?? [];
    list.push(addOn);
    connections.set(link.packageId, list);
  }
  const result: OfferPackage[] = offers.filter(row => all || row.state === 'published' && publicIds.has(row.serviceId)).map(row => ({
    ...row, content: JSON.parse(row.content) as OfferContent, state: state(row.state), addOns: connections.get(row.id) ?? []
  }));
  return { packages: result, addOns: [...addOnById.values()], services };
}
export async function selectedOffer(input: unknown, serviceId: string) {
  if (input == null) return null;
  const body = record(input);
  const id = textField(body.packageId, 60, true);
  if (!Array.isArray(body.addOns) || body.addOns.length > 20) throw new ApiError(400, 'Select up to 20 add-ons.');
  const { packages } = await offerCatalog();
  const offer = packages.find(row => row.id === id && row.serviceId === serviceId);
  if (!offer || offer.revision !== body.revision) throw new ApiError(409, 'This package changed. Refresh the selection and review the new price.');
  const choices = body.addOns.map(item => {
    const row = record(item);
    return { id: textField(row.id, 60, true), revision: textField(row.revision, 60, true), quantity: whole(row.quantity, 1, 20) };
  });
  let snapshot;
  try { snapshot = packageSnapshot(offer, choices); } catch {
    throw new ApiError(409, 'An add-on changed. Refresh the selection and review the new price.');
  }
  if (snapshot.subtotal > 1_000_000_000) throw new ApiError(400, 'The selected total exceeds the order limit.');
  return snapshot;
}
export async function contactSettings(): Promise<ContactSettings> {
  const row = await getDb().select().from(settings).where(eq(settings.key, 'catalog-contact')).get();
  return row ? { ...emptyContacts, ...JSON.parse(row.value) } : emptyContacts;
}
export async function saveContacts(body: Record<string, unknown>) {
  const contacts = { ...emptyContacts };
  for (const key of ['messenger', 'viber'] as const) {
    const raw = textField(body[key], 500);
    if (!raw) continue;
    const url = referenceUrl(raw);
    const host = url ? new URL(url).hostname : '';
    const allowed = key === 'messenger' ? ['m.me', 'messenger.com', 'www.messenger.com'] : ['viber.com', 'www.viber.com', 'invite.viber.com', 'vb.me', 'chats.viber.com'];
    if (!url?.startsWith('https://') || !allowed.includes(host)) throw new ApiError(400, 'Use the official HTTPS chat link.');
    contacts[key] = url;
  }
  const value = JSON.stringify(contacts);
  await getDb().insert(settings).values({ key: 'catalog-contact', value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  return contacts;
}
export async function activityList() {
  return getDb().select().from(catalogActivity).orderBy(desc(catalogActivity.createdAt), desc(catalogActivity.id)).limit(60);
}
export async function saveOffer(actor: Actor, body: Record<string, unknown>) {
  const db = getDb();
  const binding = runtime().DB;
  if (!binding) throw new ApiError(503, 'Catalog storage unavailable.');
  const d1 = binding;
  const kind = body.kind;
  if (kind !== 'package' && kind !== 'addon') throw new ApiError(400, 'Invalid catalog item type.');
  const table = kind === 'package' ? packages : addOns;
  const id = textField(body.id, 60) || crypto.randomUUID();
  const prior = await db.select({ revision: table.revision, state: table.state }).from(table).where(eq(table.id, id)).get();
  if (prior ? prior.revision !== body.revision : Boolean(body.id)) throw new ApiError(409, 'This item changed. Reload before saving.');
  const nextState = state(body.state);
  if (prior?.state === 'archived' && nextState === 'published') throw new ApiError(400, 'Restore an archived item as a draft first.');
  const copy = JSON.stringify(content(body.content));
  const price = amount(body.amount);
  const revision = crypto.randomUUID();
  const tableName = kind === 'package' ? 'packages' : 'add_ons';
  const statements: D1PreparedStatement[] = [];
  function write(columns: string[], values: (string | number | null)[]) {
    statements.push(prior
      ? d1.prepare(`UPDATE ${tableName} SET ${columns.map(column => column + ' = ?').join(', ')} WHERE id = ? AND revision = ?`).bind(...values, id, prior.revision)
      : d1.prepare(`INSERT INTO ${tableName} (id, ${columns.join(', ')}) VALUES (?, ${columns.map(() => '?').join(', ')})`).bind(id, ...values));
  }
  if (kind === 'package') {
    const serviceId = textField(body.serviceId, 60, true);
    if (!(await catalog(true)).some(service => service.id === serviceId)) throw new ApiError(400, 'Choose a valid service.');
    const slug = textField(body.slug, 80, true);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new ApiError(400, 'Use lowercase words separated by hyphens for the slug.');
    if (await db.select({ id: packages.id }).from(packages).where(and(eq(packages.slug, slug), sql`${packages.id} != ${id}`)).get()) throw new ApiError(409, 'This package slug is already used.');
    const position = whole(body.position, 0, 10000);
    if (!Array.isArray(body.addOnIds) || body.addOnIds.length > 20) throw new ApiError(400, 'Select up to 20 add-ons.');
    const ids = [...new Set(body.addOnIds.map(value => textField(value, 60, true)))];
    const allowed = new Set((await db.select({ id: addOns.id }).from(addOns)).map(item => item.id));
    if (ids.some(addOnId => !allowed.has(addOnId))) throw new ApiError(400, 'Choose valid add-ons.');
    write(['service_id', 'slug', 'content', 'amount', 'state', 'position', 'revision'], [serviceId, slug, copy, price, nextState, position, revision]);
    statements.push(d1.prepare('DELETE FROM package_add_ons WHERE package_id = ? AND EXISTS (SELECT 1 FROM packages WHERE id = ? AND revision = ?)').bind(id, id, revision));
    for (const [position, addOnId] of ids.entries()) {
      statements.push(d1.prepare('INSERT INTO package_add_ons (package_id, add_on_id, position) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM packages WHERE id = ? AND revision = ?)').bind(id, addOnId, position, id, revision));
    }
  } else {
    write(['content', 'amount', 'quantity_limit', 'state', 'revision'], [copy, price, whole(body.limit, 1, 20), nextState, revision]);
  }
  statements.push(d1.prepare(`INSERT INTO catalog_activity (id, actor, kind, item_id, state, revision, created_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM ${tableName} WHERE id = ? AND revision = ?)`)
    .bind(crypto.randomUUID(), actor.key, kind, id, nextState, revision, new Date().toISOString(), id, revision));
  const [result] = await d1.batch(statements);
  if (result.meta.changes !== 1) throw new ApiError(409, 'This item changed. Reload before saving.');
  return { id, revision };
}
