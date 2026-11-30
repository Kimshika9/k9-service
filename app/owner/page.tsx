import type { Metadata } from 'next';
import OwnerWorkspace from '../owner-workspace';
export const metadata: Metadata = { title: 'Owner Workspace | k9digital.shop', robots: { index: false, follow: false } };
export default function OwnerPage(){return <OwnerWorkspace/>}
