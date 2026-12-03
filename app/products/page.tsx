import type { Metadata } from 'next';
import K9App from '../studio';

export const metadata: Metadata = { title: 'Products | k9digital.shop', alternates: { canonical: '/products' } };
export default function ProductsPage() { return <K9App initialView="products"/>; }
