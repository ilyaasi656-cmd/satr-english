export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/tts") {
      if (request.method !== "POST") {
        return new Response("Method not allowed", { status: 405 });
      }
      // Origin check: accept same-site calls only (protects the key from other sites).
      const origin = request.headers.get("Origin") || "";
      const host = url.host;
      let sameSite = false;
      try {
        sameSite = new URL(origin).host === host;
      } catch (e) {
        sameSite = false;
      }
      if (!sameSite) {
        return new Response("Forbidden", { status: 403 });
      }
      let body;
      try {
        body = await request.json();
      } catch (e) {
        return new Response("Bad JSON", { status: 400 });
      }
      const voiceId = String(body.voice_id || "").slice(0, 60);
      const language = String(body.language || "en-US").slice(0, 10);
      const text = String(body.input || "").slice(0, 2000);
      if (!voiceId || !text) {
        return new Response("Missing voice_id or input", { status: 400 });
      }
      const upstream = await fetch("https://api.speechify.ai/v1/audio/speech", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + env.SPEECHIFY_KEY
        },
        body: JSON.stringify({
          input: text,
          voice_id: voiceId,
          model: "simba-3.5",
          language: language,
          audio_format: "mp3"
        })
      });
      const payload = await upstream.text();
      return new Response(payload, {
        status: upstream.status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        }
      });
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not found", { status: 404 });
  }
};
