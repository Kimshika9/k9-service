import { ownerProducts, saveProduct } from '../../../../lib/products-server';
import { ApiError, error, json, owner, readBody } from '../../../../lib/server';

export async function GET(request: Request) {
  try {
    await owner(request);
    return json({ products: await ownerProducts() });
  } catch (cause) { return error(cause instanceof ApiError ? cause : new Error('Product operation failed.')); }
}

export async function POST(request: Request) {
  try {
    await owner(request);
    return json({ product: await saveProduct(await readBody(request)) });
  } catch (cause) { return error(cause instanceof ApiError ? cause : new Error('Product operation failed.')); }
}
