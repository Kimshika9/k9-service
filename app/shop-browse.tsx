'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { money, type Service } from '../lib/catalog';
import { shop, siteName, type ShopLocale } from '../lib/i18n/shop';
import type { OfferPackage } from '../lib/package-model';
import { ServiceGrid, localizedService } from './horizon-catalog';
import { labelFor } from './shop-order';

export default function ShopBrowse({ mode, services, packages, failed }: {
  mode: 'services' | 'packages'; services: Service[]; packages: OfferPackage[]; failed?: boolean;
}) {
  const [lang, setLang] = useState<ShopLocale>('MM');
  const [filter, setFilter] = useState('');
  useEffect(() => {
    const task = requestAnimationFrame(() => {
      try { if (localStorage.getItem('k9-language') === 'EN') setLang('EN'); } catch {}
      const query = new URLSearchParams(location.search).get('service');
      if (query) setFilter(query);
    });
    return () => cancelAnimationFrame(task);
  }, []);
  useEffect(() => { document.documentElement.lang = lang === 'MM' ? 'my' : 'en'; }, [lang]);
  const words = shop[lang];
  const rows = packages.filter(item => !filter || item.serviceId === filter);
  return <main className="shop-width shop-browse" lang={lang === 'MM' ? 'my' : 'en'}>
    <header><Link href="/" className="shop-secondary"><ArrowLeft size={17}/>{siteName}</Link>
      <button type="button" className="shop-secondary" onClick={() => {
        const next = lang === 'MM' ? 'EN' : 'MM';
        setLang(next);
        try { localStorage.setItem('k9-language', next); } catch {}
      }}>{lang === 'MM' ? 'English' : 'မြန်မာ'}</button></header>
    <div className="shop-browse-heading"><h1>{words[mode]}</h1><p>{mode === 'services' ? words.intro : words.packageIntro}</p>
      <a href={mode === 'services' ? '/packages' : '/services'} className="shop-secondary">{mode === 'services' ? words.packages : words.services}<ArrowRight size={16}/></a>
    </div>
    {failed && <p role="alert">{words.priceError} <a className="shop-secondary" href={mode === 'services' ? '/services' : '/packages'}>{words.reload}</a></p>}
    {mode === 'services' ? <ServiceGrid services={services} lang={lang}/> : <>
      <label className="field shop-filter">{words.services}
        <select value={filter} onChange={event => setFilter(event.target.value)}><option value="">{words.all}</option>
          {services.map(item => <option key={item.id} value={item.id}>{localizedService(item, lang).name}</option>)}
        </select>
      </label>
      {rows.length === 0 ? <p className="shop-empty">{words.noPackages}</p> : <div className="shop-service-grid">{rows.map(item => {
        const service = services.find(service => service.id === item.serviceId);
        const fields = [
          [words.included, labelFor(item.content.includes, lang)],
          [words.excluded, labelFor(item.content.excludes, lang)],
          [words.turnaround, labelFor(item.content.turnaround, lang)]
        ];
        return <article key={item.id} className="shop-service">
          <div className="shop-service-top"><span>{service ? localizedService(service, lang).name : ''}</span><strong>{item.amount == null ? words.quote : money(item.amount)}</strong></div>
          <h2>{labelFor(item.content.title, lang)}</h2><p>{labelFor(item.content.description, lang)}</p>
          {labelFor(item.content.details, lang) && <p>{labelFor(item.content.details, lang)}</p>}
          <dl>{fields.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <a className="shop-secondary shop-card-action" href={'/?order=' + encodeURIComponent(item.serviceId) + '&package=' + encodeURIComponent(item.id)}>{words.configure}<ArrowRight size={17}/></a>
        </article>;
      })}</div>}
    </>}
  </main>;
}
