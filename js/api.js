/* SciCo-Search API client. All calls attach the Supabase JWT as a bearer token.
   SSE is consumed via fetch + a streaming reader (not EventSource) so we can send the
   Authorization header the backend requires. Exposes window.SciCoAPI. */
(function () {
  const cfg = window.SCICO_CONFIG || {};
  const BASE = (cfg.API_BASE || "").replace(/\/$/, "");

  async function authHeaders() {
    const token = window.SciCoAuth ? await window.SciCoAuth.getToken() : null;
    const h = { "Content-Type": "application/json" };
    if (token) h["Authorization"] = "Bearer " + token;
    return h;
  }

  /* Guest mode (first map free, no signup): a page opened with ?guest=1 and no signed-in user talks to the
     /guest/* routes with the token the guest search returned (kept in localStorage so it survives the
     sign-in redirect, which then claims the map for the new account: js/shell.js). */
  const GKEY = "eratost_guest";
  const guest = {
    get() { try { return JSON.parse(localStorage.getItem(GKEY) || "null"); } catch (_) { return null; } },
    set(v) { try { localStorage.setItem(GKEY, JSON.stringify(v)); } catch (_) {} },
    clear() { try { localStorage.removeItem(GKEY); } catch (_) {} },
    device() {
      let d = null;
      try { d = localStorage.getItem("eratost_device"); } catch (_) {}
      if (!d) {
        d = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now().toString(36));
        try { localStorage.setItem("eratost_device", d); } catch (_) {}
      }
      return d;
    },
  };
  let GUEST = false;     // set by the page (setGuest) when it runs as a guest
  const signIn = () => { throw { code: 401, guest: true, message: "Sign in to use this." }; };

  async function req(method, path, body, extra) {
    const h = await authHeaders();
    if (GUEST) { const g = guest.get(); if (g && g.token) h["X-Guest-Token"] = g.token; }
    const res = await fetch(BASE + path, {
      method,
      headers: Object.assign(h, extra || {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) throw { code: 401, guest: GUEST, message: "Please sign in." };
    let data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    if (!res.ok) {
      const detail = data && data.detail ? data.detail : { error: "request_failed" };
      throw { code: res.status, detail, message: (detail && detail.error) || res.statusText };
    }
    return data;
  }

  window.SciCoAPI = {
    guest,
    setGuest(on) { GUEST = !!on; },
    isGuest() { return GUEST; },
    // The guest's one free search: {job_id, guest_token}; the token is stored for the map's later calls.
    async guestSearch(query) {
      const r = await req("POST", "/guest/search", { query, device_id: guest.device() });
      guest.set({ token: r.guest_token, q: query, ts: Date.now(), sid: null });
      GUEST = true;
      return r;
    },
    // After sign-in: save the guest map to the account under the same id ({ok, session_id}).
    claimGuest(g) { return req("POST", "/guest/claim", { session_id: g.sid, token: g.token }); },
    async me() {
      if (GUEST) signIn();
      const me = await req("GET", "/me");
      // Remember developer accounts in this browser so their sign-in steps stay out of the admin funnel.
      try { if (me && me.developer) localStorage.setItem("eratost_dev", "1"); else localStorage.removeItem("eratost_dev"); } catch (_) {}
      return me;
    },
    feedback(stars, comment) { return req("POST", "/feedback", { stars, comment: comment || "" }); },
    // Admins: how the Knowledge Landscape finds topics and sub-areas for every user ("old" | "new").
    setLandscapeMode(mode) { return req("POST", "/admin/landscape-mode", { mode }); },
    setQueryLogsPublic(on) { return req("POST", "/admin/query-logs", { public: !!on }); },
    search(query, opts) {
      opts = opts || {};
      return req("POST", "/search", {
        query,
        depth: opts.depth || "shallow",
        creativity: opts.creativity != null ? opts.creativity : 0.3,
        num_queries: opts.num_queries || 5,   // extended queries besides the original one
      });
    },
    cite(paper) {
      return req("POST", "/cite", {
        title: paper.title || "",
        display_authors: paper.authors || paper.display_authors || "",
        author_name: paper.author_name || "",
        year: String(paper.year == null ? "" : paper.year),
        link: paper.link || "",
      });
    },
    getSession(id) { return req("GET", (GUEST ? "/guest/sessions/" : "/sessions/") + encodeURIComponent(id)); },
    mapPapers(id) { return req("GET", "/sessions/" + encodeURIComponent(id) + "/map-papers"); },   // landscape .md export
    listSessions() { return req("GET", "/sessions"); },
    deleteSession(id) { return req("DELETE", "/sessions/" + encodeURIComponent(id)); },
    profileAuthors(id) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/authors"); },
    topicMap(id) { return req("POST", (GUEST ? "/guest/sessions/" : "/sessions/") + encodeURIComponent(id) + "/topicmap"); },
    // res (admins): a KDE bandwidth multiplier (0.75, 0.5) or "knn<k>" for the kNN field with k neighbours;
    // omitted / 1 = the standard graph.
    disconnectivity(id, res) {
      const q = res === "map2d" ? "?est=map2d"
              : (typeof res === "string" && res.startsWith("knn")) ? "?est=knn&k=" + parseInt(res.slice(3), 10)
              : (res && res !== 1 ? "?res=" + res : "");
      return req("POST", "/sessions/" + encodeURIComponent(id) + "/disconnectivity" + q);
    },
    expand(id) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/expand"); },
    // Admins: re-name the saved map's topics / sub-areas / gaps with one Groq model (null = the naming pool).
    renameTopicMap(id, model) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/topicmap/rename", { model: model || null }); },
    // Any user: re-name a map named under an older naming version (once); {job_id: null, fresh: true} if current.
    refreshNames(id) { if (GUEST) return Promise.resolve({ job_id: null, fresh: true }); return req("POST", "/sessions/" + encodeURIComponent(id) + "/topicmap/refresh-names"); },
    // Admins: switch this search's map between projections (pca | tsne_umap | scalemap | tsne_scalemap | tsne_densmap); all are kept.
    setProjection(id, projection, mapText) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/topicmap/projection", { projection, map_text: mapText || null }); },
    // Admins (test): score title-matched papers again on title + abstract.
    stage2(id) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/stage2"); },
    // Admins: converge search (explore sparse map regions until the density converges).
    converge(id, maxIter, tol) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/converge", { max_iter: maxIter, tol }); },

    /* Stream a job's SSE events. handlers: {onEvent(type,data), onError(err)} */
    async streamJob(jobId, handlers) {
      handlers = handlers || {};
      const h = await authHeaders();
      if (GUEST) { const g = guest.get(); if (g && g.token) h["X-Guest-Token"] = g.token; }
      const res = await fetch(BASE + (GUEST ? "/guest/jobs/" : "/jobs/") + encodeURIComponent(jobId) + "/stream", {
        method: "GET",
        headers: h,
      });
      if (!res.ok || !res.body) {
        if (handlers.onError) handlers.onError({ code: res.status });
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const frames = buf.split("\n\n");
        buf = frames.pop(); // keep partial frame
        for (const frame of frames) {
          let evt = "message", payload = "";
          for (const line of frame.split("\n")) {
            if (line.startsWith("event:")) evt = line.slice(6).trim();
            else if (line.startsWith("data:")) payload += line.slice(5).trim();
          }
          if (!payload) continue; // comments / keepalives
          let data = {};
          try { data = JSON.parse(payload); } catch (_) {}
          if (handlers.onEvent) handlers.onEvent(evt, data);
          if (evt === "done" || evt === "error") return data;
        }
      }
    },
  };
})();
