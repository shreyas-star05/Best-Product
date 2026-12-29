/* Gemini (reading and scoring), Tavily (web search) and Groq (a second AI to check the pick), all on your own free keys. */
(function () {
  const J = window.J;

  const ai = {};
  J.ai = ai;

  /* Free-tier counters, kept on the phone so you can see how much is left. */
  ai.usage = function () {
    const u = J.store.get('usage', {});
    if (u.month !== J.monthKey()) { u.month = J.monthKey(); u.tavily = 0; }
    if (u.day !== J.dayKey()) { u.day = J.dayKey(); u.read = 0; u.verdict = 0; u.verdictBlocked = false; u.second = 0; }
    return u;
  };
  ai.bump = function (field, n) {
    const u = ai.usage();
    u[field] = (u[field] || 0) + (n || 1);
    J.store.set('usage', u);
  };
  ai.blockVerdictToday = function () {
    const u = ai.usage();
    u.verdictBlocked = true;
    J.store.set('usage', u);
  };

  ai.hasKeys = function () {
    const k = J.native.keyState();
    return { gemini: !!k.gemini, tavily: !!k.tavily, groq: !!k.groq, both: !!(k.gemini && k.tavily) };
  };

  /* Turns a failed call into a sentence you can act on. */
  ai.err = function (r, who) {
    let msg = '';
    try {
      const d = JSON.parse(r.body || '{}');
      msg = (d.error && (d.error.message || (typeof d.error === 'string' ? d.error : ''))) || (d.detail && (d.detail.error || d.detail)) || d.message || '';
    } catch (e) {
      msg = r.body || '';
    }
    msg = String(msg || r.error || '');
    let text;
    if (r.missingKey) text = `Add your ${{ gemini: 'Gemini', tavily: 'Tavily', groq: 'Groq' }[r.missingKey] || ''} key in Settings first.`;
    else if (r.network || r.status === 0) text = r.error && !r.network ? r.error : 'No internet connection, or it took too long. Try again.';
    else if (/API key not valid|API_KEY_INVALID|invalid api key|unauthorized/i.test(msg) || r.status === 401) text = `${who} didn't accept your key. Check it in Settings.`;
    else if (r.status === 403) text = `${who} refused the request (${J.trim(msg, 120) || 'permission denied'}). Check your key in Settings.`;
    else if (r.status === 429) text = `${who}'s free limit is used up for now. Try again in a minute, or tomorrow if the daily limit is reached.`;
    else if (who === 'Tavily' && (r.status === 432 || r.status === 433)) text = "Tavily's free searches for this month are used up. They reset on the 1st.";
    else if (r.status >= 500) text = `${who} is having trouble right now (${r.status}). Try again in a minute.`;
    else text = `${who} error ${r.status}: ${J.trim(msg, 160)}`;
    const e = new Error(text);
    e.status = r.status;
    return e;
  };

  /* ---------- Gemini ---------- */

  ai.listModels = async function () {
    const r = await J.native.request('gemini.models', {}, 40000);
    if (!r.ok) throw ai.err(r, 'Gemini');
    const d = JSON.parse(r.body || '{}');
    return (d.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0)
      .map((m) => String(m.name || '').replace(/^models\//, ''));
  };

  /* Picks the newest stable Flash-Lite (reading, 500 a day free) and Flash (final verdicts, 20 a day free). */
  ai.pickModels = function (models) {
    const usable = (n) => /^gemini-\d/.test(n) && !/(image|tts|live|audio|embedding|vision|thinking|computer|robotics|native|learnlm|aqa|banana|8b)/.test(n);
    const ver = (n) => { const m = n.match(/gemini-(\d+)(?:\.(\d+))?/); return m ? Number(m[1]) * 100 + Number(m[2] || 0) : 0; };
    const stable = (n) => (/(preview|exp|experimental)/.test(n) ? 0 : 1);
    const order = (a, b) => stable(b) - stable(a) || ver(b) - ver(a) || a.length - b.length;
    const lite = models.filter((n) => usable(n) && /flash-lite/.test(n)).sort(order);
    const flash = models.filter((n) => usable(n) && /-flash(?!-lite)/.test(n)).sort(order);
    return { read: lite[0] || flash[0] || '', verdict: flash[0] || lite[0] || '', all: lite.concat(flash) };
  };

  ai.ensureModels = async function (force) {
    const s = J.settings();
    if (!force && s.readModel && s.verdictModel) return s;
    const list = await ai.listModels();
    const p = ai.pickModels(list);
    if (!p.read) throw new Error("Gemini didn't offer a Flash model for this key. Check the key in Settings.");
    J.saveSettings({ readModel: p.read, verdictModel: p.verdict, modelList: p.all.slice(0, 12) });
    return J.settings();
  };

  function cleanJson(text) {
    return String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  /* Reads Gemini's JSON answer, mending an answer that was cut off mid-list. */
  ai.parseJson = function (text, finish) {
    const t = cleanJson(text);
    try { return JSON.parse(t); } catch (e) { /* try harder below */ }
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) {
      try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { /* maybe cut off */ }
    }
    const fixed = ai.repair(t.slice(Math.max(0, a)));
    if (fixed) return fixed;
    throw new Error(finish === 'MAX_TOKENS' ? "Gemini's answer was cut off. Try again." : "Gemini's answer could not be read. Try again.");
  };
  ai.repair = function (t) {
    let tries = 0;
    for (let i = t.lastIndexOf('}'); i > 0 && tries < 60; i = t.lastIndexOf('}', i - 1), tries++) {
      const head = t.slice(0, i + 1);
      for (const tail of [']}', ']}]}', '}', ']}}', '}]}']) {
        try { return JSON.parse(head + tail); } catch (e) { /* next */ }
      }
    }
    return null;
  };

  async function callGemini(model, body) {
    return J.native.request('gemini.generate', { model, body });
  }

  /**
   * Asks Gemini for JSON. role 'read' uses Flash-Lite; 'verdict' uses Flash and falls back to
   * Flash-Lite when Flash's small daily allowance is used up.
   */
  ai.gen = async function (role, opts) {
    let s = await ai.ensureModels(false);
    const u = ai.usage();
    let model = role === 'verdict' && !u.verdictBlocked ? s.verdictModel || s.readModel : s.readModel || s.verdictModel;
    const body = {
      contents: [{ role: 'user', parts: opts.parts || [{ text: opts.prompt }] }],
      generationConfig: {
        temperature: opts.temperature == null ? 0.2 : opts.temperature,
        maxOutputTokens: opts.maxTokens || 8192,
        responseMimeType: 'application/json',
      },
    };
    if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
    if (opts.schema) body.generationConfig.responseJsonSchema = opts.schema;

    let r = await callGemini(model, body);
    if (!r.ok && r.status === 400 && opts.schema && /json_?schema|responseJsonSchema|schema/i.test(r.body || '')) {
      delete body.generationConfig.responseJsonSchema;
      r = await callGemini(model, body);
    }
    if (!r.ok && (r.status === 404 || (r.status === 400 && /not found|not supported|unknown model/i.test(r.body || '')))) {
      s = await ai.ensureModels(true);
      model = role === 'verdict' ? s.verdictModel : s.readModel;
      r = await callGemini(model, body);
    }
    if (!r.ok && r.status === 429) {
      if (role === 'verdict' && model !== s.readModel && s.readModel) {
        ai.blockVerdictToday();
        model = s.readModel;
        r = await callGemini(model, body);
      }
      if (!r.ok && r.status === 429) {
        await J.sleep(15000);
        r = await callGemini(model, body);
      }
    }
    if (!r.ok) throw ai.err(r, 'Gemini');
    ai.bump(model === s.verdictModel && model !== s.readModel ? 'verdict' : 'read');
    const d = JSON.parse(r.body || '{}');
    const cand = (d.candidates || [])[0];
    if (!cand) {
      const why = d.promptFeedback && d.promptFeedback.blockReason;
      throw new Error(why ? `Gemini declined this request (${why}).` : 'Gemini sent back an empty answer. Try again.');
    }
    const text = ((cand.content && cand.content.parts) || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
    const out = ai.parseJson(text, cand.finishReason);
    out._model = model;
    return out;
  };

  /* ---------- The second AI ---------- */

  ai.SECOND = 'openai/gpt-oss-120b';
  ai.SECOND_NAME = 'GPT-OSS 120B';
  /** OpenAI's open model, run free by Groq. Its free plan reads about 8,000 tokens a minute, so what goes in stays short. */
  ai.groq = async function (opts) {
    const body = {
      model: ai.SECOND, temperature: 0.2, max_completion_tokens: opts.maxTokens || 2200, reasoning_effort: 'medium',
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: opts.system }, { role: 'user', content: opts.prompt }],
    };
    let r = await J.native.request('groq.chat', { body }, 90000);
    if (!r.ok && r.status === 400 && /reasoning_effort|response_format|json/i.test(r.body || '')) {
      delete body.reasoning_effort; delete body.response_format;
      r = await J.native.request('groq.chat', { body }, 90000);
    }
    if (!r.ok && r.status === 429) { await J.sleep(20000); r = await J.native.request('groq.chat', { body }, 90000); }
    if (!r.ok) throw ai.err(r, 'Groq');
    ai.bump('second');
    const d = JSON.parse(r.body || '{}');
    const c = (d.choices || [])[0];
    return ai.parseJson((c && c.message && c.message.content) || '', c && c.finish_reason === 'length' ? 'MAX_TOKENS' : '');
  };

  /* ---------- Tavily ---------- */

  ai.search = async function (query, opts) {
    opts = opts || {};
    const body = {
      query: query,
      search_depth: 'basic',
      topic: 'general',
      max_results: opts.max || 6,
      include_answer: false,
      include_raw_content: opts.raw === false ? false : 'markdown',
      country: 'india',
    };
    if (opts.domains) body.include_domains = opts.domains;
    let r = await J.native.request('tavily.search', { body }, 90000);
    if (!r.ok && r.status === 400 && /country/i.test(r.body || '')) {
      delete body.country;
      r = await J.native.request('tavily.search', { body }, 90000);
    }
    if (!r.ok) throw ai.err(r, 'Tavily');
    ai.bump('tavily');
    const d = JSON.parse(r.body || '{}');
    return (d.results || []).map((x) => ({
      title: String(x.title || ''),
      url: String(x.url || ''),
      content: String(x.content || ''),
      raw: String(x.raw_content || ''),
    }));
  };

  /* Runs several searches, keeps going if one fails, and removes repeats. */
  ai.searchAll = async function (queries, opts, onEach) {
    const seen = {};
    const out = [];
    let lastErr = null;
    let done = 0;
    await Promise.all(queries.map(async (item) => {
      try {
        // a query can ask for one store only; when that store gives nothing, the whole web is searched
        const q = typeof item === 'string' ? item : item.q;
        const only = typeof item === 'string' ? null : item.domains;
        let rs = await ai.search(q, only ? Object.assign({}, opts, { domains: only }) : opts);
        if (!rs.length && only) rs = await ai.search(q + ' ' + only[0], opts);
        rs.forEach((x) => { if (x.url && !seen[x.url]) { seen[x.url] = 1; out.push(x); } });
      } catch (e) {
        lastErr = e;
      }
      done++;
      if (onEach) onEach(done, queries.length, out.length);
    }));
    if (!out.length && lastErr) throw lastErr;
    return out;
  };

  /* Packs search results into a reading list for Gemini, keeping prices, ratings and verdicts. */
  const KEY = /(₹|\brs\.?\s?\d|\binr\b|price|mrp|rating|ratings|stars?|out of 5|\/5|reviews?|warranty|pros|cons|verdict|recommend|best|avoid|issue|problem|heating|fake|bis\b|spf|ingredient|iseer|tonnage|db\b|motor|load)/i;
  ai.pack = function (results, budget) {
    budget = budget || 42000;
    const n = Math.max(1, results.length);
    const per = Math.max(1200, Math.floor(budget / n));
    const parts = [];
    results.forEach((r, i) => {
      const raw = String(r.raw || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n');
      let body = String(r.content || '');
      if (raw) {
        const lines = raw.split('\n').map((l) => l.trim()).filter((l) => l.length > 2);
        const head = lines.slice(0, 25).join('\n');
        const keyLines = lines.slice(25).filter((l) => KEY.test(l)).join('\n');
        body += '\n' + head + '\n' + keyLines;
      }
      parts.push(`[S${i + 1}] ${r.title}\nURL: ${r.url}\n${body.slice(0, per)}`);
    });
    return parts.join('\n\n---\n\n');
  };
})();
