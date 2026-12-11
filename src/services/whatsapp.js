// Envoi de messages WhatsApp via l'API WhatsApp Cloud (Meta).
// Config .env :
//   WHATSAPP_TOKEN        = token permanent de l'app Meta
//   WHATSAPP_PHONE_ID     = ID du numero expediteur (phone number id)
//   WHATSAPP_VERIFY_TOKEN = chaine au choix, a recopier dans la config du webhook Meta
// Sans configuration, l'envoi est simplement ignore (aucune erreur bloquante).
const TOKEN = process.env.WHATSAPP_TOKEN || '';
const PHONE_ID = process.env.WHATSAPP_PHONE_ID || '';
const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || '';
const GRAPH = 'https://graph.facebook.com/v21.0';

const isConfigured = () => !!(TOKEN && PHONE_ID);

async function sendText(to, text) {
  if (!isConfigured()) { console.warn('[whatsapp] non configure, message ignore'); return false; }
  try {
    const r = await fetch(`${GRAPH}/${PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }),
    });
    if (!r.ok) throw new Error(`whatsapp ${r.status}: ${await r.text()}`);
    return true;
  } catch (err) {
    console.warn('[whatsapp]', err.message);
    return false;
  }
}

// Extrait le premier message texte entrant d'un payload de webhook Meta
function parseIncoming(body) {
  try {
    const v = body.entry?.[0]?.changes?.[0]?.value;
    const msg = v?.messages?.[0];
    if (!msg || msg.type !== 'text') return null;
    return { from: msg.from, text: msg.text?.body || '', name: v?.contacts?.[0]?.profile?.name || '' };
  } catch { return null; }
}

module.exports = { sendText, parseIncoming, isConfigured, VERIFY_TOKEN };
