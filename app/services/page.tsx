import type { Metadata } from 'next';
import { defaultServices } from '../../lib/catalog';
import { catalog } from '../../lib/server';
import ShopBrowse from '../shop-browse';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'ဝန်ဆောင်မှုများ | k9digital.shop', alternates: { canonical: '/services' } };
export default async function ServicesPage() {
  const services = await catalog().catch(() => defaultServices.filter(item => item.active));
  return <ShopBrowse mode="services" services={services} packages={[]}/>;
}
