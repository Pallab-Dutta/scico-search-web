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

  async function req(method, path, body) {
    const res = await fetch(BASE + path, {
      method,
      headers: await authHeaders(),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) throw { code: 401, message: "Please sign in." };
    let data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    if (!res.ok) {
      const detail = data && data.detail ? data.detail : { error: "request_failed" };
      throw { code: res.status, detail, message: (detail && detail.error) || res.statusText };
    }
    return data;
  }

  window.SciCoAPI = {
    async me() {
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
    getSession(id) { return req("GET", "/sessions/" + encodeURIComponent(id)); },
    mapPapers(id) { return req("GET", "/sessions/" + encodeURIComponent(id) + "/map-papers"); },   // landscape .md export
    listSessions() { return req("GET", "/sessions"); },
    deleteSession(id) { return req("DELETE", "/sessions/" + encodeURIComponent(id)); },
    profileAuthors(id) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/authors"); },
    topicMap(id) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/topicmap"); },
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
    refreshNames(id) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/topicmap/refresh-names"); },
    // Admins: switch this search's map between projections (pca | tsne_umap | scalemap | tsne_scalemap | tsne_densmap); all are kept.
    setProjection(id, projection, mapText) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/topicmap/projection", { projection, map_text: mapText || null }); },
    // Admins (test): score title-matched papers again on title + abstract.
    stage2(id) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/stage2"); },
    // Admins: converge search (explore sparse map regions until the density converges).
    converge(id, maxIter, tol) { return req("POST", "/sessions/" + encodeURIComponent(id) + "/converge", { max_iter: maxIter, tol }); },

    /* Stream a job's SSE events. handlers: {onEvent(type,data), onError(err)} */
    async streamJob(jobId, handlers) {
      handlers = handlers || {};
      const res = await fetch(BASE + "/jobs/" + encodeURIComponent(jobId) + "/stream", {
        method: "GET",
        headers: await authHeaders(),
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
