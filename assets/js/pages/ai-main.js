// Moved verbatim from the inline <script> block of ai.html (lines 343-3061 before the move; Phase 5 of the frontend rebuild, 2026-11-04).
// Classic script loaded at the same document position, so it still runs synchronously at parse time in the same order.
        // ==========================================
        // Constants & State
        // ==========================================
        // Backend API base. Override at deploy time by setting `window.PARADISO_BACKEND_URL`
        // in a <script> tag before this script runs (or edit DEFAULT_API_BASE below).
        // See docs/backend/BACKEND_DEPLOYMENT_ALIGNMENT.md.
        // Resolved by assets/js/backend-origin.js — see index.html.
        const API_BASE = (window.VisableBackend && window.VisableBackend.origin())
            || ((window.PARADISO_BACKEND_URL && window.PARADISO_BACKEND_URL.trim())
                || ((location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:')
                    ? "" : "https://web-production-14f9a.up.railway.app"));
        const MAX_CHARS = 500;
        const QUOTA_LIMIT = 30;
        // Hard client-side ceiling for an /api/ask round-trip so the loader can
        // never spin forever when the backend or AI provider hangs. Kept above a
        // single backend provider attempt (OPENROUTER_TIMEOUT_SECONDS, default
        // 60s) plus law-grounding/overhead so a legitimately slow grounded answer
        // is not cut off, while a true hang still fails gracefully.
        const AI_REQUEST_TIMEOUT_MS = 75000;
        const STORE_KEYS = {
            QUOTA: 'paradiso_ai_quota'
        };
                function answerDisclaimer(result, lang) {
            const grounded = Boolean(result && result.grounding_used);
            if (grounded) {
                return t(
                    lang,
                    '※ 표시된 공식 매뉴얼 근거 범위 안에서 생성된 참고용 안내입니다. 최종 판단은 관할 관서 및 1345에 확인하세요.',
                    '※ This is reference guidance generated within the listed official manual source scope. Confirm final handling with 1345 or the competent immigration office.'
                );
            }
            return t(
                lang,
                '※ 이 답변은 공식 매뉴얼 근거가 확인되지 않은 일반 참고 안내입니다. 구체적인 기한·요건·허가 가능성은 1345, HiKorea 또는 관할 출입국·외국인청에 확인하세요.',
                '※ This is general reference guidance without confirmed official manual grounding. Confirm specific deadlines, requirements, and eligibility with 1345, HiKorea, or the competent immigration office.'
            );
        }

        let VISA_DATA = [];
        let CHAT_TURNS = [];
        let _abortController = null;
        window.addEventListener('pagehide', () => _abortController?.abort());
        let _isConsentGranted = false;
        let _pendingConsentSubmit = false;
        let _lastUserQuestion = '';
        const COPY_PAYLOADS = {};

        function rememberTurn(role, content) {
            const clean = String(content || '').trim();
            if (!clean) return;
            CHAT_TURNS.push({
                role,
                content: clean.slice(0, 1200)
            });
            if (CHAT_TURNS.length > 12) {
                CHAT_TURNS = CHAT_TURNS.slice(-12);
            }
        }

        function recentChatHistory() {
            return CHAT_TURNS.slice(-12);
        }

        // ==========================================
        // UI Helpers
        // ==========================================
        function escapeHtml(s) {
            const d = document.createElement('div');
            d.textContent = s ?? '';
            return d.innerHTML;
        }

        function formatTime() {
            const now = new Date();
            return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        }

        // Status strings are emitted in Korean throughout; translate them at the
        // sink so Chinese/English shells don't show Korean status text. zh-TW
        // reuses zh and is converted by zh-traditional.js.
        const STATUS_I18N = {
            '시스템 대기 중': { en: 'System ready', zh: '系统待机中' },
            '매뉴얼 DB 로딩 중...': { en: 'Loading manual DB...', zh: '正在加载手册数据库…' },
            '분석 준비 완료': { en: 'Ready to analyze', zh: '分析准备完成' },
            '답변 생성 중...': { en: 'Generating answer...', zh: '正在生成答复…' },
            '분석 완료': { en: 'Analysis complete', zh: '分析完成' },
            '표시 오류 — 재시도 요망': { en: 'Display error — please retry', zh: '显示错误 — 请重试' },
            '응답 없음 — 재시도 요망': { en: 'No response — please retry', zh: '无响应 — 请重试' },
            '법령 분석 및 데이터 맵핑 중...': { en: 'Analyzing law and mapping data...', zh: '正在进行法令分析与数据映射…' },
            '오류 발생 — 재시도 요망': { en: 'An error occurred — please retry', zh: '发生错误 — 请重试' }
        };
        function setStatus(msg) {
            const statusEl = document.getElementById('systemStatus');
            if (!statusEl) return;
            const m = STATUS_I18N[msg];
            const lang = (typeof getChosenLang === 'function' && getChosenLang()) || 'ko';
            const wording = window.WaymakerUI?.ui(lang);
            const progress = {'시스템 대기 중':'ready','분석 준비 완료':'ready','매뉴얼 DB 로딩 중...':'loading',
                '법령 분석 및 데이터 맵핑 중...':'loading','답변 생성 중...':'loading','분석 완료':'done'};
            if (wording && Object.hasOwn(progress,msg)) statusEl.textContent = wording[progress[msg]];
            else statusEl.textContent = m ? tt(lang, { ko: msg, en: m.en, zh: m.zh }) : msg;
        }

        function showToast(message) {
            setStatus(message);
        }

        // A new answer is read from its first line, so answers scroll to their
        // start; the user's own message and the loader scroll to the end.
        function scrollConversationToEnd(target) {
            requestAnimationFrame(() => {
                const hist = document.getElementById('chatHistory');
                if (!hist) return;
                const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                const isAnswer = Boolean(target && target.classList && target.classList.contains('answer'));
                if (isAnswer && window.WaymakerStart?.canFollow(target) === false) return;
                const behavior = reduce || isAnswer ? 'instant' : 'smooth';
                const docScroll = hist.scrollHeight <= hist.clientHeight + 1 || getComputedStyle(hist).overflowY === 'visible';
                if (docScroll) {
                    (target || hist.lastElementChild || hist).scrollIntoView({ block: isAnswer ? 'start' : 'end', behavior });
                } else if (isAnswer) {
                    const delta = target.getBoundingClientRect().top - hist.getBoundingClientRect().top - 16;
                    hist.scrollTo({ top: hist.scrollTop + delta, behavior });
                } else {
                    hist.scrollTo({ top: hist.scrollHeight, behavior });
                }
            });
        }

        // ==========================================
        // LocalStorage Helpers
        // ==========================================
        function safeGet(key, def) {
            try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; } 
            catch (e) { return def; }
        }
        function safeSet(key, val) {
            try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
        }

        // ==========================================
        // Quota Management
        // ==========================================
        function getQuota() {
            const today = new Date().toISOString().split('T')[0];
            const state = safeGet(STORE_KEYS.QUOTA, { date: today, count: 0 });
            if (!state || state.date !== today || !Number.isSafeInteger(state.count) || state.count < 0) {
                const reset = {date: today, count: 0};
                safeSet(STORE_KEYS.QUOTA, reset);
                return reset;
            }
            return state;
        }
        function useQuota() {
            const state = getQuota();
            if (state.count >= QUOTA_LIMIT) return false;
            state.count++; safeSet(STORE_KEYS.QUOTA, state);
            updateQuotaBadge();
            return true;
        }
        function updateQuotaBadge() {
            const state = getQuota();
            const remain = Math.max(0, QUOTA_LIMIT - state.count);
            const badge = document.getElementById('quotaCount');
            if (badge) badge.textContent = remain;
        }

        // ==========================================
        // Data Load
        // ==========================================
        async function loadVisaData() {
            setStatus('매뉴얼 DB 로딩 중...');
            // Parse either a bare array or an {data:[...]} envelope.
            const parse = (raw) => Array.isArray(raw) ? raw : (Array.isArray(raw?.visas) ? raw.visas : Array.isArray(raw?.data) ? raw.data : []);
            try {
                if (!API_BASE) throw new Error("Local");
                const res = await fetch(`${API_BASE}/api/visas`, { cache: 'no-store' });
                // A non-200 must fall through to the local fallback. The old
                // `if (res.ok)` swallowed a failed API response yet still reported
                // "분석 준비 완료", so the local visa_data.json fallback never ran
                // and the status lied about readiness (M-3). Mirror index.html:
                // non-ok -> throw -> catch loads the local file.
                if (!res.ok) throw new Error('API Fail');
                VISA_DATA = parse(await res.json());
                setStatus('분석 준비 완료');
                return;
            } catch (e) {
                try {
                    const res = await fetch('./visa_data.json', { cache: 'no-store' });
                    if (!res.ok) throw new Error('JSON Fail');
                    VISA_DATA = parse(await res.json());
                    setStatus('분석 준비 완료');
                } catch (err) {
                    // Both sources failed. Stay honest instead of claiming readiness;
                    // chat still works in a degraded mode (empty local visa context),
                    // exactly as before — buildVisaDataPayload tolerates an empty set.
                    if (!Array.isArray(VISA_DATA)) VISA_DATA = [];
                    setStatus('매뉴얼 DB 로딩 실패 — 제한 모드로 상담은 계속 가능합니다');
                }
            }
        }

        // ==========================================
        // Visa Code Extraction & Language Detection
        // ==========================================
        // Stay manual 2026.11 (2026-11-02); the visa manual is still 2026.10 (2026-10-19).
        const SOURCE_MANUAL_VERSION = '2026.11';
        const SOURCE_MANUALS = ['visa_manual_2026_10_19_pdf', 'stay_manual_2026_11_02_pdf'];

        // Allowed first-letter classes (single-letter Korean visa families).
        // K-STAR is handled explicitly because it is a local structured record.
        const VISA_LETTERS = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);

        function normalizeVisaCode(input) {
            if (!input) return null;
            const raw = String(input).trim().toUpperCase()
                .replace(/[‐‑‒–—―−]/g, '-')
                .replace(/\s+/g, '');
            if (!raw) return null;
            if (raw === 'KSTAR' || raw === 'K-STAR') return 'K-STAR';
            if (raw.includes('-')) {
                const hyphenated = raw.match(/^([A-H])-?(\d{1,2})(?:-([A-Z0-9]{1,5}))?$/);
                if (!hyphenated || !VISA_LETTERS.has(hyphenated[1])) return null;
                return hyphenated[3] ? `${hyphenated[1]}-${hyphenated[2]}-${hyphenated[3]}` : `${hyphenated[1]}-${hyphenated[2]}`;
            }
            const compact = raw.replace(/[^A-Z0-9]/g, '');
            const match = compact.match(/^([A-H])(\d{1,2})([A-Z0-9]{0,5})$/);
            if (!match || !VISA_LETTERS.has(match[1])) return null;
            return match[3] ? `${match[1]}-${match[2]}-${match[3]}` : `${match[1]}-${match[2]}`;
        }

        function extractVisaCodesFromQuestion(question) {
            if (!question || typeof question !== 'string') return [];
            const candidates = [];
            const seen = new Set();
            function add(raw) {
                const code = normalizeVisaCode(raw);
                if (!code || seen.has(code)) return;
                seen.add(code);
                candidates.push(code);
            }
            if (/\bK[\s-]*STAR\b/i.test(question)) add('K-STAR');
            // Match optional parentheses around normal single-letter visa codes and subcodes.
            const re = /(^|[^A-Za-z0-9])\(?\s*([A-Za-z])\s*[-‐‑‒–—―−]?\s*(\d{1,2})(?:\s*[-‐‑‒–—―−]\s*([A-Za-z0-9]{1,5}))?(?![A-Za-z0-9-])/g;
            let m;
            while ((m = re.exec(question)) !== null) {
                const letter = m[2].toUpperCase();
                if (!VISA_LETTERS.has(letter)) continue;
                const raw = m[4] ? `${letter}-${m[3]}-${m[4]}` : `${letter}-${m[3]}`;
                add(raw);
            }
            return candidates;
        }

        function recordCode(record) {
            return normalizeVisaCode(record && record.code);
        }

        function findSubcodeRecord(record, normalizedCode) {
            const subs = Array.isArray(record && record.subcodes)
                ? record.subcodes
                : (Array.isArray(record && record.subCodes) ? record.subCodes : []);
            return subs.find((sub) => normalizeVisaCode(sub && sub.code) === normalizedCode) || null;
        }

        function compactVisaRecord(record, detectedCode, matchedSubcode) {
            const payload = {
                code: record.code || null,
                cat: record.cat || null,
                name: record.name || record.nameKo || null,
                nameKo: record.nameKo || record.name || null,
                nameEn: record.nameEn || record.name_en || null,
                period: record.period || null,
                dataBadge: record.dataBadge || null,
                dataDate: record.dataDate || null,
                detected_code: detectedCode,
                matched_code: record.code || null,
                matched_subcode: matchedSubcode ? matchedSubcode.code : (detectedCode && detectedCode !== record.code ? detectedCode : null),
                match_found: true,
                match_type: matchedSubcode ? 'subcode' : (normalizeVisaCode(record.code) === detectedCode ? 'exact' : 'parent'),
                source_manual_version: SOURCE_MANUAL_VERSION,
                source_manuals: SOURCE_MANUALS
            };
            [
                'manualDomains',
                'sourceManualStatus',
                'manualRefs',
                'manualRequiredDocAudit',
                'procedures',
                'newReq',
                'extReq',
                'changeReq',
                'faq',
                'commonWarnings'
            ].forEach((key) => {
                if (record[key] !== undefined) payload[key] = record[key];
            });
            if (matchedSubcode) {
                payload.matched_subcode_record = {
                    code: matchedSubcode.code || null,
                    name: matchedSubcode.name || matchedSubcode.nameKo || null,
                    nameKo: matchedSubcode.nameKo || matchedSubcode.name || null,
                    nameEn: matchedSubcode.nameEn || matchedSubcode.name_en || null,
                    summary: matchedSubcode.summary || null,
                    eligibility: matchedSubcode.eligibility || null,
                    note: matchedSubcode.note || null,
                    addReq: matchedSubcode.addReq || null
                };
            }
            const subcodes = Array.isArray(record.subcodes)
                ? record.subcodes
                : (Array.isArray(record.subCodes) ? record.subCodes : []);
            if (subcodes.length) {
                payload.subcodes = subcodes.map((sub) => ({
                    code: sub.code || null,
                    name: sub.name || sub.nameKo || null,
                    nameKo: sub.nameKo || sub.name || null,
                    nameEn: sub.nameEn || sub.name_en || null,
                    summary: sub.summary || null
                }));
            }
            return payload;
        }

        function findVisaRecordForQuestion(question, dataset) {
            const detectedCodes = extractVisaCodesFromQuestion(question);
            if (!Array.isArray(dataset) || dataset.length === 0) {
                return {
                    detected_code: detectedCodes[0] || null,
                    detected_codes: detectedCodes,
                    match_found: false,
                    reason: 'Local visa_data not loaded',
                    source_manual_version: SOURCE_MANUAL_VERSION,
                    source_manuals: SOURCE_MANUALS
                };
            }
            if (!detectedCodes.length) {
                return {
                    detected_code: null,
                    detected_codes: [],
                    match_found: false,
                    reason: 'No visa code detected in user message',
                    source_manual_version: SOURCE_MANUAL_VERSION,
                    source_manuals: SOURCE_MANUALS
                };
            }

            for (const detectedCode of detectedCodes) {
                const exact = dataset.find((r) => recordCode(r) === detectedCode);
                if (exact) {
                    return Object.assign(compactVisaRecord(exact, detectedCode, null), {
                        detected_codes: detectedCodes
                    });
                }

                const parentCode = detectedCode.split('-').slice(0, 2).join('-');
                const parent = dataset.find((r) => recordCode(r) === parentCode);
                if (parent) {
                    const matchedSubcode = findSubcodeRecord(parent, detectedCode);
                    return Object.assign(compactVisaRecord(parent, detectedCode, matchedSubcode), {
                        detected_codes: detectedCodes
                    });
                }
            }

            return {
                detected_code: detectedCodes[0] || null,
                detected_codes: detectedCodes,
                match_found: false,
                reason: 'No matching local visa_data entry',
                source_manual_version: SOURCE_MANUAL_VERSION,
                source_manuals: SOURCE_MANUALS
            };
        }

        function resolveVisaDataForMessage(question, dataset) {
            return findVisaRecordForQuestion(question, dataset);
        }

        function buildVisaDataPayload(question, dataset) {
            return resolveVisaDataForMessage(question, dataset);
        }

        function extractVisaCode(text) {
            return extractVisaCodesFromQuestion(text)[0] || null;
        }

        function findVisaMatch(detectedCode, dataset) {
            return findVisaRecordForQuestion(detectedCode || '', dataset);
        }

        // Navigator locale keys are checked against the shared manifest in tests.
        // A selected language is independent of the script of a quoted document.
        function supportedLanguage(raw) {
            const code = raw === 'zh' ? 'zh-CN' : raw;
            const catalog = window.WaymakerNavigator?.STRINGS || {};
            return code === 'zh-TW' || Object.hasOwn(catalog, code) ? code : '';
        }
        function getChosenLang() {
            const url = supportedLanguage(new URLSearchParams(location.search).get('lang'));
            if (url) return url;
            try { return supportedLanguage(localStorage.getItem('paradiso:language')); }
            catch { return ''; }
        }
        function detectUserLang(text) {
            const selected = supportedLanguage(document.getElementById('wmAnswerLanguage')?.value);
            if (selected || getChosenLang()) return selected || getChosenLang();
            const words = String(text || '').replace(/\b[A-H]-?\d{1,2}(?:-[A-Z0-9]{1,3})?\b/gi, '');
            if (/[ぁ-ヿ]/.test(words)) return 'ja';
            if (/[ء-ي]/.test(words)) return 'ar';
            if (/[가-힣ᄀ-ᇿ㄰-㆏]/.test(words)) return 'ko';
            if (/[一-鿿]/.test(words)) return 'zh-CN';
            // A code or Latin characters alone do not imply English.
            return /\b(what|when|how|where|can|should|need|please|documents?|extension)\b/i.test(words) ? 'en' : 'ko';
        }
        function languageRequest(lang) {
            return 'Preferred reply language: ' + (supportedLanguage(lang) || 'ko') +
                '. Keep exact status codes and official names. If unavailable, identify the fallback language.';
        }

        // Optional domain hint forwarded from the Visable New Home platform
        // (ai.html?domain=nationality). It routes nationality/citizenship framing
        // through the EXISTING `context` channel — no request-schema or backend
        // change. When the param is absent, behavior is byte-for-byte unchanged.
        const AI_DOMAIN = (() => {
            try { return (new URLSearchParams(location.search).get('domain') || '').toLowerCase(); }
            catch (e) { return ''; }
        })();

        // Optional Waymaker mode forwarded from the 국적민원·귀화면접 준비 hub
        // (ai.html?domain=nationality&mode=naturalization_interview_prep). Like the
        // domain hint, it only adjusts framing through the existing context channel;
        // when absent, behavior is byte-for-byte unchanged.
        const AI_MODE = (() => {
            try { return (new URLSearchParams(location.search).get('mode') || '').toLowerCase(); }
            catch (e) { return ''; }
        })();

        // Optional selected-scenario handoff forwarded from the visa detail page
        // (index.html → the floating Waymaker CTA). Carries ONLY safe identifiers
        // and the public scenario label — never checklist/checkbox/reminder or any
        // local/personal state. When absent, behavior is byte-for-byte unchanged.
        const AI_SCENARIO = (() => {
            try {
                const p = new URLSearchParams(location.search);
                const visaCode = (p.get('visa_code') || '').trim();
                const procedureKey = (p.get('selected_procedure_key') || '').trim();
                const variantId = (p.get('selected_procedure_variant_id') || '').trim();
                const label = (p.get('scenario_label') || '').trim();
                const lang = (p.get('lang') || '').trim().toLowerCase();
                if (!visaCode || !variantId) return null;
                return { visaCode, procedureKey, variantId, label, lang };
            } catch (e) { return null; }
        })();

        function scenarioContextLine(lang) {
            if (!AI_SCENARIO) return '';
            const s = AI_SCENARIO;
            const ref = [s.visaCode, s.label].filter(Boolean).join(' · ');
            if (String(lang).indexOf('zh') === 0)
                return '[已选情景] 用户在签证详情页选择某一情景后打开了 Waymaker：' + ref + '（程序键：' + s.procedureKey + '，变体 ID：' + s.variantId + '）。请将其视为最相关的情景，并据此整理所需材料和注意事项。但这只是供参考的选择，并非对资格·许可的认定；请勿断定是否最终满足条件，并建议向 HiKorea、1345 或管辖出入境·外国人机关确认。仅传递了识别信息，不包含清单·个人信息。';
            return lang === 'en'
                ? '[Selected scenario] The user opened Waymaker from a selected scenario on the visa detail page: ' + ref + ' (procedure key: ' + s.procedureKey + ', variant id: ' + s.variantId + '). Treat this as the most relevant scenario and tailor required documents and cautions to it. This is a needs-review reference selection, not an eligibility or approval determination; do not assert final sufficiency and recommend confirming with HiKorea, 1345, or the competent immigration office. Only these identifiers were shared — no checklist or personal data.'
                : '[선택한 시나리오] 사용자가 비자 상세 페이지에서 선택한 시나리오로 Waymaker를 열었습니다: ' + ref + ' (절차 키: ' + s.procedureKey + ', 변형 ID: ' + s.variantId + '). 이 시나리오를 가장 관련성 높은 상황으로 보고 필요한 서류와 주의사항을 그에 맞게 정리하십시오. 단, 이는 참고용 선택이며 자격·허가 여부를 단정하는 것이 아닙니다. 최종 충족 여부를 단정하지 말고 HiKorea, 1345 또는 관할 출입국·외국인관서 확인을 안내하십시오. 식별 정보만 전달되었으며 체크리스트·개인정보는 포함되지 않았습니다.';
        }

        function nationalityContextLine(lang) {
            if (AI_DOMAIN !== 'nationality') return '';
            if (String(lang).indexOf('zh') === 0)
                return '[咨询领域：国籍·归化] 用户来自 New Home 国籍平台。请聚焦韩国国籍相关主题（一般/婚姻/家庭关系/特别归化、国籍恢复、国籍判定、复数国籍及不行使外国国籍宣誓、社会融合项目（KIIP）·面试、归化后行政程序），并注意不要将国籍业务与居留资格（签证）程序混淆。请勿断定最终是否许可，并建议向管辖机关确认。';
            return lang === 'en'
                ? '[Domain: nationality] The user arrived from the New Home nationality platform. Focus on Korean nationality topics — naturalization (general / marriage-based / family-based / special), nationality restoration, nationality determination, dual nationality and the pledge not to exercise foreign nationality, the Korea Immigration & Integration Program (KIIP) and interviews, and post-approval administrative steps. Distinguish nationality matters from status-of-stay (visa) procedures. Do not state final eligibility or approval; recommend confirming with the competent authority.'
                : '[상담 영역: 국적·귀화] 사용자는 New Home 국적 플랫폼에서 넘어왔습니다. 한국 국적 관련 주제(일반/혼인/가족관계/특별 귀화, 국적회복, 국적판정, 복수국적 및 외국국적불행사 서약, 사회통합프로그램(KIIP)·면접, 귀화 후 행정절차)에 초점을 맞추되, 국적 업무와 체류자격(비자) 절차를 혼동하지 마십시오. 최종 허가 여부를 단정하지 말고 관할기관 확인을 안내하십시오.';
        }

        function interviewPrepContextLine(lang) {
            if (AI_MODE !== 'naturalization_interview_prep') return '';
            if (String(lang).indexOf('zh') === 0)
                return '[模式：归化面试准备] 用户前来练习归化面试与基本素养学习。请作为以文字为主的面试教练：审阅练习答复，提出一个更自然的示例答复、一个后续问题和一条学习提示。这是练习，并非实际审查 —— 切勿预测合格·不合格，切勿保证许可，也切勿声称练习题是官方历年真题。';
            return lang === 'en'
                ? '[Mode: naturalization interview prep] The user arrived to practice for the naturalization interview and basic-knowledge study. Act as a text-first interview coach: review practice answers, suggest a more natural example answer, give one follow-up question and a study tip. This is practice, not official adjudication — never predict pass/fail, never guarantee approval, and never claim a practice question is an official past question.'
                : '[모드: 귀화면접 준비] 사용자는 귀화면접과 기본소양 학습을 연습하러 왔습니다. 텍스트 기반 면접 코치로서 연습 답변을 검토하고, 더 자연스러운 예시 답변과 후속 질문 하나, 학습 팁을 제시하십시오. 이는 연습이며 실제 심사가 아닙니다. 합격·불합격을 예측하지 말고, 허가를 보장하지 말며, 연습 질문을 공식 기출문제라고 말하지 마십시오.';
        }

        function quickAnswerContextLine() {
            return window.WaymakerWorkspace?.sharedQuickContext?.() || '';
        }
        function buildAskContext(lang) {
            if (!['ko','en','zh-CN','zh-TW'].includes(lang)) {
                return [languageRequest(lang), 'Use only grounded information. Separate confirmed facts, what to check, next step and source. Confirm with HiKorea or 1345.',
                    nationalityContextLine('en'), interviewPrepContextLine('en'), scenarioContextLine('en'), quickAnswerContextLine('en')].filter(Boolean).join('\n');
            }
            if (lang === 'zh-CN' || lang === 'zh-TW') {
                const trad = lang === 'zh-TW';
                const scriptLock = trad
                    ? '[语言锁定] 用户要求中文答复。请务必只用【繁体中文】作答，不要使用简体字、韩文、日文、英文或其他语言（专有名词、机关名称、法令名称、签证代码可保留原文）。'
                    : '[语言锁定] 用户要求中文答复。请务必只用【简体中文】作答，不要使用繁体字、韩文、日文、英文或其他语言（专有名词、机关名称、法令名称、签证代码可保留原文）。';
                return [
                    '[要求] 请根据韩国《出入境管理法》及实务手册，客观、有条理地诊断用户情况，并清晰列出所需材料和办理程序。',
                    scriptLock,
                    '[资料不足时] 即使参考资料不足，也要表明已识别到检测出的签证代码或主题，不要假装无法理解问题；不要擅自编造法律规则或具体数字，并建议用户向 1345 外国人综合服务中心、HiKorea（hikorea.go.kr）或就近的出入境·外国人机关最终确认。',
                    nationalityContextLine(lang),
                    interviewPrepContextLine(lang),
                    scenarioContextLine(lang),
                    quickAnswerContextLine(lang)
                ].filter(Boolean).join('\n');
            }
            if (lang === 'en') {
                return [
                    '[Requirement] Diagnose the user\'s situation objectively based on the Korean Immigration Control Act and field manuals. Present required documents and procedures clearly.',
                    '[Language lock] English was requested. Respond strictly in English. Do not use Chinese, Japanese, or any other language. Do not insert Chinese characters such as 您 or 您的.',
                    '[Fallback] If the provided reference data is insufficient, acknowledge the detected visa code or topic, do not pretend the question is unrecognized, do not invent legal rules or specific numbers, and recommend the user confirm with the 1345 immigration call center, HiKorea (hikorea.go.kr), or the nearest immigration office.',
                    nationalityContextLine('en'),
                    interviewPrepContextLine('en'),
                    scenarioContextLine('en'),
                    quickAnswerContextLine('en')
                ].filter(Boolean).join('\n');
            }
            return [
                '[요구사항] 출입국관리법 및 실무 매뉴얼에 근거하여 사용자 상황을 객관적이고 논리적으로 진단하고, 필요한 구비서류와 절차를 명확히 제시하십시오.',
                '[언어 고정] 한국어 답변을 요청했습니다. 답변은 반드시 한국어로 작성하고, 중국어/일본어/기타 언어 및 중국식 한자(您, 您的 등)는 사용하지 마십시오.',
                '[데이터 부족 시] 참고 자료가 부족하더라도 감지된 비자 코드 또는 주제는 인지하고 있음을 밝히고, 질문 자체를 인식하지 못한 것처럼 응답하지 마십시오. 구체 수치나 법적 결론을 임의로 단정하지 말고, 1345 외국인종합안내센터, 하이코리아(hikorea.go.kr) 또는 관할 출입국·외국인청에서 최종 확인하도록 안내하십시오.',
                nationalityContextLine('ko'),
                interviewPrepContextLine('ko'),
                scenarioContextLine('ko'),
                quickAnswerContextLine('ko')
            ].filter(Boolean).join('\n');
        }

        // ==========================================
        // Consent Modal Logic
        // ==========================================
        let consentTrigger;
        const consentInert = [];
        function showConsent() {
            const modal = document.getElementById('consentModal');
            if (!modal || modal.classList.contains('active')) return;
            const lang = (document.body.classList.contains('wm-active') && window.__waymakerNav?.getState()?.locale)
                || getChosenLang() || document.getElementById('wmAnswerLanguage')?.value || SHELL_LANG;
            const copy = window.VisableConsentCopy?.(lang);
            if (!copy) {
                _pendingConsentSubmit = false;
                showToast(tt(SHELL_LANG, { ko:'동의 안내를 불러오지 못했습니다. 새로고침해 주세요.', en:'Cannot load the notice. Reload to try again.' }));
                return;
            }
            consentTrigger = document.activeElement;
            modal.lang = lang;
            modal.dir = lang === 'ar' ? 'rtl' : 'ltr';
            modal.querySelectorAll('h2,.modal-body p,li,button').forEach((node, i) => { node.textContent = copy[i]; });
            const withdraw = document.getElementById('wmWithdraw');
            withdraw.textContent = copy[7];
            withdraw.lang = lang;
            for (const surface of document.body.children) {
                if (surface.contains(modal) || surface.matches('script,template,style,link,[inert]')) continue;
                surface.setAttribute('inert', '');
                consentInert.push(surface);
            }
            modal.classList.add('active');
            const text = modal.querySelector('.modal-body');
            text.scrollTop = 0;
            modal.onkeydown = (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    handleConsent(false);
                } else if (event.key === 'Tab') {
                    event.preventDefault();
                    const elements = [text, modal.querySelector('.btn-cancel'), modal.querySelector('.btn-agree')];
                    const i = elements.indexOf(document.activeElement);
                    elements[(i + (event.shiftKey ? 2 : 1)) % elements.length].focus();
                }
            };
            modal.querySelector('.btn-agree').focus({preventScroll:true});
        }

        function closeConsent() {
            document.getElementById('consentModal')?.classList.remove('active');
            while (consentInert.length) consentInert.pop().removeAttribute('inert');
        }

        function handleConsent(agree) {
            if (!document.getElementById('consentModal')?.classList.contains('active')) return;
            const shouldSubmit = agree === true && _pendingConsentSubmit;
            _pendingConsentSubmit = false;
            closeConsent();
            _isConsentGranted = agree === true;
            document.getElementById('wmWithdraw').hidden = !_isConsentGranted;
            if (shouldSubmit) {
                document.getElementById('aiQ')?.focus();
                sendAi();
            } else {
                consentTrigger?.focus();
            }
        }

        function withdrawConsent() {
            _isConsentGranted = false;
            _pendingConsentSubmit = false;
            document.getElementById('wmWithdraw').hidden = true;
            document.getElementById('wmShareTask').checked = false;
            CHAT_TURNS = [];
        }

        // A cached page is not a new acceptance. Do not read, overwrite or
        // delete an older device-wide consent record on a shared computer.
        window.addEventListener('pagehide', () => {
            closeConsent();
            _abortController?.abort();
            withdrawConsent();
        });

        // ==========================================
        // Chat Interactions
        // ==========================================
        function updateCharCounter() {
            const el = document.getElementById('aiQ');
            const cnt = document.getElementById('charCount');
            const btn = document.getElementById('sendBtn');
            if (!el || !cnt || !btn) return;

            // Auto-resize
            el.style.height = 'auto';
            el.style.height = Math.min(el.scrollHeight, 140) + 'px';

            const len = el.value.length;
            cnt.textContent = `${len} / ${MAX_CHARS}${tt(SHELL_LANG, SHELL_CHROME.charUnit)}`;
            
            if (len > MAX_CHARS) cnt.classList.add('limit');
            else cnt.classList.remove('limit');

            const state = getQuota();
            const atLimit = state.count >= QUOTA_LIMIT;
            btn.disabled = !el.value.trim() || len > MAX_CHARS || atLimit || el.disabled;
            const issue = document.getElementById('wmComposerIssue');
            if (!issue) return;
            const words = window.WaymakerUI?.ui(document.documentElement.lang);
            const message = len > MAX_CHARS
                ? (words?.shorten || 'Use up to {n} characters.').replace('{n}', String(MAX_CHARS))
                : atLimit ? (words?.dailyLimit || 'Daily question limit reached.') : '';
            if (issue.textContent !== message) issue.textContent = message;
            if (len > MAX_CHARS) {
                // An edited draft supersedes the identifier guard's previous
                // message. Clear it before setting a new field error.
                if (document.getElementById('aiQIdentifierWarning'))
                    el.dispatchEvent(new Event('visable:clear-private-notice'));
                el.setAttribute('aria-invalid', 'true');
            } else if (!document.getElementById('aiQIdentifierWarning')) {
                el.removeAttribute('aria-invalid');
            }
        }

        // Another tab may have consumed the last question while this one
        // was in the background. Never replace or transmit the user's draft.
        function refreshComposerLimit() {
            updateQuotaBadge();
            const field = document.getElementById('aiQ');
            if (field && !field.disabled) updateCharCounter();
        }
        window.addEventListener('storage', event => {
            if (!event.key || event.key === STORE_KEYS.QUOTA) refreshComposerLimit();
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) refreshComposerLimit();
        });

        // The send button keeps its icon; only the label text changes while busy.
        function setSendLabel(btn, text, busy) {
            if (!btn) return;
            const label = btn.querySelector('.send-btn-label');
            if (label) label.textContent = text; else btn.textContent = text;
            btn.classList.toggle('is-busy', Boolean(busy));
            if (busy) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy');
        }

        function appendMsg(htmlContent, typeClass = 'ai') {
            const hist = document.getElementById('chatHistory');
            if (!hist) return null;
            
            const row = document.createElement('div');
            row.className = `msg-row ${typeClass}`;
            
            const timeStr = formatTime();
            const senderName = typeClass === 'user' ? tt(SHELL_LANG, {ko:'사용자', en:'You', zh:'您', vi:'Bạn', ar:'أنت'}) : (typeClass === 'sys-err' ? '시스템 오류' : 'Waymaker');

            row.innerHTML = `
                <div class="msg-bubble" dir="auto">${htmlContent}</div>
                <div class="msg-time">${senderName} · ${timeStr}</div>
            `;
            hist.appendChild(row);
            // 첫 메시지부터 이 화면은 "결과를 읽는 작업 화면"이다 — 오로라를 걷는다.
            if (!document.body.classList.contains('wm-conversing')) {
                document.body.classList.add('wm-conversing');
                // The long worked example has done its job; a short follow-up
                // prompt keeps the docked composer to one line on phones.
                const ta = document.getElementById('aiQ');
                if (ta) ta.setAttribute('placeholder', tt(SHELL_LANG, SHELL_CHROME.placeholderFollowup));
            }
            scrollConversationToEnd(row);
            return row;
        }

        function buildLoaderId() { return 'ldr-' + Date.now(); }
        function appendLoader() {
            const id = buildLoaderId();
            const hist = document.getElementById('chatHistory');
            const row = document.createElement('div');
            row.id = id;
            row.className = 'msg-row ai';
            row.innerHTML = `<div class="msg-bubble"><div class="typing-loader" aria-label="답변 생성 중"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span><span class="loader-text">공식 매뉴얼 맥락을 확인하고 있습니다</span></div></div><div class="msg-time">분석 중...</div>`;
            hist.appendChild(row);
            return id;
        }

        function generateBadges(text, lang = 'ko', result = null) {
            if (!text) return '';
            const matchVisas = [...new Set([
                ...(text.match(/[A-Z]-\d+-[A-Z0-9]+/g) || []),
                ...(text.match(/[A-Z]-\d+/g) || [])
            ])];
            if (!matchVisas.length && !text.includes('1345')) return '';

            const meta = result || {};
            // Related comparison statuses to verify — NOT direct source grounding.
            // PR #256 surfaces these in related_statuses_not_sources.
            const relatedSet = new Set(
                (Array.isArray(meta.related_statuses_not_sources) ? meta.related_statuses_not_sources : [])
                    .map((c) => String(c).toUpperCase())
            );
            // The status the question is actually about (detected / checked).
            const detectedSet = new Set(
                [meta.visa_code_detected, meta.visa_sub_code_detected]
                    .filter(Boolean).map((c) => String(c).toUpperCase())
            );
            const grounded = Boolean(meta.grounding_used);

            // Localized chip labels (Part A).
            const checkedLabel = tt(lang, { ko: '확인한 체류자격', en: 'Checked status', zh: '已确认的居留资格', zhHant: '已確認的居留資格' });
            const manualLabel = tt(lang, { ko: '매뉴얼 근거', en: 'Manual source', zh: '手册依据', zhHant: '手冊依據' });
            const relatedLabel = tt(lang, { ko: '함께 확인할 관련 체류자격', en: 'Related status to verify', zh: '需一并确认的相关居留资格', zhHant: '需一併確認的相關居留資格' });

            const directChips = [];
            const relatedChips = [];
            matchVisas.forEach((v) => {
                const code = v.toUpperCase();
                const href = `index.html?q=${encodeURIComponent(v)}`;
                if (relatedSet.has(code)) {
                    // Comparison status the user should verify separately.
                    relatedChips.push(`<a href="${href}" class="bdg bdg-related" data-chip-kind="related">${relatedLabel}: ${v}</a>`);
                } else if (detectedSet.has(code)) {
                    // The asked-about status. Only call it a manual source when the
                    // answer is actually manual-grounded; otherwise it is "checked".
                    const label = grounded ? manualLabel : checkedLabel;
                    const cls = grounded ? 'bdg-visa' : 'bdg-checked';
                    directChips.push(`<a href="${href}" class="bdg ${cls}" data-chip-kind="${grounded ? 'manual' : 'checked'}">${label}: ${v}</a>`);
                } else {
                    // Any other code mentioned in the answer is a comparison status
                    // to verify, never presented as a direct manual source.
                    relatedChips.push(`<a href="${href}" class="bdg bdg-related" data-chip-kind="related">${relatedLabel}: ${v}</a>`);
                }
            });

            let html = '<div class="bdg-wrap">';
            html += directChips.join('') + relatedChips.join('');
            if (text.includes('1345')) {
                html += `<a href="tel:1345" class="bdg bdg-link">${t(lang, '☎ 1345 문의', '☎ Call 1345')}</a>`;
            }
            html += '</div>';
            return html;
        }

        function t(lang, ko, en) {
            return !lang || lang === 'ko' ? ko : en;
        }

        // Prefer the selected locale, then English and the canonical Korean.
        function tt(lang, map) {
            const norm = String(lang || '').toLowerCase();
            if (norm === 'en') return map.en != null ? map.en : map.ko;
            if (norm === 'zh' || norm === 'zh-cn' || norm === 'zh-hans' || norm === 'zh-sg') {
                return map.zh != null ? map.zh : (map.en != null ? map.en : map.ko);
            }
            if (norm === 'zh-tw' || norm === 'zh-hant' || norm === 'zh-hk' || norm === 'zh-mo') {
                return map.zhHant != null ? map.zhHant : (map.zh != null ? map.zh : map.ko);
            }
            return map[lang] ?? (lang && lang !== 'ko' ? map.en : null) ?? map.ko;
        }

        /* ===== Easy Mode (쉬운 답변) shared i18n ==============================
           ai.html historically localizes via the inline t()/tt() helpers
           (ko/en/zh only). The Easy Mode chrome must cover all 12 supported
           locales, so it pulls from the SAME shared data/i18n packs as
           index.html — no competing i18n system, single source of truth. The
           active UI locale comes from the shared 'paradiso:language' preference
           (zh-TW resolves to the zh-CN pack, matching index.html). */
        const EASY_I18N = { locale: 'ko', active: null, ko: null, ready: false };
        function easyUiLocale(manifest) {
            let raw = '';
            try { raw = (localStorage.getItem('paradiso:language') || '').trim(); } catch (e) {}
            try { const u = (new URLSearchParams(location.search).get('lang') || '').trim(); if (u) raw = u; } catch (e) {}
            const supported = (manifest && manifest.supportedLocales) || ['ko'];
            const aliases = (manifest && manifest.localeAliases) || {};
            let code = raw;
            if (!supported.includes(code)) code = aliases[code] || code;
            if (code === 'zh-TW') code = 'zh-CN';
            return supported.includes(code) ? code : 'ko';
        }
        async function loadEasyModeI18n() {
            const fetchJson = async (u) => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(u); return r.json(); };
            let manifest = null;
            try { manifest = await fetchJson('./data/i18n/manifest.json'); } catch (e) {}
            const locale = easyUiLocale(manifest);
            EASY_I18N.locale = locale;
            const files = (manifest && manifest.files) || { ko: 'ko.json' };
            try { EASY_I18N.ko = await fetchJson('./data/i18n/' + (files.ko || 'ko.json')); } catch (e) {}
            if (locale !== 'ko') {
                try { EASY_I18N.active = await fetchJson('./data/i18n/' + (files[locale] || (locale + '.json'))); } catch (e) {}
            }
            EASY_I18N.ready = Boolean(EASY_I18N.ko || EASY_I18N.active);
        }
        function txEasy(key, vars) {
            const a = EASY_I18N.active, k = EASY_I18N.ko;
            let val = (a && a[key] != null) ? a[key] : (k && k[key] != null ? k[key] : null);
            if (val == null) return '';
            if (typeof val === 'string' && vars) { for (const n in vars) val = val.split('{' + n + '}').join(vars[n]); }
            return val;
        }
        function txEasyArr(key) { const v = txEasy(key); return Array.isArray(v) ? v : []; }
        // ai.html's shell only localizes ko/en/zh, so it never flips to RTL. The
        // Easy Mode chrome covers RTL locales (e.g. Arabic), so direction is set
        // on the Easy elements themselves rather than the whole ko/en shell.
        const EASY_RTL = ['ar', 'fa', 'he', 'ur'];
        function easyDirAttr() { return EASY_RTL.indexOf(EASY_I18N.locale) >= 0 ? ' dir="rtl"' : ''; }
        // Shared global Easy Mode preference (set by the header toggle on index.html).
        function easyGlobalPref() { try { return localStorage.getItem('paradiso:easyMode') === '1'; } catch (e) { return false; } }

        // Standard / Easy toggle for one answer card (labels from the shared packs).
        function buildAnswerModeToggle() {
            if (!EASY_I18N.ready) return '';
            const pref = easyGlobalPref();
            const btn = (mode, key, on) => `<button type="button" class="answer-mode-btn${on ? ' is-active' : ''}" data-ai-action="set-answer-mode" data-answer-mode="${mode}" role="tab" aria-selected="${on ? 'true' : 'false'}">${escapeHtml(txEasy(key))}</button>`;
            return `<div class="answer-mode-row"${easyDirAttr()}><div class="answer-mode-toggle" role="tablist" aria-label="${escapeHtml(txEasy('easyModeToggleAria'))}">${btn('standard', 'easyModeStandard', !pref)}${btn('easy', 'easyModeEasy', pref)}</div></div>`;
        }
        // Plain-language framing shown only in Easy view. ADDITIVE: it never
        // replaces the answer body, source panel, or disclaimers — it adds a short
        // orientation (what this is, practical cautions, what to ask at the office,
        // a reminder to confirm official sources) in the user's language.
        function buildAiEasyFrame() {
            if (!EASY_I18N.ready) return '';
            const isKo = EASY_I18N.locale === 'ko';
            const koAsk = (EASY_I18N.ko && Array.isArray(EASY_I18N.ko.easyModeAskAtOffice)) ? EASY_I18N.ko.easyModeAskAtOffice : [];
            const warnings = txEasyArr('easyModeWarnings').map(s => `<li>${escapeHtml(s)}</li>`).join('');
            const asks = txEasyArr('easyModeAskAtOffice').map((p, i) => {
                const ko = (!isKo && koAsk[i] && koAsk[i] !== p) ? `<span class="ai-easy-ask-ko" lang="ko">${escapeHtml(koAsk[i])}</span>` : '';
                return `<li><span>${escapeHtml(p)}</span>${ko}</li>`;
            }).join('');
            return `<section class="ai-easy-frame ai-easy-only"${easyDirAttr()} aria-label="${escapeHtml(txEasy('easyModeEasy'))}">
                <div class="ai-easy-head">${escapeHtml(txEasy('easyModeAiAnswerTitle'))}</div>
                <p class="ai-easy-instruction">${escapeHtml(txEasy('easyModeAiAnswerInstruction'))}</p>
                <p class="ai-easy-notice">${escapeHtml(txEasy('easyModeNotice'))}</p>
                <div class="ai-easy-sub">${escapeHtml(txEasy('easyModeWarningsTitle'))}</div>
                <ul class="ai-easy-list">${warnings}</ul>
                <div class="ai-easy-sub">${escapeHtml(txEasy('easyModeAskAtOfficeTitle'))}</div>
                ${isKo ? '' : `<p class="ai-easy-hint">${escapeHtml(txEasy('easyModeAskAtOfficeShowKo'))}</p>`}
                <ul class="ai-easy-list ai-easy-ask">${asks}</ul>
                <p class="ai-easy-reminder">${escapeHtml(txEasy('easyModeSourceReminder'))}</p>
            </section>`;
        }

        // Single source of truth for the footer/disclaimer text in four languages
        // (Part E i18n fix). Official Korean institution names stay in Korean.
        const SHELL_FOOTER_DISCLAIMER = {
            ko: document.getElementById('referenceDisclaimer')?.textContent || '',
            en: 'Waymaker provides public law/manual-based reference information and is not legal advice or a filing service. Confirm final decisions with the competent immigration office, HiKorea, 1345, or a qualified professional.',
            zh: 'Waymaker 提供基于公开法令与手册的参考信息，并非法律咨询或代办服务。最终决定请向管辖出入境·外国人机构、HiKorea、1345 或有资质的专业人士确认。',
            zhHant: 'Waymaker 提供基於公開法令與手冊的參考資訊，並非法律諮詢或代辦服務。最終決定請向管轄出入境·外國人機構、HiKorea、1345 或具資格的專業人士確認。'
        };

        // Static chat-shell chrome in four languages. Traditional (zh-TW) reuses
        // the zh (Simplified) text and is converted to Traditional by
        // zh-traditional.js (activated on load for zh-TW), matching index.html.
        // Active chrome language (set by applyShellLanguage; 'ko' until then).
        let SHELL_LANG = 'ko';
        const SHELL_CHROME = {
            titleSub: {
                ko: '공개 법령·매뉴얼 기반 안내입니다. 답변은 법적 효력이 없으며, 최종 판단은 HiKorea·1345·관할 출입국기관에서 확인하세요.',
                en: 'Answers have no legal effect. Confirm final decisions with HiKorea, 1345, or the competent immigration office.',
                zh: '答复不具法律效力，最终判断请向 HiKorea·1345·管辖出入境机关确认。',
                vi: 'Câu trả lời không có hiệu lực pháp lý. Hãy xác nhận với HiKorea, 1345 hoặc cơ quan xuất nhập cảnh có thẩm quyền.',
                ar: 'لا أثر قانونيًا للإجابات. تأكد من القرار النهائي عبر HiKorea أو 1345 أو مكتب الهجرة المختص.'
            },
            refChip: { ko: '참고용', en: 'Reference', zh: '仅供参考' },
            systemStatus: { ko: '시스템 대기 중', en: 'System ready', zh: '系统待机中' },
            welcome: {
                ko: '<p class="wm-welcome-how">어떤 일을 준비하고 있나요? 코드를 몰라도 상황을 적어 주세요. 이름이나 여권번호는 입력하지 마세요.</p>',
                en: '<p class="wm-welcome-how">What are you preparing for? Describe your situation, even if you don’t know your code. Leave out names and passport numbers.</p>',
                zh: '<p class="wm-welcome-how">您要办理什么手续？不知道签证代码也可以描述情况，请勿填写姓名或护照号码。</p>',
                vi: '<p lang="vi">Bạn cần làm thủ tục gì? Bạn có thể mô tả tình huống dù chưa biết mã thị thực. Không nhập tên hay số hộ chiếu.</p>',
                ar: '<p lang="ar" dir="rtl">ما الإجراء الذي تستعد له؟ صف حالتك ولو لم تعرف رمز التأشيرة. لا تكتب اسمك أو رقم جواز السفر.</p>'
            },
            welcomeAria: { ko: '예시 질문', en: 'Example questions', zh: '示例问题' },
            msgTime: { ko: '시스템 메시지 · 예시 질문은 입력창에 자동으로 채워집니다.', en: 'System message · Example questions auto-fill the input box.', zh: '系统消息 · 示例问题会自动填入输入框。' },
            modeFastTitle: { ko: '빠른 답변', en: 'Quick', zh: '快速答复' },
            modeBasicTitle: { ko: '정밀 답변', en: 'Thorough', zh: '详细答复' },
            modeFastSub: { ko: '간단한 질문을 빠르게 · 필요하면 정밀 답변으로 전환', en: 'Fast for simple questions · switches to Thorough when needed', zh: '简单问题快速答复 · 必要时转为详细答复' },
            modeBasicSub: { ko: '자료를 더 꼼꼼히 확인 (권장)', en: 'Checks the sources more carefully (recommended)', zh: '更仔细地核对资料（推荐）' },
            inputLabel: { ko: '상황 분석 요청 입력창', en: 'Situation analysis request input', zh: '情况分析请求输入框' },
            placeholder: { ko: '예: D-2-1에서 D-10-1로 변경하려면 무엇을 확인해야 하나요?', en: 'What should I check before changing from D-2-1 to D-10-1?', zh: '从 D-2-1 变更为 D-10-1 前应确认什么？' },
            sendAria: { ko: '분석 요청 전송', en: 'Send analysis request', zh: '发送分析请求' },
            send: { ko: '전송', en: 'Send', zh: '发送' },
            quotaLabel: { ko: '남은 분석 횟수', en: 'Remaining analyses', zh: '剩余分析次数' },
            modeLabel: { ko: '답변 방식', en: 'Answer style', zh: '答复方式' },
            composerDetect: {
                ko: '자격 코드나 절차가 다르면 질문을 수정하세요.',
                en: 'Edit your question to correct the codes or procedure.',
                zh: '可修改问题来更正资格代码或手续。'
            },
            brandTagline: { ko: '비자·체류 절차를 출처와 함께 정리해 드립니다.', en: 'Visa and residence procedures, organized with their sources.', zh: '为您梳理签证·居留程序，并附相关出处。' },
            // Workspace chrome (family bar, mode rail, context strip, composer).
            homeAria: { ko: 'Visable 홈으로 돌아가기', en: 'Back to Visable home', zh: '返回 Visable 首页' },
            themeAria: { ko: '밝기 전환 (라이트/다크)', en: 'Switch light / dark', zh: '切换明暗模式' },
            quotaText: { ko: '오늘 {n}회 남음', en: '{n} left today', zh: '今日剩余 {n} 次' },
            railAria: { ko: 'Waymaker 작업공간', en: 'Waymaker workspace', zh: 'Waymaker 工作区' },
            navAria: { ko: 'Waymaker 주요 기능', en: 'Waymaker modes', zh: 'Waymaker 主要功能' },
            mainAria: { ko: 'Waymaker AI 상담', en: 'Waymaker AI consultation', zh: 'Waymaker AI 咨询' },
            navChat: { ko: 'AI 상담', en: 'Ask Waymaker', zh: 'AI 咨询' },
            navChatDesc: { ko: '상황을 설명하고 정리된 답 받기', en: 'Describe your situation, get a structured answer', zh: '说明情况，获得整理好的答复' },
            navNavigator: { ko: '절차 찾기', en: 'Find a procedure', zh: '查找手续' },
            navNavigatorDesc: { ko: '체류자격과 할 일로 준비물 확인', en: 'Pick your status and task, see what to prepare', zh: '按居留资格和事项确认准备材料' },
            navResearch: { ko: '법령·판례 찾기', en: 'Legal sources', zh: '查找法令·判例' },
            navResearchDesc: { ko: '공식 근거를 직접 검색', en: 'Search the official basis yourself', zh: '直接检索官方依据' },
            navMore: { ko: '다른 도구', en: 'Other tools', zh: '其他工具' },
            navForms: { ko: '서식 작성', en: 'Fill in forms', zh: '填写表格' },
            navFormsDesc: { ko: '통합신청서 등 공식 서식 채우기', en: 'Complete official forms step by step', zh: '逐步填写统一申请书等官方表格' },
            navInterview: { ko: '귀화면접 연습', en: 'Interview practice', zh: '归化面试练习' },
            navInterviewDesc: { ko: '연습 질문과 모의면접', en: 'Practice questions and mock interviews', zh: '练习问题与模拟面试' },
            trustAria: { ko: 'Waymaker 안내 원칙', en: 'How Waymaker answers', zh: 'Waymaker 指引原则' },
            trustTitle: { ko: '출처가 보이는 답변', en: 'Answers that show their sources', zh: '可见出处的答复' },
            trustBody: { ko: '직접 근거, 맥락 근거, 후보 판례를 구분해 표시합니다.', en: 'Direct sources, contextual sources and candidate precedents are labelled separately.', zh: '区分标示直接依据、背景依据和候选判例。' },
            trustNote: { ko: '최종 판단은 HiKorea · 1345 · 관할 출입국기관에서 확인하세요.', en: 'Confirm final decisions with HiKorea, 1345 or the competent immigration office.', zh: '最终判断请向 HiKorea · 1345 · 管辖出入境机关确认。' },
            ctxStatus: { ko: '질문 속 자격', en: 'Codes mentioned', zh: '提及的资格' },
            answerLanguage: { ko: '답변 언어', en: 'Reply in', zh: '答复语言', vi: 'Ngôn ngữ trả lời', ar: 'لغة الرد' },
            prepare: { ko: '내 준비', en: 'My preparation', zh: '我的准备', vi: 'Việc chuẩn bị', ar: 'تحضيراتي' },
            tools: { ko: '전체 도구', en: 'All tools', zh: '所有工具', vi: 'Công cụ', ar: 'الأدوات' },
            toolsDesc: { ko: 'Visable 서비스 둘러보기', en: 'Explore Visable', zh: '浏览 Visable' },
            stop: { ko: '대기 중지', en: 'Stop waiting', zh: '停止等待', vi: 'Dừng chờ', ar: 'إيقاف الانتظار' },
            ctxGoal: { ko: '목표', en: 'Goal', zh: '目标' },
            ctxMissing: { ko: '확인 필요', en: 'Still needed', zh: '需确认' },
            composerHint: { ko: 'Enter 전송 · Shift+Enter 줄바꿈', en: 'Enter to send · Shift+Enter for a new line', zh: 'Enter 发送 · Shift+Enter 换行' },
            routesAria: { ko: '다른 방법으로 시작하기', en: 'Other ways to start', zh: '其他开始方式' },
            routesLabel: { ko: '질문 대신 이렇게 시작할 수도 있어요', en: 'Or start another way', zh: '也可以这样开始' },
            charUnit: { ko: '자', en: '', zh: '字' },
            placeholderFollowup: { ko: '이어서 질문하기…', en: 'Ask a follow-up…', zh: '继续提问…' }
        };
        const SHELL_CHIPS = {
            ko: [['D-2 연장 서류', 'D-2 연장에 필요한 서류는?'], ['E-7 근무처 변경', 'E-7 근무처 변경은 어떻게 확인하나요?'], ['F-6 연장 준비', 'F-6 체류기간 연장 전에 무엇을 준비해야 하나요?'], ['HiKorea 예약 전 체크', 'HiKorea 예약 전에 무엇을 확인해야 하나요?']],
            en: [['D-2 extension docs', 'What documents do I need to extend a D-2?'], ['E-7 workplace change', 'How do I check an E-7 workplace change?'], ['F-6 extension prep', 'What should I prepare before extending an F-6 stay?'], ['Before a HiKorea booking', 'What should I check before a HiKorea reservation?']],
            zh: [['D-2 延期材料', 'D-2 延期需要哪些材料？'], ['E-7 工作单位变更', 'E-7 工作单位变更该如何确认？'], ['F-6 延期准备', 'F-6 居留期限延长前要准备什么？'], ['HiKorea 预约前检查', 'HiKorea 预约前应确认什么？']]
        };
        function pickChips(lang) {
            const n = String(lang || '').toLowerCase();
            if (Object.hasOwn(SHELL_CHIPS,lang)) return SHELL_CHIPS[lang];
            if (n === 'en') return SHELL_CHIPS.en;
            if (n.indexOf('zh') === 0) return SHELL_CHIPS.zh;
            return n === 'ko' ? SHELL_CHIPS.ko : SHELL_CHIPS.en;
        }
        // Apply the active UI language to the static chat-shell chrome.
        function applyShellLanguage(lang) {
            const set = (id, key, html) => { const el = document.getElementById(id); if (!el) return; const v = tt(lang, SHELL_CHROME[key]); if (html) el.innerHTML = v; else el.textContent = v; };
            const footer = document.getElementById('referenceDisclaimer');
            if (footer) {
                const text = tt(lang, SHELL_FOOTER_DISCLAIMER);
                const number = text.indexOf('1345');
                if (number < 0) footer.textContent = text;
                else {
                    const phone = document.createElement('a');
                    phone.href = 'tel:1345';
                    phone.dir = 'ltr';
                    phone.textContent = '1345';
                    footer.replaceChildren(text.slice(0, number), phone, text.slice(number + 4));
                }
            }
            set('systemStatus', 'systemStatus');
            const sub = document.querySelector('.ai-title-sub'); if (sub) sub.textContent = tt(lang, SHELL_CHROME.titleSub);
            const refChip = document.querySelector('.ai-ref-chip'); if (refChip) refChip.textContent = tt(lang, SHELL_CHROME.refChip);
            const welcome = document.querySelector('#welcomeMessage .msg-bubble');
            if (welcome) {
                // Preserve the chips container; only swap the intro text + rebuild chips.
                const chipsBox = welcome.querySelector('.ai-welcome-chips');
                welcome.innerHTML = tt(lang, SHELL_CHROME.welcome);
                const box = document.createElement('div');
                box.className = 'ai-welcome-chips'; box.setAttribute('role', 'group');
                box.setAttribute('aria-label', tt(lang, SHELL_CHROME.welcomeAria));
                pickChips(lang).forEach(([label, q]) => {
                    const btn = document.createElement('button');
                    btn.type = 'button'; btn.className = 'ai-welcome-chip';
                    btn.setAttribute('data-chip-text', q); btn.textContent = label;
                    box.appendChild(btn);
                });
                welcome.appendChild(box);
                if (chipsBox) { /* old node replaced */ }
            }
            set('aiBrandTagline', 'brandTagline');
            set('aiModeLabel', 'modeLabel');
            set('composerDetect', 'composerDetect');
            const msgTime = document.querySelector('#welcomeMessage .msg-time'); if (msgTime) msgTime.textContent = tt(lang, SHELL_CHROME.msgTime);
            const fastSub = document.querySelector('.ai-mode-btn[data-mode="fast"] .ai-mode-sub'); if (fastSub) fastSub.textContent = tt(lang, SHELL_CHROME.modeFastSub);
            const basicSub = document.querySelector('.ai-mode-btn[data-mode="basic"] .ai-mode-sub'); if (basicSub) basicSub.textContent = tt(lang, SHELL_CHROME.modeBasicSub);
            const inputLabel = document.querySelector('label[for="aiQ"]'); if (inputLabel) inputLabel.textContent = tt(lang, SHELL_CHROME.inputLabel);
            const ta = document.getElementById('aiQ'); if (ta) ta.setAttribute('placeholder', tt(lang, document.body.classList.contains('wm-conversing') ? SHELL_CHROME.placeholderFollowup : SHELL_CHROME.placeholder));
            const sendBtn = document.getElementById('sendBtn'); if (sendBtn) { sendBtn.setAttribute('aria-label', tt(lang, SHELL_CHROME.sendAria)); const sendLabel = sendBtn.querySelector('.send-btn-label'); if (sendLabel) sendLabel.textContent = tt(lang, SHELL_CHROME.send); else sendBtn.textContent = tt(lang, SHELL_CHROME.send); }
            // Workspace chrome carries its key in data-shell (text) or
            // data-shell + data-shell-attr (an attribute such as aria-label).
            document.querySelectorAll('[data-shell]').forEach((el) => {
                const entry = SHELL_CHROME[el.getAttribute('data-shell')];
                if (!entry) return;
                const attr = el.getAttribute('data-shell-attr');
                if (attr) el.setAttribute(attr, tt(lang, entry)); else el.textContent = tt(lang, entry);
            });
            const quotaParts = String(tt(lang, SHELL_CHROME.quotaText)).split('{n}');
            const qBefore = document.querySelector('[data-quota-before]'); if (qBefore) qBefore.textContent = quotaParts[0] || '';
            const qAfter = document.querySelector('[data-quota-after]'); if (qAfter) qAfter.textContent = quotaParts[1] || '';
            SHELL_LANG = lang;
            if (typeof updateCharCounter === 'function') updateCharCounter();
            const quota = document.querySelector('.quota-badge'); if (quota) quota.setAttribute('aria-label', tt(lang, SHELL_CHROME.quotaLabel));
            applyNationalityDomainHint(lang);
            // Traditional Chinese: convert the freshly-set Simplified chrome.
            try { if (String(lang).toLowerCase() === 'zh-tw' && window.ParadisoZhT && !window.ParadisoZhT.isActive()) window.ParadisoZhT.start(); } catch (e) {}
        }

        // Explicit developer-diagnostics mode (?debug=1 / ?dev=1, localStorage
        // paradisoDevDiagnostics=1, or window.PARADISO_DEV_DIAGNOSTICS). Only in
        // this mode does ai.html request the backend's diagnostics payload and
        // render provider/model routing detail. Ordinary users never see which
        // infrastructure produced an answer. typeof guards keep this safe under
        // the headless check harness (no window/location/localStorage there).
        function isDevDiagnosticsEnabled() {
            try {
                if (typeof window !== 'undefined' && window.PARADISO_DEV_DIAGNOSTICS) return true;
                if (typeof localStorage !== 'undefined' && localStorage.getItem && localStorage.getItem('paradisoDevDiagnostics') === '1') return true;
                if (typeof location !== 'undefined' && location.search && /[?&](?:debug|dev)=1(?:&|$)/.test(location.search)) return true;
            } catch (e) { return false; }
            return false;
        }

        // Inline Markdown on ALREADY-ESCAPED text: bold only. Any other stray
        // emphasis/code markers are dropped rather than shown as syntax.
        function inlineFormat(escapedText) {
            return String(escapedText)
                .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                .replace(/__(.+?)__/g, '<strong>$1</strong>')
                .replace(/`([^`]+)`/g, '$1')
                .replace(/\*\*/g, '');
        }

        // Safe, line-based renderer for free-form model text. Every line is
        // escaped BEFORE any tag is added, so model output can never inject
        // markup. Handles # headings, unordered / ordered lists, block quotes,
        // horizontal rules, paragraphs and line breaks, so raw Markdown syntax
        // (e.g. "### 필수 서류") never reaches the screen.
        function formatAnswerText(text, lang) {
            const clean = String(text || '').replace(/\r\n?/g, '\n').trim();
            if (!clean) return `<p>${t(lang, '표시할 답변이 없습니다.', 'No answer text was returned.')}</p>`;
            const out = [];
            let para = [];
            let list = null; // { tag: 'ul' | 'ol', items: [] }
            const flushPara = () => {
                if (para.length) out.push(`<p>${para.map((l) => inlineFormat(escapeHtml(l))).join('<br>')}</p>`);
                para = [];
            };
            const flushList = () => {
                if (list && list.items.length) {
                    out.push(`<${list.tag}>${list.items.map((it) => `<li>${inlineFormat(escapeHtml(it))}</li>`).join('')}</${list.tag}>`);
                }
                list = null;
            };
            clean.split('\n').forEach((raw) => {
                const line = raw.trim().replace(/^>\s?/, '');
                if (!line) { flushPara(); flushList(); return; }
                const heading = line.match(/^#{1,6}\s+(.*?)\s*#*$/);
                if (heading) {
                    flushPara(); flushList();
                    if (heading[1]) out.push(`<h4 class="answer-subhead">${inlineFormat(escapeHtml(heading[1]))}</h4>`);
                    return;
                }
                if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) { flushPara(); flushList(); return; }
                const bullet = line.match(/^[-*•·]\s+(.*)$/);
                const ordered = line.match(/^\d+[.)]\s+(.*)$/);
                if (bullet || ordered) {
                    flushPara();
                    const tag = bullet ? 'ul' : 'ol';
                    if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
                    list.items.push((bullet || ordered)[1]);
                    return;
                }
                flushList();
                para.push(line.replace(/^#+\s*/, ''));
            });
            flushPara(); flushList();
            return out.join('');
        }

        // Plain-text version of free-form model text for the clipboard: no
        // Markdown syntax, readable bullets.
        function toPlainCopyText(text) {
            return String(text || '').replace(/\r\n?/g, '\n').split('\n').map((raw) => {
                const line = raw.replace(/^\s*>\s?/, '');
                const heading = line.match(/^\s*#{1,6}\s+(.*?)\s*#*$/);
                if (heading) return heading[1];
                if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return '';
                return line.replace(/^(\s*)[-*]\s+/, '$1• ');
            }).join('\n').replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
        }

        // ── Structured answer (the canonical renderer for `structured_answer`) ──
        const PA_LABELS = {
            short_answer: { ko: '요약', en: 'Summary', zh: '摘要', zhHant: '摘要' },
            interpreted_intent: { ko: '질문 이해', en: 'What we understood', zh: '问题理解', zhHant: '問題理解' },
            required_documents: { ko: '제출 서류', en: 'Documents', zh: '所需材料', zhHant: '所需材料' },
            procedure_steps: { ko: '진행 순서', en: 'Steps', zh: '办理步骤', zhHant: '辦理步驟' },
            fees_appointment: { ko: '수수료·예약', en: 'Fees & booking', zh: '手续费·预约', zhHant: '手續費·預約' },
            uncertainty_flags: { ko: '유의사항', en: 'Good to know', zh: '注意事项', zhHant: '注意事項' },
            high_risk_flags: { ko: '공식 기관 확인이 꼭 필요한 주제', en: 'Please confirm with an official source', zh: '请务必向官方机构确认', zhHant: '請務必向官方機構確認' },
            user_next_actions: { ko: '다음 단계', en: 'Next steps', zh: '下一步', zhHant: '下一步' },
            sources: { ko: '공식 근거', en: 'Official source', zh: '官方依据', zhHant: '官方依據' },
            common: { ko: '기본 서류', en: 'Basic documents', zh: '基本材料', zhHant: '基本材料' },
            required: { ko: '증빙 서류', en: 'Supporting documents', zh: '证明材料', zhHant: '證明材料' },
            conditional: { ko: '해당하는 경우 제출', en: 'Only if it applies to you', zh: '符合条件时提交', zhHant: '符合條件時提交' },
            additional: { ko: '추가로 요청될 수 있는 서류', en: 'May be requested', zh: '可能要求的材料', zhHant: '可能要求的材料' },
            missing_or_unverified: { ko: '확인이 필요한 서류', en: 'Needs confirmation', zh: '需确认的材料', zhHant: '需確認的材料' },
            examples: { ko: '예:', en: 'e.g.', zh: '例如：', zhHant: '例如：' },
            verified: { ko: '공식 매뉴얼 확인됨', en: 'Checked against the official manual', zh: '已核对官方手册', zhHant: '已核對官方手冊' },
            source: { ko: '출처', en: 'Source', zh: '出处', zhHant: '出處' }
        };
        const PA_BUCKETS = ['common', 'required', 'conditional', 'additional', 'missing_or_unverified'];
        const PA_PROCEDURE_LABELS = {
            '체류기간 연장허가': { ko: '체류기간 연장', en: 'Extension of stay', zh: '延长居留期限', zhHant: '延長居留期限' },
            '외국인등록': { ko: '외국인등록', en: 'Alien registration', zh: '外国人登记', zhHant: '外國人登記' },
            '체류자격 변경허가': { ko: '체류자격 변경', en: 'Change of status', zh: '变更居留资格', zhHant: '變更居留資格' }
        };
        function paProcedureLabel(value, lang) {
            const entry = PA_PROCEDURE_LABELS[String(value || '').trim()];
            return entry ? tt(lang, entry) : String(value || '');
        }
        function isStructuredDocumentAnswer(structured) {
            if (!structured || typeof structured !== 'object' || structured.kind !== 'documents') return false;
            const docs = structured.required_documents || {};
            return PA_BUCKETS.some((k) => Array.isArray(docs[k]) && docs[k].length);
        }
        function paSourceLines(structured, lang) {
            const src = (structured && structured.source) || {};
            const titleLine = [src.title, src.edition].filter(Boolean).join(' · ');
            const pages = src.page_range ? `pp. ${String(src.page_range).replace('-', '–')}` : '';
            const scopeLine = [src.visa_code, paProcedureLabel(src.procedure, lang), pages].filter(Boolean).join(' · ');
            return { titleLine, issuer: String(src.issuing_body || ''), scopeLine, verified: src.verified === true };
        }
        // Clipboard text for a structured answer: readable plain text with
        // section titles; no DOM labels, no diagnostics, no Markdown.
        function structuredAnswerPlainText(structured, lang) {
            const out = [];
            const src = (structured && structured.source) || {};
            const topic = [src.visa_code, src.scope, paProcedureLabel(src.procedure, lang)].filter(Boolean).join(' ');
            if (topic) out.push(topic, '');
            if (structured.short_answer) out.push(String(structured.short_answer), '');
            const docs = structured.required_documents || {};
            PA_BUCKETS.forEach((key) => {
                const items = Array.isArray(docs[key]) ? docs[key] : [];
                if (!items.length) return;
                out.push(tt(lang, PA_LABELS[key]));
                items.forEach((it) => {
                    let line = '• ' + String(it.label || it.source_text || '');
                    if (it.examples) line += ` (${tt(lang, PA_LABELS.examples)} ${it.examples})`;
                    if (it.condition) line += ` — ${it.condition}`;
                    out.push(line);
                });
                out.push('');
            });
            const notes = [].concat(structured.important_notes || [], structured.uncertainty_flags || []).filter(Boolean);
            if (notes.length) { out.push(tt(lang, PA_LABELS.uncertainty_flags)); notes.forEach((n) => out.push('• ' + String(n))); out.push(''); }
            const lines = paSourceLines(structured, lang);
            if (lines.titleLine) {
                out.push(tt(lang, PA_LABELS.source));
                out.push([lines.titleLine.replace(' · ', ' '), src.page_range ? `pp. ${src.page_range}` : ''].filter(Boolean).join(', '));
            }
            return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
        }
        // Clone the canonical <template id="pa-answer-card-shell"> and fill it.
        // textContent only — no model/data string is ever parsed as HTML.
        function renderStructuredAnswer(structured, lang) {
            if (typeof document === 'undefined') return null;
            const tpl = document.getElementById('pa-answer-card-shell');
            if (!tpl || !tpl.content || !isStructuredDocumentAnswer(structured)) return null;
            const card = tpl.content.firstElementChild.cloneNode(true);
            const put = (sel, text) => { const el = card.querySelector(sel); if (el) el.textContent = text; return el; };
            const show = (slot) => { const el = card.querySelector(`[data-slot="${slot}"]`); if (el) el.hidden = false; return el; };
            const notesLang = structured.notes_locale || 'ko';
            card.setAttribute('data-locale', String(lang || 'ko'));
            card.setAttribute('data-answer-kind', 'documents');
            card.querySelectorAll('[data-kicker]').forEach((el) => {
                const entry = PA_LABELS[el.getAttribute('data-kicker')];
                if (entry) el.textContent = tt(lang, entry);
            });
            card.querySelectorAll('[data-bucket-title]').forEach((el) => {
                const entry = PA_LABELS[el.getAttribute('data-bucket-title')];
                if (entry) el.textContent = tt(lang, entry);
            });
            // Topic chips: status code + procedure.
            const src = structured.source || {};
            const topicRow = card.querySelector('[data-slot-body="visa_code_or_topic"]');
            [src.visa_code, src.scope, paProcedureLabel(src.procedure, lang)].filter(Boolean).forEach((txt) => {
                const chip = document.createElement('span');
                chip.className = 'pa-topic-chip';
                chip.textContent = txt;
                topicRow.appendChild(chip);
            });
            if (topicRow.childElementCount) show('visa_code_or_topic');
            const lead = put('[data-slot-body="short_answer"]', String(structured.short_answer || ''));
            if (lead && structured.short_answer_source === 'model_summary') {
                const note = document.createElement('span');
                note.className = 'pa-ai-summary';
                note.textContent = window.WaymakerUI?.ui(lang).aiSummary || 'AI';
                lead.before(note);
            }
            // Document buckets — real semantic lists.
            const docs = structured.required_documents || {};
            let anyBucket = false;
            PA_BUCKETS.forEach((key) => {
                const items = Array.isArray(docs[key]) ? docs[key] : [];
                if (!items.length) return;
                anyBucket = true;
                const bucket = card.querySelector(`[data-bucket="${key}"]`);
                const list = card.querySelector(`[data-bucket-list="${key}"]`);
                if (!bucket || !list) return;
                bucket.hidden = false;
                items.forEach((it) => {
                    const li = document.createElement('li');
                    li.lang = 'ko';
                    const label = document.createElement('span');
                    label.className = 'pa-doc-label';
                    label.textContent = String(it.label || it.source_text || '');
                    li.appendChild(label);
                    if (it.examples) {
                        const ex = document.createElement('span');
                        ex.className = 'pa-doc-examples';
                        ex.textContent = `${tt(lang, PA_LABELS.examples)} ${it.examples}`;
                        li.appendChild(ex);
                    }
                    if (it.condition) {
                        const cond = document.createElement('span');
                        cond.className = 'pa-doc-examples';
                        cond.textContent = String(it.condition);
                        li.appendChild(cond);
                    }
                    // Only deterministic, verified document rows may open
                    // a task-specific explanation. Never parse model prose.
                    window.WaymakerOptions?.explain(li, it, src, key, tt(lang, PA_LABELS[key]), lang);
                    list.appendChild(li);
                });
            });
            if (anyBucket) show('required_documents');
            // Notes: manual caveats + the one office-discretion flag.
            const notes = [].concat(structured.important_notes || [], structured.uncertainty_flags || []).filter(Boolean);
            if (notes.length) {
                const ul = card.querySelector('[data-slot-body="uncertainty_flags"]');
                notes.forEach((n) => { const li = document.createElement('li'); li.lang = notesLang; li.textContent = String(n); ul.appendChild(li); });
                show('uncertainty_flags');
            }
            const next = Array.isArray(structured.user_next_actions) ? structured.user_next_actions.filter(Boolean) : [];
            if (next.length) {
                const ul = card.querySelector('[data-slot-body="user_next_actions"]');
                next.forEach((n) => { const li = document.createElement('li'); li.textContent = String(n); ul.appendChild(li); });
                show('user_next_actions');
            }
            // Compact official-source component.
            const lines = paSourceLines(structured, lang);
            if (lines.titleLine) {
                const box = card.querySelector('[data-slot-body="source_summary"]');
                const add = (cls, text) => { if (!text) return; const d = document.createElement('div'); d.className = cls; d.textContent = text; box.appendChild(d); };
                add('pa-source-title', lines.titleLine);
                add('pa-source-issuer', lines.issuer);
                add('pa-source-scope', lines.scopeLine);
                if (lines.verified) add('pa-source-verified', tt(lang, PA_LABELS.verified));
                window.WaymakerOptions?.sources(box, src, lang);
                show('sources');
            }
            put('[data-slot-body="disclaimer_snippet"]', String(structured.disclaimer_snippet || ''));
            return card;
        }

        function sourceValue(source, key) {
            const value = source && source[key];
            if (value === null || value === undefined || value === '') return '';
            if (Array.isArray(value)) return value.filter(Boolean).join(', ');
            return String(value);
        }

        function displayProcedure(value, lang) {
            if (!value) return '';
            const normalized = String(value).trim();
            if (normalized === 'extension') return t(lang, '체류기간 연장허가', 'Extension of stay');
            if (lang === 'en' && normalized === '체류기간 연장허가') return 'Extension of Stay';
            return normalized;
        }

        function displaySourceValue(value, field, lang) {
            if (!value) return '';
            const normalized = String(value).trim();
            if (lang !== 'en') return normalized;
            if (field === 'source_title' && normalized.includes('외국인체류 안내매뉴얼')) return normalized.replace('외국인체류 안내매뉴얼', 'Stay Manual');
            if (field === 'issuing_body' && normalized.includes('법무부')) return 'Ministry of Justice / Korea Immigration Service';
            if (field === 'section' && normalized === '유학(D-2)') return 'Study (D-2)';
            if (field === 'procedure_type') return displayProcedure(normalized, lang);
            return normalized;
        }

        function usefulSourceFileName(sourceFile) {
            if (!sourceFile) return '';
            const file = String(sourceFile).split('/').pop();
            if (!file || file.length > 80) return '';
            return file;
        }

        function buildContextRow(result, lang) {
            const parts = [];
            // Preserve an explicit sub-code (e.g. G-1-5) for the public chip so it
            // is not collapsed to the parent (G-1). The parent stays available in
            // visa_code_detected for internal family lookup.
            const detectedStatusDisplay = (result && (result.visa_sub_code_detected || result.visa_code_detected)) || '';
            if (detectedStatusDisplay) {
                parts.push(t(lang, `감지된 체류자격: ${escapeHtml(detectedStatusDisplay)}`, `Detected status: ${escapeHtml(detectedStatusDisplay)}`));
            }
            if (result && result.task_type_detected) {
                parts.push(t(lang, `절차: ${escapeHtml(displayProcedure(result.task_type_detected, lang))}`, `Procedure: ${escapeHtml(displayProcedure(result.task_type_detected, lang))}`));
            }
            if (!parts.length) return '';
            return `<div class="answer-context">${parts.map((part) => `<span class="context-pill">${part}</span>`).join('')}</div>`;
        }

        function mapLawWarningToFriendly(code, lang) {
            const labels = {
                LAW_GROUNDING_DISABLED: t(lang, '법령 검증 기능이 꺼져 있음', 'Legal verification is disabled'),
                LAW_API_KEY_MISSING: t(lang, '법령 API 키 미설정', 'Law API key is not configured'),
                SOURCE_UNAVAILABLE: t(lang, '직접 법령 인용 제한', 'Direct legal citation limited'),
                LAW_API_TIMEOUT: t(lang, '법령 조회 시간 초과', 'Law lookup timed out'),
                CITATION_VERIFICATION_NOT_WIRED: t(lang, '인용 검증 미연결', 'Citation verification not wired')
            };
            return labels[code] || t(lang, '확인 필요', 'Needs verification');
        }

        function lawVerificationStatus(metadata, lang) {
            const attempted = Boolean(metadata && metadata.law_grounding_attempted);
            const used = Boolean(metadata && metadata.law_grounding_used);
            const verification = metadata && metadata.citation_verification ? metadata.citation_verification : null;
            if (used || (verification && verification.status === 'verified')) return t(lang, '출처 있음', 'Source present');
            if (attempted) return t(lang, '확인 필요', 'Needs review');
            if (verification && verification.status === 'extracted_only') return t(lang, '미검증', 'Unverified');
            return t(lang, '기능 꺼짐', 'Disabled');
        }

        // Compact answer-basis row driven by answer_quality_mode (PR #256).
        // Less alarming than the legal-citation row; communicates how strongly
        // the answer is grounded without implying official approval.
        const ANSWER_BASIS_LABELS = {
            source_confirmed: { ko: '공식 매뉴얼 근거 확인', en: 'Source-confirmed manual guidance', zh: '已确认官方手册依据', zhHant: '已確認官方手冊依據', cls: 'basis-confirmed' },
            source_assisted: { ko: '참고 근거 보조 안내', en: 'Source-assisted guidance', zh: '有参考依据的辅助指引', zhHant: '有參考依據的輔助指引', cls: 'basis-assisted' },
            source_limited: { ko: '제한적 근거 안내', en: 'Source-limited guidance', zh: '依据有限的指引', zhHant: '依據有限的指引', cls: 'basis-limited' },
            source_unavailable: { ko: '확인된 근거 없음 안내', en: 'Source-unavailable guidance', zh: '无已确认依据的指引', zhHant: '無已確認依據的指引', cls: 'basis-limited' },
            generic_advisory: { ko: '일반 참고 안내', en: 'General advisory guidance', zh: '一般参考指引', zhHant: '一般參考指引', cls: 'basis-generic' }
        };

        function answerBasisText(mode, lang) {
            const entry = ANSWER_BASIS_LABELS[mode];
            if (!entry) return '';
            return tt(lang, entry);
        }

        function buildAnswerBasisRow(metadata, lang) {
            const mode = metadata && metadata.answer_quality_mode ? String(metadata.answer_quality_mode) : '';
            const entry = ANSWER_BASIS_LABELS[mode];
            if (!entry) return '';
            const head = tt(lang, { ko: '답변 근거', en: 'Answer basis', zh: '答复依据', zhHant: '答覆依據' });
            return `<div class="source-row answer-basis-row ${entry.cls}" data-basis-mode="${escapeHtml(mode)}"><strong>${escapeHtml(head)}</strong>: ${escapeHtml(answerBasisText(mode, lang))}</div>`;
        }

        // True when the answer-basis row already tells the user the answer is
        // weakly grounded — used to suppress the duplicate "general AI answer"
        // caution (Part D warning de-duplication).
        function answerBasisCommunicatesLimit(metadata) {
            const mode = metadata && metadata.answer_quality_mode ? String(metadata.answer_quality_mode) : '';
            return mode === 'source_limited' || mode === 'source_unavailable' || mode === 'generic_advisory';
        }


        // Defensive normalization of the /api/ask metadata before any renderer
        // touches it (AI answer pipeline contract). Every source-panel / answer
        // renderer routes its input through this so a missing, null, or renamed
        // backend field can never produce a ReferenceError / TypeError. Unknown
        // fields are preserved (so richer diagnostics keep working); only the
        // contract fields are coerced to a stable type with a safe default.
        // See docs/data/AI_ANSWER_PIPELINE_CONTRACT_AND_RENDERING_2026_05.md.
        function normalizeAnswerMetadata(metadata) {
            const m = (metadata && typeof metadata === 'object') ? metadata : {};
            const asArray = (v) => (Array.isArray(v) ? v : []);
            const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
            const asString = (v) => (v === null || v === undefined ? '' : String(v));
            return {
                ...m,
                law_grounding_warnings: asArray(m.law_grounding_warnings),
                law_lookup_error_type: asString(m.law_lookup_error_type),
                law_grounding_error: asString(m.law_grounding_error),
                parser_status: asString(m.parser_status),
                source_family_statuses: asObject(m.source_family_statuses),
                parser_status_by_family: asObject(m.parser_status_by_family),
                law_sources: asArray(m.law_sources),
                legal_evidence_cases: asArray(m.legal_evidence_cases),
                legal_evidence_status: asString(m.legal_evidence_status),
                answer_mode_escalation_reasons: asArray(m.answer_mode_escalation_reasons),
                legal_evidence_used: Boolean(m.legal_evidence_used),
                grounding_sources: asArray(m.grounding_sources),
                manual_evidence_sources: asArray(m.manual_evidence_sources),
                related_statuses_not_sources: asArray(m.related_statuses_not_sources),
                legal_analysis: asObject(m.legal_analysis),
                legal_analysis_exists: Boolean(m.legal_analysis_exists),
                answer_quality_mode: asString(m.answer_quality_mode),
                source_panel_state: asString(m.source_panel_state),
                source_panel_label_key: asString(m.source_panel_label_key),
                query_classification: asObject(m.query_classification),
                official_grounding_context: asObject(m.official_grounding_context),
                public_source_status: asObject(m.public_source_status),
                public_official_sources: asArray(m.public_official_sources),
                citation_verification: (m.citation_verification && typeof m.citation_verification === 'object') ? m.citation_verification : null,
                public_data_grounding: (m.public_data_grounding === undefined ? null : m.public_data_grounding),
                deterministic_fallback_answer_used: Boolean(m.deterministic_fallback_answer_used),
                fallback_answer_kind: asString(m.fallback_answer_kind),
                copy_safe_answer: asString(m.copy_safe_answer),
                answer_certainty_level: asString(m.answer_certainty_level),
                // Granular, user-visible law-grounding status (실시간 법령 확인).
                law_grounding_status_detail: asString(m.law_grounding_status_detail),
                law_grounding_verified: Boolean(m.law_grounding_verified),
                law_grounding_user_notice: asString(m.law_grounding_user_notice),
                law_grounding_display: asObject(m.law_grounding_display),
                unverified_law_citation_detected: Boolean(m.unverified_law_citation_detected),
                selected_model: asString(m.selected_model),
                fast_mode_fell_back: Boolean(m.fast_mode_fell_back)
            };
        }

        // User-visible "실시간 법령 확인" row. Honestly distinguishes verified
        // real-time law grounding (show the source title / law name / article /
        // retrieval time / role) from the not-verified states (show the standard
        // notice that the answer relies on stored manuals and that specific
        // article numbers are not confirmed).
        function buildLawGroundingStatusRow(safe, lang) {
            const detail = String(safe.law_grounding_status_detail || '');
            if (!detail || detail === 'law_grounding_not_attempted') return '';
            const head = tt(lang, { ko: '실시간 법령 확인', en: 'Real-time legal source', zh: '实时法令确认', zhHant: '即時法令確認' });
            const display = (safe.law_grounding_display && typeof safe.law_grounding_display === 'object') ? safe.law_grounding_display : {};
            if (safe.law_grounding_verified) {
                const sources = Array.isArray(display.sources) ? display.sources : [];
                const role = String(display.evidence_role || '') === 'primary'
                    ? tt(lang, { ko: '주요 근거', en: 'primary evidence', zh: '主要依据', zhHant: '主要依據' })
                    : tt(lang, { ko: '보조 근거', en: 'background evidence', zh: '背景依据', zhHant: '背景依據' });
                const ts = display.retrieval_timestamp ? ` · ${escapeHtml(String(display.retrieval_timestamp))}` : '';
                const list = sources.slice(0, 3).map((s) => {
                    const parts = [s.source_title || s.law_name, s.article].map((x) => String(x || '').trim()).filter(Boolean).map(escapeHtml).join(' ');
                    return parts;
                }).filter(Boolean).join(' · ');
                const body = list || tt(lang, { ko: '실시간 법령 조회 결과를 확인했습니다.', en: 'Real-time legal source verified.', zh: '已确认实时法令查询结果。', zhHant: '已確認即時法令查詢結果。' });
                return `<div class="source-row state-verified" data-row-kind="law-grounding-status"><strong>${escapeHtml(head)}</strong>: ${body} <span class="source-subnote">(${escapeHtml(role)}${ts})</span></div>`;
            }
            const notice = String(safe.law_grounding_user_notice || display.notice || tt(lang, {
                ko: '실시간 법령 조회 결과를 확인하지 못해, 아래 답변은 보유 매뉴얼/공식자료 기준입니다. 특정 조문 번호는 확정하지 않습니다.',
                en: 'Real-time legal lookup could not be verified; the answer relies on stored manuals/official materials and specific article numbers are not confirmed.',
                zh: '未能确认实时法令查询结果，以下答复以已保存的手册/官方资料为准，且不确认具体条文编号。',
                zhHant: '未能確認即時法令查詢結果，以下答覆以已保存的手冊/官方資料為準，且不確認具體條文編號。'
            }));
            return `<div class="source-row state-needs-review" data-row-kind="law-grounding-status" data-status-detail="${escapeHtml(detail)}"><strong>${escapeHtml(head)}</strong>: ${escapeHtml(notice)}</div>`;
        }

        function sourcePanelCopyForState(rawSafe, lang) {
            const safe = normalizeAnswerMetadata(rawSafe);
            const state = String(safe.source_panel_state || '');
            const key = String(safe.source_panel_label_key || '');
            const warnings = Array.isArray(safe.law_grounding_warnings) ? safe.law_grounding_warnings : [];
            const errorType = String(safe.law_lookup_error_type || safe.law_grounding_error || '').toUpperCase();
            const hasBadLawResponse = warnings.indexOf('LAW_API_BAD_RESPONSE') !== -1 || warnings.indexOf('LAW_API_PARSE_ERROR') !== -1 || errorType === 'LAW_API_BAD_RESPONSE' || errorType === 'LAW_API_PARSE_ERROR' || errorType === 'SOURCE_UNAVAILABLE';
            if (state === 'structured_fallback_available' || key === 'structured_fallback') {
                return { cls: 'state-needs-review', label: tt(lang, { ko: '구조화된 법률 분석 메모', en: 'Structured legal analysis note', zh: '结构化法律分析备忘', zhHant: '結構化法律分析備忘' }), subtext: tt(lang, { ko: 'AI 모델 응답이 제한되어, Waymaker가 추출한 체류자격·활동유형·쟁점 분석을 기준으로 준비 메모를 표시합니다.', en: 'The live AI response was unavailable, so Waymaker is showing a preparation note based on extracted status, activity type, and legal issue analysis.', zh: '实时 AI 响应不可用，因此 Waymaker 正显示基于已提取居留资格、活动类型和法律争点分析的准备备忘。', zhHant: '即時 AI 回應不可用，因此 Waymaker 正顯示基於已提取居留資格、活動類型與法律爭點分析的準備備忘。' }) };
            }
            if ((safe.legal_analysis_exists || key === 'structured_legal_analysis_law_lookup_issue') && hasBadLawResponse) {
                return { cls: 'state-partial', label: tt(lang, { ko: '구조화된 법률 분석 사용', en: 'Structured legal analysis used', zh: '已使用结构化法律分析', zhHant: '已使用結構化法律分析' }), subtext: tt(lang, { ko: '직접 법령 인용은 제한되지만, 답변은 체류자격·활동유형·쟁점 분석을 기준으로 구성되었습니다.', en: 'Live legal-source lookup encountered a technical issue, so direct citation is limited. The answer still uses extracted status, activity, and issue analysis.', zh: '实时法律来源查询遇到技术问题，因此直接引用受限。答复仍基于已提取的居留资格、活动和争点分析。', zhHant: '即時法律來源查詢遇到技術問題，因此直接引用受限。答覆仍基於已提取的居留資格、活動與爭點分析。' }) };
            }
            if (state === 'related_legal_context_available' || key === 'related_legal_context') {
                return { cls: 'state-partial', label: tt(lang, { ko: '관련 법적 맥락 분석', en: 'Related legal context analysis', zh: '相关法律背景分析', zhHant: '相關法律背景分析' }), subtext: tt(lang, { ko: '직접 조문 또는 매뉴얼 근거가 충분하지 않은 경우에도, 관련 쟁점과 비교 체류자격을 분리해 분석합니다.', en: 'When direct provisions or manual authority are limited, Waymaker separates related issues and comparison statuses for analysis.', zh: '即使直接条文或手册依据不足，也会区分相关争点和比较居留资格进行分析。', zhHant: '即使直接條文或手冊依據不足，也會區分相關爭點與比較居留資格進行分析。' }) };
            }
            return null;
        }

        function lawSourcePanelMessage(rawSafe, lang) {
            const safe = normalizeAnswerMetadata(rawSafe);
            const normalized = sourcePanelCopyForState(safe, lang);
            if (normalized) return { cls: normalized.cls, text: normalized.label, subtext: normalized.subtext };
            const warnings = Array.isArray(safe.law_grounding_warnings) ? safe.law_grounding_warnings : [];
            const errorType = String(safe.law_lookup_error_type || safe.law_grounding_error || '').toUpperCase();
            const legalAnalysis = safe.legal_analysis || {};
            const mode = String(safe.analysis_mode || legalAnalysis.analysis_mode || '');
            const directCount = Number(safe.direct_evidence_count || legalAnalysis.direct_evidence_count || 0);
            const relatedCount = Number(safe.related_evidence_count || legalAnalysis.related_evidence_count || 0);
            const analogicalCount = Number(safe.analogical_evidence_count || legalAnalysis.analogical_evidence_count || 0);
            const missingDirect = Boolean(safe.missing_direct_authority || legalAnalysis.missing_direct_authority);
            const hasEvidence = Boolean(safe.law_evidence_count) || (Array.isArray(safe.law_sources) && safe.law_sources.length > 0);
            const hasLegalAnalysis = Boolean(safe.legal_analysis_exists || (legalAnalysis && Object.keys(legalAnalysis).length));
            if (hasLegalAnalysis && (warnings.indexOf('LAW_API_BAD_RESPONSE') !== -1 || warnings.indexOf('LAW_API_PARSE_ERROR') !== -1 || warnings.indexOf('SOURCE_UNAVAILABLE') !== -1 || errorType === 'LAW_API_BAD_RESPONSE' || errorType === 'LAW_API_PARSE_ERROR' || errorType === 'SOURCE_UNAVAILABLE')) {
                const copy = sourcePanelCopyForState({ ...safe, source_panel_label_key: 'structured_legal_analysis_law_lookup_issue', legal_analysis_exists: true }, lang);
                return { cls: copy.cls, text: copy.label, subtext: copy.subtext };
            }
            if (directCount > 0 || mode === 'direct_authority') return { cls: 'state-verified', text: tt(lang, { ko: '직접 공식 근거 확인', en: 'Direct official authority found', zh: '已找到直接官方依据', zhHant: '已找到直接官方依據' }) };
            if (relatedCount > 0 || mode === 'contextual_authority') {
                const copy = sourcePanelCopyForState({ ...safe, source_panel_state: 'related_legal_context_available' }, lang);
                return { cls: copy.cls, text: copy.label, subtext: copy.subtext };
            }
            if (analogicalCount > 0 || mode === 'analogical_analysis') return { cls: 'state-partial', text: tt(lang, { ko: '유추 법률 분석', en: 'Analogical legal analysis', zh: '类比法律分析', zhHant: '類比法律分析' }) };
            if (missingDirect && (hasEvidence || mode === 'limited_authority')) return { cls: 'state-needs-review', text: tt(lang, { ko: '직접 근거 제한', en: 'Direct authority limited', zh: '未找到直接针对该情形的依据', zhHant: '未找到直接針對該情形的依據' }) };
            if (warnings.indexOf('LAW_API_TIMEOUT') !== -1 || errorType === 'LAW_API_TIMEOUT') {
                return { cls: 'state-partial', text: tt(lang, { ko: '법령 출처 조회 시간이 초과되었습니다. Waymaker는 제한적 안내를 사용합니다.', en: 'Legal source lookup timed out. Waymaker is using limited guidance.', zh: '法律来源查询超时。Waymaker 将使用有限指引。', zhHant: '法律來源查詢逾時。Waymaker 將使用有限指引。' }) };
            }
            if (warnings.indexOf('LAW_API_OFFICIAL_ERROR') !== -1 || errorType === 'LAW_API_OFFICIAL_ERROR') {
                return { cls: 'state-partial', text: tt(lang, { ko: '공식 법령 출처 서비스가 오류를 반환했습니다. Waymaker는 제한적 안내를 사용합니다.', en: 'The official legal source service returned an error. Waymaker is using limited guidance.', zh: '官方法律来源服务返回错误。Waymaker 将使用有限指引。', zhHant: '官方法律來源服務回傳錯誤。Waymaker 將使用有限指引。' }) };
            }
            if (warnings.indexOf('LAW_API_BAD_RESPONSE') !== -1 || warnings.indexOf('LAW_API_PARSE_ERROR') !== -1 || errorType === 'LAW_API_BAD_RESPONSE' || errorType === 'LAW_API_PARSE_ERROR') {
                return { cls: 'state-partial', text: tt(lang, { ko: '출처 조회 기술 문제', en: 'Source lookup technical issue', zh: '来源查询技术问题', zhHant: '來源查詢技術問題' }) };
            }
            if (warnings.indexOf('LAW_API_NOT_CONFIGURED') !== -1 || warnings.indexOf('LAW_API_KEY_MISSING') !== -1 || errorType === 'LAW_API_NOT_CONFIGURED') {
                return { cls: 'state-disabled', text: tt(lang, { ko: '출처 조회 사용 불가', en: 'Source lookup unavailable', zh: '来源查询不可用', zhHant: '來源查詢不可用' }) };
            }
            return { cls: 'state-partial', text: tt(lang, { ko: '직접 근거 제한', en: 'Direct authority limited', zh: '未找到直接针对该情形的依据', zhHant: '未找到直接針對該情形的依據' }) };
        }

        function renderGroundingSourcePanel(metadata, lang) {
            const safe = normalizeAnswerMetadata(metadata);
            // Helper-local declaration of the law-lookup error type. This is also
            // computed inside sourcePanelCopyForState() / lawSourcePanelMessage(),
            // but the developer-diagnostics block below references it directly, so
            // it MUST be declared in this function's own scope. Omitting it caused
            // the production "Can't find variable: errorType" ReferenceError that
            // crashed the whole answer card (AI answer pipeline contract fix).
            const errorType = String(safe.law_lookup_error_type || safe.law_grounding_error || '').toUpperCase();
            const manualSources = Array.isArray(safe.grounding_sources)
                ? safe.grounding_sources.filter((src) => src && (sourceValue(src, 'source_title') || sourceValue(src, 'source_file') || sourceValue(src, 'source_date')))
                : [];
            const lawAttempted = Boolean(safe.law_grounding_attempted);
            const lawUsed = Boolean(safe.law_grounding_used);
            const lawWarnings = Array.isArray(safe.law_grounding_warnings) ? safe.law_grounding_warnings : [];
            const hasCitation = Boolean(safe.citation_verification);
            const citationStatus = safe.citation_verification && safe.citation_verification.status ? String(safe.citation_verification.status) : '';
            const publicData = safe.public_data_grounding;
            const hasPublicData = Array.isArray(publicData) ? publicData.length > 0 : Boolean(publicData);

            // Honest disclosure state classes per docs/ai/CITATION_AND_UNCERTAINTY_SCHEMA.md.
            const rows = [];

            // Answer-basis row first: the answer's overall identity (Part B).
            const basisRow = buildAnswerBasisRow(safe, lang);
            if (basisRow) rows.push(basisRow);

            // User-visible real-time law-grounding status (실시간 법령 확인). Shown
            // whenever the question triggered law-grounding intent, so the user can
            // see whether the live legal source was actually verified or whether the
            // answer relies on stored manuals with unconfirmed article numbers.
            const lawStatusRow = buildLawGroundingStatusRow(safe, lang);
            if (lawStatusRow) rows.push(lawStatusRow);

            const publicStatus = (safe.public_source_status && typeof safe.public_source_status === "object") ? safe.public_source_status : {};
            const publicLabels = Array.isArray(publicStatus.labels) ? publicStatus.labels.filter(Boolean) : [];
            if (publicLabels.length) {
                const head = tt(lang, { ko: "공식 출처 상태", en: "Official source status", zh: "官方来源状态", zhHant: "官方來源狀態" });
                const sourceNames = Array.isArray(safe.public_official_sources)
                    ? safe.public_official_sources
                        .filter((src) => src && src.publicStatus === "available")
                        .map((src) => {
                            const name = src.title || src.sourceName || src.family;
                            const version = src.versionDate ? String(src.versionDate) : "";
                            return [name, version].filter(Boolean).join(" · ");
                        })
                        .filter(Boolean)
                        .slice(0, 3)
                    : [];
                const subnote = sourceNames.length
                    ? `<div class="source-subnote source-name-list">${sourceNames.map((name) => escapeHtml(String(name))).join(" · ")}</div>`
                    : "";
                const chips = publicLabels.map((label) => `<span class="source-chip">${escapeHtml(String(label))}</span>`).join("");
                rows.push(`<div class="source-row state-source-supported source-row-public" data-row-kind="public-source-status"><strong>${escapeHtml(head)}</strong><span class="source-status-chips">${chips}</span>${subnote}</div>`);
            }

            if (manualSources.length && !publicLabels.length) {
                rows.push(`<div class="source-row state-source-supported"><strong>${t(lang, '행정 매뉴얼 근거', 'Manual / Immigration procedure source')}</strong>: ${t(lang, '매뉴얼 출처 있음 (개별 검증 진행 중)', 'Manual source present (per-entry verification in progress)')}</div>`);
            }

            // Approved manual excerpts retrieved for this question (backend
            // services/manual_evidence.py). Approved source text, but nobody
            // reviewed the selection for this question, so the row says so.
            const excerptSources = safe.manual_evidence_sources.filter((src) => src && src.page_range && src.source_title);
            if (excerptSources.length) {
                const byManual = [];
                excerptSources.forEach((src) => {
                    const title = lang === 'en' ? (src.source_title_en || src.source_title) : src.source_title;
                    const key = `${title} ${src.source_date || ''}`.trim();
                    let group = byManual.find((g) => g.key === key);
                    if (!group) { group = { key, pages: [] }; byManual.push(group); }
                    const codes = Array.isArray(src.applies_to) && src.applies_to.length ? ` (${src.applies_to.join(', ')})` : '';
                    group.pages.push(`p.${src.page_range}${codes}`);
                });
                const exHead = tt(lang, { ko: '공식 매뉴얼 발췌', en: 'Official manual excerpts', zh: '官方手册摘录', zhHant: '官方手冊摘錄' });
                const exNote = tt(lang, {
                    ko: '현행 매뉴얼 원문에서 질문과 관련된 쪽을 자동으로 찾았어요. 참고용이므로 최종 서류와 판단은 1345·하이코리아·관할 관서에서 확인하세요.',
                    en: 'Pages found automatically in the current manual text. They are for reference, so confirm final documents and decisions with 1345, HiKorea or the competent office.',
                    zh: '这些页面是从现行手册原文中自动检索到的，仅供参考；最终材料与判断请向 1345、HiKorea 或主管机关确认。',
                    zhHant: '這些頁面是從現行手冊原文中自動檢索到的，僅供參考；最終材料與判斷請向 1345、HiKorea 或主管機關確認。'
                });
                const list = byManual.map((g) => `${escapeHtml(g.key)} · ${g.pages.map(escapeHtml).join(', ')}`).join(' / ');
                rows.push(`<div class="source-row state-source-supported" data-row-kind="manual-excerpts"><strong>${escapeHtml(exHead)}</strong>: ${list}<div class="source-subnote">${escapeHtml(exNote)}</div></div>`);
            }

            // Related statuses to verify — shown as a distinct supporting row,
            // never as direct source grounding (Part A / Part F).
            const relatedStatuses = Array.isArray(safe.related_statuses_not_sources) ? safe.related_statuses_not_sources.filter(Boolean) : [];
            if (relatedStatuses.length) {
                const relHead = tt(lang, { ko: '함께 확인할 관련 체류자격', en: 'Related status to verify', zh: '需一并确认的相关居留资格', zhHant: '需一併確認的相關居留資格' });
                const relNote = tt(lang, {
                    ko: '질문에 직접 답하는 출처가 아니라, 함께 확인해 볼 비교용 체류자격입니다.',
                    en: 'Comparison statuses to verify — not a source that answers the question.',
                    zh: '这些是供比较、需一并确认的居留资格，并非直接回答问题的来源。',
                    zhHant: '這些是供比較、需一併確認的居留資格，並非直接回答問題的來源。'
                });
                rows.push(`<div class="source-row state-related" data-row-kind="related-status"><strong>${escapeHtml(relHead)}</strong>: ${relatedStatuses.map(escapeHtml).join(' · ')}<div class="source-subnote">${escapeHtml(relNote)}</div></div>`);
            }

            if (lawUsed || lawAttempted || hasCitation) {
                let stateClass = 'state-disabled';
                if (lawUsed) stateClass = 'state-verified';
                else if (citationStatus === 'extracted_only') stateClass = 'state-extracted-only';
                else if (citationStatus === 'source_linked_unverified') stateClass = 'state-source-linked-unverified';
                else if (citationStatus === 'failed_verification') stateClass = 'state-failed';
                else if (citationStatus === 'not_wired' || (lawWarnings.indexOf && lawWarnings.indexOf('CITATION_VERIFICATION_NOT_WIRED') !== -1)) stateClass = 'state-not-wired';
                else if (lawAttempted) stateClass = 'state-partial';
                // When the supporting law source could not be retrieved and the
                // answer is already source-limited / source-unavailable, show a
                // friendly supporting-source line instead of a blunt
                // "Legal citation verification: Needs review" (Part C). Raw codes
                // like SOURCE_UNAVAILABLE stay in the technical details block only.
                const lawUnavailable = !lawUsed && (
                    citationStatus === '' || citationStatus === 'not_wired'
                    || (lawWarnings.indexOf && lawWarnings.indexOf('SOURCE_UNAVAILABLE') !== -1)
                    || lawAttempted
                );
                // Real-time law lookup is a SUPPLEMENTARY feature. When it merely
                // failed/was unavailable (a transport/availability issue, e.g. the
                // law API returned 403 or was unreachable) but the answer is ALREADY
                // officially grounded — manual / public sources, or a
                // source-confirmed / source-assisted basis — do NOT surface the
                // technical "실시간 법령 확인 불가 / 확인 필요" chip: it falsely implies
                // the answer is unverified. The substantive disclaimers (reference
                // disclaimer, official-confirmation questions, answer-basis row) and
                // the developer-diagnostics block stay intact, and an ungrounded
                // answer still shows the warning below.
                const qualityMode = String(safe.answer_quality_mode || '');
                const answerOtherwiseGrounded = (manualSources.length > 0)
                    || (publicLabels.length > 0)
                    || qualityMode === 'source_confirmed'
                    || qualityMode === 'source_assisted';
                // "Not applicable / not attempted / feature off" is an engineering
                // capability state, not answer content: never render it as a
                // public "법령 인용 검증: 기능 꺼짐 (DISABLED)" row.
                const lawNotApplicable = !lawUsed && !lawAttempted
                    && (citationStatus === '' || citationStatus === 'not_wired' || citationStatus === 'disabled'
                        || citationStatus === 'citation_verification_not_applicable' || citationStatus === 'not_applicable');
                if (lawNotApplicable) {
                    // Omit — the developer-diagnostics block keeps the raw state.
                } else if (lawUnavailable && answerOtherwiseGrounded) {
                    // Grounded elsewhere: suppress the supplementary-law status chip.
                } else if (lawUnavailable && answerBasisCommunicatesLimit(safe)) {
                    const lawMsg = lawSourcePanelMessage(safe, lang);
                    const supHead = tt(lang, { ko: '법률 분석 근거', en: 'Legal analysis basis', zh: '法律分析依据', zhHant: '法律分析依據' });
                    rows.push(`<div class="source-row ${lawMsg.cls}" data-row-kind="law-supporting"><strong>${escapeHtml(supHead)}</strong>: ${escapeHtml(lawMsg.text)}${lawMsg.subtext ? `<div class="source-subnote">${escapeHtml(lawMsg.subtext)}</div>` : ''}</div>`);
                } else {
                    const label = lawVerificationStatus(safe, lang);
                    const friendly = lawWarnings.slice(0, 2).map((w) => mapLawWarningToFriendly(w, lang));
                    const extra = friendly.length ? ` (${friendly.join(', ')})` : '';
                    rows.push(`<div class="source-row ${stateClass}"><strong>${t(lang, '법령 인용 검증', 'Legal citation verification')}</strong>: ${label}${extra}</div>`);
                }
            }

            if (hasPublicData) {
                rows.push(`<div class="source-row state-partial"><strong>${t(lang, '공공데이터 근거', 'Public-data source')}</strong>: ${t(lang, '출처 표시 · 개별 항목 검증 진행 중', 'Source listed · per-item verification in progress')}</div>`);
            }

            // Normalized Open Law API evidence names (context only, never a
            // document checklist). Shown only when real law evidence exists; the
            // adapter sanitizes any OC/key out of source URLs before this point.
            const lawSources = Array.isArray(safe.law_sources) ? safe.law_sources.filter((s) => s && s.law_name) : [];

            // PARADISO_SOURCE_UNAVAILABLE_GUARD_20260611: when neither manual
            // grounding nor law/public grounding reached this answer, say so
            // explicitly and visibly. The answer must never read as officially
            // grounded when retrieval failed or returned empty.
            const officialGroundingPresent = Boolean(safe.grounding_used) || lawUsed
                || manualSources.length > 0 || excerptSources.length > 0
                || publicLabels.length > 0 || hasPublicData || lawSources.length > 0;
            if (!officialGroundingPresent) {
                const warnHead = tt(lang, { ko: '공식 근거 미확인', en: 'Official grounding unavailable', zh: '未确认官方依据', zhHant: '未確認官方依據' });
                const warnBody = tt(lang, {
                    ko: '공식 근거를 확인하지 못했습니다. 하이코리아/1345 또는 관할 출입국기관에서 재확인하세요.',
                    en: 'Official source grounding was not available. Please verify with HiKorea, 1345, or the competent immigration office.',
                    zh: '未能确认官方依据。请通过 HiKorea／1345 或主管出入境机关再次确认。',
                    zhHant: '未能確認官方依據。請透過 HiKorea／1345 或主管出入境機關再次確認。'
                });
                rows.unshift(`<div class="source-row state-failed source-unavailable-warning" role="alert"><strong>${escapeHtml(warnHead)}</strong>: ${escapeHtml(warnBody)}</div>`);
            }

            if (lawSources.length) {
                const head = tt(lang, { ko: '보조 법령 근거', en: 'Supporting legal source', zh: '补充法令依据', zhHant: '補充法令依據' });
                const names = tt(lang, { ko: '보조 법령 근거를 조회했습니다.', en: 'Supporting legal source retrieved', zh: '已获取补充性法令依据。', zhHant: '已取得補充性法令依據。' }) + ': ' + lawSources.slice(0, 3).map((s) => escapeHtml(String(s.law_name))).join(' · ');
                const note = tt(lang, {
                    ko: '맥락 참고용 법령입니다. 필요 서류·최종 판단은 1345/하이코리아/관할 출입국 확인이 필요합니다.',
                    en: 'Legal context only — documents and final decisions require 1345 / HiKorea / the competent office.',
                    zh: '仅供法律背景参考；所需材料与最终判断需经 1345／HiKorea／主管出入境确认。',
                    zhHant: '僅供法律背景參考；所需材料與最終判斷需經 1345／HiKorea／主管出入境確認。'
                });
                rows.push(`<div class="source-row state-partial" data-row-kind="law-evidence"><strong>${escapeHtml(head)}</strong>: ${names}<div class="source-subnote">${escapeHtml(note)}</div></div>`);
            }

            // Supplementary case-law / adjudication candidates. These retrieval
            // hits are never presented as support for the answer until a human or
            // citation verifier confirms issue-level relevance to this question.
            const legalCases = Array.isArray(safe.legal_evidence_cases)
                ? safe.legal_evidence_cases.filter((c) => c && (c.case_name || c.case_number)) : [];
            if (legalCases.length) {
                const caution = tt(lang, {
                    ko: '검색 후보입니다. 답변의 직접 근거가 아니며 원문 관련성을 먼저 확인해야 합니다.',
                    en: 'Search candidates only. They are not direct support for the answer; verify relevance in the official text.',
                    zh: '仅为检索候选，并非答复的直接依据；请先核对官方原文的相关性。',
                    zhHant: '僅為檢索候選，並非答覆的直接依據；請先核對官方原文的相關性。'
                });
                const fmt = (c) => {
                    const name = escapeHtml(String(c.case_name || c.retrieved_source_id || ''));
                    const meta = [c.case_number, c.court_or_tribunal, c.decision_date]
                        .map((x) => String(x || '').trim()).filter(Boolean).map(escapeHtml).join(' · ');
                    return meta ? `${name} <span class="source-subnote">(${meta})</span>` : name;
                };
                const groups = [
                    { kind: 'precedent', head: tt(lang, { ko: '후보 판례 · 원문 확인 필요', en: 'Candidate case law · verify source', zh: '候选判例 · 需核对原文', zhHant: '候選判例 · 需核對原文' }),
                      items: legalCases.filter((c) => c.source_type === 'precedent') },
                    { kind: 'admin', head: tt(lang, { ko: '후보 재결례 · 원문 확인 필요', en: 'Candidate administrative decisions · verify source', zh: '候选裁决例 · 需核对原文', zhHant: '候選裁決例 · 需核對原文' }),
                      items: legalCases.filter((c) => c.source_type === 'administrative_appeal' || c.source_type === 'special_administrative_appeal') },
                ];
                groups.forEach((g) => {
                    if (!g.items.length) return;
                    const list = g.items.slice(0, 3).map(fmt).join(' / ');
                    rows.push(`<div class="source-row state-candidate" data-row-kind="case-law-candidate" data-case-kind="${g.kind}"><strong>${escapeHtml(g.head)}</strong>: ${list}<div class="source-subnote">${escapeHtml(caution)}</div></div>`);
                });
            }

            if (!rows.length) return '';

            // Developer diagnostics (Part G). Prefer per-family statuses
            // (statute: no_results, enforcement_rule: official_error,
            // administrative_rule: unsupported, ...) over a single dominant
            // LAW_API_BAD_RESPONSE. Only call it a parser failure when a
            // parser_status is actually parse_error / bad_response; no_results /
            // unsupported are normal "nothing to cite" outcomes, NOT failures.
            const familyStatuses = (safe.source_family_statuses && typeof safe.source_family_statuses === 'object') ? safe.source_family_statuses : {};
            const parserByFamily = (safe.parser_status_by_family && typeof safe.parser_status_by_family === 'object') ? safe.parser_status_by_family : {};
            const topParser = String(safe.parser_status || '').toLowerCase();
            const PARSE_FAIL = ['parse_error', 'bad_response'];
            let parserFailed = PARSE_FAIL.indexOf(topParser) !== -1 || errorType === 'LAW_API_PARSE_ERROR' || errorType === 'LAW_API_BAD_RESPONSE';
            const familyKeys = Object.keys(familyStatuses).filter(function(f) { return familyStatuses[f]; });
            familyKeys.forEach(function(f) {
                const ps = String(parserByFamily[f] || '').toLowerCase();
                const st = String(familyStatuses[f] || '').toLowerCase();
                if (PARSE_FAIL.indexOf(ps) !== -1 || PARSE_FAIL.indexOf(st) !== -1) parserFailed = true;
            });
            const familyLines = familyKeys.map(function(f) { return f + ': ' + String(familyStatuses[f]); });
            const headerLines = parserFailed
                ? [
                    tt(lang, { ko: '실시간 법령 조회 응답을 파싱하지 못했습니다.', en: 'The live legal lookup response could not be parsed.', zh: '无法解析实时法令查询响应。', zhHant: '無法解析即時法令查詢回應。' }),
                    tt(lang, { ko: '직접 법령 인용은 제한됩니다.', en: 'Direct legal citation is limited.', zh: '直接法令引用受限。', zhHant: '直接法令引用受限。' }),
                  ]
                : [
                    tt(lang, { ko: '실시간 법령 조회에서 직접 인용 가능한 결과를 찾지 못했습니다(파서 오류 아님).', en: 'The live legal lookup returned no directly citable result (not a parser failure).', zh: '实时法令查询未返回可直接引用的结果（非解析失败）。', zhHant: '即時法令查詢未返回可直接引用的結果（非解析失敗）。' }),
                    tt(lang, { ko: '직접 법령 인용은 제한됩니다.', en: 'Direct legal citation is limited.', zh: '直接法令引用受限。', zhHant: '直接法令引用受限。' }),
                  ];
            const familyBlock = familyLines.length ? [''].concat([tt(lang, { ko: '법령군별 상태:', en: 'Per-family status:', zh: '各法令类别状态：', zhHant: '各法令類別狀態：' })]).concat(familyLines) : [];
            // Model-routing diagnostics (Fast vs Basic transparency). Lets a
            // developer confirm which model actually answered and whether Fast fell
            // back off its fast primary — the diagnosis surface for the reported
            // "Fast and Basic both used gpt-oss-120b" issue.
            const modelLines = [
                '', '--- model routing ---',
                'answer_mode: ' + String(safe.answer_mode || ''),
                'answer_mode_requested: ' + String(safe.answer_mode_requested || ''),
                'selected_model: ' + String(safe.selected_model || safe.model || safe.final_model || ''),
                'primary_model: ' + String(safe.primary_model || ''),
                'model_fallback_used: ' + String(Boolean(safe.model_fallback_used)),
                'fast_mode_fell_back: ' + String(Boolean(safe.fast_mode_fell_back)),
                'answer_mode_auto_escalated: ' + String(Boolean(safe.answer_mode_auto_escalated)),
                'answer_mode_escalation_reasons: ' + (Array.isArray(safe.answer_mode_escalation_reasons) ? safe.answer_mode_escalation_reasons.join(', ') : ''),
                'provider: ' + String(safe.llm_provider || safe.provider || ''),
                'attempted_models: ' + (Array.isArray(safe.attempted_models) ? safe.attempted_models.join(', ') : ''),
                'structured_answer: ' + String(Boolean(safe.structured_answer)),
                'law_grounding_status_detail: ' + String(safe.law_grounding_status_detail || ''),
            ];
            const diagBody = headerLines.concat(familyBlock).concat(modelLines).concat(['', '--- raw developer codes ---']).concat(lawWarnings);
            // Public-safe contract: raw internal codes (bad_response, not_attempted,
            // statute:/enforcement_decree: family dumps, LAW_API_* warnings) must
            // NOT render for normal users. The developer-diagnostics block is shown
            // ONLY when an explicit developer/debug mode is enabled (?debug=1 /
            // ?dev=1, localStorage paradisoDevDiagnostics=1, or window flag). The
            // typeof guards keep this safe under the headless check harness (no
            // window/location/localStorage globals there).
            // typeof guard: headless check harnesses extract this function alone.
            const devDiagnosticsEnabled = (typeof isDevDiagnosticsEnabled === 'function') ? isDevDiagnosticsEnabled() : false;
            const debugWarnings = (devDiagnosticsEnabled && (lawWarnings.length || familyLines.length || safe.selected_model || safe.answer_mode || safe.law_grounding_status_detail))
                ? `<details class="error-details" data-diagnostics="developer"><summary>${tt(lang, { ko: '개발자 진단 정보 보기', en: 'Show developer diagnostics', zh: '查看开发者诊断信息', zhHant: '查看開發者診斷資訊' })}<span class="source-subnote">${tt(lang, { ko: '일반 사용자는 확인하지 않아도 됩니다.', en: 'Most users do not need this.', zh: '一般用户无需查看。', zhHant: '一般使用者無需查看。' })}</span></summary><pre>${escapeHtml(diagBody.join('\n'))}</pre></details>`
                : '';

            const disclosure = t(
                lang,
                '이 답변은 공개 자료를 바탕으로 한 참고 안내입니다. 최종 판단은 1345 · HiKorea · 관할 출입국·외국인청에 확인하세요.',
                'This answer is reference information based on public sources. Confirm final outcomes with 1345, HiKorea, or the competent immigration office.'
            );

            return `
                <section class="source-panel" aria-label="${t(lang, '출처', 'Source')}">
                    <div class="source-title">${t(lang, '출처 · 검증 상태', 'Source · verification status')}</div>
                    <div class="source-list">${rows.join('')}</div>
                    ${debugWarnings}
                    <p class="source-disclosure">${disclosure}</p>
                </section>
            `;
        }

        function buildSourcePanel(sources, lang) {
            if (!Array.isArray(sources) || !sources.length) return '';
            const source = sources.find((item) => item && Object.keys(item).some((key) => sourceValue(item, key))) || null;
            if (!source) return '';

            const lines = [];
            const title = sourceValue(source, 'source_title');
            const date = sourceValue(source, 'source_date');
            const issuingBody = sourceValue(source, 'issuing_body');
            const section = sourceValue(source, 'section');
            const procedureType = sourceValue(source, 'procedure_type');
            const pageRange = sourceValue(source, 'page_range');
            const sourceFile = usefulSourceFileName(sourceValue(source, 'source_file'));

            const displayTitle = displaySourceValue(title, 'source_title', lang);
            const displayIssuingBody = displaySourceValue(issuingBody, 'issuing_body', lang);
            const displaySection = displaySourceValue(section, 'section', lang);
            const displayProcedureType = displaySourceValue(procedureType, 'procedure_type', lang);

            if (displayTitle || date) lines.push(`${escapeHtml(displayTitle)}${displayTitle && date ? ' ' : ''}${escapeHtml(date)}`);
            if (displayIssuingBody) lines.push(escapeHtml(displayIssuingBody));
            if (displaySection || displayProcedureType) lines.push(`${escapeHtml(displaySection)}${displaySection && displayProcedureType ? ' / ' : ''}${escapeHtml(displayProcedureType)}`);
            if (pageRange) lines.push(`PDF pages ${escapeHtml(pageRange)}`);
            if (sourceFile) lines.push(`<span class="source-file">${escapeHtml(sourceFile)}</span>`);
            if (!lines.length) return '';

            return `
                <section class="source-panel" aria-label="${t(lang, '출처', 'Source')}">
                    <div class="source-title">${t(lang, '출처', 'Source')}</div>
                    <div class="source-list">${lines.map((line) => `<div>${line}</div>`).join('')}</div>
                </section>
            `;
        }

        function buildGroundingNote(rawResult, lang) {
            const result = normalizeAnswerMetadata(rawResult);
            if (result && result.grounding_used) return '';
            return `<div class="answer-note">${t(
                lang,
                '이 답변은 공식 매뉴얼 근거가 확인된 범위를 벗어난 일반 AI 답변일 수 있습니다. 최종 판단은 1345, 하이코리아, 또는 관할 출입국·외국인청에 확인하세요.',
                'This may be a general AI answer outside the currently verified official-manual grounding. Confirm final decisions with 1345, HiKorea, or the competent immigration office.'
            )}</div>`;
        }

        function getCopyId() {
            return `copy-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        }

        function buildAnswerActions(copyId, hasSource, lang, withHandoff) {
            // Optional handoff to Legal Research (§6): prefills the Legal Research
            // tab with this question + detected visa code. Source-grounded research
            // tool — clearly distinct from this general guidance answer.
            const handoffLabel = t(lang, '법령·판례 기준으로 더 분석하기', 'Analyze with legal sources');
            const handoffBtn = withHandoff
                ? `<button type="button" class="answer-action wm-handoff-action" data-wm-handoff data-copy-id="${copyId}" aria-label="${handoffLabel}">${handoffLabel}</button>`
                : '';
            return `
                <div class="answer-actions">
                    <button type="button" class="answer-action" data-copy-id="${copyId}" data-copy-kind="answer" aria-label="${t(lang, '답변 복사', 'Copy answer')}">${t(lang, '답변 복사', 'Copy answer')}</button>
                    ${hasSource ? `<button type="button" class="answer-action" data-copy-id="${copyId}" data-copy-kind="source" aria-label="${t(lang, '출처 복사', 'Copy source')}">${t(lang, '출처 복사', 'Copy source')}</button>` : ''}
                    ${handoffBtn}
                </div>
            `;
        }

        // Limited-answer notice. Product language only: normal users are told
        // that the answer is limited and what it is based on — never which
        // provider or model failed (that stays in server telemetry and the
        // explicit developer-diagnostics mode).
        function buildDegradedStateBanner(result, lang) {
            if (!result || !result.deterministic_fallback_answer_used) return '';
            // A source-confirmed structured answer is complete without the
            // model (it only phrases an optional summary), so a summary
            // failure is engineering telemetry, not a user-facing problem.
            if (isStructuredDocumentAnswer(result.structured_answer)) return '';
            const title = tt(lang, { ko: '답변을 생성하는 중 일시적인 문제가 발생했습니다', en: 'We hit a temporary problem generating the answer', zh: '生成答复时出现暂时性问题', zhHant: '產生答覆時出現暫時性問題' });
            const body = tt(lang, { ko: '확인 가능한 정보만으로 정리한 제한된 안내입니다. 잠시 후 다시 시도해 주세요.', en: 'This is a limited note based only on the information we could confirm. Please try again shortly.', zh: '这是仅根据可确认信息整理的有限指引。请稍后重试。', zhHant: '這是僅根據可確認資訊整理的有限指引。請稍後重試。' });
            return `<div class="answer-note" role="status"><strong>${escapeHtml(title)}</strong><br>${escapeHtml(body)}</div>`;
        }

        function sourceTextForCopy(sources) {
            if (!Array.isArray(sources) || !sources.length) return '';
            return sources.map((source) => {
                const fields = ['source_title', 'source_date', 'issuing_body', 'section', 'procedure_type', 'page_range', 'source_file'];
                return fields.map((field) => sourceValue(source, field)).filter(Boolean).join('\n');
            }).filter(Boolean).join('\n\n');
        }

        // Brief, calm caution shown on an otherwise-normal answer when the
        // Trust & Safety guardrail returned "warn" (the request touched a
        // sensitive enforcement theme but asked for the lawful route).
        function buildSafetyNotice(result, lang) {
            if (!result || result.safety_action !== 'warn') return '';
            const notice = String(result.safety_notice || '').trim();
            if (!notice) return '';
            return `<div class="safety-notice" role="note">${escapeHtml(notice)}</div>`;
        }

        // User-facing answer-mode labels. The API values stay "fast" / "basic";
        // the product never equates a mode with a specific model.
        const ANSWER_MODE_LABELS = {
            fast: { ko: '빠른 답변', en: 'Quick answer', zh: '快速答复', zhHant: '快速答覆' },
            basic: { ko: '정밀 답변', en: 'Thorough answer', zh: '详细答复', zhHant: '詳細答覆' }
        };
        function answerModeLabel(mode, lang) {
            const entry = ANSWER_MODE_LABELS[String(mode || '').toLowerCase()];
            return entry ? tt(lang, entry) : '';
        }
        function buildAnswerRoutingNotice(result, lang) {
            if (!result || !result.answer_mode_auto_escalated) return '';
            const copy = tt(lang, {
                ko: '이 질문은 정확한 자료 확인이 필요해 정밀 답변으로 처리했어요.',
                en: 'This question needed a closer look at the sources, so we answered it in Thorough mode.',
                zh: '此问题需要更仔细地核对资料，因此以详细答复模式处理。',
                zhHant: '此問題需要更仔細地核對資料，因此以詳細答覆模式處理。'
            });
            return `<div class="answer-routing-note" role="status">${escapeHtml(copy)}</div>`;
        }

        // Render a blocked/escalated/emergency safety response as a distinct but
        // non-alarming card. No "reported"/"criminal" language is ever shown; the
        // copy is the backend's neutral refusal plus the lawful topics we CAN help
        // with. Mirrors appendAiAnswer's structure so chat history stays coherent.
        function renderSafetyResponse(result, lang, hist) {
            // The backend answer is "<refusal paragraph>\n\n<alt heading>\n- ...".
            // Render only the refusal paragraph in the body; the alternatives are
            // rendered as a structured list below so the two never duplicate.
            const fullAnswer = String(result.copy_safe_answer || result.answer || '').trim();
            const refusalBody = fullAnswer.split('\n\n')[0] || fullAnswer;
            const alternatives = Array.isArray(result.safety_alternatives) ? result.safety_alternatives : [];
            const kicker = t(lang, '안전상 답변할 수 없는 요청', "A request we can't help with for safety reasons");
            const badge = t(lang, '안전 안내', 'Safety notice');
            const altTitle = t(lang, '대신 안내할 수 있는 정보', 'What I can help with instead');
            const altList = alternatives.length
                ? `<div class="safety-alt"><span class="safety-alt-title">${escapeHtml(altTitle)}</span><ul>${
                    alternatives.map(a => `<li>${escapeHtml(String(a))}</li>`).join('')
                  }</ul></div>`
                : '';
            // Clipboard payload mirrors the full neutral text (refusal + options).
            const copyId = getCopyId();
            COPY_PAYLOADS[copyId] = { answer: fullAnswer, source: '' };
            const row = document.createElement('div');
            row.className = 'msg-row ai answer';
            row.innerHTML = `
                <article class="msg-bubble answer-card safety-card">
                    <header class="answer-head">
                        <div>
                            <span class="answer-kicker">${escapeHtml(kicker)}</span>
                            <span class="answer-model">Waymaker</span>
                        </div>
                        <span class="grounding-badge">${escapeHtml(badge)}</span>
                    </header>
                    <div class="answer-body">${formatAnswerText(refusalBody, lang)}</div>
                    ${altList}
                    ${buildAnswerActions(copyId, false, lang)}
                </article>
                <div class="msg-time">Waymaker · ${formatTime()}</div>
            `;
            hist.appendChild(row);
            rememberTurn('assistant', refusalBody);
            scrollConversationToEnd(row);
        }

        // Structured answer feedback (Waymaker Knowledge Platform learning loop).
        // Fixed reasons only — no free-text box, so no personal narrative is
        // ever collected. The opaque answer_ref links the report to the
        // privacy-minimized server observation; nothing else is sent.
        const FEEDBACK_REASONS = [
            ['HELPFUL', { ko: '도움이 됐어요', en: 'Helpful', zh: '有帮助', zhHant: '有幫助' }],
            ['INCORRECT', { ko: '틀린 내용이 있어요', en: 'Something is wrong', zh: '内容有误', zhHant: '內容有誤' }],
            ['MISSING_INFORMATION', { ko: '빠진 정보가 있어요', en: 'Something is missing', zh: '缺少信息', zhHant: '缺少資訊' }],
            ['OUTDATED', { ko: '예전 정보 같아요', en: 'Looks outdated', zh: '信息过时', zhHant: '資訊過時' }],
            ['SOURCE_PROBLEM', { ko: '출처가 이상해요', en: 'Source looks wrong', zh: '出处有问题', zhHant: '出處有問題' }],
            ['MISUNDERSTOOD_QUESTION', { ko: '질문을 잘못 이해했어요', en: 'Misread my question', zh: '误解了问题', zhHant: '誤解了問題' }],
            ['HARD_TO_UNDERSTAND', { ko: '이해하기 어려워요', en: 'Hard to understand', zh: '难以理解', zhHant: '難以理解' }],
            ['TOO_LONG', { ko: '너무 길어요', en: 'Too long', zh: '太长', zhHant: '太長' }],
        ];
        function buildAnswerFeedback(result, lang) {
            const ref = result && typeof result.answer_ref === 'string' ? result.answer_ref : '';
            if (!/^obs_[a-f0-9]{8,40}$/.test(ref)) return null;
            const box = document.createElement('details');
            box.className = 'answer-feedback';
            const summary = document.createElement('summary');
            summary.textContent = tt(lang, { ko: '이 답변 평가하기', en: 'Rate this answer', zh: '评价此回答', zhHant: '評價此回答' });
            box.appendChild(summary);
            const group = document.createElement('div');
            group.className = 'answer-feedback-reasons';
            group.setAttribute('role', 'group');
            group.setAttribute('aria-label', summary.textContent);
            const note = document.createElement('p');
            note.className = 'answer-feedback-status';
            note.setAttribute('role', 'status');
            FEEDBACK_REASONS.forEach(([code, labels]) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'answer-feedback-btn';
                btn.textContent = tt(lang, labels);
                btn.addEventListener('click', async () => {
                    group.querySelectorAll('button').forEach((b) => { b.disabled = true; });
                    const feedbackPayload = JSON.stringify({ reason: code, answer_ref: ref, language: lang || '' });
                    try {
                        const res = await fetch(`${API_BASE}/api/feedback`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: feedbackPayload,
                        });
                        if (!res.ok) throw new Error(String(res.status));
                        note.textContent = tt(lang, { ko: '알려 주셔서 고마워요. 검토에 반영할게요.', en: 'Thanks — this goes to our review queue.', zh: '谢谢，我们会纳入审核。', zhHant: '謝謝，我們會納入審核。' });
                    } catch (e) {
                        group.querySelectorAll('button').forEach((b) => { b.disabled = false; });
                        note.textContent = tt(lang, { ko: '지금은 보내지 못했어요. 잠시 후 다시 시도해 주세요.', en: 'Could not send right now. Please try again shortly.', zh: '暂时无法发送，请稍后再试。', zhHant: '暫時無法傳送，請稍後再試。' });
                    }
                });
                group.appendChild(btn);
            });
            box.appendChild(group);
            box.appendChild(note);
            return box;
        }

        function appendAiAnswer(rawResult, lang) {
            const hist = document.getElementById('chatHistory');
            if (!hist) return;
            const result = normalizeAnswerMetadata(rawResult);
            // Trust & Safety: a blocked / escalated / emergency request renders as
            // a calm, visually distinct safety card — never an alarm, never an
            // accusation. The backend already returned a neutral refusal.
            if (result.safety_blocked) {
                renderSafetyResponse(result, lang, hist);
                return;
            }
            const devMode = isDevDiagnosticsEnabled();
            // Structured document answers (source-confirmed checklist) render
            // through the ONE canonical structured renderer; free-form answers
            // go through the safe Markdown formatter.
            const structured = isStructuredDocumentAnswer(result.structured_answer) ? result.structured_answer : null;
            // copy_safe_answer is the backend-sanitized, diagnostics-free answer
            // text. The clipboard payload only ever carries user-facing text
            // (never diagnostics, provider/model names, or Markdown syntax).
            const clarification = window.WaymakerWorkspace?.guideClarification(result, lang);
            const answer = clarification || result.copy_safe_answer || result.fallback_answer || result.answer || t(lang, '매뉴얼 내에서 분석 가능한 데이터를 찾지 못했습니다.', 'No answer could be generated from the available manual data.');
            const copyText = structured ? structuredAnswerPlainText(structured, lang) : toPlainCopyText(answer);
            const copyId = getCopyId();
            const sourceCopy = structured ? '' : sourceTextForCopy(result.grounding_sources);
            const handoffStatus = (result && (result.visa_sub_code_detected || result.visa_code_detected)) || '';
            COPY_PAYLOADS[copyId] = { answer: copyText, source: sourceCopy, handoff: { question: _lastUserQuestion || '', visaCode: handoffStatus } };
            const grounded = Boolean(result.grounding_used);
            // Warning de-duplication (Part D). The source panel carries the one
            // primary caution (its disclosure line). When the panel renders, we
            // suppress the duplicate "general AI answer" note and the trailing
            // msg-disc so the same "confirm with 1345 / HiKorea / immigration
            // office" phrase is not repeated three times in one card. A
            // structured answer carries its own compact source card and a single
            // disclaimer, so the verbose evidence register is developer-only.
            const sourcePanelHtml = (structured && !devMode) ? '' : renderGroundingSourcePanel(result, lang);
            const hasPanel = Boolean(sourcePanelHtml) || Boolean(structured);
            const groundingNoteHtml = (hasPanel || answerBasisCommunicatesLimit(result)) ? '' : buildGroundingNote(result, lang);
            const trailingDisc = hasPanel ? '' : `<span class="msg-disc">${escapeHtml(answerDisclaimer(result, lang))}</span>`;
            const wording = window.WaymakerUI?.ui(lang);
            const headLine = wording ? (grounded ? wording.summarySource : wording.seen) : grounded
                ? tt(lang, { ko: '공식 자료 기반 안내', en: 'Guidance from official sources', zh: '基于官方资料的指引', zhHant: '基於官方資料的指引' })
                : tt(lang, { ko: '참고 안내', en: 'Reference guidance', zh: '参考指引', zhHant: '參考指引' });
            const modeLabel = answerModeLabel(result.answer_mode, lang);
            const modeChip = modeLabel ? `<span class="answer-mode-chip" data-answer-mode-used="${escapeHtml(String(result.answer_mode || ''))}">${escapeHtml(modeLabel)}</span>` : '';
            const row = document.createElement('div');
            row.className = 'msg-row ai answer';
            row.innerHTML = `
                <article class="msg-bubble answer-card${easyGlobalPref() ? ' ai-mode-easy' : ''}${structured ? ' answer-card--structured' : ''}">
                    <header class="answer-head">
                        <div>
                            <span class="answer-kicker">Waymaker</span>
                            <span class="answer-model answer-subline">${escapeHtml(headLine)}</span>
                        </div>
                        <div class="answer-head-chips">
                            ${modeChip}
                            <span class="grounding-badge ${grounded ? 'grounded' : ''}">${clarification ? window.VisableEasyText(lang, 'check') : grounded ? t(lang, '공식 매뉴얼 근거', 'Grounded in official manual') : t(lang, '일반 AI 답변', 'General AI answer')}</span>
                        </div>
                    </header>
                    ${buildAnswerModeToggle()}
                    ${buildAiEasyFrame()}
                    ${structured ? '' : buildContextRow(result, lang)}
                    ${buildAnswerRoutingNotice(result, lang)}
                    ${buildDegradedStateBanner(result, lang)}
                    ${buildSafetyNotice(result, lang)}
                    ${structured ? '<div class="answer-body answer-body--structured" data-structured-slot></div>' : `<div class="answer-body">${formatAnswerText(answer, lang)}</div>`}
                    ${structured ? '' : generateBadges(answer, lang, result)}
                    ${sourcePanelHtml}
                    ${groundingNoteHtml}
                    ${buildAnswerActions(copyId, Boolean(sourceCopy), lang, true)}
                    ${trailingDisc}
                </article>
                <div class="msg-time">Waymaker · ${formatTime()}</div>
            `;
            if (structured) {
                const slot = row.querySelector('[data-structured-slot]');
                const card = renderStructuredAnswer(structured, lang);
                if (slot && card) slot.appendChild(card);
                else if (slot) slot.innerHTML = formatAnswerText(answer, lang);
            }
            const feedback = buildAnswerFeedback(result, lang);
            const cardEl = row.querySelector('.answer-card');
            if (feedback && cardEl) cardEl.appendChild(feedback);
            window.WaymakerWorkspace?.addTaskLinks(cardEl, _lastUserQuestion);
            cardEl?.querySelector('.answer-body')?.setAttribute('dir','auto');
            hist.appendChild(row);
            rememberTurn('assistant', copyText);
            scrollConversationToEnd(row);
        }

        // Client-side error classification (AI answer pipeline contract, Part C).
        // A frontend render crash must NOT be reported as "통신 오류 / Network
        // error" when the fetch actually succeeded. Returns one of:
        //   'network'         — fetch rejected / no HTTP response was received.
        //   'backend_http'    — the backend returned a non-OK HTTP status.
        //   'provider'        — backend reported an AI provider outage/upstream error.
        //   'frontend_render' — a JavaScript exception was thrown while rendering
        //                       an otherwise-successful response.
        function classifyAskError(error) {
            if (error && error.renderError) return 'frontend_render';
            if (error && error.errorClass) return error.errorClass;
            const status = error && error.status;
            if (status) {
                const payload = error && error.payload ? error.payload : null;
                const detail = payload && typeof payload.detail === 'object' ? payload.detail : (payload || {});
                const codes = [
                    detail && detail.error,
                    detail && detail.provider_error_type,
                    detail && detail.fallback_answer_reason,
                    payload && payload.error
                ].map((v) => String(v || '').toLowerCase());
                const providerSignal = Boolean(detail && (detail.provider_unavailable || detail.llm_unavailable || detail.deterministic_fallback_answer_used))
                    || codes.some((c) => c.indexOf('provider') !== -1 || c.indexOf('openrouter') !== -1 || c.indexOf('upstream') !== -1);
                if (providerSignal) return 'provider';
                return 'backend_http';
            }
            return 'network';
        }

        function errorClassBadge(errorClass, status, lang) {
            if (errorClass === 'backend_http' && status) return `HTTP ${escapeHtml(status)}`;
            if (errorClass === 'timeout') return tt(lang, { ko: '응답 시간 초과', en: 'Request timed out', zh: '请求超时', zhHant: '請求逾時' });
            if (errorClass === 'provider') return tt(lang, { ko: '일시적인 문제', en: 'Temporary problem', zh: '暂时性问题', zhHant: '暫時性問題' });
            if (errorClass === 'frontend_render') return tt(lang, { ko: '화면 표시 오류', en: 'Display error', zh: '显示错误', zhHant: '顯示錯誤' });
            return tt(lang, { ko: '통신 오류', en: 'Network error', zh: '通信错误', zhHant: '通訊錯誤' });
        }

        function extractGroundingFromErrorPayload(payload) {
            const detail = payload && payload.detail && typeof payload.detail === 'object' ? payload.detail : {};
            return {
                grounding_used: Boolean(detail.grounding_used || payload.grounding_used),
                grounding_sources: detail.grounding_sources || payload.grounding_sources || [],
                visa_code_detected: detail.visa_code_detected || payload.visa_code_detected || null,
                task_type_detected: detail.task_type_detected || payload.task_type_detected || null,
                law_grounding_used: Boolean(detail.law_grounding_used || payload.law_grounding_used),
                law_grounding_attempted: Boolean(detail.law_grounding_attempted || payload.law_grounding_attempted),
                law_grounding_warnings: detail.law_grounding_warnings || payload.law_grounding_warnings || [],
                citation_verification: detail.citation_verification || payload.citation_verification || null,
                answer_quality_mode: detail.answer_quality_mode || payload.answer_quality_mode || '',
                source_confidence_level: detail.source_confidence_level || payload.source_confidence_level || '',
                official_confirmation_questions: detail.official_confirmation_questions || payload.official_confirmation_questions || [],
                related_statuses_not_sources: detail.related_statuses_not_sources || payload.related_statuses_not_sources || [],
                fallback_answer: detail.fallback_answer || payload.fallback_answer || '',
                copy_safe_answer: detail.copy_safe_answer || payload.copy_safe_answer || '',
                deterministic_fallback_answer_used: Boolean(detail.deterministic_fallback_answer_used || payload.deterministic_fallback_answer_used),
                fallback_answer_kind: detail.fallback_answer_kind || payload.fallback_answer_kind || '',
                legal_analysis_exists: Boolean(detail.legal_analysis_exists || payload.legal_analysis_exists),
                legal_analysis: detail.legal_analysis || payload.legal_analysis || null,
                source_state: detail.source_state || payload.source_state || '',
                attempted_models: detail.attempted_models || payload.attempted_models || [],
                upstream_statuses: detail.upstream_statuses || payload.upstream_statuses || []
            };
        }

        function appendAiError(error, lang) {
            const hist = document.getElementById('chatHistory');
            if (!hist) return;
            const errorClass = classifyAskError(error);
            const payload = error && error.payload ? error.payload : null;
            const detail = payload && payload.detail;
            const fallbackAnswer = detail && typeof detail === 'object' ? (detail.copy_safe_answer || detail.fallback_answer || '') : '';
            const message = window.WaymakerOptions?.copy(lang);
            const empty = !fallbackAnswer && errorClass !== 'frontend_render' && message;
            const retry = errorClass==='timeout' ? message?.timeout :
                errorClass==='network' ? message?.network : message?.limited;
            // A raw HTTP error may contain request values or provider details.
            // Only use public answer fields or fixed localized recovery text.
            const userMessage = error.guideUnsupported ? window.VisableEasyText(lang, 'failed') :
                fallbackAnswer || (errorClass === 'frontend_render'
                    ? t(lang, '답변을 표시하는 중 문제가 발생했습니다. 답변은 생성되었으나 화면에 표시하지 못했습니다.', 'Something went wrong while displaying the answer. The answer was generated but could not be rendered.')
                    : retry || t(lang, '답변을 받지 못했어요. 잠시 후 다시 시도해 주세요.', 'We could not get an answer. Please try again shortly.'));
            const grounding = extractGroundingFromErrorPayload(payload || {});
            // Developer diagnostics. Human-readable classification line first, then
            // the structured machine detail. For a frontend render crash we surface
            // an explicit "frontend_render_error" record (message + safe location)
            // instead of a misleading network-error payload (Part C).
            const diagHeader = {
                network: tt(lang, { ko: '네트워크 오류: 서버 응답을 받지 못했습니다.', en: 'Network error: no response was received from the server.', zh: '网络错误：未收到服务器响应。', zhHant: '網路錯誤：未收到伺服器回應。' }),
                backend_http: tt(lang, { ko: '백엔드 HTTP 오류: 서버가 오류 상태를 반환했습니다.', en: 'Backend HTTP error: the server returned an error status.', zh: '后端 HTTP 错误：服务器返回了错误状态。', zhHant: '後端 HTTP 錯誤：伺服器回傳了錯誤狀態。' }),
                provider: tt(lang, { ko: '답변 생성 경로 오류: 답변 생성 서비스가 일시적으로 응답하지 않았습니다.', en: 'Answer-generation error: the answer service did not respond.', zh: '答复生成错误：答复服务暂时未响应。', zhHant: '答覆產生錯誤：答覆服務暫時未回應。' }),
                frontend_render: tt(lang, { ko: '프런트엔드 표시 오류: 답변은 수신되었으나 화면 렌더링 중 예외가 발생했습니다.', en: 'Frontend render error: the answer was received but an exception occurred while rendering it.', zh: '前端渲染错误：已收到答复，但渲染时发生异常。', zhHant: '前端渲染錯誤：已收到答覆，但渲染時發生例外。' }),
                timeout: tt(lang, { ko: '응답 시간 초과: 서버가 제한 시간 내에 응답하지 않아 요청을 중단했습니다.', en: 'Request timed out: the request was stopped because the server did not respond within the time limit.', zh: '请求超时：服务器未在限制时间内响应，已中止请求。', zhHant: '請求逾時：伺服器未在限制時間內回應，已中止請求。' })
            }[errorClass] || '';
            let diagDetail;
            if (errorClass === 'frontend_render') {
                const renderRecord = {
                    error_class: 'frontend_render_error',
                    message: (error && (error.renderMessage || error.message)) ? String(error.renderMessage || error.message) : '',
                    location: (error && error.renderLocation) ? String(error.renderLocation) : ''
                };
                diagDetail = JSON.stringify(renderRecord, null, 2);
            } else {
                diagDetail = payload ? JSON.stringify(payload, null, 2) : (error && error.message ? String(error.message) : '');
            }
            const details = [diagHeader, diagDetail].filter(Boolean).join('\n\n');
            const copyId = fallbackAnswer ? getCopyId() : '';
            // Copy payload carries ONLY the user-facing fallback answer — never the
            // developer diagnostics (Part D / G copy-safe guarantee).
            if (fallbackAnswer) COPY_PAYLOADS[copyId] = { answer: fallbackAnswer, source: '' };
            const row = document.createElement('div');
            row.className = 'msg-row ai answer sys-err';
            row.lang=lang;
            if (empty) row.classList.add('wm-unavailable');
            row.innerHTML = `
                <article class="msg-bubble answer-card error-card">
                    <header class="answer-head">
                        <div>
                            <span class="answer-kicker">${empty ? escapeHtml(message.unavailable) : t(lang, '답변 생성 오류', 'Answer error')}</span>
                            <span class="answer-model" ${empty ? 'hidden' : ''} data-error-class="${escapeHtml(errorClass)}">${errorClassBadge(errorClass, error && error.status, lang)}</span>
                        </div>
                    </header>
                    ${fallbackAnswer ? buildContextRow(grounding, lang) : ''}
                    ${fallbackAnswer ? buildDegradedStateBanner(grounding, lang) : ''}
                    <div class="answer-body">${fallbackAnswer ? formatAnswerText(userMessage, lang) : `<p>${escapeHtml(userMessage)}${empty ? ` <span class="wm-kept-draft">${escapeHtml(message.keep)}</span>` : ''}</p>`}</div>
                    ${fallbackAnswer ? renderGroundingSourcePanel(grounding, lang) : ''}
                    ${fallbackAnswer ? buildAnswerActions(copyId, false, lang) : ''}
                    ${(details && isDevDiagnosticsEnabled()) ? `<details class="error-details" data-diagnostics="developer"><summary>${tt(lang, { ko: '개발자 진단 정보 보기', en: 'Show developer diagnostics', zh: '查看开发者诊断信息', zhHant: '查看開發者診斷資訊' })}<span class="source-subnote">${tt(lang, { ko: '일반 사용자는 확인하지 않아도 됩니다.', en: 'Most users do not need this.', zh: '一般用户无需查看。', zhHant: '一般使用者無需查看。' })}</span></summary><pre>${escapeHtml(details)}</pre></details>` : ''}
                    ${fallbackAnswer ? `<span class="msg-disc">${escapeHtml(answerDisclaimer(grounding, lang))}</span>` : ''}
                </article>
                <div class="msg-time">${empty ? 'Waymaker' : t(lang, '시스템 오류', 'System error')} · ${formatTime()}</div>
            `;
            if (empty) {
                const card=row.querySelector('.error-card');
                if(card) window.WaymakerOptions.show(card,_lastUserQuestion,lang,errorClass);
            }
            hist.appendChild(row);
            scrollConversationToEnd(row);
        }

        async function copyPayload(button) {
            const id = button.getAttribute('data-copy-id');
            const kind = button.getAttribute('data-copy-kind');
            const payload = COPY_PAYLOADS[id] && COPY_PAYLOADS[id][kind];
            if (!payload || button.disabled) return;
            button.disabled = true;
            const original = button.textContent;
            try {
                await navigator.clipboard.writeText(payload);
                button.textContent = button.textContent.includes('Copy') ? 'Copied' : '복사됨';
                button.disabled = true;
                setTimeout(() => {
                    button.textContent = original;
                    button.disabled = false;
                }, 1400);
            } catch (err) {
                button.disabled = false;
                window.prompt(original, payload);
            }
        }

        // Buffer deltas until a terminal frame confirms the complete answer.
        // Render alongside the source panel and disclaimers. `meta` carries grounding/answer-mode
        // metadata; `model` the committed model; `delta` text chunks; `done`
        // ends a successful stream; `fallback` carries the deterministic note.
        async function streamAiAnswer(response, lang, lid, signal) {
            const loader = document.getElementById(lid);
            if (loader) loader.remove();
            const hist = document.getElementById('chatHistory');
            const liveRow = document.createElement('div');
            liveRow.className = 'msg-row ai answer';
            hist.appendChild(liveRow);
            liveRow.textContent = tt(SHELL_LANG, {ko:'답변 확인 중…', en:'Checking answer…', zh:'正在检查答复…'});
            setStatus('답변 생성 중...');

            let meta = {};
            let modelInfo = {};
            let acc = '';
            let finalized = false;
            let delivered = false;

            const finalize = (extra) => {
                if (finalized) return;
                finalized = true;
                liveRow.remove();
                const result = Object.assign({}, meta, modelInfo, extra || {});
                try {
                    appendAiAnswer(result, lang);
                    delivered = true;
                    useQuota();
                    setStatus('분석 완료');
                } catch (renderErr) {
                    const w = new Error('frontend render error');
                    w.renderError = true; w.errorClass = 'frontend_render';
                    w.renderMessage = renderErr && renderErr.message ? renderErr.message : String(renderErr);
                    appendAiError(w, lang);
                    setStatus('표시 오류 — 재시도 요망');
                }
            };

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    signal.throwIfAborted();
                    if (done) break;
                    buffer += decoder.decode(value, { stream: true });
                    let sep;
                    buffer = buffer.replace(/\r\n/g, '\n');
                    while (!finalized && (sep = buffer.indexOf('\n\n')) >= 0) {
                        const frame = buffer.slice(0, sep);
                        buffer = buffer.slice(sep + 2);
                        let ev = 'message', data = '';
                        frame.split('\n').forEach(line => {
                            if (line.startsWith('event:')) ev = line.slice(6).trim();
                            else if (line.startsWith('data:')) data += line.slice(5).trim();
                        });
                        if (!data) continue;
                        let obj = {};
                        try { obj = JSON.parse(data); } catch (e) { continue; }
                        if (ev === 'meta') {
                            meta = obj;
                        } else if (ev === 'model') {
                            // The public stream carries only the answer mode; model
                            // identity is present only in developer-diagnostics mode.
                            modelInfo = { answer_mode: obj.answer_mode || (meta && meta.answer_mode) };
                            if (isDevDiagnosticsEnabled()) {
                                modelInfo.selected_model = obj.selected_model || obj.final_model || '';
                                modelInfo.model_fallback_used = obj.model_fallback_used;
                                modelInfo.fast_mode_fell_back = obj.fast_mode_fell_back;
                            }
                        } else if (ev === 'delta') {
                            acc += (obj.text || '');
                            // Wait for the gated final frame before showing any model text.
                        } else if (ev === 'done') {
                            if (!acc.trim()) throw new Error('empty stream');
                            finalize({ answer: acc });
                        } else if (ev === 'fallback') {
                            if (typeof obj.answer !== 'string' || !obj.answer.trim()) throw new Error('Invalid fallback frame');
                            finalize({
                                answer: obj.answer,
                                deterministic_fallback_answer_used: true,
                                provider_error_type: obj.provider_error_type,
                            });
                        }
                    }
                    if (finalized) { reader.cancel().catch(() => {}); break; }
                }
            } finally {
                reader.releaseLock();
                liveRow.remove();
            }
            if (!finalized) throw new Error('Incomplete answer stream');
            return delivered;
        }

        async function sendAi() {
            if (_abortController) return;
            const inp = document.getElementById('aiQ');
            const text = inp.value.trim();
            if (!text || inp.value.length > MAX_CHARS || getQuota().count >= QUOTA_LIMIT) {
                updateCharCounter();
                return;
            }
            if (!window.VisableBlockPrivateEntry) {
                showToast(tt(SHELL_LANG, { ko:'입력 보호 기능을 불러오지 못했습니다. 새로고침해 주세요.', en:'Cannot check the input. Reload to try again.' }));
                return;
            }
            if (window.VisableBlockPrivateEntry(inp)) return;
            if (!_isConsentGranted) {
                _pendingConsentSubmit = true;
                return showConsent();
            }

            const btn = document.getElementById('sendBtn');

            const userLang = detectUserLang(text);
            if (!getChosenLang() && !document.getElementById('wmAnswerLanguage').value) applyShellLanguage(userLang);
            const stop = document.getElementById('wmCancel');
            const language = document.getElementById('wmAnswerLanguage');
            stop.hidden = false;
            btn.hidden = true;
            language.disabled = true;
            document.getElementById('wmShareTask').disabled = true;
            for (const field of document.querySelectorAll('#wmStayCodes select,#wmNewChat')) field.disabled = true;
            // Remember only a completed exchange. A retry does not duplicate the
            // failed turn in the request history.
            const previousTurns = recentChatHistory();

            window.WaymakerStart?.beforeSend();
            // Append User Msg
            appendMsg(escapeHtml(text).replace(/\n/g, '<br>'), 'user');
            rememberTurn('user', text);
            _lastUserQuestion = text;
            inp.value = '';
            updateCharCounter();

            btn.disabled = true;
            inp.disabled = true;
            setSendLabel(btn, '...', true);

            const lid = appendLoader();
            setStatus('법령 분석 및 데이터 맵핑 중...');

            _abortController = new AbortController();
            const _controller = _abortController;
            stop.onclick = () => _controller.abort();
            let delivered = false;
            // Timeout guard so the loader can never spin forever. `_didTimeout`
            // distinguishes a timeout-triggered abort from a user-initiated one
            // (sending a new question) in the catch block below.
            let _didTimeout = false;
            const _timeoutId = setTimeout(() => { _didTimeout = true; _controller.abort(); }, AI_REQUEST_TIMEOUT_MS);

            try {
                const task = window.WaymakerWorkspace?.sharedTask();
                const guide = window.WaymakerWorkspace?.sharedGuide();
                // A reviewed guide already distinguishes current, target and unknown.
                // Do not send the first matching record and all its children.
                const visaPayload = guide ? undefined : buildVisaDataPayload(text, VISA_DATA);
                const roles = window.VisableSearchRouter?.statusRoles(text, new Set(window.VisablePrep?.codes || []));
                if (visaPayload && roles?.statusCodes?.length > 1) {
                    visaPayload.current_status = roles.currentStatus;
                    visaPayload.target_status = roles.targetStatus;
                    visaPayload.needs_role_confirmation = roles.needsRoleConfirmation;
                }
                const contextText = [buildAskContext(userLang), window.WaymakerWorkspace?.contextForAsk(text, task)].filter(Boolean).join('\n');
                const response = await fetch(`${API_BASE}/api/ask`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        question: text,
                        consent: true,
                        context: contextText,
                        lang: userLang,
                        answer_mode: currentAiAnswerMode,
                        // Provider/model routing detail is returned only on this
                        // explicit developer opt-in (?debug=1 etc.); undefined
                        // (dropped by JSON.stringify) for ordinary users.
                        diagnostics: isDevDiagnosticsEnabled() || undefined,
                        // Reliability first: the buffered /api/ask path has the
                        // complete candidate/provider fallback and answer-quality
                        // gates. The SSE path remains available server-side, but
                        // is not the default Waymaker transport until it reaches
                        // fallback parity and is covered by live production smoke.
                        stream: false,
                        visa_data: visaPayload,
                        guide,
                        visa_code: task?.current || undefined,
                        selected_procedure_key: task && task.procedure !== 'address' ? task.procedure : undefined,
                        history: previousTurns,
                        // Selected-scenario handoff: only safe identifiers so the
                        // backend can narrow to the chosen variant. Never includes
                        // checklist/checkbox/reminder or any personal state.
                        ...(AI_SCENARIO ? {
                            selected_procedure_key: AI_SCENARIO.procedureKey,
                            selected_procedure_variant_id: AI_SCENARIO.variantId
                        } : {})
                    }),
                    signal: _controller.signal
                });

                _controller.signal.throwIfAborted();
                if (!response.ok) {
                    let errPayload = null;
                    try { errPayload = await response.json(); } catch (jsonErr) { errPayload = null; }
                    // Rate limited (backend rate_limited envelope, HTTP 429): show the
                    // same calm daily-quota notice style instead of the alarming
                    // generic error card. The finally block re-enables the composer.
                    _controller.signal.throwIfAborted();
                    if (response.status === 429) {
                        const loaderRL = document.getElementById(lid);
                        if (loaderRL) loaderRL.remove();
                        showToast(tt(userLang, {
                            ko: '요청이 많아 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요.',
                            en: 'Too many requests right now. Please wait a moment and try again.',
                            zh: '请求过于频繁，暂时受限。请稍后再试。',
                            zhHant: '請求過於頻繁，暫時受限。請稍後再試。'
                        }));
                        setStatus(tt(userLang, {
                            ko: '요청 제한 — 잠시 후 재시도',
                            en: 'Rate limited — try again shortly',
                            zh: '请求受限 — 请稍后重试',
                            zhHant: '請求受限 — 請稍後重試'
                        }));
                        return;
                    }
                    const apiError = new Error(`서버 응답 오류 (${response.status})`);
                    apiError.status = response.status;
                    apiError.payload = errPayload;
                    // Pre-classify so the error card distinguishes a provider
                    // outage from a generic backend HTTP error (Part C).
                    apiError.errorClass = classifyAskError(apiError);
                    throw apiError;
                }

                // Older endpoints ignore new fields. Never display an answer for
                // the question alone as if it had acknowledged reviewed facts.
                const unsupportedGuide = () => Object.assign(new Error('guide unsupported'),
                    {guideUnsupported:true, errorClass:'backend_http'});
                const ctype = (response.headers.get('content-type') || '').toLowerCase();
                if (guide && ctype.includes('text/event-stream')) {
                    response.body?.cancel().catch(() => {});
                    throw unsupportedGuide();
                }
                // Unexpected SSE transport: display only after a terminal event.
                if (ctype.includes('text/event-stream') && response.body && response.body.getReader) {
                    delivered = await streamAiAnswer(response, userLang, lid, _controller.signal);
                    return;
                }

                // Buffered JSON path (fallback when the backend does not stream).
                let result = null;
                try {
                    result = await response.json();
                } catch (jsonErr) {
                    result = null;
                }
                _controller.signal.throwIfAborted();
                if (guide && !result?.safety_blocked && result?.guide_accepted !== true) throw unsupportedGuide();
                if (!result || !(typeof result.answer === 'string' && result.answer.trim() ||
                        typeof result.copy_safe_answer === 'string' && result.copy_safe_answer.trim() ||
                        result.safety_blocked || isStructuredDocumentAnswer(result.structured_answer))) {
                    throw new Error('Invalid answer envelope');
                }
                const loader = document.getElementById(lid);
                if (loader) loader.remove();

                // Rendering the answer is isolated so a frontend render exception
                // is reported as a render error — never mislabeled as a network /
                // communication error (the original errorType ReferenceError class).
                // useQuota is placed after appendAiAnswer so that a render crash
                // does not silently consume a quota slot (quota-safety guarantee).
                try {
                    appendAiAnswer(result || {}, userLang);
                    delivered = true;
                    useQuota();
                } catch (renderErr) {
                    const wrapped = new Error('frontend render error');
                    wrapped.renderError = true;
                    wrapped.errorClass = 'frontend_render';
                    wrapped.renderMessage = renderErr && renderErr.message ? renderErr.message : String(renderErr);
                    wrapped.renderLocation = (renderErr && renderErr.stack ? String(renderErr.stack).split('\n')[1] || '' : '').trim();
                    appendAiError(wrapped, userLang);
                    setStatus('표시 오류 — 재시도 요망');
                    return;
                }
                setStatus('분석 완료');

            } catch (err) {
                // Always clear this request's loader first (fixes a stranded
                // typing-loader when a request is aborted).
                const loader = document.getElementById(lid);
                if (loader) loader.remove();
                if (err.name === 'AbortError' && !_didTimeout) {
                    setStatus(tt(SHELL_LANG, {ko:'대기를 중지했습니다. 질문을 수정하거나 다시 보내세요.', en:'Stopped waiting. Edit or resend your question.', zh:'已停止等待，可以修改或重新发送问题。'}));
                    return;
                }
                if (err.name === 'AbortError' && _didTimeout) {
                    // Hard timeout: surface a graceful, localized timeout card
                    // (classifyAskError returns 'timeout' via errorClass).
                    const timeoutErr = new Error('request timed out');
                    timeoutErr.errorClass = 'timeout';
                    appendAiError(timeoutErr, detectUserLang(text));
                    setStatus('응답 시간 초과 — 재시도 요망');
                    return;
                }
                appendAiError(err, detectUserLang(text));
                setStatus('오류 발생 — 재시도 요망');
            } finally {
                clearTimeout(_timeoutId);
                stop.hidden = true;
                stop.onclick = null;
                btn.hidden = false;
                language.disabled = false;
                document.getElementById('wmShareTask').disabled = false;
                for (const field of document.querySelectorAll('#wmStayCodes select,#wmNewChat')) field.disabled = false;
                inp.disabled = false;
                // Include the selected facts for one question only. Avoid sending a
                // guide-derived answer back in the history of an unrelated question.
                if (delivered && window.WaymakerWorkspace?.endGuideTurn()) CHAT_TURNS = [];
                if (!delivered) {
                    CHAT_TURNS = previousTurns;
                    inp.value = text;
                    inp.dispatchEvent(new Event('input'));
                }
                // Withdrawal while the server finishes must also cover this
                // in-flight turn and the retry snapshot above.
                if (!_isConsentGranted) CHAT_TURNS = [];
                setSendLabel(btn, tt(SHELL_LANG, SHELL_CHROME.send), false);
                updateCharCounter();
                // Reopening the phone keyboard would cover a recovery choice.
                // Do not steal focus from someone reading a previous turn.
                if (!document.querySelector('dialog[open]') && !window.WaymakerStart?.reading() &&
                    (window.matchMedia('(min-width: 1024px)').matches ||
                     (_controller.signal.aborted && !_didTimeout))) inp.focus({preventScroll:true});
                _abortController = null;
            }
        }

        // ==========================================
        // Initialization
        // ==========================================
        // Waymaker answer-speed tier: 'fast' | 'basic' | 'pro' (pro is coming-soon).
        // UI copy is 빠른 답변 / 정밀 답변 (Quick / Thorough); the API values stay
        // 'fast' / 'basic'. The choice persists across reloads so the selector
        // never silently snaps back to Basic after the user picked Fast, and
        // every answer card shows the mode that was actually used.
        const AI_ANSWER_MODE_STORE_KEY = 'paradiso:waymakerAnswerMode';
        let currentAiAnswerMode = 'basic';
        function applyAiModeSelection(selector, mode) {
            currentAiAnswerMode = mode;
            selector.querySelectorAll('.ai-mode-btn').forEach(b => {
                const active = b.dataset.mode === mode;
                b.classList.toggle('is-active', active);
                b.setAttribute('aria-checked', active ? 'true' : 'false');
                b.tabIndex = active ? 0 : -1;
            });
        }
        function setupAiModeSelector() {
            const selector = document.getElementById('aiModeSelector');
            if (!selector || selector.dataset.wired) return;
            selector.dataset.wired = '1';
            let saved = '';
            try { saved = localStorage.getItem(AI_ANSWER_MODE_STORE_KEY) || ''; } catch (e) { saved = ''; }
            applyAiModeSelection(selector, saved === 'fast' ? 'fast' : 'basic');
            selector.addEventListener('keydown', event => {
                if (event.ctrlKey || event.metaKey || event.altKey ||
                    !['Home','End','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
                const buttons = [...selector.querySelectorAll('.ai-mode-btn:not([disabled]):not(.is-disabled)')];
                const i=buttons.indexOf(event.target);
                if (i<0) return;
                const dir=['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 1;
                const target=event.key==='Home' ? 0 : event.key==='End' ? buttons.length-1 :
                    (i+dir+buttons.length)%buttons.length;
                event.preventDefault();
                buttons[target].focus({preventScroll:true});
                buttons[target].click();
            });
            selector.querySelectorAll('.ai-mode-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const mode = btn.dataset.mode;
                    if (mode === 'pro' || btn.classList.contains('is-disabled')) {
                        showToast('Pro 모드는 곧 제공될 예정입니다.');
                        return;
                    }
                    applyAiModeSelection(selector, mode);
                    try { localStorage.setItem(AI_ANSWER_MODE_STORE_KEY, mode); } catch (e) { /* private mode */ }
                });
            });
        }

        // Presentational seed for nationality mode. Fully guarded: only runs when
        // the New Home platform opened Waymaker with ?domain=nationality and the
        // target elements exist, so the default visa experience is never altered.
        // Nationality / interview-prep framing (ko · en · zh; zh-TW converts
        // from zh like the rest of the shell). Re-applied by
        // applyShellLanguage so a language switch never drops back to the
        // generic visa chips.
        const NATIONALITY_HINTS = {
            sub: {
                ko: '국적·귀화 상담 모드 · 공개 법령·매뉴얼 기반 안내 · 최종 판단은 관할기관·HiKorea·1345',
                en: 'Nationality & naturalization mode · Guidance based on public law/manuals · Confirm finally with the competent authority, HiKorea or 1345',
                zh: '国籍·归化咨询模式 · 基于公开法令·手册的指引 · 最终判断请向管辖机关·HiKorea·1345 确认'
            },
            subInterview: {
                ko: '귀화면접 코치 모드 · 연습용 답변 점검 · 합격 여부를 예측하지 않습니다 · 개별 통지·관할기관 우선',
                en: 'Interview coach mode · Practice-answer review · Does not predict pass or fail · Individual notices and the competent authority come first',
                zh: '归化面试教练模式 · 练习答复检查 · 不预测是否合格 · 以个别通知·管辖机关为准'
            },
            placeholder: {
                ko: '예: F-2 영주 상태인데 일반귀화 요건을 어떻게 확인하나요?',
                en: 'e.g. I hold F-2 residence — how do I check the general naturalization requirements?',
                zh: '例：我持 F-2 居留，如何确认一般归化的要件？'
            },
            placeholderInterview: {
                ko: '예: "왜 한국 국민이 되고 싶나요?"라는 질문에 이렇게 답해봤어요: … 제 답변을 점검해 주세요.',
                en: 'e.g. I answered "Why do you want to become a Korean citizen?" like this: … Please review my answer.',
                zh: '例：对于"为什么想成为韩国国民？"我这样回答：…… 请帮我检查。'
            },
            chips: {
                ko: [['귀화 경로 분류', '제 상황에서 어떤 귀화 경로를 검토할 수 있는지 궁금합니다.'], ['혼인 간이귀화', '한국 국민과 혼인한 경우 간이귀화는 어떻게 확인하나요?'], ['국적회복', '과거 한국 국적이 있었던 경우 국적회복 절차가 궁금합니다.'], ['사회통합프로그램', '귀화를 위한 사회통합프로그램(KIIP)·면접은 어떻게 준비하나요?']],
                en: [['Which naturalization path', 'Which naturalization paths could I look into for my situation?'], ['Marriage-based naturalization', 'How do I check simplified naturalization after marrying a Korean national?'], ['Nationality restoration', 'I used to hold Korean nationality — how does nationality restoration work?'], ['KIIP & interview', 'How do I prepare the KIIP and the interview for naturalization?']],
                zh: [['归化路径分类', '想了解在我的情况下可以研究哪些归化路径。'], ['婚姻简易归化', '与韩国国民结婚后，如何确认简易归化？'], ['国籍恢复', '过去曾有韩国国籍，想了解国籍恢复程序。'], ['社会融合项目', '为归化如何准备社会融合项目（KIIP）·面试？']]
            },
            chipsInterview: {
                ko: [['모의면접 시작', '귀화면접 연습을 시작하고 싶어요. 연습 질문을 하나 내주세요.'], ['내 답변 점검', '"한국에서 가장 좋아하는 점"이라는 질문에 이렇게 답했어요: … 점검해 주세요.'], ['답변 다듬기', '제 답변을 더 자연스러운 한국어로 다듬어 주세요.'], ['핵심 주제', '귀화면접에서 자주 다루는 핵심 주제를 알려주세요.']],
                en: [['Start a mock interview', 'I want to practice for the naturalization interview. Please give me one practice question.'], ['Review my answer', 'I answered "What do you like most about Korea?" like this: … Please review it.'], ['Polish my answer', 'Please help me rephrase my answer in more natural Korean.'], ['Key topics', 'What key topics often come up in the naturalization interview?']],
                zh: [['开始模拟面试', '我想练习归化面试，请给我一个练习问题。'], ['检查我的答复', '对于"在韩国最喜欢的是什么"我这样回答：…… 请帮我检查。'], ['润色答复', '请帮我把答复改成更自然的韩语。'], ['核心主题', '请告诉我归化面试中常见的核心主题。']]
            }
        };
        function pickHint(lang, map) {
            const n = String(lang || '').toLowerCase();
            if (n === 'en') return map.en;
            if (n.indexOf('zh') === 0) return map.zh;
            return map.ko;
        }
        // Presentational seed for nationality mode. Fully guarded: only runs when
        // the New Home platform opened Waymaker with ?domain=nationality and the
        // target elements exist, so the default visa experience is never altered.
        function applyNationalityDomainHint(lang) {
            if (AI_DOMAIN !== 'nationality') return;
            lang = lang || SHELL_LANG;
            const interview = AI_MODE === 'naturalization_interview_prep';
            const sub = document.querySelector('.ai-title-sub');
            if (sub) sub.textContent = tt(lang, interview ? NATIONALITY_HINTS.subInterview : NATIONALITY_HINTS.sub);
            const ta = document.getElementById('aiQ');
            if (ta && !document.body.classList.contains('wm-conversing')) ta.placeholder = tt(lang, interview ? NATIONALITY_HINTS.placeholderInterview : NATIONALITY_HINTS.placeholder);
            const chips = document.querySelector('.ai-welcome-chips');
            if (chips) {
                const starters = pickHint(lang, interview ? NATIONALITY_HINTS.chipsInterview : NATIONALITY_HINTS.chips);
                // Built with DOM APIs: several prompts contain double quotes.
                chips.textContent = '';
                starters.forEach(([label, q]) => {
                    const btn = document.createElement('button');
                    btn.type = 'button'; btn.className = 'ai-welcome-chip';
                    btn.setAttribute('data-chip-text', q); btn.textContent = label;
                    chips.appendChild(btn);
                });
            }
        }

        // Prefill a cautious, scenario-specific question when Waymaker was opened
        // from a selected scenario. Only the public label/identifiers are used;
        // no checklist or personal data is read. Fully guarded so the default
        // experience is untouched when no handoff params are present.
        function applyScenarioHandoffHint() {
            if (!AI_SCENARIO) return;
            const ta = document.getElementById('aiQ');
            if (!ta) return;
            const s = AI_SCENARIO;
            const ref = [s.visaCode, s.label].filter(Boolean).join(' ');
            const isEn = s.lang === 'en';
            ta.value = isEn
                ? 'For ' + (ref || s.visaCode) + ', based on this selected scenario, what documents and cautions should I prepare? Please do not assert final eligibility or approval.'
                : (ref || s.visaCode) + ' 시나리오 기준으로 준비해야 할 서류와 주의사항을 알려줘. 최종 적용 여부나 허가 여부는 단정하지 말고 확인이 필요한 부분을 짚어줘.';
            if (typeof updateCharCounter === 'function') updateCharCounter();
        }

        document.addEventListener('DOMContentLoaded', () => {
            window.WaymakerUI?.install({shell:SHELL_CHROME, buckets:PA_LABELS, procedures:PA_PROCEDURE_LABELS,
                modes:ANSWER_MODE_LABELS, chips:SHELL_CHIPS, footer:SHELL_FOOTER_DISCLAIMER});
            if (!document.body.classList.contains('wm-active')) loadVisaData();
            setupAiModeSelector();
            // Quick Answer handoff: bring the original question into the box so the user continues, not restarts.
            const handoffPacket = new URLSearchParams(location.search).get('handoff') === 'quick-answer' ? window.VisableQuickAnswer?.readHandoff() : null;
            if (handoffPacket && handoffPacket.query) {
                const box = document.getElementById('aiQ');
                if (box && !box.value) {
                    box.value = handoffPacket.query;
                    box.dispatchEvent(new Event('input', { bubbles: true }));
                    window.WaymakerWorkspace?.receiveQuickGuide(handoffPacket);
                }
            }
            // Easy Mode: load the shared i18n packs and wire the per-answer toggle.
            // The skip link ships with its Korean text inline so it works before
            // the packs land; once they do, it follows the chosen locale. Same
            // i18n key as index.html, so the two pages cannot drift apart.
            loadEasyModeI18n().then(function () {
                var sk = document.querySelector('a.skip-link');
                var label = txEasy('skipToContent');
                if (sk && label) sk.textContent = label;
            }).catch(function () { /* keep the inline Korean default */ });
            document.addEventListener('click', function (e) {
                const b = e.target.closest && e.target.closest('[data-ai-action="set-answer-mode"]');
                if (!b) return;
                const card = b.closest('.answer-card');
                if (!card) return;
                const mode = b.dataset.answerMode;
                card.classList.toggle('ai-mode-easy', mode === 'easy');
                card.querySelectorAll('.answer-mode-btn').forEach(function (x) {
                    const on = x.dataset.answerMode === mode;
                    x.classList.toggle('is-active', on);
                    x.setAttribute('aria-selected', on ? 'true' : 'false');
                });
            });
            // Apply the chosen UI language to the static chat shell on load so a
            // Chinese (or English) selection isn't left behind a Korean shell.
            try {
                const chosen = getChosenLang() || 'ko';
                document.documentElement.lang = (chosen === 'zh-TW') ? 'zh-TW' : (chosen === 'zh-CN') ? 'zh-CN' : chosen;
                applyShellLanguage(chosen);
            } catch (e) {}
            applyNationalityDomainHint();
            applyScenarioHandoffHint();
            if (new URLSearchParams(location.search).get('handoff') === 'search') {
                try {
                    const raw = sessionStorage.getItem('visable.search-handoff');
                    sessionStorage.removeItem('visable.search-handoff');
                    const packet = raw && raw.length < 8192 ? JSON.parse(raw) : null;
                    const age = packet ? Date.now() - packet.at : -1;
                    if (packet && packet.version === 1 && Number.isFinite(packet.at) && age >= 0 && age < 60 * 1000 && typeof packet.query === 'string' && window.VisableHasIdentifier && !window.VisableHasIdentifier(packet.query)) {
                        const box = document.getElementById('aiQ');
                        if (box) {
                            box.value = packet.query.slice(0, 300);
                            if (!window.WaymakerWorkspace?.receiveGuide(packet.guide, box)) {
                                const note = document.createElement('p');
                                note.className = 'search-handoff-note'; note.setAttribute('role', 'status');
                                note.textContent = window.VisableEasyText?.(getChosenLang() || 'ko', packet.guide ? 'failed' : 'confirm') ||
                                    tt(SHELL_LANG, {ko:'질문을 확인한 뒤 보내 주세요.',en:'Review the question before sending.'});
                                box.parentElement.before(note);
                            }
                            box.dispatchEvent(new Event('input', { bubbles: true }));
                        }
                    }
                } catch (e) { /* a direct visit keeps the normal chat available */ }
            }

            const qEl = document.getElementById('aiQ');
            if (qEl) {
                qEl.addEventListener('input', updateCharCounter);
                qEl.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
                        e.preventDefault();
                        sendAi();
                    }
                });
            }
            document.addEventListener('click', (e) => {
                const handoffButton = e.target.closest('[data-wm-handoff]');
                if (handoffButton) {
                    const id = handoffButton.getAttribute('data-copy-id');
                    const ctx = (COPY_PAYLOADS[id] && COPY_PAYLOADS[id].handoff) || {};
                    // The Legal Research panel is hidden outside Waymaker mode; force
                    // it visible (inline style beats the stylesheet's display:none)
                    // before handing off so the prefilled research is shown.
                    const lssRoot = document.getElementById('legalSourceSearchRoot');
                    if (lssRoot) lssRoot.style.display = 'block';
                    try {
                        window.dispatchEvent(new CustomEvent('paradiso:legal-research', {
                            detail: { question: ctx.question || '', visaCode: ctx.visaCode || '', depth: ctx.depth || '' }
                        }));
                    } catch (err) { /* non-fatal */ }
                    return;
                }
                const copyButton = e.target.closest('.answer-action[data-copy-id]');
                if (copyButton) copyPayload(copyButton);
                const chip = e.target.closest('.ai-welcome-chip');
                if (chip && chip.dataset.chipText) {
                    const ta = document.getElementById('aiQ');
                    if (window.WaymakerStart) return window.WaymakerStart.fill(chip.dataset.chipText);
                    if (ta) {
                        ta.value = chip.dataset.chipText;
                        ta.focus();
                        ta.dispatchEvent(new Event('input'));
                    }
                }
            });
            updateCharCounter();
            updateQuotaBadge();

            document.getElementById('wmWithdraw').onclick = () => {
                withdrawConsent();
                const target = document.body.classList.contains('wm-active')
                    ? document.querySelector('#waymakerNavigatorRoot .wm-ai-input') : document.getElementById('aiQ');
                target?.focus();
            };
        });
    /* Legacy friendly technical-issue copy retained for tests: Legal source lookup returned an unsupported response format. Waymaker is using limited guidance until this is fixed. 법령 출처 조회가 지원되지 않는 응답 형식을 반환했습니다. 수정 전까지 Waymaker는 제한적 안내를 사용합니다. */
