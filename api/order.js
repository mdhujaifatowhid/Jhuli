// Vercel Serverless Function: POST /api/order -> Telegram message
const products = require("../data/products.json");
const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST only" });

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return res.status(500).json({ ok: false, error: "Telegram env vars সেট করা নেই" });

  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  } catch (_) {
    return res.status(400).json({ ok: false, error: "অনুরোধের তথ্য সঠিক নয়" });
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    return res.status(400).json({ ok: false, error: "অনুরোধের তথ্য সঠিক নয়" });

  const name = String(body.name || "").trim().slice(0, 80);
  const phone = String(body.phone || "").trim();
  const address = String(body.address || "").trim().slice(0, 300);
  const note = String(body.note || "").trim().slice(0, 300);
  const requestedItems = Array.isArray(body.items) ? body.items : [];

  if (!name || !/^01[3-9]\d{8}$/.test(phone) || !address || !requestedItems.length || requestedItems.length > 55)
    return res.status(400).json({ ok: false, error: "তথ্য সঠিক নয়" });

  const lines = [];
  const seenIds = new Set();
  let total = 0;
  for (const item of requestedItems) {
    const id = Number(item && item.id);
    const qty = Number(item && item.qty);
    const product = products.find((p) => p.id === id);
    if (!product || !Number.isInteger(qty) || qty < 1 || qty > 99 || seenIds.has(id))
      return res.status(400).json({ ok: false, error: "পণ্যের তথ্য সঠিক নয়" });
    seenIds.add(id);
    const lineTotal = product.price * qty;
    total += lineTotal;
    lines.push(`${lines.length + 1}. ${esc(product.name)} × ${qty} = ৳${lineTotal}`);
  }

  const orderId = "JH" + Date.now().toString(36).toUpperCase().slice(-6);
  const message =
    `🛍 <b>নতুন অর্ডার ${orderId}</b>\n\n` +
    `👤 ${esc(name)}\n📞 ${esc(phone)}\n📍 ${esc(address)}\n` +
    (note ? `📝 ${esc(note)}\n` : "") +
    `\n${lines.join("\n")}\n\n💰 <b>মোট: ৳${total}</b> (ক্যাশ অন ডেলিভারি)`;

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: "HTML" }),
    });
    const result = await response.json();
    if (!result.ok) return res.status(502).json({ ok: false, error: "Telegram: " + result.description });
    return res.status(200).json({ ok: true, orderId });
  } catch (_) {
    return res.status(502).json({ ok: false, error: "Telegram এ পাঠানো যায়নি" });
  }
};
