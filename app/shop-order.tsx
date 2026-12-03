'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Copy, Loader2, Send } from 'lucide-react';
import { money, type Service } from '../lib/catalog';
import type { Api, OrderResponse, SessionUser } from '../lib/api-types';
import { shop, type ShopLocale } from '../lib/i18n/shop';
import {
  contactMethods, emptyContacts, packageSnapshot, type LocalLabel, type PackageCatalog, type PackageChoice, type PackageSnapshot
} from '../lib/package-model';
import { Modal } from './workspace-ui';

export const labelFor = (text: LocalLabel, lang: ShopLocale) => (lang === 'MM' && text.my) || text.en;
export function PriceSummary({ snapshot, lang }: { snapshot: PackageSnapshot; lang: ShopLocale }) {
  const words = shop[lang];
  return <section className="shop-summary" aria-label={words.summary}>
    <ul>{snapshot.lines.map(line => <li key={line.id}>
      <span>{labelFor(line.title, lang)} <small>×{line.quantity}</small></span>
      <strong>{line.amount == null ? words.quote : money(line.amount * line.quantity)}</strong>
    </li>)}</ul>
    <p aria-live="polite" aria-atomic="true">{snapshot.total == null
      ? <>{words.subtotal} <strong key={snapshot.subtotal}>{money(snapshot.subtotal)}</strong><small>{words.requiredQuote}</small></>
      : <>{words.total} <strong key={snapshot.total}>{money(snapshot.total)}</strong></>}</p>
  </section>;
}

