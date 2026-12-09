/* The bridge to the Android side (window.BestNative). In a plain browser (tests) a mock can stand in. */
(function () {
  const J = window.J;
  const N = window.BestNative;
  const pending = {};

  J.native = {
    inApp: !!N,
    info: {},
    ready() {
      try {
        if (N) this.info = JSON.parse(N.ready());
        else this.info = J.mock ? J.mock.ready() : { inApp: false };
      } catch (e) {
        this.info = {};
      }
      return this.info;
    },
    request(kind, payload, timeoutMs) {
      return new Promise((resolve) => {
        const id = J.uid();
        const timer = setTimeout(() => {
          delete pending[id];
          resolve({ ok: false, status: 0, network: true, error: 'Timed out. Check your internet and try again.' });
        }, timeoutMs || 175000);
        pending[id] = (r) => { clearTimeout(timer); resolve(r); };
        if (N) {
          N.request(id, kind, JSON.stringify(payload || {}));
        } else if (J.mock) {
          J.mock.request(kind, payload || {}).then((r) => J.native.onNet(Object.assign({ id }, r)));
        } else {
          clearTimeout(timer);
          delete pending[id];
          resolve({ ok: false, status: 0, error: 'Open Best Product on your phone to research.' });
        }
      });
    },
    onNet(r) {
      const f = pending[r.id];
      if (f) { delete pending[r.id]; f(r); }
    },
    keyState() {
      try {
        if (N) return JSON.parse(N.keyState());
        return J.mock ? J.mock.keyState() : {};
      } catch (e) {
        return {};
      }
    },
    setKey(kind, value) {
      if (N) return N.setKey(kind, value);
      return J.mock ? J.mock.setKey(kind, value) : false;
    },
    clearKey(kind) {
      if (N) N.clearKey(kind);
      else if (J.mock) J.mock.clearKey(kind);
    },
    openUrl(url) {
      const u = J.safeUrl(url);
      if (!u) return false;
      if (N) return N.openUrl(u);
      J.native.lastOpened = u;
      return true;
    },
    share(text, target) {
      if (N) return N.shareText(text, target || '');
      J.native.lastShared = { text, target };
      return 'chooser';
    },
    copy(text) {
      if (N) return N.copy(text);
      J.native.lastCopied = text;
      return true;
    },
    setBars(lightTheme) { if (N) N.setBars(!!lightTheme); },
    haptic(kind) { if (N) N.haptic(kind || 'tick'); },
    log(msg) {
      if (N) N.log(String(msg));
      else (J.testLog = J.testLog || []).push(String(msg));
    },
    exit() { if (N) N.exitApp(); },
  };
})();
