'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Copy, Download, ExternalLink } from 'lucide-react';
import { money, type Order } from '../lib/catalog';
import { miniEntryCopy } from '../lib/i18n/mini-entry';
import { productCopy } from '../lib/i18n/products';
import type { ShopLocale } from '../lib/i18n/shop';
import type { Api, OrderResponse, SessionUser } from '../lib/api-types';
import type { Product, ProductDelivery } from '../lib/product-types';
import { Notice } from './workspace-ui';

export default function ShopProducts({ api, user, authReady, lang, selectedId, paymentEnabled, onPurchase }: {
  api: Api; user: SessionUser | null; authReady: boolean; lang: ShopLocale; selectedId?: string;
  paymentEnabled: boolean; onPurchase: (order: Order) => void;
}) {
  const copy = productCopy[lang];
  const [products, setProducts] = useState<Product[]>();
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<string>();
  const request = useRef<{id: string; revision: string; key: string} | null>(null);
  const lock = useRef(false);
  useEffect(() => {
    const abort = new AbortController();
    api<{products: Product[]}>('/api/products', {signal: abort.signal}).then(data => {
      if (!abort.signal.aborted) { setProducts(data.products); setError(''); }
    }).catch(cause => { if (!abort.signal.aborted) setError((cause as Error).message); });
    return () => abort.abort();
  }, [api, reload]);

  async function checkout(product: Product) {
    if (lock.current || !paymentEnabled || !user) return;
    lock.current = true;
    setBusy(product.id);
    setError('');
    if (request.current?.id !== product.id || request.current.revision !== product.revision) {
      request.current = {id: product.id, revision: product.revision, key: crypto.randomUUID()};
    }
    try {
      const result = await api<OrderResponse>('/api/products/checkout', {
        method: 'POST', body: JSON.stringify({ productId: product.id, revision: product.revision, requestId: request.current.key })
      });
      request.current = null;
      onPurchase(result.order);
    } catch (cause) { setError((cause as Error).message); }
    finally { lock.current = false; setBusy(undefined); }
  }

  const ordered = products?.slice().sort((a,b) => Number(b.id === selectedId) - Number(a.id === selectedId));
  return <section className="shop-browse shop-width" aria-labelledby="shop-products-title">
    <div className="shop-browse-heading">
      <h1 id="shop-products-title">{copy.ready}</h1><p>{copy.subtitle}</p>
      {!user&&authReady&&<a href="/api/auth/login?mini=products" target="_top" className="shop-secondary">{miniEntryCopy[lang].open}<ArrowRight size={17}/></a>}
    </div>
    {error && <Notice error>{error} <button className="shop-secondary" type="button" onClick={() => setReload(value => value + 1)}>{copy.retry}</button></Notice>}
    {!products && !error && <p role="status">{copy.busy}</p>}
    {products?.length === 0 && <p>{copy.empty}</p>}
    {user && authReady && !paymentEnabled && !!products?.length && <Notice>{copy.unavailable}</Notice>}
    <div className="shop-service-grid">
      {ordered?.map(product => <article key={product.id} className="shop-service">
        <div className="shop-service-top"><BookOpen size={22}/><strong>{money(product.price)}</strong></div>
        <h2>{product.title}</h2><p>{product.description}</p>
        {user ? <button className="shop-secondary shop-card-action" type="button" disabled={!authReady || !paymentEnabled || Boolean(busy)} onClick={() => void checkout(product)}
          aria-label={copy.buy + ' — ' + product.title}>{busy === product.id ? copy.checkingOut : copy.buy}<ArrowRight size={18}/></button>
          : authReady ? <a className="shop-secondary shop-card-action" href={'/api/auth/login?product=' + encodeURIComponent(product.id)} target="_top"
            aria-label={copy.continue + ' — ' + product.title}>{copy.continue}<ArrowRight size={18}/></a> : <p>{copy.busy}</p>}
      </article>)}
    </div>
  </section>;
}

export function PurchasedProduct({ order, api, lang }: {order: Order; api: Api; lang: ShopLocale}) {
  const copy = productCopy[lang];
  const [delivery, setDelivery] = useState<ProductDelivery>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [reload, setReload] = useState(0);
  const unlocked = order.paymentStatus === 'Paid' && order.status === 'Done';
  useEffect(() => {
    if (!unlocked) return;
    const abort = new AbortController();
    api<{delivery: ProductDelivery}>('/api/orders/' + encodeURIComponent(order.id) + '/product', {signal: abort.signal})
      .then(data => { if (!abort.signal.aborted) { setDelivery(data.delivery); setError(''); } })
      .catch(cause => { if (!abort.signal.aborted) setError((cause as Error).message); });
    return () => abort.abort();
  }, [api, order.id, unlocked, reload]);
  if (!unlocked) return order.paymentStatus === 'Proof Submitted' ? <p>{copy.verifying}</p> : null;
  function downloadText(value: string) {
    const url = URL.createObjectURL(new Blob([value], {type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = (order.serviceName.replace(/[^\p{L}\p{N} _-]/gu, '-').trim() || 'K9 Product') + '.txt';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="delivery-box">
    <h3>{copy.available}</h3>
    {error && <Notice error>{error} <button className="shop-secondary" type="button" onClick={() => setReload(value => value + 1)}>{copy.retry}</button></Notice>}
    {!delivery && !error && <p role="status">{copy.busy}</p>}
    {delivery?.type === 'text' && <>
      <pre className="shop-product-content">{delivery.value}</pre>
      <div className="shop-actions">
        <button type="button" className="shop-primary" onClick={() => downloadText(delivery.value)}><span><Download size={16}/>{copy.download}</span></button>
        <button type="button" className="shop-secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(delivery.value); setStatus(copy.copied); }
          catch { setStatus(copy.copyError); }
        }}><Copy size={16}/>{copy.copy}</button>
      </div>
      {status && <p role="status">{status}</p>}
    </>}
    {delivery?.type === 'link' && <a className="shop-primary" href={delivery.value} rel="noopener noreferrer" target="_blank"><span>{copy.open}<ExternalLink size={16}/></span></a>}
  </section>;
}
