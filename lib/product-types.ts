export const productOrderSource = 'Product shop';
export const productStates = ['draft', 'published', 'archived'] as const;
export const deliveryTypes = ['text', 'link'] as const;
export const productIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export type Product = {
  id: string;
  title: string;
  description: string;
  price: number;
  revision: string;
};
export type ProductDelivery = {type: typeof deliveryTypes[number]; value: string};
export type OwnerProduct = Product & {
  state: typeof productStates[number];
  deliveryType: ProductDelivery['type'];
  deliveryValue: string;
};
export const isProductOrder = (order: {source: string; serviceId: string}) =>
  order.source === productOrderSource && order.serviceId.startsWith('product:');
export const isLegacyMasterPrompt = (service: {name: string}) => /^chatgpt[\s-]+master[\s-]+prompt$/i.test(service.name.trim());
