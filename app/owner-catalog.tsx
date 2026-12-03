'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Box, Plus } from 'lucide-react';
import { money, type Service } from '../lib/catalog';
import type { Api } from '../lib/api-types';
import {
  emptyContacts, publicationStates,
  type Activity, type ContactSettings, type Inquiry, type OfferAddOn, type OfferContent, type OfferPackage,
  type PackageSnapshot, type PublicationState
} from '../lib/package-model';
import { PriceSummary } from './shop-order';
import { Modal, Notice } from './workspace-ui';

type CatalogWorkspace = {
  packages: OfferPackage[]; addOns: OfferAddOn[]; contacts: ContactSettings; activity: Activity[]; inquiries: Inquiry[];
};
type EditorItem = {
  kind: 'package' | 'addon'; id: string; revision: string; content: OfferContent; price: string;
  state: PublicationState; serviceId: string; slug: string; position: number; limit: number; addOnIds: string[];
};
const contentFields = {
  title: 'Title', description: 'Short description', details: 'Scope', includes: 'Included', excludes: 'Not included', turnaround: 'Turnaround'
} satisfies Record<keyof OfferContent, string>;
const limits: Record<keyof OfferContent, number> = { title: 100, description: 450, details: 1800, includes: 1200, excludes: 1200, turnaround: 150 };
function newItem(kind: EditorItem['kind'], serviceId = ''): EditorItem {
  return {
    kind, serviceId, id: '', revision: '', price: '', state: 'draft', slug: '', position: 0, limit: 1, addOnIds: [],
    content: {
      title: { en: '', my: '' }, description: { en: '', my: '' }, details: { en: '', my: '' },
      includes: { en: '', my: '' }, excludes: { en: '', my: '' }, turnaround: { en: '', my: '' }
    }
  };
}
function existingItem(item: OfferPackage | OfferAddOn): EditorItem {
  const isPackage = 'serviceId' in item;
  return { ...newItem(isPackage ? 'package' : 'addon'), ...item, price: item.amount?.toString() ?? '',
    addOnIds: isPackage ? item.addOns.map(addOn => addOn.id) : [] };
}

