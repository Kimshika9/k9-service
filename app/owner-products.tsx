'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { money } from '../lib/catalog';
import type { Api } from '../lib/api-types';
import { productCopy } from '../lib/i18n/products';
import { productStates, type OwnerProduct } from '../lib/product-types';
import { Modal, Notice } from './workspace-ui';

const copy = productCopy.EN;
type Draft = Omit<OwnerProduct, 'price'> & {price: string};
const blank: Draft = {id:'', title:'', description:'', price:'', state:'draft', revision:'', deliveryType:'text', deliveryValue:''};

export default function OwnerProducts({ api }: {api: Api}) {
  const [products, setProducts] = useState<OwnerProduct[]>();
  const [edit, setEdit] = useState<Draft>();
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    api<{products: OwnerProduct[]}>('/api/owner/products', {signal:abort.signal}).then(data => {
      if (!abort.signal.aborted) {setProducts(data.products);setError('');}
    }).catch(cause => {if (!abort.signal.aborted) setError((cause as Error).message);});
    return () => abort.abort();
  }, [api, reload]);

  function open(draft: Draft) {setError('');setSuccess('');setEdit(draft);}
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!edit || busy) return;
    setBusy(true); setError('');
    try {
      await api('/api/owner/products', { method:'POST', body:JSON.stringify({...edit,price:Number(edit.price)}) });
      setEdit(undefined); setSuccess(copy.saved); setReload(value => value + 1);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  return <section className="shop-owner">
    <header><h2>{copy.list}</h2><button type="button" className="shop-primary" onClick={() => open(blank)}><span><Plus size={16}/>{copy.create}</span></button></header>
    {error && !edit && <Notice error>{error} <button type="button" onClick={() => setReload(value => value + 1)}>{copy.retry}</button></Notice>}
    {success && <p role="status">{success}</p>}
    {!products && !error && <p role="status">{copy.busy}</p>}
    {products?.length === 0 && <p>{copy.empty}</p>}
    <div className="shop-service-grid">{products?.map(product => <article key={product.id} className="shop-service">
      <div className="shop-service-top"><span>{copy.states[product.state]}</span><strong>{money(product.price)}</strong></div>
      <h3>{product.title}</h3><p>{product.description}</p><button type="button" onClick={() => open({...product, price:String(product.price)})}>{copy.edit}</button>
    </article>)}</div>
    {edit && <Modal title={edit.id ? copy.editProduct : copy.create} onClose={() => {if (!busy) setEdit(undefined);}}>
      <form onSubmit={save}>
        <label className="field">{copy.name}<input required maxLength={120} value={edit.title} onChange={event => setEdit({...edit,title:event.target.value})}/></label>
        <label className="field">{copy.description}<textarea required maxLength={1200} rows={3} value={edit.description} onChange={event => setEdit({...edit,description:event.target.value})}/></label>
        <label className="field">{copy.price}<input type="number" inputMode="numeric" min={100} max={1_000_000_000} step={1} required value={edit.price} onChange={event => setEdit({...edit,price:event.target.value})}/></label>
        <label className="field">{copy.deliveryType}<select value={edit.deliveryType} onChange={event => {
          setEdit({...edit,deliveryType:event.target.value === 'link'?'link':'text',deliveryValue:''});
        }}><option value="text">{copy.text}</option><option value="link">{copy.link}</option></select></label>
        <label className="field">{copy.delivery}
          {edit.deliveryType === 'text'
            ? <textarea rows={7} spellCheck={false} required={edit.state==='published'} maxLength={15000} value={edit.deliveryValue} onChange={event => setEdit({...edit,deliveryValue:event.target.value})}/>
            : <input type="url" required={edit.state==='published'} maxLength={1500} value={edit.deliveryValue} onChange={event => setEdit({...edit,deliveryValue:event.target.value})}/>}
          <small>{copy.privateNote}</small>
        </label>
        <label className="field">{copy.state}<select value={edit.state} onChange={event => setEdit({...edit,state:event.target.value as Draft['state']})}>
          {productStates.map(state => <option key={state} value={state}>{copy.states[state]}</option>)}
        </select></label>
        {error && <Notice error>{error}</Notice>}
        <div className="shop-actions">
          <button type="button" className="shop-secondary" disabled={busy} onClick={() => setEdit(undefined)}>{copy.discard}</button>
          <button type="submit" className="shop-primary" disabled={busy}><span>{busy ? copy.saving : edit.state==='published' ? copy.publish : copy.save}</span></button>
        </div>
      </form>
    </Modal>}
  </section>;
}
