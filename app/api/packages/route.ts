import { contactSettings, offerCatalog } from '../../../lib/packages-server';
import { error, json, runtime } from '../../../lib/server';

export async function GET() {
  try {
    const [{ packages }, contacts] = await Promise.all([offerCatalog(), contactSettings()]);
    const botUsername = runtime().BOT_USERNAME?.replace(/^@/, '') || null;
    return json({ packages, contacts, botUsername });
  } catch (cause) { return error(cause); }
}