export default function OwnerCatalog({ api, services }: { api: Api; services: Service[] }) {
  const [workspace, setWorkspace] = useState<CatalogWorkspace>();
  const [edit, setEdit] = useState<EditorItem>();
  const [contacts, setContacts] = useState(emptyContacts);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await api<CatalogWorkspace>('/api/owner/catalog', { signal });
      if (signal?.aborted) return;
      setWorkspace(data);
      setContacts(data.contacts);
      setError('');
    } catch (cause) { if (!signal?.aborted) setError((cause as Error).message); }
  }, [api]);
  useEffect(() => {
    const abort = new AbortController();
    const frame = requestAnimationFrame(() => void load(abort.signal));
    return () => { cancelAnimationFrame(frame); abort.abort(); };
  }, [load]);
  async function update(body: object, feedback: string) {
    setFeedback('');
    setError('');
    setBusy(true);
    try {
      await api('/api/owner/catalog', { method: 'POST', body: JSON.stringify(body) });
      setEdit(undefined);
      setFeedback(feedback);
      await load();
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!edit || busy) return;
    void update({ ...edit, amount: edit.price === '' ? null : Number(edit.price) }, 'Catalog item saved.');
  }
  return <div className="shop-owner" lang="en">
    {error && <Notice error>{error} <button type="button" onClick={() => { setEdit(undefined); void load(); }}>Reload</button></Notice>}
    {feedback && <div role="status"><Notice>{feedback}</Notice></div>}
    {!workspace ? !error && <p>Loading packages and inquiries…</p> : <>
      <section>
        <header><h2>Packages</h2><button type="button" className="shop-primary" onClick={() => setEdit(newItem('package', services.find(item => item.active)?.id))}><span><Plus size={16}/>New package</span></button></header>
        {!workspace.packages.length && <p>No packages yet. Create a draft and publish it when the scope and price are ready.</p>}
        <div className="shop-service-grid">{workspace.packages.map(item => <article className="shop-service" key={item.id}>
          <div className="shop-service-top"><Box size={18}/><span>{item.state}</span></div>
          <h3>{item.content.title.en}</h3><p>{item.amount === null ? 'Quote required' : money(item.amount)} · {item.addOns.length} add-ons</p>
          <button type="button" onClick={() => setEdit(existingItem(item))}>Edit package</button>
        </article>)}</div>
      </section>
      <section>
        <header><h2>Add-ons</h2><button type="button" className="shop-secondary" onClick={() => setEdit(newItem('addon'))}><Plus size={16}/>New add-on</button></header>
        {!workspace.addOns.length && <p>Add-ons can be linked to one or more packages.</p>}
        <div className="shop-service-grid">{workspace.addOns.map(item => <article className="shop-service" key={item.id}>
          <div className="shop-service-top"><span>{item.state}</span><span>{item.amount === null ? 'Quote required' : money(item.amount)}</span></div>
          <h3>{item.content.title.en}</h3><p>Maximum quantity: {item.limit}</p>
          <button type="button" onClick={() => setEdit(existingItem(item))}>Edit add-on</button>
        </article>)}</div>
      </section>
      <details open><summary>Website inquiries · {workspace.inquiries.filter(item => item.state === 'new').length} new</summary>
        {!workspace.inquiries.length && <p>Customer inquiries will appear here.</p>}
        {workspace.inquiries.map(item => <details key={item.id}>
          <summary>{item.serviceName} · {item.name} · {item.state}</summary>
          <p className="shop-reference">{item.id}</p>
          <p>{new Date(item.createdAt).toLocaleString()} · {item.method}: {item.contact}</p>
          <p className="shop-owner-brief">{item.brief}</p>
          {item.deadline && <p>Requested by {item.deadline}</p>}
          {item.reference && <a className="shop-secondary" href={item.reference} target="_blank" rel="noreferrer">Open reference ↗</a>}
          {item.snapshot && <PriceSummary snapshot={JSON.parse(item.snapshot) as PackageSnapshot} lang="EN"/>}
          <div className="shop-actions"><button type="button" className="shop-secondary" disabled={busy} onClick={() => void update({ kind: 'inquiry', id: item.id, state: item.state === 'new' ? 'reviewed' : 'new' }, 'Inquiry updated.')}>{item.state === 'new' ? 'Mark reviewed' : 'Mark new'}</button></div>
        </details>)}
      </details>
      <details><summary>Contact links</summary>
        <form onSubmit={event => { event.preventDefault(); if (!busy) void update({ kind: 'contacts', ...contacts }, 'Contact links saved.'); }}>
          <label className="field">Messenger<input type="url" value={contacts.messenger} onChange={event => setContacts(value => ({ ...value, messenger: event.target.value }))} maxLength={500}/></label>
          <label className="field">Viber<input type="url" value={contacts.viber} onChange={event => setContacts(value => ({ ...value, viber: event.target.value }))} maxLength={500}/></label>
          <button type="submit" className="shop-primary" disabled={busy}><span>Save links</span></button>
        </form>
      </details>
      <details><summary>Catalog activity</summary>
        {!workspace.activity.length && <p>Catalog changes will appear here.</p>}
        <ul>{workspace.activity.map(item => <li key={item.id}>
          {new Date(item.createdAt).toLocaleString()} · {item.kind} · {item.state} · {item.itemId.slice(0, 8)}
        </li>)}</ul>
      </details>
    </>}
    {edit && <Modal title={edit.kind === 'package' ? 'Edit package' : 'Edit add-on'} wide onClose={() => { if (!busy) setEdit(undefined); }}>
      <form onSubmit={save} className="shop-owner">
        {error && <Notice error>{error} <button type="button" onClick={() => { setEdit(undefined); void load(); }}>Reload catalog</button></Notice>}
        {edit.kind === 'package' && <div className="field-row">
          <label className="field">Service<select required value={edit.serviceId} onChange={event => setEdit({ ...edit, serviceId: event.target.value })}>
            <option value="">Choose a service</option>{services.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label className="field">URL slug<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} value={edit.slug} onChange={event => setEdit({ ...edit, slug: event.target.value })}/></label>
        </div>}
        {(Object.keys(contentFields) as (keyof OfferContent)[]).filter(field => edit.kind === 'package' || field === 'title' || field === 'description').map(field => <div key={field} className="field-row">
          {(['en', 'my'] as const).map(lang => <label className="field" key={lang}>{contentFields[field]} · {lang === 'en' ? 'English' : 'မြန်မာ'}
            <textarea lang={lang} rows={field === 'title' ? 1 : 2} required={lang === 'en' && (field === 'title' || field === 'description')}
              maxLength={limits[field]} value={edit.content[field][lang]} onChange={event => setEdit({ ...edit, content: { ...edit.content, [field]: { ...edit.content[field], [lang]: event.target.value } } })}/>
          </label>)}
        </div>)}
        <div className="field-row">
          <label className="field">Price in MMK (blank for quote)<input type="number" min={100} max={1_000_000_000} step={1} value={edit.price} onChange={event => setEdit({ ...edit, price: event.target.value })}/></label>
          {edit.kind === 'package'
            ? <label className="field">Sort order<input type="number" min={0} max={10000} value={edit.position} onChange={event => setEdit({ ...edit, position: Number(event.target.value) })}/></label>
            : <label className="field">Maximum quantity<input type="number" min={1} max={20} value={edit.limit} onChange={event => setEdit({ ...edit, limit: Number(event.target.value) })}/></label>}
        </div>
        {edit.kind === 'package' && <fieldset className="shop-addons"><legend>Compatible add-ons</legend>
          {workspace?.addOns.map(item => <label className="shop-owner-option" key={item.id}>
            <input type="checkbox" checked={edit.addOnIds.includes(item.id)} onChange={event => setEdit({ ...edit,
              addOnIds: event.target.checked ? [...edit.addOnIds, item.id] : edit.addOnIds.filter(id => id !== item.id)
            })}/>{item.content.title.en} ({item.state})
          </label>)}
        </fieldset>}
        <label className="field">Publish state<select value={edit.state} onChange={event => setEdit({ ...edit, state: event.target.value as PublicationState })}>
          {publicationStates.map(state => <option key={state} value={state}>{state}</option>)}
        </select></label>
        <button className="shop-primary" type="submit" disabled={busy}><span>{busy ? 'Saving…' : 'Save changes'}</span></button>
      </form>
    </Modal>}
  </div>;
}
