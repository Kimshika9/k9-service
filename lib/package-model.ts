export const publicationStates = ['draft', 'published', 'archived'] as const;
export type PublicationState = typeof publicationStates[number];
export type LocalLabel = { en: string; my: string };
export type OfferContent = {
  title: LocalLabel;
  description: LocalLabel;
  details: LocalLabel;
  includes: LocalLabel;
  excludes: LocalLabel;
  turnaround: LocalLabel;
};
export type OfferAddOn = {
  id: string; content: OfferContent; amount: number | null; limit: number; revision: string; state: PublicationState;
};
export type OfferPackage = {
  id: string; serviceId: string; slug: string; content: OfferContent; amount: number | null;
  revision: string; position: number; state: PublicationState; addOns: OfferAddOn[];
};
export type PackageChoice = {
  packageId: string; revision: string;
  addOns: { id: string; quantity: number; revision: string }[];
};
export type PriceLine = { id: string; title: LocalLabel; quantity: number; amount: number | null; revision: string };
export type PackageSnapshot = { packageId: string; lines: PriceLine[]; subtotal: number; total: number | null };
export type ContactSettings = { messenger: string; viber: string };
export const emptyContacts: ContactSettings = { messenger: '', viber: '' };
export const contactMethods = ['Telegram', 'Messenger', 'Viber', 'Phone', 'Email'] as const;
export type Inquiry = {
  id: string; serviceName: string; name: string; contact: string; method: string; brief: string;
  deadline: string; reference: string; snapshot: string | null; state: string; createdAt: string;
};
export type Activity = { id: string; kind: string; itemId: string; state: string; revision: string; createdAt: string };
export type PackageCatalog = { packages: OfferPackage[]; contacts: ContactSettings; botUsername?: string | null };
export const packageSnapshot = (offer: OfferPackage, choices: PackageChoice['addOns']): PackageSnapshot => {
  const lines: PriceLine[] = [{ id: offer.id, title: offer.content.title, quantity: 1, amount: offer.amount, revision: offer.revision }];
  for (const choice of choices) {
    const addOn = offer.addOns.find(item => item.id === choice.id);
    if (!addOn || choice.revision !== addOn.revision || !Number.isInteger(choice.quantity) || choice.quantity < 1 || choice.quantity > addOn.limit || lines.some(line => line.id === choice.id)) {
      throw new Error('Invalid or changed add-on.');
    }
    lines.push({ id: addOn.id, title: addOn.content.title, quantity: choice.quantity, amount: addOn.amount, revision: addOn.revision });
  }
  const subtotal = lines.reduce((sum, line) => sum + (line.amount ?? 0) * line.quantity, 0);
  return { packageId: offer.id, lines, subtotal, total: lines.some(line => line.amount === null) ? null : subtotal };
};
export function referenceUrl(input: string) {
  if (!input) return '';
  try {
    const url = new URL(input);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return null;
}
