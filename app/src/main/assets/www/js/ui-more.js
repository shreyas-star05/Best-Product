/* Section D · Offers (Better Offer), plus Settings and Priorities. */
(function () {
  const J = window.J;
  const E = J.esc;
  J.views = J.views || {};
  J.sheets = J.sheets || {};

  J.views.offers = function () {
    const sent = J.store.get('offers', []);
    return `<div class="stack fade-in">
      <div style="margin:2px 4px 4px"><h2 class="h1">Offers</h2><span class="small muted">Best Product finds the right product. Better Offer finds the best price for it.</span></div>
      <div class="card glass stack">
        <div class="row"><span class="ico violet" style="width:42px;height:42px;border-radius:14px;display:flex;align-items:center;justify-content:center">${J.icon('tag', 22)}</span>
          <div class="grow stack" style="gap:2px"><span class="h2">Better Offer</span><span class="small muted">Your cards, live bank offers, price-drop checks and the big deals running now.</span></div></div>
        <button class="btn primary" data-act="openBetterOffer">${J.icon('external', 18)} Open Better Offer</button>
      </div>
      <div class="note info">On any product, tap <b>Check offers</b>: Better Offer opens with the product filled in. Tap <b>Track price</b> there to get its best price with your cards and a weekly check.</div>
      <div class="section-title"><span class="flabel">Sent from Best Product</span>${sent.length ? '<button class="link" data-act="clearOffers">Clear</button>' : ''}</div>
      ${sent.length ? `<div class="stack" style="gap:8px">${sent.slice(0, 30).map((o, i) => `<div class="lrow">
          <div class="grow stack" style="gap:2px"><span class="h3">${E(o.name)}</span><span class="small muted">${E([o.price ? J.inr(o.price) + ' seen' : '', J.ago(o.at)].filter(Boolean).join(' · '))}</span></div>
          <button class="icon-btn" data-act="offerCopy" data-i="${i}" aria-label="Copy name">${J.icon('copy', 18)}</button>
          <button class="icon-btn" data-act="offerOpen" data-i="${i}" aria-label="Open in Better Offer">${J.icon('external', 18)}</button>
        </div>`).join('')}</div>` : '<div class="empty">Nothing sent yet.</div>'}
    </div>`;
  };

  /* ---------- Settings ---------- */

  function keyBlock(kind, title, link, linkLabel, prefix) {
    const ks = J.native.keyState();
    const has = !!ks[kind];
    return `<div class="field">
      <span class="flabel">${title} ${has ? `<span class="chip good">Saved ${E(ks[kind + 'Hint'] || '')}</span>` : '<span class="chip ok">Not added</span>'}</span>
      <div class="row"><input class="input grow" id="key-${kind}" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${has ? 'Paste a new key to replace it' : 'Paste your ' + prefix + ' key'}">
      <button class="btn sm primary" data-act="saveKey" data-k="${kind}">Save</button></div>
      <div class="row wrap"><button class="link" data-act="open" data-url="${E(link)}">${E(linkLabel)} ${J.icon('external', 14)}</button>
      ${has ? `<button class="link" style="color:var(--bad-text)" data-act="removeKey" data-k="${kind}">Remove</button>` : ''}</div>
    </div>`;
  }

  J.sheets.settings = function () {
    const s = J.settings();
    const p = s.profile || {};
    const u = J.ai.usage();
    const test = J.state.keyTest;
    const chipSet = (act, list, cur, multi) => `<div class="chips">${list.map((x) => {
      const on = multi ? (cur || []).indexOf(x) >= 0 : cur === x;
      return `<button class="chip${on ? ' on' : ''}" data-act="${act}" data-v="${E(x)}">${E(x)}</button>`;
    }).join('')}</div>`;
    const input = (k, label, ph) => `<div class="field"><label for="pf-${k}">${label}</label><input class="input" id="pf-${k}" data-change="profile" data-k="${k}" placeholder="${E(ph)}" value="${E(p[k] || '')}"></div>`;
    return `<div class="sheet-head"><span class="h2">Settings</span><button class="icon-btn plain" data-act="closeSheet" aria-label="Close">${J.icon('x', 20)}</button></div>
    <div class="stack">
      <div class="card glass stack">
        <span class="h3">${J.icon('key', 16)} Your free keys</span>
        <span class="small muted">Saved encrypted on this phone, and used only to talk to Google Gemini, Tavily and Groq. The first two are needed. Groq adds a different company's AI that checks every pick.</span>
        ${keyBlock('gemini', 'Gemini key', 'https://aistudio.google.com/apikey', 'Get a free Gemini key', 'Google AI Studio')}
        ${keyBlock('tavily', 'Tavily key', 'https://app.tavily.com/home', 'Get a free Tavily key', 'Tavily (tvly-…)')}
        ${keyBlock('groq', 'Groq key, for the second AI', 'https://console.groq.com/keys', 'Get a free Groq key', 'Groq (gsk_…)')}
        <button class="btn" data-act="testKeys"${test && test.busy ? ' disabled' : ''}>${test && test.busy ? '<span class="spin"></span> Testing…' : J.icon('check', 18) + ' Test the keys'}</button>
        ${test && !test.busy ? `<div class="stack" style="gap:6px">${test.lines.map((l) => `<div class="note ${l.ok ? 'good' : 'err'}">${E(l.text)}</div>`).join('')}</div>` : ''}
        ${s.readModel && !(test && !test.busy) ? `<span class="small muted">Reading with ${E(s.readModel)} · verdicts with ${E(s.verdictModel)}</span>` : ''}
      </div>

      <div class="card glass stack">
        <span class="h3">${J.icon('user', 16)} Your profile, for Recommended</span>
        <span class="small muted">Optional. It goes to Gemini with your searches so picks fit you.</span>
        ${input('devices', 'Phone, laptop and other devices', 'e.g. Galaxy S25, MacBook Air M5')}
        <div class="field"><span class="flabel">Skin type</span>${chipSet('pfSkin', J.SKIN, p.skinType, false)}</div>
        ${input('hair', 'Hair', 'e.g. oily scalp, dandruff')}
        <div class="field"><span class="flabel">Food</span>${chipSet('pfFood', J.FOOD, p.food || 'Any', false)}</div>
        <div class="field"><span class="flabel">Food goals, for Food score</span><div class="chips">${Object.entries(J.food.GOALS).map(([k, l]) => `<button class="chip${(p.goals || []).indexOf(k) >= 0 ? ' on' : ''}" data-act="pfGoal" data-v="${k}">${E(l)}</button>`).join('')}</div></div>
        <div class="field"><span class="flabel">Warn me about</span><div class="chips">${Object.entries(J.food.ALLERGENS).map(([k, x]) => `<button class="chip${(p.allergies || []).indexOf(k) >= 0 ? ' on' : ''}" data-act="pfAllergy" data-v="${k}">${E(x.label)}</button>`).join('')}</div></div>
        ${input('avoidIngredients', 'Ingredients to avoid', 'e.g. palm oil, SLS, fragrance')}
        ${input('avoidBrands', 'Brands to avoid', 'comma separated')}
        <div class="field"><span class="flabel">Stores you buy from</span>${chipSet('pfStore', J.STORES, p.stores || [], true)}</div>
        ${input('city', 'City or pincode', 'for delivery and quick-commerce')}
        ${input('sizes', 'Clothes and shoe sizes', 'e.g. shirt L, shoe UK 9')}
        ${input('notes', 'Anything else', 'e.g. I prefer quiet appliances')}
      </div>

      <div class="card glass stack">
        <span class="h3">${J.icon('tag', 16)} Better Offer link</span>
        <input class="input" data-change="betterOffer" value="${E(s.betterOfferUrl || '')}" aria-label="Better Offer link">
      </div>

      <div class="card glass stack">
        <span class="h3">${J.icon('sun', 16)} Look</span>
        <span class="flabel">Theme</span>
        <div class="seg">${[['system', 'Phone setting'], ['light', 'Frosted'], ['dark', 'Night']].map(([k, l]) => `<button class="${s.theme === k ? 'on' : ''}" data-act="setTheme" data-v="${k}">${l}</button>`).join('')}</div>
        <span class="flabel">Glass effect</span>
        <div class="seg">${[['full', 'Full blur'], ['lite', 'Lighter (faster)']].map(([k, l]) => `<button class="${s.glass === k ? 'on' : ''}" data-act="setGlass" data-v="${k}">${l}</button>`).join('')}</div>
      </div>

      <div class="card glass stack">
        <span class="h3">${J.icon('bolt', 16)} Free limits used</span>
        <span class="small">Tavily searches this month: <b>${u.tavily || 0}</b> of 1,000</span>
        <span class="small">Gemini today: reading <b>${u.read || 0}</b> of about 500 · verdicts <b>${u.verdict || 0}</b> of about 20${u.verdictBlocked ? ' (used up, reading model is filling in)' : ''}</span>
        <span class="small">Second AI today: <b>${u.second || 0}</b> of about 100</span>
        <span class="tiny muted">One Ask uses about 8 searches, 3 Gemini requests and 1 from the second AI, so the free searches cover about 125 Asks a month.</span>
      </div>

      <div class="card glass stack">
        <span class="h3">${J.icon('trash', 16)} Saved data</span>
        <div class="row wrap"><button class="btn sm" data-act="clearDaily">Clear Daily lists</button><button class="btn sm" data-act="clearFinder">Clear Finder lists</button><button class="btn sm" data-act="clearHistory">Clear recent searches</button></div>
      </div>
      <span class="tiny muted" style="text-align:center">Best Product ${E(J.native.info.version || '')}</span>
    </div>`;
  };

  /* ---------- Priorities (re-ranks instantly, no new searches) ---------- */

  J.PRIORITY_LABELS = [['price', 'Price'], ['quality', 'Quality'], ['reviews', 'Reviews'], ['brand', 'Brand trust'], ['tech', 'Features']];
  J.sheets.priorities = function () {
    const pr = Object.assign({}, J.score.defaultPriorities, J.settings().priorities || {});
    return `<div class="sheet-head"><span class="h2">Your priorities</span><button class="icon-btn plain" data-act="closeSheet" aria-label="Close">${J.icon('x', 20)}</button></div>
      <span class="small muted">How much each one counts in Best buy and Recommended. Changes re-rank instantly, without new searches.</span>
      <div class="stack mt16">${J.PRIORITY_LABELS.map(([k, l]) => `<div class="slider-row"><label for="pr-${k}">${l}</label>
        <input id="pr-${k}" type="range" min="0" max="10" step="1" value="${pr[k]}" data-input="priority" data-k="${k}"><b id="prv-${k}">${pr[k]}</b></div>`).join('')}</div>
      <div class="row mt16"><button class="btn" data-act="resetPriorities">Reset</button><button class="btn primary grow" data-act="closeSheet">Done</button></div>`;
  };
})();
