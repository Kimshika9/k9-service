import {sql} from 'drizzle-orm';
import { sqliteTable, text, integer, index, uniqueIndex, blob, primaryKey, check } from 'drizzle-orm/sqlite-core';
export const settings = sqliteTable('settings', { key: text('key').primaryKey(), value: text('value').notNull() });
export const services = sqliteTable('services', { id: text('id').primaryKey(), data: text('data').notNull(), updatedAt: text('updated_at').notNull() });
export const orders = sqliteTable('orders', {
 id: text('id').primaryKey(), amount: integer('amount'), currency: text('currency').notNull().default('MMK'), serviceSnapshot:text('service_snapshot').notNull().default('{}'), paymentStatus:text('payment_status').notNull().default('Unpaid'), version:integer('version').notNull().default(0), internalNote:text('internal_note').notNull().default(''), deliveryNote:text('delivery_note').notNull().default(''), customerKey: text('customer_key').notNull(), customer: text('customer').notNull(), contact: text('contact').notNull(), serviceId: text('service_id').notNull(), serviceName: text('service_name').notNull(), details: text('details').notNull(), budget: text('budget').notNull().default(''), deadline: text('deadline').notNull().default(''), reference: text('reference').notNull().default(''), source: text('source').notNull(), status: text('status').notNull().default('New'), history: text('history').notNull(), telegramChat: text('telegram_chat'), notification: text('notification').notNull().default('pending'), notificationMessage: integer('notification_message'), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
}, (t) => [index('orders_customer_idx').on(t.customerKey), index('orders_created_idx').on(t.createdAt)]);
export const botSessions = sqliteTable('bot_sessions', { chatId: text('chat_id').primaryKey(), data: text('data').notNull(), updatedAt: text('updated_at').notNull() });
export const webhookUpdates = sqliteTable('webhook_updates', { id: integer('id').primaryKey(), createdAt: text('created_at').notNull() });

export const payments = sqliteTable('payments', {
 id:text('id').primaryKey(),orderId:text('order_id').notNull().references(()=>orders.id),provider:text('provider').notNull().default('KBZPay'),transactionId:text('transaction_id').notNull(),payerName:text('payer_name').notNull(),amount:integer('amount').notNull(),status:text('status').notNull().default('Proof Submitted'),proofKey:text('proof_key').notNull(),proofType:text('proof_type').notNull(),reason:text('reason').notNull().default(''),createdAt:text('created_at').notNull(),verifiedAt:text('verified_at'),verifiedBy:text('verified_by'),
},(t)=>[uniqueIndex('payment_transaction_unique').on(t.provider,t.transactionId),index('payment_order_idx').on(t.orderId)]);
export const orderEvents = sqliteTable('order_events', {
 id:text('id').primaryKey(),orderId:text('order_id').notNull().references(()=>orders.id),actorId:text('actor_id').notNull(),actorRole:text('actor_role').notNull(),event:text('event').notNull(),fromStatus:text('from_status').notNull(),toStatus:text('to_status').notNull(),reason:text('reason').notNull().default(''),metadata:text('metadata').notNull().default('{}'),createdAt:text('created_at').notNull(),
},(t)=>[index('events_order_idx').on(t.orderId)]);

// Small private receipt/QR objects can use D1 when R2 is not enabled.
export const receiptImages = sqliteTable('receipt_images', {
 key:text('key').primaryKey(),contentType:text('content_type').notNull(),size:integer('size').notNull(),createdAt:text('created_at').notNull(),
});
export const receiptChunks = sqliteTable('receipt_chunks', {
 imageKey:text('image_key').notNull().references(()=>receiptImages.key,{onDelete:'cascade'}),position:integer('position').notNull(),data:blob('data',{mode:'buffer'}).notNull(),
},t=>[primaryKey({columns:[t.imageKey,t.position]})]);

export const hostingJobs = sqliteTable('hosting_jobs', {
 id: integer('id').primaryKey(),
 payload: text('payload'),
 createdAt: integer('created_at').notNull(),
 leaseUntil: integer('lease_until').notNull().default(0),
 lease: text('lease'),
});

