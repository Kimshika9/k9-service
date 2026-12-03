import { productCatalog } from '../../../lib/products-server';
import { ApiError, error, json } from '../../../lib/server';

export async function GET() {
  try { return json({ products: await productCatalog() }); }
  catch (cause) { return error(cause instanceof ApiError ? cause : new Error('Product operation failed.')); }
}
