import type { Metadata } from 'next';
import { catalog } from '../../lib/server';
import { offerCatalog } from '../../lib/packages-server';
import ShopBrowse from '../shop-browse';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'ပက်ကေ့ချ်များ | k9digital.shop', alternates: { canonical: '/packages' } };
export default async function PackagesPage() {
  const data = await offerCatalog().catch(async () => ({
    services: await catalog().catch(() => []), packages: [], failed: true
  }));
  return <ShopBrowse mode="packages" services={data.services} packages={data.packages} failed={'failed' in data}/>;
}
