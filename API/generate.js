// Vercel serverless function (CommonJS). The key stays on the server.
module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  const key = process.env.POLLINATIONS_API_KEY;
  if (!key) {
    return res.status(500).json({ ok: false, error: "Server is missing its API key." });
  }
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const text = String((body && body.text) || "").trim().slice(0, 800);
  if (!text) return res.status(400).json({ ok: false, error: "Please enter a prompt." });

  const url = "https://gen.pollinations.ai/image/" + encodeURIComponent(text) +
    "?model=flux&width=1024&height=1024&nologo=true";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 55000);
  try {
    const r = await fetch(url, { headers: { Authorization: "Bearer " + key }, signal: ctrl.signal });
    if (!r.ok) {
      const msg =
        r.status === 429 ? "Too many requests. Please wait a moment and try again." :
        r.status === 401 || r.status === 403 ? "The image service key is invalid." :
        r.status === 402 ? "The image service is out of credits." :
        "The image service had a problem. Please try again.";
      return res.status(r.status === 429 ? 429 : 502).json({ ok: false, error: msg });
    }
    const type = r.headers.get("content-type") || "";
    if (!type.startsWith("image/")) {
      return res.status(502).json({ ok: false, error: "The image service sent an unexpected reply." });
    }
    const buf = Buffer.from(await r.arrayBuffer());
    return res.status(200).json({
      ok: true,
      prompt: text,
      url: "data:" + type + ";base64," + buf.toString("base64")
    });
  } catch (e) {
    const msg = e.name === "AbortError" ? "The image took too long. Please try again." : "Could not reach the image service.";
    return res.status(504).json({ ok: false, error: msg });
  } finally { clearTimeout(timer); }
};
