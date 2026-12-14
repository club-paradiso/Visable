// Moved verbatim from the inline <script> block of ai.html (lines 3076-3291 before the move; Phase 5 of the frontend rebuild, 2026-11-04).
// Classic script loaded at the same document position, so it still runs synchronously at parse time in the same order.
    (function () {
        'use strict';
        if (!window.WaymakerNavigator) return;

        // The unified chat workspace is the public default. The deterministic
        // navigator is an explicit guided mode opened with ?nav=1.
        var params = new URLSearchParams(location.search);
        var legacy = params.get('legacyChat') === '1';
        try { if (localStorage.getItem('paradisoDevDiagnostics') === '1' && params.get('nav') !== '1') legacy = true; } catch (e) {}
        // Nationality-platform deep links (new-home.html / nationality-interview-hub.html
        // → ai.html?domain=nationality[&mode=naturalization_interview_prep]) advertise
        // the CHAT coach surface: applyNationalityDomainHint() seeds the chat subtitle,
        // composer placeholder, and starter chips. Mounting the navigator would hide
        // that chat behind body.wm-active and strand the user on an unrelated surface,
        // so these links keep the chat visible. ?nav=1 still forces the navigator.
        if ((params.get('domain') || '').toLowerCase() === 'nationality' && params.get('nav') !== '1') legacy = true;
        var navigatorRequested = params.get('nav') === '1';
        if (legacy || !navigatorRequested) return; // keep the unified chat workspace visible

        // Optional handoff from index.html's floating Waymaker CTA
        // (buildWaymakerHandoffUrl()): visa_code + selected_procedure_key +
        // scenario_label. Unlike AI_SCENARIO above (used for the legacy chat's
        // free-text AI context), the navigator only needs a status code to be
        // useful, so this does not require selected_procedure_variant_id. When
        // absent, the navigator behaves exactly as before (starts at "intro").
        var navInitialScenario = (function () {
            var visaCode = (params.get('visa_code') || '').trim();
            if (!visaCode) return null;
            var procedureKey = (params.get('selected_procedure_key') || '').trim();
            var label = (params.get('scenario_label') || '').trim();
            return { visaCode: visaCode, procedureKey: procedureKey || null, label: label || null };
        })();

        // Mirror ai.html's API base resolution (the const is module-scoped above).
        var apiBase = (window.VisableBackend && window.VisableBackend.origin())
            || ((window.PARADISO_BACKEND_URL && window.PARADISO_BACKEND_URL.trim())
                || ((location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:')
                    ? "" : "https://web-production-14f9a.up.railway.app"));

        async function getRecords() {
            // Try the small generated selector list first. Recover on older
            // static deployments or API failures without blocking indefinitely.
            const catalog = './data/navigator-catalog.json';
            for (const url of [catalog, apiBase + '/api/visas', './visa_data.json']) {
                const request = new AbortController();
                const timeout = setTimeout(function () { request.abort(); }, 6500);
                try {
                    const response = await fetch(url, {signal:request.signal, credentials:'omit', referrerPolicy:'no-referrer'});
                    if (!response.ok) continue;
                    const data = await response.json();
                    if (url === catalog && data?.schema !== 1) continue;
                    const rows = Array.isArray(data) ? data : data.visas || data.data;
                    if (Array.isArray(rows) && rows.length && rows.every(function (record) {
                        return record && typeof record.code === 'string' && record.code && typeof record.name === 'string';
                    })) return rows;
                } catch (_) { /* The next public source can still be available. */ }
                finally { clearTimeout(timeout); }
            }
            return [];
        }

        // Consent state mirrors the legacy chat: the user must accept the
        // 개인정보·면책 modal before any free-text question is sent to /api/ask.
        function isWaymakerConsentGranted() {
            return typeof _isConsentGranted !== 'undefined' && _isConsentGranted === true;
        }

        // Follow-up request coordination (M-6). Rapid taps on the packet's "Ask"
        // button must not race each other:
        //   * abort any earlier in-flight request (re-entry guard),
        //   * a 75s timeout budget (mirrors the main sendAi path) so a hung server
        //     never leaves the "…" spinner spinning forever,
        //   * a monotonic sequence token so ONLY the latest request renders — a
        //     superseded request settles with a cancelled result.
        var _followupController = null;
        var _followupSeq = 0;
        var FOLLOWUP_TIMEOUT_MS = 75000; // same budget as sendAi's AI_REQUEST_TIMEOUT_MS

        function cancelFollowup() {
            ++_followupSeq;
            if (_followupController) _followupController.abort();
            _followupController = null;
        }
        window.addEventListener('pagehide', cancelFollowup);

        // AI follow-up — SECONDARY support. Sends ONLY safe categorical identifiers
        // + the user's typed question. No checklist, no personal identifiers, and
        // ALWAYS stream:false so the buffered, fully-gated path runs (Phase 10).
        function onAskFollowup(context, question) {
            var locale = supportedLanguage(context && context.locale) || getChosenLang() || 'ko';
            // Gate on the existing consent modal — never post the user's question
            // to /api/ask before they have accepted the privacy/disclaimer notice.
            if (!window.VisableHasIdentifier || window.VisableHasIdentifier(question)) {
                return Promise.resolve({ ok: false, message: window.WaymakerWorkspace?.privacyNotice(locale) });
            }
            if (!isWaymakerConsentGranted()) {
                try { if (typeof showConsent === 'function') showConsent(); } catch (e) {}
                return Promise.resolve({
                    ok: false,
                    message: tt(locale, {
                        ko:'개인정보·면책 동의 후 ‘질문하기’를 다시 눌러 주세요.',
                        en:'Please accept the privacy & disclaimer notice, then tap “Ask” again.',
                        zh:'请先同意隐私和免责声明，然后再次点击提问。',
                        vi:'Vui lòng đồng ý với thông báo bảo mật và miễn trừ trách nhiệm, sau đó nhấn Hỏi lần nữa.',
                        ar:'يُرجى الموافقة على إشعار الخصوصية وإخلاء المسؤولية ثم الضغط على اسأل مجددًا.'
                    })
                });
            }
            var body = {
                question: question,
                consent: true,
                stream: false,                              // force buffered/gated path
                answer_mode: 'basic',
                lang: locale,
                visa_code: context.exactStatusCode || context.statusCode || undefined,
                selected_procedure_key: context.procedureKey || undefined,
                context: languageRequest(locale) + ' Waymaker procedure-packet follow-up (' + (window.WaymakerNavigator.packetTypeForProcedureKey(context.procedureKey) || '') +
                         '). Explain the already-generated deterministic packet only; do not invent ' +
                         'documents, fees, deadlines, citations, or HiKorea tasks; recommend official confirmation.'
            };
            // Abort any earlier in-flight follow-up so a slow earlier response can
            // never overwrite a newer one, then claim the next sequence token.
            if (_followupController) { try { _followupController.abort(); } catch (e) {} }
            var controller = new AbortController();
            _followupController = controller;
            var mySeq = ++_followupSeq;
            var didTimeout = false;
            var timeoutId = setTimeout(function () {
                didTimeout = true;
                try { controller.abort(); } catch (e) {}
            }, FOLLOWUP_TIMEOUT_MS);
            var localeEn = locale !== 'ko';
            // A superseded request must not render at all: its late resolution would
            // clear the newer answer (the navigator clears `out` before rendering).
            var stale = function () { return {cancelled:true}; };
            var isStale = function () { return mySeq !== _followupSeq; };
            // Returns a structured result so the navigator can render the same
            // trust/safety card the legacy chat shows (renderSafetyResponse) and
            // a visible failure notice instead of silently swallowing errors —
            // a plain string collapses safety_blocked/safety_alternatives and
            // a nested {detail:{...}} error body (e.g. 503 no-provider-configured)
            // into an empty string with no user-visible feedback.
            return fetch(apiBase + '/api/ask', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
                signal: controller.signal
            }).then(function (r) {
                var status = r.status;
                return r.json().catch(function () { return {}; }).then(function (b) { return { status: status, body: b }; });
            }).then(function (payload) {
                  clearTimeout(timeoutId);
                  if (isStale()) return stale();
                  var status = payload.status;
                  var res = payload.body || {};
                  // Rate limited (backend rate_limited envelope, HTTP 429): a calm,
                  // localized notice — never a hard failure.
                  if (status === 429) {
                      return { ok: false, message: localeEn
                          ? 'Too many requests right now. Please wait a moment and try again.'
                          : '요청이 많아 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요.' };
                  }
                  if (didTimeout || status < 200 || status >= 300 || !res || (res.detail && typeof res.detail === 'object')) return { ok: false };
                  var answer = res.copy_safe_answer || res.answer || (res.safety_notice || '');
                  if (typeof answer !== 'string') return {ok:false};
                  var safetyBlocked = !!res.safety_blocked;
                  var safetyAlternatives = Array.isArray(res.safety_alternatives) ? res.safety_alternatives : [];
                  // The backend's blocked answer is "<refusal paragraph>\n\n<alt heading>\n- ...".
                  // Keep only the refusal paragraph here — safetyAlternatives is rendered as its
                  // own structured list, mirroring renderSafetyResponse()'s split above so the
                  // two never duplicate the same content.
                  if (safetyBlocked && answer) answer = answer.split('\n\n')[0] || answer;
                  return {
                      ok: !!answer,
                      answer: answer,
                      safetyBlocked: safetyBlocked,
                      safetyAlternatives: safetyAlternatives
                  };
              }).catch(function () {
                  clearTimeout(timeoutId);
                  if (isStale()) return stale();
                  // Hard timeout: surface a localized "took too long" note (matching
                  // the main path's timeout card intent) instead of a silent blank.
                  if (didTimeout) {
                      return { ok: false, message: localeEn
                          ? 'The response is taking too long, so the request was stopped. Please try again shortly; for urgent matters, confirm via HiKorea (hikorea.go.kr) or 1345.'
                          : 'AI 응답이 지연되어 요청을 중단했습니다. 잠시 후 다시 시도해 주세요. 급한 경우 HiKorea(hikorea.go.kr) 또는 1345로 확인하세요.' };
                  }
                  return { ok: false };
              }).finally(function () {
                  clearTimeout(timeoutId);
                  if (!isStale()) _followupController = null;
              });
        }

        // HiKorea handoff — reuse the deterministic helper's pure logic if present;
        // always preserve the official HiKorea link + 1345 fallback. Never automate
        // login/booking/payment, never fabricate a reservation category.
        function openHiKorea(statusCode, procedureKey, packetType, isLimited) {
            try {
                if (window.ParadisoReservationHelper && typeof window.ParadisoReservationHelper.open === 'function'
                    && document.getElementById('hikoreaGuideOverlay')) {
                    window.ParadisoReservationHelper.open({ visaCode: statusCode });
                    return;
                }
            } catch (e) {}
            // The normal AI page has no embedded reservation overlay. Open the
            // guided route, which includes the official site and 1345.
            var lang = document.documentElement.lang || 'ko';
            location.assign('index.html?lang='+encodeURIComponent(lang)+'#prepare-visit');
        }

        function onLocaleChange(lang) {
            document.documentElement.lang = lang;
            document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
            var url = new URL(location.href);
            url.searchParams.set('lang',lang);
            try { history.replaceState(history.state,'',url.href); } catch (_) {}
            var choice = document.getElementById('wmAnswerLanguage');
            if (choice) choice.value = lang;
            if (typeof applyShellLanguage === 'function') applyShellLanguage(lang);
            for (var a of document.querySelectorAll('a[data-workspace-route]')) {
                var next = new URL(a.href,location.href);
                if (next.origin !== location.origin) continue;
                next.searchParams.set('lang',lang);
                a.href = next.pathname + next.search + next.hash;
            }
        }

        // No location, status, procedure or interaction detail goes to a
        // global analytics hook. These are private choices even without a name.
        function analytics() {}

        // The optional checklist bridge is only needed on this explicit route.
        // Preserve script order and keep the intake usable if a file fails.
        var progressReady = Promise.all(['checklist-copy', 'checklist-progress', 'preparation-evidence', 'waymaker-progress'].map(function (name) {
            return new Promise(function (done) {
                var script = document.createElement('script');
                script.async = false;
                script.src = 'assets/js/' + name + '.js';
                script.onload = script.onerror = function () { done(); };
                document.head.appendChild(script);
            });
        }));

        var root = document.getElementById('waymakerNavigatorRoot');
        if (!root) return;
        document.body.classList.add('wm-active');
        var skip = document.querySelector('.skip-link');
        if (skip) {
            skip.href = '#waymakerNavigatorRoot';
            root.tabIndex = -1;
        }
        try {
            window.__waymakerNav = window.WaymakerNavigator.createNavigator({
                root: root, apiBase: apiBase, getRecords: getRecords,
                onAskFollowup: onAskFollowup, cancelFollowup: cancelFollowup, openHiKorea: openHiKorea, analytics: analytics,
                initialScenario: navInitialScenario, progressReady: progressReady, onLocaleChange:onLocaleChange
            }).mount();
        } catch (e) {
            // If the navigator fails to mount, fall back to the legacy chat surface
            // rather than showing a blank page.
            document.body.classList.remove('wm-active');
            if (window.console && console.error) console.error('Waymaker navigator unavailable');
        }
        // Deep link ai.html#legalSourceSearchRoot → scroll to the research panel
        // once the navigator surface (which makes it visible) has mounted.
        try {
            if (location.hash === '#legalSourceSearchRoot') {
                var lr = document.getElementById('legalSourceSearchRoot');
                if (lr) setTimeout(function () { lr.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 250);
            }
        } catch (e) {}
    })();
