import { receivedProduct } from '../../../../../lib/products-server';
import { ApiError, customer, error, json } from '../../../../../lib/server';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    return json({ delivery: await receivedProduct((await params).id, await customer(request)) });
  } catch (cause) { return error(cause instanceof ApiError ? cause : new Error('Product operation failed.')); }
}
