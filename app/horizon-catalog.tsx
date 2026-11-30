'use client';

import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Box, Bot, Clapperboard, Globe, Smartphone, Sparkles } from 'lucide-react';
import { defaultServices, money, type Service } from '../lib/catalog';
import { miniEntryCopy } from '../lib/i18n/mini-entry';
import { shop, tagline, type ShopLocale } from '../lib/i18n/shop';
import { serviceCopy } from './orbit/my';
import HeroScene from './hero-scene';

const icons = { bot: Bot, globe: Globe, app: Smartphone, video: Clapperboard, package: Box, sparkles: Sparkles };
export function localizedService(service: Service, lang: ShopLocale) {
  const builtin = defaultServices.find(item => item.id === service.id);
  const copy = lang === 'MM' ? serviceCopy[service.id] : undefined;
  return {
    name: copy && service.name === builtin?.name ? copy.name : service.name,
    description: copy && service.description === builtin?.description ? copy.description : service.description
  };
}

export function ServiceGrid({ services, lang, onOrder }: { services: Service[]; lang: ShopLocale; onOrder?: (s: Service) => void }) {
  const words = shop[lang];
  return <div className="shop-service-grid">{services.map(item => {
    const Icon = icons[item.icon as keyof typeof icons] || Sparkles;
    const display = localizedService(item, lang);
    const action = item.priceMmk == null ? words.request : words.browse;
    return <article key={item.id} className="shop-service">
      <div className="shop-service-top"><Icon size={22}/><span>{item.priceMmk == null ? words.quote : money(item.priceMmk)}</span></div>
      <h3>{display.name}</h3><p>{display.description}</p>
      {onOrder
        ? <button type="button" aria-label={action + ' — ' + display.name} onClick={() => onOrder(item)}>{action}<ArrowRight size={17}/></button>
        : <a aria-label={action + ' — ' + display.name} href={'/?order=' + encodeURIComponent(item.id)}>{action}<ArrowRight size={17}/></a>}
    </article>;
  })}</div>;
}
export default function HorizonCatalog({ services, lang, error, onRetry, onOrder }: {
 services: Service[]; lang: ShopLocale; error: string; onRetry: () => void; onOrder: (service: Service) => void;
}) {
  const words = shop[lang];
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  return <div className="shop-front horizon-web" lang={lang === 'MM' ? 'my' : 'en'}>
    <section className="shop-hero shop-width" aria-labelledby="horizon-title">
      <div className="shop-hero-copy">
        <p className="shop-tagline">{tagline}</p>
        <h1 id="horizon-title">{words.hero}</h1>
        <p className="shop-lead">{words.intro}</p>
        <div className="shop-actions">
          <a href="#horizon-services" className="shop-primary" onPointerMove={event => {
            if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            const box = event.currentTarget.getBoundingClientRect();
            setOffset({ x: 4 * (2 * (event.clientX - box.x) / box.width - 1), y: 3 * (2 * (event.clientY - box.y) / box.height - 1) });
          }} onPointerLeave={() => setOffset({ x: 0, y: 0 })}>
            <span style={{ translate: `${offset.x}px ${offset.y}px` }}>{words.browse}<ArrowRight size={19}/></span>
          </a>
          <a className="shop-secondary" href="/orbit">{words.orbit}<ArrowUpRight size={17}/></a>
          <a className="shop-secondary" href="/api/auth/login?mini=shop" target="_top">{miniEntryCopy[lang].open}<ArrowUpRight size={17}/></a>
        </div>
      </div>
      <HeroScene pause={words.pause} play={words.play}/>
    </section>
    <section className="shop-section shop-width" id="horizon-services">
      <div className="shop-section-head"><h2>{words.services}</h2><a className="shop-secondary" href="/services">{words.all}<ArrowUpRight size={16}/></a></div>
      {error && <div className="notice error" role="alert">{error} <button type="button" onClick={onRetry}>{words.reload}</button></div>}
      <ServiceGrid services={services} lang={lang} onOrder={onOrder}/>
    </section>
    <section className="shop-package-band shop-width">
      <div><h2>{words.packages}</h2><p>{words.packageIntro}</p></div>
      <a className="shop-secondary" href="/packages">{words.expand}<ArrowUpRight size={17}/></a>
    </section>
  </div>;
}
