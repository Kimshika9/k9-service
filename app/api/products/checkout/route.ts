import { buyProduct } from '../../../../lib/products-server';
import { detailOrder } from '../../../../lib/order-engine';
import { ApiError, customer, error, json, readBody } from '../../../../lib/server';

export async function POST(request: Request) {
  try {
    const buyer = await customer(request);
    const id = await buyProduct(buyer, await readBody(request));
    return json({ order: await detailOrder(id, buyer) }, 201);
  } catch (cause) { return error(cause instanceof ApiError ? cause : new Error('Product operation failed.')); }
}
