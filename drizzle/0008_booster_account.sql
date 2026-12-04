-- Private, non-transferable Booster credit ledger; the verified receipt is the source of truth.
CREATE TABLE booster_credit_entries (
 id TEXT PRIMARY KEY NOT NULL,
 customer_key TEXT NOT NULL,
 order_id TEXT NOT NULL REFERENCES orders(id),
 kind TEXT NOT NULL,
 delta INTEGER NOT NULL,
 created_at TEXT NOT NULL,
 CONSTRAINT booster_credit_kind CHECK (kind IN ('topup','purchase','refund')),
 CONSTRAINT booster_credit_delta CHECK (typeof(delta)='integer' AND
   ((kind='purchase' AND delta<0) OR (kind IN ('topup','refund') AND delta>0)))
);
--> statement-breakpoint
CREATE INDEX booster_credit_customer_ix ON booster_credit_entries(customer_key,created_at);
--> statement-breakpoint
CREATE UNIQUE INDEX booster_credit_order_kind_unique ON booster_credit_entries(order_id,kind);
--> statement-breakpoint
CREATE TRIGGER booster_credit_no_overdraft BEFORE INSERT ON booster_credit_entries
WHEN NEW.delta<0 AND
  COALESCE((SELECT SUM(delta) FROM booster_credit_entries WHERE customer_key=NEW.customer_key),0)<-NEW.delta
BEGIN
  SELECT RAISE(ABORT,'BOOSTER_INSUFFICIENT_BALANCE');
END;
--> statement-breakpoint
CREATE TRIGGER booster_credit_no_update BEFORE UPDATE ON booster_credit_entries
BEGIN
  SELECT RAISE(ABORT,'BOOSTER_LEDGER_IMMUTABLE');
END;
--> statement-breakpoint
CREATE TRIGGER booster_credit_no_delete BEFORE DELETE ON booster_credit_entries
BEGIN
  SELECT RAISE(ABORT,'BOOSTER_LEDGER_IMMUTABLE');
END;
--> statement-breakpoint
CREATE TRIGGER booster_credit_verified_receipt AFTER UPDATE OF status ON payments
WHEN OLD.status='Proof Submitted' AND NEW.status='Paid' AND NEW.provider='KBZPay'
 AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL
BEGIN
  INSERT INTO booster_credit_entries(id,customer_key,order_id,kind,delta,created_at)
  SELECT 'topup:'||NEW.id,customer_key,id,'topup',amount,NEW.verified_at
  FROM orders
  WHERE id=NEW.order_id AND service_id='k9-booster-topup' AND currency='MMK'
   AND amount=NEW.amount AND payment_status='Paid' AND status='Done';
END;
--> statement-breakpoint
CREATE TRIGGER booster_credit_purchase AFTER INSERT ON orders
WHEN NEW.service_id='k9-booster' AND NEW.source='K9 Booster Balance'
BEGIN
  SELECT CASE WHEN NEW.currency<>'MMK' OR NEW.status<>'Approved' OR NEW.payment_status<>'Paid'
   OR NEW.amount IS NULL OR NEW.amount<100 THEN RAISE(ABORT,'BOOSTER_INVALID_PURCHASE') END;
  INSERT INTO booster_credit_entries(id,customer_key,order_id,kind,delta,created_at)
  VALUES ('debit:'||NEW.id,NEW.customer_key,NEW.id,'purchase',-NEW.amount,NEW.created_at);
END;
--> statement-breakpoint
CREATE TRIGGER booster_credit_dispatch_guard BEFORE UPDATE OF status ON orders
WHEN NEW.status='Rejected' AND OLD.status<>'Rejected' AND OLD.source='K9 Booster Balance'
 AND EXISTS(SELECT 1 FROM order_events
   WHERE order_id=OLD.id AND event='booster_provider_submit')
BEGIN
  SELECT RAISE(ABORT,'BOOSTER_PROVIDER_REVIEW_REQUIRED');
END;
--> statement-breakpoint
CREATE TRIGGER booster_credit_refund AFTER UPDATE OF status ON orders
WHEN NEW.status='Rejected' AND OLD.status<>'Rejected' AND OLD.source='K9 Booster Balance'
BEGIN
  INSERT INTO booster_credit_entries(id,customer_key,order_id,kind,delta,created_at)
  SELECT 'refund:'||order_id,customer_key,order_id,'refund',-delta,NEW.updated_at
  FROM booster_credit_entries WHERE order_id=OLD.id AND kind='purchase';
END;