export default function ShopOrder({ service, initialPackage, user, lang, api, botUsername, onClose, onDone, onLanguage }: {
  service: Service; initialPackage?: string; user: SessionUser | null; lang: ShopLocale; api: Api;
  botUsername: string | null; onClose: () => void; onDone: () => void; onLanguage: (lang: ShopLocale) => void;
}) {
  const words = shop[lang];
  const [offerData, setOfferData] = useState<PackageCatalog>();
  const [offerError, setOfferError] = useState(false);
  const [fetchVersion, refresh] = useState(0);
  const [packageId, setPackageId] = useState(initialPackage ?? '');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setError] = useState('');
  const [result, setResult] = useState<{ id: string; inquiry: boolean }>();
  const [copied, setCopied] = useState('');
  const [data, setData] = useState({ customer: user?.name ?? '', contact: user?.contact ?? '', method: 'Telegram', details: '', budget: '', deadline: '', reference: '' });
  const stepLabel = useRef<HTMLSpanElement>(null);
  const successTitle = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (result) { successTitle.current?.focus(); return; }
    if (previousStep.current !== step) stepLabel.current?.focus();
    previousStep.current = step;
  }, [step, result]);
  const requestId = useRef<string | null>(null);
  const submitLock = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    api<PackageCatalog>('/api/packages', { signal: controller.signal }).then(value => {
      if (controller.signal.aborted) return;
      setOfferData(value);
      setOfferError(false);
    }).catch(() => { if (!controller.signal.aborted) setOfferError(true); });
    return () => controller.abort();
  }, [api, fetchVersion]);

  const offers = offerData?.packages.filter(item => item.serviceId === service.id) ?? [];
  const selected = offers.find(item => item.id === packageId);
  const choice: PackageChoice | undefined = selected && {
    packageId: selected.id, revision: selected.revision, addOns: selected.addOns.flatMap(addOn => {
      const quantity = Math.min(quantities[addOn.id] ?? 0, addOn.limit);
      return quantity > 0 ? [{ id: addOn.id, revision: addOn.revision, quantity }] : [];
    })
  };
  const snapshot = selected && choice && packageSnapshot(selected, choice.addOns);
  const contacts = offerData?.contacts ?? emptyContacts;
  const field = (key: keyof typeof data, value: string) => setData(previous => ({ ...previous, [key]: value }));
  const refreshPrices = () => { setOfferData(undefined); refresh(value => value + 1); setQuantities({}); setStep(1); setError(''); };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitLock.current || packageId && !selected) return;
    setError('');
    if (step === 1) { setStep(2); return; }
    submitLock.current = true;
    setBusy(true);
    requestId.current ??= crypto.randomUUID();
    const body = JSON.stringify({ ...data, serviceId: service.id, requestId: requestId.current, selection: choice });
    try {
      if (user) {
        const response = await api<OrderResponse>('/api/orders', { method: 'POST', body });
        setResult({ id: response.order.id, inquiry: false });
      } else {
        const response = await api<{ id: string }>('/api/inquiries', { method: 'POST', body });
        setResult({ id: response.id, inquiry: true });
      }
    } catch (cause) { setError((cause as Error).message); }
    finally { submitLock.current = false; setBusy(false); }
  };
  const note = [service.name, ...(snapshot?.lines.map(line => labelFor(line.title, lang) + ' ×' + line.quantity + ' — ' + (line.amount == null ? words.quote : money(line.amount * line.quantity))) ?? []),
    snapshot ? (snapshot.total == null ? words.quote : money(snapshot.total)) : (service.priceMmk == null ? words.quote : money(service.priceMmk)),
    result?.id].filter(Boolean).join('\n');

  return <Modal title={service.name} onClose={onClose}>
    <div className="shop-order" lang={lang === 'MM' ? 'my' : 'en'}>
      {result ? <section className="shop-order-success">
        <Check size={32}/><h3 ref={successTitle} tabIndex={-1}>{words.success}</h3><p>{result.inquiry ? words.inquirySaved : words.orderSaved}</p>
        <code className="shop-reference">{result.id}</code>
        <div className="shop-actions">
          {!result.inquiry && <button type="button" className="shop-primary" onClick={onDone}><span>{words.orders}<ArrowRight size={16}/></span></button>}
          {result.inquiry && <button type="button" className="shop-secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(note); setCopied(words.copied); } catch { setCopied(words.copyError); }
          }}><Copy size={16}/>{words.copy}</button>}
          {result.inquiry && (botUsername || offerData?.botUsername) && <a className="shop-secondary" href={'https://t.me/' + encodeURIComponent((botUsername || offerData?.botUsername || '').replace(/^@/, '')) + '?start=inquiry_' + result.id.slice(4)} target="_blank" rel="noreferrer">{words.telegram}</a>}
          {result.inquiry && contacts.messenger && <a className="shop-secondary" href={contacts.messenger} target="_blank" rel="noreferrer">Messenger</a>}
          {result.inquiry && contacts.viber && <a className="shop-secondary" href={contacts.viber} target="_blank" rel="noreferrer">Viber</a>}
        </div>
        {copied && <p role="status">{copied}</p>}
      </section> : <form onSubmit={submit}>
        <div className="shop-step"><span ref={stepLabel} tabIndex={-1}>{step} / 2 · {step === 1 ? words.brief : words.review}</span>
          <button type="button" className="shop-secondary" onClick={() => onLanguage(lang === 'MM' ? 'EN' : 'MM')}>{lang === 'MM' ? 'English' : 'မြန်မာ'}</button>
        </div>
        {step === 1 ? <>
          {(offers.length > 0 || packageId) && <label className="field">{words.choose}
            <select value={packageId} onChange={event => { setPackageId(event.target.value); setQuantities({}); }}>
              <option value="">{words.serviceOnly}</option>
              {packageId && !selected && <option value={packageId}>{offerData ? words.noLonger : words.choose}</option>}
              {offers.map(offer => <option key={offer.id} value={offer.id}>{labelFor(offer.content.title, lang)} · {offer.amount == null ? words.quote : money(offer.amount)}</option>)}
            </select>
          </label>}
          {offerError && <p role="alert">{words.priceError} <button className="shop-secondary" type="button" onClick={refreshPrices}>{words.reload}</button></p>}
          {selected && <>
            <p>{labelFor(selected.content.description, lang)}</p>
            <fieldset className="shop-addons"><legend>{words.addOns}</legend>
              {selected.addOns.length === 0 && <p>{words.noAddOns}</p>}
              {selected.addOns.map(addOn => {
                const title = labelFor(addOn.content.title, lang);
                const quantity = Math.min(quantities[addOn.id] ?? 0, addOn.limit);
                return <div key={addOn.id}>
                  <label><input type="checkbox" checked={quantity > 0} onChange={event => setQuantities(current => ({ ...current, [addOn.id]: event.target.checked ? 1 : 0 }))}/>
                    <span>{title}<small>{addOn.amount == null ? words.quote : money(addOn.amount)}</small></span></label>
                  {quantity > 0 && addOn.limit > 1 && <select aria-label={words.quantity + ' — ' + title} value={quantity} onChange={event => setQuantities(current => ({ ...current, [addOn.id]: Number(event.target.value) }))}>
                    {Array.from({ length: addOn.limit }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                  </select>}
                </div>;
              })}
            </fieldset>
          </>}
          {snapshot && <PriceSummary snapshot={snapshot} lang={lang}/>}
          <label className="field">{words.customer}<input autoComplete="name" value={data.customer} onChange={event => field('customer', event.target.value)} required maxLength={100}/></label>
          {!user && <label className="field">{words.method}<select value={data.method} onChange={event => field('method', event.target.value)}>{contactMethods.map(method => <option key={method}>{method}</option>)}</select></label>}
          <label className="field">{words.address}<input type={data.method === 'Email' ? 'email' : 'text'} value={data.contact} onChange={event => field('contact', event.target.value)} required maxLength={150}/></label>
          <label className="field">{words.description}<textarea rows={4} value={data.details} onChange={event => field('details', event.target.value)} minLength={10} required maxLength={5000} placeholder={service.requirements.join('\n')}/></label>
          <div className="field-row">
            {user && <label className="field">{words.budget}<input value={data.budget} onChange={event => field('budget', event.target.value)} maxLength={100}/></label>}
            <label className="field">{words.deadline}<input type="date" value={data.deadline} onChange={event => field('deadline', event.target.value)}/></label>
          </div>
          <label className="field">{words.reference}<input type="url" value={data.reference} onChange={event => field('reference', event.target.value)} maxLength={1500}/></label>
        </> : <>
          {snapshot ? <PriceSummary snapshot={snapshot} lang={lang}/> : <p>{service.priceMmk == null ? words.quote : money(service.priceMmk)}</p>}
          <div className="review-box">
            <div><span>{words.customer}</span><strong>{data.customer}</strong></div>
            <div><span>{words.address}</span><strong>{data.contact}</strong></div>
            {data.deadline && <p>{words.deadline} · {data.deadline}</p>}
            {data.budget && <p>{words.budget} · {data.budget}</p>}
            <p>{data.details}</p>{data.reference && <p>{data.reference}</p>}
          </div>
          <p className="notice">{words.payment}</p>
          {!user && <p><Link className="shop-secondary" href="/api/auth/login" target="_top" prefetch={false}>{words.telegram}</Link></p>}
        </>}
        {err && <div className="notice error" role="alert">{err} {packageId && <button className="shop-secondary" type="button" onClick={refreshPrices}>{words.reload}</button>}</div>}
        <div className="shop-actions shop-order-actions">
          {step === 2 && <button type="button" className="shop-secondary" onClick={() => setStep(1)} disabled={busy}><ArrowLeft size={16}/>{words.back}</button>}
          <button type="submit" className="shop-primary" disabled={busy || Boolean(packageId && !selected)}><span>
            {busy ? words.sending : step === 1 ? words.review : user ? words.sendOrder : words.sendInquiry}
            {busy ? <Loader2 size={16} className="spin"/> : <Send size={16}/>}
          </span></button>
        </div>
      </form>}
    </div>
  </Modal>;
}
