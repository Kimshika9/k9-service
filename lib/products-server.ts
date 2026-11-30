import { desc, eq, and, gte } from 'drizzle-orm';
import { getDb } from '../db';
import { orderEvents, orders, productPurchases, products } from '../db/schema';
import { validateAmount } from './order-policy';
import { getPaymentConfig } from './payment-config';
import { deliveryTypes, isProductOrder, productIdPattern, productOrderSource, productStates, type OwnerProduct } from './product-types';
import { ApiError, textField, type Actor } from './server';

export async function productCatalog() {
  return getDb().select({
    id: products.id, title: products.title, description: products.description,
    price: products.price, revision: products.revision
  }).from(products).where(eq(products.state, 'published')).orderBy(desc(products.updatedAt), products.id).all();
}

export async function ownerProducts() {
  return getDb().select().from(products).orderBy(desc(products.updatedAt), products.id).all();
}

export async function saveProduct(body: Record<string, unknown>) {
  const db = getDb();
  const id = textField(body.id, 36);
  if (id && !productIdPattern.test(id)) throw new ApiError(400, 'Invalid product ID.');
  const state = body.state as OwnerProduct['state'];
  const deliveryType = body.deliveryType as OwnerProduct['deliveryType'];
  if (!productStates.includes(state) || !deliveryTypes.includes(deliveryType)) throw new ApiError(400, 'Choose a valid product state and delivery type.');
  if (typeof body.price !== 'number') throw new ApiError(400, 'Enter a fixed price in MMK.');
  let price;
  try { price = validateAmount(body.price); } catch (cause) { throw new ApiError(400, (cause as Error).message); }
  const deliveryValue = textField(body.deliveryValue, deliveryType === 'link' ? 1500 : 20000, state === 'published');
  if (deliveryType === 'link' && deliveryValue) {
    try {
      const url = new URL(deliveryValue);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error();
    } catch { throw new ApiError(400, 'Enter a valid HTTPS delivery link.'); }
  }
  const values = {
    title: textField(body.title, 120, true), description: textField(body.description, 1200, true), price, state,
    deliveryType, deliveryValue, revision: crypto.randomUUID(), updatedAt: new Date().toISOString()
  };
  if (!id) {
    const [row] = await db.insert(products).values({ id: crypto.randomUUID(), ...values }).returning();
    return row;
  }
  const revision = textField(body.revision, 36, true);
  const [row] = await db.update(products).set(values).where(and(eq(products.id, id), eq(products.revision, revision))).returning();
  if (!row) throw new ApiError(409, 'This product changed. Reload the catalog before saving.');
  return row;
}

export async function buyProduct(actor: Actor, body: Record<string, unknown>) {
  const db = getDb();
  const requestId = textField(body.requestId, 36, true);
  const productId = textField(body.productId, 36, true);
  if (!productIdPattern.test(requestId) || !productIdPattern.test(productId)) throw new ApiError(400, 'Invalid checkout request.');
  const id = 'K9-' + requestId;
  const findOrder = () => db.select().from(orders).where(eq(orders.id, id)).get();
  function samePurchase(order: typeof orders.$inferSelect) {
    if (order.customerKey !== actor.key || !isProductOrder(order) || order.serviceId !== 'product:' + productId) {
      throw new ApiError(409, 'This checkout request was already used.');
    }
    return order.id;
  }
  const previous = await findOrder();
  if (previous) return samePurchase(previous);
  const product = await db.select().from(products).where(and(eq(products.id, productId), eq(products.state, 'published'))).get();
  if (!product || product.revision !== body.revision || !product.deliveryValue) throw new ApiError(409, 'This product changed. Reload the products and try again.');
  const payment = await getPaymentConfig();
  if (!payment.enabled) throw new ApiError(503, 'KBZPay checkout is currently unavailable.');
  const recent = await db.select({ id: orders.id }).from(orders).where(and(
    eq(orders.customerKey, actor.key), gte(orders.createdAt, new Date(Date.now() - 60_000).toISOString())
  )).limit(5).all();
  if (recent.length >= 5) throw new ApiError(429, 'Please wait a minute before starting checkout again.');
  const now = new Date().toISOString(), status = 'Pending Payment';
  try {
    await db.batch([
      db.insert(orders).values({
        id, amount: product.price, currency: 'MMK', customerKey: actor.key, customer: actor.name || actor.contact,
        contact: actor.contact, serviceId: 'product:' + product.id, serviceName: product.title,
        serviceSnapshot: JSON.stringify({ productId: product.id, revision: product.revision }),
        details: '', source: productOrderSource, status, paymentStatus: 'Unpaid',
        history: JSON.stringify([{ status, at: now }]), telegramChat: actor.telegram, createdAt: now, updatedAt: now
      }),
      db.insert(productPurchases).values({
        orderId: id, productId: product.id, deliveryType: product.deliveryType, deliveryValue: product.deliveryValue
      }),
      db.insert(orderEvents).values({
        id: crypto.randomUUID(), orderId: id, actorId: actor.key, actorRole: 'customer',
        event: 'created', fromStatus: '', toStatus: status, createdAt: now
      })
    ]);
  } catch (cause) {
    const existing = await findOrder();
    if (existing) return samePurchase(existing);
    throw cause;
  }
  return id;
}

export async function receivedProduct(id: string, actor: Actor) {
  const db = getDb();
  const order = await db.select().from(orders).where(eq(orders.id, id)).get();
  if (!order || order.customerKey !== actor.key || !isProductOrder(order)) throw new ApiError(404, 'Product purchase not found.');
  if (order.paymentStatus !== 'Paid' || order.status !== 'Done') throw new ApiError(403, 'The product unlocks after your payment is verified.');
  const row = await db.select({ type: productPurchases.deliveryType, value: productPurchases.deliveryValue })
    .from(productPurchases).where(eq(productPurchases.orderId, id)).get();
  if (!row) throw new ApiError(404, 'Product delivery not found.');
  return row;
}
