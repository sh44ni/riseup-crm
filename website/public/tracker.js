(function () {
  try {
    // ── Exclude localhost, loopback, and internal admin pages ───────────────
    var h = (window.location && window.location.hostname) || '';
    var port = (window.location && window.location.port) || '';
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h === 'website.riseuprac.com' ||
      h.indexOf('staging') !== -1 ||
      port === '3000' ||
      port === '3002' ||
      port === '5173' ||
      window.location.pathname.startsWith('/admin') ||
      window.location.pathname.startsWith('/proposal/')
    ) {
      return;
    }

    // ── Bot / automation guard ───────────────────────────────────────────────
    if (
      navigator.webdriver === true ||
      /HeadlessChrome|PhantomJS|bot\b|crawler|spider|slurp|lighthouse|pagespeed|pingdom|uptimerobot|statuscake|ahrefs|semrush|mj12bot|dotbot|bytespider|gptbot|claudebot|bingpreview|facebookexternalhit|whatsapp|slackbot|discordbot/i.test(
        navigator.userAgent || ''
      )
    ) {
      return;
    }

    var FT_MAX_AGE_SEC = 2592000; // 30 days
    var LT_MAX_AGE_SEC = 1800; // 30 minutes
    var COOKIE_FT = 'ru_ft';
    var COOKIE_LT = 'ru_lt';
    var COOKIE_VID = 'ru_vid';
    var LS_FT = '_ru_ft';
    var LS_VID = '_ru_vid';
    var SS_LT = '_ru_lt';
    var CLICK_ID_KEYS = ['gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid'];
    var isSecure = window.location && window.location.protocol === 'https:';

    function uuid() {
      try {
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
          return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, function (c) {
            return (
              c ^
              (window.crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))
            ).toString(16);
          });
        }
      } catch {
        /* fallback */
      }
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });
    }

    function cleanStr(val, maxLen) {
      if (typeof val !== 'string') return null;
      var s = val.replace(/[\u0000-\u001F\u007F]/g, '').trim();
      return s ? s.slice(0, maxLen) : null;
    }

    function safeJsonParse(raw) {
      if (!raw) return null;
      try {
        var parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch {
        return null;
      }
    }

    function getCookie(name) {
      try {
        var parts = (document.cookie || '').split('; ');
        var prefix = name + '=';
        for (var i = 0; i < parts.length; i++) {
          if (parts[i].indexOf(prefix) === 0) {
            return decodeURIComponent(parts[i].slice(prefix.length));
          }
        }
      } catch {
        /* ignore */
      }
      return null;
    }

    function setCookie(name, value, maxAgeSec) {
      try {
        document.cookie =
          name +
          '=' +
          encodeURIComponent(value) +
          '; Path=/; SameSite=Lax; Max-Age=' +
          maxAgeSec +
          (isSecure ? '; Secure' : '');
      } catch {
        /* ignore */
      }
    }

    function getStorage(store, key) {
      try {
        return store.getItem(key);
      } catch {
        return null;
      }
    }

    function setStorage(store, key, val) {
      try {
        store.setItem(key, val);
      } catch {
        /* ignore */
      }
    }

    function isExpired(env, maxAgeSec) {
      if (!env || !env.capturedAt) return true;
      var ts = Date.parse(env.capturedAt);
      if (!isFinite(ts)) return true;
      return Date.now() - ts > maxAgeSec * 1000;
    }

    function extractHost(url) {
      if (!url) return '';
      try {
        return new URL(url, window.location.origin).hostname.toLowerCase();
      } catch {
        return '';
      }
    }

    // ── Visitor ID (30d) & Session ID ────────────────────────────────────────
    var visitorId = cleanStr(getCookie(COOKIE_VID) || getStorage(localStorage, LS_VID), 64);
    if (!visitorId) visitorId = uuid();
    setCookie(COOKIE_VID, visitorId, FT_MAX_AGE_SEC);
    setStorage(localStorage, LS_VID, visitorId);

    var SID = cleanStr(getStorage(sessionStorage, '_ruid'), 64);
    if (!SID) {
      SID = uuid();
      setStorage(sessionStorage, '_ruid', SID);
    }

    // ── Attribution Envelope Capture ─────────────────────────────────────────
    function captureCurrentTouch() {
      var sp;
      try {
        sp = new URLSearchParams(window.location.search || '');
      } catch {
        sp = new URLSearchParams('');
      }
      var clickId = null;
      var clickIdType = null;
      for (var i = 0; i < CLICK_ID_KEYS.length; i++) {
        var k = CLICK_ID_KEYS[i];
        var v = cleanStr(sp.get(k), 128);
        if (v) {
          clickId = v;
          clickIdType = k;
          break;
        }
      }
      var lpRaw = (window.location.pathname || '/') + (window.location.search || '');
      return {
        utmSource: cleanStr(sp.get('utm_source'), 128),
        utmMedium: cleanStr(sp.get('utm_medium'), 128),
        utmCampaign: cleanStr(sp.get('utm_campaign'), 128),
        utmContent: cleanStr(sp.get('utm_content'), 128),
        utmTerm: cleanStr(sp.get('utm_term'), 128),
        clickId: clickId,
        clickIdType: clickIdType,
        landingPage: cleanStr(lpRaw, 512) || '/',
        referrer: cleanStr(document.referrer || '', 512),
        capturedAt: new Date().toISOString(),
      };
    }

    var currentTouch = captureCurrentTouch();

    // First-touch (30d immutable until expired)
    var ftCookieRaw = getCookie(COOKIE_FT);
    var ftStoreRaw = getStorage(localStorage, LS_FT);
    var firstTouch = safeJsonParse(ftCookieRaw) || safeJsonParse(ftStoreRaw);
    if (isExpired(firstTouch, FT_MAX_AGE_SEC)) {
      firstTouch = currentTouch;
      var ftJsonNew = JSON.stringify(firstTouch);
      setCookie(COOKIE_FT, ftJsonNew, FT_MAX_AGE_SEC);
      setStorage(localStorage, LS_FT, ftJsonNew);
    } else {
      var ftJson = JSON.stringify(firstTouch);
      if (!ftCookieRaw) setCookie(COOKIE_FT, ftJson, FT_MAX_AGE_SEC);
      if (!ftStoreRaw) setStorage(localStorage, LS_FT, ftJson);
    }

    // Last-touch (30m rolling window)
    var existingLt = safeJsonParse(getCookie(COOKIE_LT)) || safeJsonParse(getStorage(sessionStorage, SS_LT));
    var hasCampaignTags = Boolean(
      currentTouch.utmSource ||
        currentTouch.utmMedium ||
        currentTouch.utmCampaign ||
        currentTouch.utmContent ||
        currentTouch.utmTerm ||
        currentTouch.clickId
    );
    var refHost = extractHost(currentTouch.referrer);
    var isExternalRef = Boolean(refHost && refHost !== h.toLowerCase());
    var lastTouch;
    if (
      isExpired(existingLt, LT_MAX_AGE_SEC) ||
      hasCampaignTags ||
      (isExternalRef && !existingLt.utmSource && !existingLt.clickId)
    ) {
      lastTouch = currentTouch;
    } else {
      lastTouch = existingLt;
      lastTouch.capturedAt = new Date().toISOString();
    }

    function persistLastTouch() {
      var ltJson = JSON.stringify(lastTouch);
      setCookie(COOKIE_LT, ltJson, LT_MAX_AGE_SEC);
      setStorage(sessionStorage, SS_LT, ltJson);
    }
    persistLastTouch();

    // Legacy sessionStorage UTM sync for backward compatibility
    if (lastTouch.utmSource) setStorage(sessionStorage, '_utm_source', lastTouch.utmSource);
    if (lastTouch.utmMedium) setStorage(sessionStorage, '_utm_medium', lastTouch.utmMedium);
    if (lastTouch.utmCampaign) setStorage(sessionStorage, '_utm_campaign', lastTouch.utmCampaign);
    if (lastTouch.utmTerm) setStorage(sessionStorage, '_utm_term', lastTouch.utmTerm);
    if (lastTouch.utmContent) setStorage(sessionStorage, '_utm_content', lastTouch.utmContent);

    // ── Public Attribution & Conversion Helpers ──────────────────────────────
    function getAttribution() {
      return {
        firstTouch: firstTouch,
        lastTouch: lastTouch,
        visitorId: visitorId,
        sessionId: SID,
      };
    }

    window.__ruGetAttribution = getAttribution;
    window.__ruTrackEvent = function (eventType, details) {
      try {
        if (!eventType || typeof eventType !== 'string') return;
        var extra = details && typeof details === 'object' ? details : {};
        send(Object.assign({}, extra, { eventType: eventType.slice(0, 64) }));
      } catch {
        /* ignore */
      }
    };
    window.__ruTrackConversion = function (eventName, params) {
      try {
        if (typeof window.gtag === 'function' && eventName) {
          window.gtag('event', eventName, params || {});
        }
      } catch {
        /* ignore */
      }
    };

    // ── Send helper ──────────────────────────────────────────────────────────
    function send(payload) {
      try {
        persistLastTouch();
        var lt = lastTouch || {};
        var data = Object.assign(
          {
            visitorId: visitorId,
            sessionId: SID,
            pagePath: location.pathname,
            landingPage: lt.landingPage || currentTouch.landingPage,
            referrer: lt.referrer || currentTouch.referrer || document.referrer || '',
            utmSource: lt.utmSource || null,
            utmMedium: lt.utmMedium || null,
            utmCampaign: lt.utmCampaign || null,
            utmContent: lt.utmContent || null,
            utmTerm: lt.utmTerm || null,
            clickId: lt.clickId || null,
            clickIdType: lt.clickIdType || null,
            attribution: getAttribution(),
          },
          payload
        );
        var body = JSON.stringify(data);
        var beaconBody = typeof Blob !== 'undefined' ? new Blob([body], { type: 'application/json' }) : body;
        var sent =
          typeof navigator.sendBeacon === 'function' &&
          navigator.sendBeacon('/api/track', beaconBody);
        if (!sent && typeof fetch === 'function') {
          fetch('/api/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: body,
            keepalive: true,
          }).catch(function () {});
        }
      } catch {
        /* ignore */
      }
    }

    // ── Pageview ─────────────────────────────────────────────────────────────
    send({ eventType: 'pageview' });

    // ── Session start time & scroll state ────────────────────────────────────
    var sessionStart = Date.now();
    var reported = {};

    // ── SPA route-change tracking (Next.js App Router) ───────────────────────
    var lastPath = location.pathname;
    function onRouteChange() {
      if (location.pathname !== lastPath) {
        lastPath = location.pathname;
        reported = {};
        sessionStart = Date.now();
        send({ eventType: 'pageview' });
      }
    }
    ['pushState', 'replaceState'].forEach(function (method) {
      var orig = history[method];
      if (typeof orig === 'function') {
        history[method] = function () {
          var ret = orig.apply(this, arguments);
          onRouteChange();
          return ret;
        };
      }
    });
    window.addEventListener('popstate', onRouteChange);

    // ── Click tracking ────────────────────────────────────────────────────────
    document.addEventListener(
      'click',
      function (e) {
        var el = e.target;
        // Walk up 3 levels to find meaningful element
        for (var i = 0; i < 3; i++) {
          if (!el || el === document.body) break;
          if (el.tagName === 'A' || el.tagName === 'BUTTON') break;
          el = el.parentElement;
        }
        var tag = el ? el.tagName : '';
        var label = (
          (el &&
            (el.getAttribute('aria-label') ||
              el.innerText ||
              el.getAttribute('data-label') ||
              el.className ||
              tag)) ||
          ''
        )
          .trim()
          .slice(0, 80);
        var xPct = ((e.clientX / window.innerWidth) * 100).toFixed(1);
        var yPct = (
          ((e.clientY + window.scrollY) /
            Math.max(document.body.scrollHeight, 1)) *
          100
        ).toFixed(1);

        // Call click
        var anchor = el && el.closest ? el.closest('a[href^="tel:"]') : null;
        if (!anchor && el && el.tagName === 'A' && el.href && el.href.startsWith('tel:'))
          anchor = el;
        if (anchor) {
          var callText = (
            anchor.innerText ||
            anchor.getAttribute('aria-label') ||
            anchor.getAttribute('title') ||
            'Phone Call'
          )
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 80);
          send({ eventType: 'call', label: callText || 'Phone Call', element: 'a[tel]' });
          try {
            if (typeof window.gtag === 'function') {
              var lt = lastTouch || {};
              var ft = firstTouch || {};
              window.gtag('event', 'phone_click', {
                link_url: anchor.href || '',
                channel_source:
                  lt.utmSource ||
                  ft.utmSource ||
                  lt.clickIdType ||
                  ft.clickIdType ||
                  (lt.referrer ? 'referral' : 'direct'),
                utm_campaign: lt.utmCampaign || ft.utmCampaign || undefined,
                page_path: location.pathname,
              });
            }
          } catch {
            /* ignore */
          }
          return;
        }

        // Outbound link
        if (
          tag === 'A' &&
          el.href &&
          el.hostname &&
          el.hostname !== location.hostname
        ) {
          send({
            eventType: 'outbound_link',
            label: el.href.slice(0, 120),
            element: label,
          });
          return;
        }

        // Nav click
        var isNav = el && (el.closest('nav') || el.closest('header'));
        if (isNav) {
          send({
            eventType: 'nav_click',
            label: label,
            xPct: parseFloat(xPct),
            yPct: parseFloat(yPct),
          });
          return;
        }

        // Button / CTA click
        if (tag === 'BUTTON' || tag === 'A') {
          send({
            eventType: 'button_click',
            label: label,
            element: tag,
            xPct: parseFloat(xPct),
            yPct: parseFloat(yPct),
          });
          return;
        }

        // Generic click (heatmap)
        send({
          eventType: 'click',
          element: label,
          xPct: parseFloat(xPct),
          yPct: parseFloat(yPct),
        });
      },
      { passive: true }
    );

    // ── Scroll depth — report at 25/50/75/90/100% ─────────────────────────
    var scrollTicking = false;
    window.addEventListener(
      'scroll',
      function () {
        if (!scrollTicking) {
          window.requestAnimationFrame(function () {
            var pct = Math.round(
              ((window.scrollY + window.innerHeight) /
                Math.max(document.body.scrollHeight, 1)) *
                100
            );
            [25, 50, 75, 90, 100].forEach(function (t) {
              if (pct >= t && !reported[t]) {
                reported[t] = 1;
                send({ eventType: 'scroll', scrollPct: t });
              }
            });
            scrollTicking = false;
          });
          scrollTicking = true;
        }
      },
      { passive: true }
    );

    // ── Form tracking ────────────────────────────────────────────────────────
    var formStarted = {};
    document.addEventListener(
      'focusin',
      function (e) {
        var form = e.target && e.target.closest ? e.target.closest('form') : null;
        if (!form) return;
        var fid =
          form.id ||
          form.getAttribute('name') ||
          form.className.split(' ')[0] ||
          'form';
        if (!formStarted[fid]) {
          formStarted[fid] = 1;
          send({ eventType: 'form_start', label: fid, element: fid });
        }
      },
      { passive: true }
    );

    document.addEventListener(
      'submit',
      function (e) {
        var form = e.target;
        if (!form) return;
        var fid =
          form.id ||
          form.getAttribute('name') ||
          form.className.split(' ')[0] ||
          'form';
        send({ eventType: 'form_submit', label: fid, element: fid });
      },
      { passive: true }
    );

    // ── Session end (duration) & tab switch ──────────────────────────────────
    function sendSessionEnd() {
      var dur = Math.min(Math.max(0, Date.now() - sessionStart), 1800000);
      send({
        eventType: 'session_end',
        durationMs: dur,
        label: Math.round(dur / 1000) + 's',
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        sendSessionEnd();
        send({ eventType: 'tab_switch', label: 'tab_hidden' });
      }
    });
  } catch {
    /* ignore */
  }
})();
