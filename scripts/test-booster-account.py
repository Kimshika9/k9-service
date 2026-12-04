"""Exercise Booster credit invariants using the same migrations as the Worker."""
import sqlite3
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

HERE = Path(__file__).resolve().parent.parent
NOW = "2026-12-04T00:00:00Z"

def open_database(path):
    cx = sqlite3.connect(path, timeout=10, isolation_level=None)
    cx.execute("PRAGMA foreign_keys = ON")
    return cx

def order(cx, id, actor, service, source, total, status="Pending Payment", pay="Unpaid"):
    cx.execute("""INSERT INTO orders
      (id,customer_key,customer,contact,service_id,service_name,details,source,amount,
      currency,status,payment_status,history,created_at,updated_at)
      VALUES(?,?,?,? ,?,'item','item',?,?, 'MMK',?,?,'[]',?,?)""",
      (id, actor, actor, actor, service, source, total, status, pay, NOW, NOW))

def begin_proof(cx, id, proof, tx):
    cx.execute("""INSERT INTO payments
        (id,order_id,provider,transaction_id,payer_name,amount,status,proof_key,proof_type,created_at)
        SELECT ?,id,'KBZPay',?,'payer',amount,'Proof Submitted','receipts/private','image/jpeg',?
        FROM orders WHERE id=?""", (proof,tx,NOW,id))
    cx.execute("UPDATE orders SET payment_status='Proof Submitted',status='Pending Approval' WHERE id=?", (id,))

def settle(cx, id, proof):
    with cx:
        cx.execute("UPDATE orders SET payment_status='Paid',status='Done' WHERE id=?", (id,))
        cx.execute("""UPDATE payments SET status='Paid',verified_at=?,verified_by='tg:owner'
          WHERE id=? AND status='Proof Submitted'""", (NOW,proof))

def balance(cx, actor):
    return cx.execute("SELECT COALESCE(SUM(delta),0) FROM booster_credit_entries WHERE customer_key=?",
                      (actor,)).fetchone()[0]

def fails(fn, message):
    try:
        fn()
    except sqlite3.IntegrityError as e:
        assert message in str(e), str(e)
    else:
        raise AssertionError(f"Expected {message}")

with tempfile.TemporaryDirectory() as directory:
    path = Path(directory)/"wallet.sqlite"
    db = open_database(path)
    for file in sorted((HERE/"drizzle").glob("*.sql")):
        db.executescript(file.read_text())
    owner, user, other = "tg:owner", "tg:customer", "tg:other"
    topup, booster, stored = "k9-booster-topup", "k9-booster", "K9 Booster Balance"
    order(db,"topup",user,topup,"K9 Booster Account",800)
    begin_proof(db,"topup","receipt","TX-12345")
    assert balance(db,user)==balance(db,other)==0
    order(db,"normal",other,"other","Website",800)
    fails(lambda:begin_proof(db,"normal","other-receipt","TX-12345"),"UNIQUE")
    begin_proof(db,"normal","second","TX-12346")
    settle(db,"normal","second")
    assert balance(db,other)==0
    settle(db,"topup","receipt")
    settle(db,"topup","receipt")
    assert balance(db,user)==800
    fails(lambda:order(db,"too-expensive",user,booster,stored,1000,"Approved","Paid"),"BOOSTER_INSUFFICIENT_BALANCE")
    assert db.execute("SELECT COUNT(*) FROM orders WHERE id='too-expensive'").fetchone()[0]==0
    barrier=Barrier(2)
    def race(id):
        with open_database(path) as cx:
            barrier.wait(timeout=5)
            try:
                order(cx,id,user,booster,stored,700,"Approved","Paid")
            except sqlite3.IntegrityError as e:
                assert "BOOSTER_INSUFFICIENT_BALANCE" in str(e)
                return None
            return id
    with ThreadPoolExecutor(max_workers=2) as pool:
        winner, = (x for x in pool.map(race,("first","second")) if x)
    assert balance(db,user)==100
    fails(lambda:order(db,winner,user,booster,stored,700,"Approved","Paid"),"UNIQUE")
    db.execute("UPDATE orders SET status='Rejected' WHERE id=?",(winner,))
    db.execute("UPDATE orders SET status='Rejected' WHERE id=?",(winner,))
    assert balance(db,user)==800
    order(db,"submitted",user,booster,stored,500,"Approved","Paid")
    db.execute("""INSERT INTO order_events
      (id,order_id,actor_id,actor_role,event,from_status,to_status,created_at)
      VALUES ('evt','submitted',?,'owner','booster_provider_submit','Approved','Approved',?)""",(owner,NOW))
    fails(lambda:db.execute("UPDATE orders SET status='Rejected' WHERE id='submitted'"),
          "BOOSTER_PROVIDER_REVIEW_REQUIRED")
    fails(lambda:db.execute("DELETE FROM booster_credit_entries"),"BOOSTER_LEDGER_IMMUTABLE")
    assert balance(db,user)==300 and balance(db,other)==0
    db.close()
print("Booster balance: top-up verification, cross-store receipt uniqueness, atomic competing debits, and safe refunds passed.")