// Additive, optional Widget state. Existing orders/settings/sessions are untouched.
export const widgetMessages = sqliteTable('telegram_widget_messages', {
 chatId: text('chat_id').notNull(), messageId: integer('message_id').notNull(),
 userId: text('user_id').notNull(), kind: text('kind').notNull(), resourceId: text('resource_id').notNull().default(''),
 locale: text('locale').notNull().default('en'), templateVersion: integer('template_version').notNull().default(1),
 fallbackMessageId: integer('fallback_message_id'), widgetAvailable: integer('widget_available').notNull().default(1),
 active: integer('active').notNull().default(1), createdAt: integer('created_at').notNull(), expiresAt: integer('expires_at').notNull(),
}, t => [primaryKey({columns:[t.chatId,t.messageId]}), index('widget_resource_idx').on(t.kind,t.resourceId,t.active)]);
export const widgetQueries = sqliteTable('telegram_widget_queries', {
 id: text('id').primaryKey(), updateId: integer('update_id').notNull(), userId: text('user_id').notNull(), createdAt: integer('created_at').notNull(),
}, t => [uniqueIndex('widget_update_unique').on(t.updateId), index('widget_query_rate_idx').on(t.userId,t.createdAt)]);
export const hostingHealth = sqliteTable('hosting_health', {
 ownerId: text('owner_id').primaryKey(), runtime: text('runtime').notNull(), projects: integer('projects').notNull(),
 running: integer('running').notNull(), unknown: integer('unknown').notNull(), receivedAt: integer('received_at').notNull(),
});

export const packages = sqliteTable('packages', {
  id: text('id').primaryKey(), serviceId: text('service_id').notNull(),
  slug: text('slug').notNull().unique(), content: text('content').notNull(),
  amount: integer('amount'), state: text('state').notNull(), position: integer('position').notNull(),
  revision: text('revision').notNull()
});
export const addOns = sqliteTable('add_ons', {
  id: text('id').primaryKey(), content: text('content').notNull(), amount: integer('amount'),
  limit: integer('quantity_limit').notNull(), state: text('state').notNull(),
  revision: text('revision').notNull()
});
export const packageAddOns = sqliteTable('package_add_ons', {
  packageId: text('package_id').notNull().references(() => packages.id),
  addOnId: text('add_on_id').notNull().references(() => addOns.id),
  position: integer('position').notNull()
}, t => [primaryKey({columns: [t.packageId, t.addOnId]})]);
export const orderSelections = sqliteTable('order_selections', {
  orderId: text('order_id').primaryKey().references(() => orders.id),
  snapshot: text('snapshot').notNull()
});
export const inquiries = sqliteTable('inquiries', {
  id: text('id').primaryKey(), rateKey: text('rate_key').notNull(),
  serviceName: text('service_name').notNull(), name: text('name').notNull(),
  contact: text('contact').notNull(), method: text('method').notNull(),
  brief: text('brief').notNull(), deadline: text('deadline').notNull(),
  reference: text('reference').notNull(), snapshot: text('snapshot'),
  state: text('state').notNull().default('new'), createdAt: text('created_at').notNull()
}, t => [index('inquiries_rate').on(t.rateKey, t.createdAt)]);
export const catalogActivity = sqliteTable('catalog_activity', {
  id: text('id').primaryKey(), actor: text('actor').notNull(), kind: text('kind').notNull(),
  itemId: text('item_id').notNull(), state: text('state').notNull(), revision: text('revision').notNull(),
  createdAt: text('created_at').notNull()
});

export const products = sqliteTable('products', {
  id: text('id').primaryKey(), title: text('title').notNull(),
  description: text('description').notNull(), price: integer('price').notNull(),
  state: text('state').notNull(), revision: text('revision').notNull(),
  deliveryType: text('delivery_type').notNull(), deliveryValue: text('delivery_value').notNull(),
  updatedAt: text('updated_at').notNull()
});
export const productPurchases = sqliteTable('product_purchases', {
  orderId: text('order_id').primaryKey().references(() => orders.id),
  productId: text('product_id').notNull().references(() => products.id),
  deliveryType: text('delivery_type').notNull(), deliveryValue: text('delivery_value').notNull()
});

// Private Booster store credit. SQL migration also maintains integrity triggers.
export const boosterCreditEntries = sqliteTable('booster_credit_entries', {
 id:text('id').primaryKey().notNull(),
 customerKey:text('customer_key').notNull(),
 orderId:text('order_id').notNull().references(()=>orders.id),
 kind:text('kind').notNull(),
 delta:integer('delta').notNull(),
 createdAt:text('created_at').notNull(),
}, t=>[index('booster_credit_customer_ix').on(t.customerKey,t.createdAt),
 uniqueIndex('booster_credit_order_kind_unique').on(t.orderId,t.kind),
 check('booster_credit_kind',sql`${t.kind} IN ('topup','purchase','refund')`),
 check('booster_credit_delta',sql`typeof(${t.delta})='integer' AND
   ((${t.kind}='purchase' AND ${t.delta}<0) OR (${t.kind} IN ('topup','refund') AND ${t.delta}>0))`)]);
