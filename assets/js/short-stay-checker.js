/* ============================================================================
 * Visable — 국적별 단기입국 경로 확인 (Short-stay entry checker)
 * ----------------------------------------------------------------------------
 * Answers, in plain language, whether a nationality can enter Korea without a
 * visa (B-1 agreement / B-2-1 general visa-free + K-ETA), whether Jeju-only
 * B-2-2 entry is a separate possibility, and which C-3 subtype applies when a
 * visa is required.
 *
 * Data: fetched lazily from data/short-stay/rules.json (NEVER embedded in
 * index.html). Source metadata: data/short-stay/sources.json.
 *
 * Safety contract (do not weaken):
 *  - K-ETA is described as travel authorization, never as a visa.
 *  - Entry is never described as guaranteed; the immigration officer decides.
 *  - General visa-free (B-2-1/K-ETA) is kept separate from Jeju B-2-2.
 *  - "Not in a denial list" is never converted into "guaranteed eligible".
 *  - Deterministic list results use deterministic wording (no "~로 보입니다").
 *  - Source date + freshness status are always displayed.
 * ========================================================================== */
(function () {
  'use strict';

  var RULES_URL = 'data/short-stay/rules.json';

  /* ---------------------------------------------------------------- strings
   * Chrome (form labels, buttons, options, states, result headings) resolves to
   * the active UI language. The result-body eligibility phrasing built in
   * computeShortStay() is legal/source content and stays Korean-canonical per
   * the project i18n policy (manifest.json) — flagged for a dedicated review.
   * STR stays accessed as STR.key; a Proxy resolves language at access time so
   * reopening the popup after a language switch shows the right text. */
  var SSC_SUPPORTED_LANGS = ['ko', 'en', 'zh-CN', 'ja', 'vi', 'tl', 'id', 'ru', 'fr', 'es', 'ar', 'de', 'tr', 'uk'];
  function sscLang() {
    var l = (typeof currentLanguage !== 'undefined' && currentLanguage) ? currentLanguage : 'ko';
    if (l === 'zh-TW') return 'zh-CN';
    return SSC_SUPPORTED_LANGS.indexOf(l) !== -1 ? l : 'ko';
  }
  var STR_KO = {
    title: '국적별 단기입국 경로 확인',
    titleEn: 'Short-stay entry checker',
    subtitle: '국적·여권·방문지역·목적을 기준으로 무사증, 제주 무사증, C-3 사증 가능성을 확인합니다.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. 국적 (여권 발행국)',
    countryPlaceholder: '예: 베트남, Vietnam, 일본, United States',
    countryHelper: '국가명을 입력하면 후보를 보여드립니다.',
    countryMissing: '국적을 먼저 입력해 주세요.',
    countryNotFound: '국가명을 찾지 못했습니다. 영문명 또는 한국어 국가명으로 다시 입력해 주세요.',
    passportLabel: '2. 여권 종류',
    purposeLabel: '3. 방문 목적',
    destinationLabel: '4. 방문 지역',
    stayLabel: '5. 예정 체류일수',
    stayHelper: '며칠 정도 머무를 예정인가요?',
    ageLabel: '나이대 (선택)',
    submit: '경로 확인하기',
    reset: '다시 입력',
    loading: '공식 목록 데이터를 불러오는 중입니다…',
    fetchFail: '국가별 목록 데이터를 불러오지 못했습니다. 이 상태에서는 무사증 가능 여부를 안내할 수 없습니다. K-ETA 공식 누리집, 비자포털 또는 관할 재외공관에서 직접 확인해 주세요.',
    resultPath: '추천 경로',
    resultWhy: '왜 이 경로인가요?',
    resultNext: '다음에 해야 할 일',
    resultWarn: '반드시 확인할 점',
    resultOfficial: '공식 확인',
    resultAlt: '다른 가능성',
    sourceBadgeVerified: '공식 기준 확인됨',
    sourceBadgeNeedsRefresh: '공식 최신성 확인 필요',
    sourceBadgePartial: '일부 자료 기준',
    sourceDatePrefix: '출처 기준일',
    statusLikely: '확인 가능 경로',
    statusJejuFree: '제주 무사증 가능',
    statusTransitNoVisa: '환승 사증 불요',
    statusTransitVisa: '순수환승 사증 필요',
    statusVisaRequired: '사증 필요',
    statusNotAvailable: '불가',
    statusCheck: '공식 확인 필요',
    srcItemDate: '기준일',
    srcItemConfidence: '신뢰도',
    dataNote: '자료 유의',
    srcDetailsSummary: '출처·자료 기준 자세히',
    srcBasisLine: '이 답변이 근거한 공식 출처:',
    srcMetaLine: '전체 출처 메타데이터: data/short-stay/sources.json',
    srcLegalLine: '이 안내는 저장된 공식 목록 사본 기준의 참고 정보이며 법적 효력이 없습니다. 최종 확인은 K-ETA·비자포털·재외공관·1345에서 하세요.',
    countrySuggestAria: '국가 후보',
    dataLoadFailBadge: '데이터 로드 실패 — 공식 누리집 직접 확인 필요',
    ctaSuffix: ' — 내 국적으로 무사증·제주·C-3 가능성 확인하기',
    similarCountry: '비슷한 국가',
    notInListNote: '현재 반영된 목록 데이터에 없는 국가라면, 일반적으로 사증(C-3 등) 신청 또는 재외공관·1345 공식 확인이 필요합니다.',
    linkKeta: 'K-ETA 확인하기',
    linkVisaPortal: '비자포털 확인하기',
    linkHikorea: 'HiKorea',
    link1345: '1345 확인 권장',
    linkMission: '재외공관 확인하기'
  };
  var STR_EN = {
    title: 'Short-stay entry route checker',
    titleEn: 'Short-stay entry checker',
    subtitle: 'Check visa-free entry, Jeju visa-free entry, and C-3 visa possibilities based on nationality, passport, destination, and purpose.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. Nationality (passport issuing country)',
    countryPlaceholder: 'e.g. Vietnam, 베트남, Japan, United States',
    countryHelper: 'Type a country name to see candidates.',
    countryMissing: 'Please enter your nationality first.',
    countryNotFound: 'Country not found. Try again with the English or Korean country name.',
    passportLabel: '2. Passport type',
    purposeLabel: '3. Purpose of visit',
    destinationLabel: '4. Destination',
    stayLabel: '5. Planned length of stay',
    stayHelper: 'About how many days do you plan to stay?',
    ageLabel: 'Age group (optional)',
    submit: 'Check route',
    reset: 'Start over',
    loading: 'Loading official list data…',
    fetchFail: 'Could not load the country list data. In this state we cannot tell you whether visa-free entry is possible. Please verify directly on the official K-ETA site, the Visa Portal, or with your competent Korean mission.',
    resultPath: 'Recommended path',
    resultWhy: 'Why this path?',
    resultNext: 'What to do next',
    resultWarn: 'Be sure to check',
    resultOfficial: 'Official verification',
    resultAlt: 'Other possibilities',
    sourceBadgeVerified: 'Official standard verified',
    sourceBadgeNeedsRefresh: 'Verify official currency',
    sourceBadgePartial: 'Based on partial sources',
    sourceDatePrefix: 'Source as of',
    statusLikely: 'Possible route',
    statusJejuFree: 'Jeju visa-free possible',
    statusTransitNoVisa: 'Transit — no visa',
    statusTransitVisa: 'Pure transit — visa required',
    statusVisaRequired: 'Visa required',
    statusNotAvailable: 'Not available',
    statusCheck: 'Official check needed',
    srcItemDate: 'as of',
    srcItemConfidence: 'confidence',
    dataNote: 'Data note',
    srcDetailsSummary: 'Sources & data basis (details)',
    srcBasisLine: 'Official sources this answer relies on:',
    srcMetaLine: 'Full source metadata: data/short-stay/sources.json',
    srcLegalLine: 'This guidance is reference information based on stored copies of official lists and has no legal effect. Confirm finally with K-ETA, the Visa Portal, a Korean mission, or 1345.',
    countrySuggestAria: 'Country candidates',
    dataLoadFailBadge: 'Data load failed — verify directly on the official site',
    ctaSuffix: ' — check visa-free / Jeju / C-3 possibilities for your nationality',
    similarCountry: 'Similar countries',
    notInListNote: 'If a country is not in the currently loaded list data, you generally need to apply for a visa (such as C-3) or confirm officially with a Korean mission or 1345.',
    linkKeta: 'Check K-ETA',
    linkVisaPortal: 'Check the Visa Portal',
    linkHikorea: 'HiKorea',
    link1345: 'Verify via 1345',
    linkMission: 'Check with a Korean mission'
  };
  var STR_ZH = {
    title: '按国籍查看短期入境路径',
    titleEn: 'Short-stay entry checker',
    subtitle: '根据国籍·护照·访问地区·目的，确认免签、济州免签及 C-3 签证的可能性。',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. 国籍（护照签发国）',
    countryPlaceholder: '例：越南、Vietnam、日本、United States',
    countryHelper: '输入国家名称后会显示候选。',
    countryMissing: '请先输入国籍。',
    countryNotFound: '未找到该国家名称。请用英文名或中文/韩文国家名重新输入。',
    passportLabel: '2. 护照种类',
    purposeLabel: '3. 访问目的',
    destinationLabel: '4. 访问地区',
    stayLabel: '5. 预计停留天数',
    stayHelper: '您预计停留几天左右？',
    ageLabel: '年龄段（选填）',
    submit: '确认路径',
    reset: '重新输入',
    loading: '正在加载官方列表数据…',
    fetchFail: '无法加载各国列表数据。在此状态下无法为您说明是否可免签入境。请直接在 K-ETA 官方网站、签证门户或管辖驻外公馆确认。',
    resultPath: '推荐路径',
    resultWhy: '为什么是这条路径？',
    resultNext: '接下来要做的事',
    resultWarn: '务必确认的事项',
    resultOfficial: '官方确认',
    resultAlt: '其他可能',
    sourceBadgeVerified: '已确认官方标准',
    sourceBadgeNeedsRefresh: '需确认官方最新性',
    sourceBadgePartial: '基于部分资料',
    sourceDatePrefix: '出处基准日',
    statusLikely: '可确认路径',
    statusJejuFree: '可济州免签',
    statusTransitNoVisa: '过境免签证',
    statusTransitVisa: '纯过境需签证',
    statusVisaRequired: '需要签证',
    statusNotAvailable: '不可',
    statusCheck: '需官方确认',
    srcItemDate: '基准日',
    srcItemConfidence: '可信度',
    dataNote: '资料注意',
    srcDetailsSummary: '出处·资料依据详情',
    srcBasisLine: '本答复所依据的官方出处：',
    srcMetaLine: '完整出处元数据：data/short-stay/sources.json',
    srcLegalLine: '本指引为基于所存官方列表副本的参考信息，不具法律效力。最终请在 K-ETA·签证门户·驻外公馆·1345 确认。',
    countrySuggestAria: '国家候选',
    dataLoadFailBadge: '数据加载失败 — 需直接在官方网站确认',
    ctaSuffix: ' — 用我的国籍确认免签·济州·C-3 的可能性',
    similarCountry: '相似国家',
    notInListNote: '如果某国家不在当前已载入的列表数据中，通常需要申请签证（如 C-3），或向驻外公馆·1345 进行官方确认。',
    linkKeta: '确认 K-ETA',
    linkVisaPortal: '确认签证门户',
    linkHikorea: 'HiKorea',
    link1345: '建议向 1345 确认',
    linkMission: '向驻外公馆确认'
  };
  var STR_JA = {
    title: '国籍別の短期入国経路を確認',
    titleEn: 'Short-stay entry checker',
    subtitle: '国籍・パスポート・訪問地域・目的をもとに、無査証、済州無査証、C-3査証の可能性を確認します。',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. 国籍（パスポート発給国）',
    countryPlaceholder: '例: ベトナム、Vietnam、日本、United States',
    countryHelper: '国名を入力すると候補を表示します。',
    countryMissing: 'まず国籍を入力してください。',
    countryNotFound: '国名が見つかりませんでした。英語名または韓国語の国名で入力し直してください。',
    passportLabel: '2. パスポートの種類',
    purposeLabel: '3. 訪問目的',
    destinationLabel: '4. 訪問地域',
    stayLabel: '5. 予定滞在日数',
    stayHelper: '何日ほど滞在する予定ですか？',
    ageLabel: '年齢層（任意）',
    submit: '経路を確認する',
    reset: '入力し直す',
    loading: '公式リスト データを読み込んでいます…',
    fetchFail: '国別リストのデータを読み込めませんでした。この状態では無査証入国が可能かどうかをご案内できません。K-ETA公式サイト、ビザポータル、または管轄の在外公館で直接ご確認ください。',
    resultPath: 'おすすめの経路',
    resultWhy: 'なぜこの経路ですか？',
    resultNext: '次にすべきこと',
    resultWarn: '必ず確認する点',
    resultOfficial: '公式確認',
    resultAlt: 'ほかの可能性',
    sourceBadgeVerified: '公式基準を確認済み',
    sourceBadgeNeedsRefresh: '公式の最新性の確認が必要',
    sourceBadgePartial: '一部の資料に基づく',
    sourceDatePrefix: '出典基準日',
    statusLikely: '確認可能な経路',
    statusJejuFree: '済州無査証が可能',
    statusTransitNoVisa: '乗り継ぎ査証不要',
    statusTransitVisa: '純粋乗り継ぎ査証が必要',
    statusVisaRequired: '査証が必要',
    statusNotAvailable: '不可',
    statusCheck: '公式確認が必要',
    srcItemDate: '基準日',
    srcItemConfidence: '信頼度',
    dataNote: '資料の注意',
    srcDetailsSummary: '出典・資料の根拠（詳細）',
    srcBasisLine: 'この回答が根拠とする公式の出典:',
    srcMetaLine: '出典メタデータ全体: data/short-stay/sources.json',
    srcLegalLine: 'この案内は保存された公式リストの写しに基づく参考情報であり、法的効力はありません。最終確認はK-ETA・ビザポータル・在外公館・1345で行ってください。',
    countrySuggestAria: '国の候補',
    dataLoadFailBadge: 'データ読み込み失敗 — 公式サイトで直接確認が必要',
    ctaSuffix: ' — 自分の国籍で無査証・済州・C-3の可能性を確認する',
    similarCountry: '類似の国',
    notInListNote: '現在反映されているリスト データにない国の場合、一般的に査証（C-3など）の申請、または在外公館・1345での公式確認が必要です。',
    linkKeta: 'K-ETAを確認する',
    linkVisaPortal: 'ビザポータルを確認する',
    linkHikorea: 'HiKorea',
    link1345: '1345での確認を推奨',
    linkMission: '在外公館で確認する'
  };
  var STR_VI = {
    title: 'Kiểm tra lộ trình nhập cảnh ngắn hạn theo quốc tịch',
    titleEn: 'Short-stay entry checker',
    subtitle: 'Kiểm tra khả năng nhập cảnh miễn thị thực, miễn thị thực Jeju và thị thực C-3 dựa trên quốc tịch, hộ chiếu, khu vực đến và mục đích.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. Quốc tịch (nước cấp hộ chiếu)',
    countryPlaceholder: 'VD: Việt Nam, Vietnam, Nhật Bản, United States',
    countryHelper: 'Nhập tên quốc gia để xem các gợi ý.',
    countryMissing: 'Vui lòng nhập quốc tịch trước.',
    countryNotFound: 'Không tìm thấy tên quốc gia. Hãy nhập lại bằng tên tiếng Anh hoặc tiếng Hàn của quốc gia.',
    passportLabel: '2. Loại hộ chiếu',
    purposeLabel: '3. Mục đích đến',
    destinationLabel: '4. Khu vực đến',
    stayLabel: '5. Số ngày dự kiến lưu trú',
    stayHelper: 'Bạn dự định lưu trú khoảng bao nhiêu ngày?',
    ageLabel: 'Nhóm tuổi (tùy chọn)',
    submit: 'Kiểm tra lộ trình',
    reset: 'Nhập lại',
    loading: 'Đang tải dữ liệu danh sách chính thức…',
    fetchFail: 'Không thể tải dữ liệu danh sách theo quốc gia. Ở trạng thái này, chúng tôi không thể cho biết bạn có được nhập cảnh miễn thị thực hay không. Vui lòng kiểm tra trực tiếp trên trang K-ETA chính thức, Cổng thị thực hoặc tại cơ quan đại diện Hàn Quốc có thẩm quyền.',
    resultPath: 'Lộ trình đề xuất',
    resultWhy: 'Vì sao là lộ trình này?',
    resultNext: 'Việc cần làm tiếp theo',
    resultWarn: 'Nhất định phải kiểm tra',
    resultOfficial: 'Xác nhận chính thức',
    resultAlt: 'Khả năng khác',
    sourceBadgeVerified: 'Đã xác nhận tiêu chuẩn chính thức',
    sourceBadgeNeedsRefresh: 'Cần xác nhận tính cập nhật chính thức',
    sourceBadgePartial: 'Dựa trên một phần tài liệu',
    sourceDatePrefix: 'Ngày cơ sở của nguồn',
    statusLikely: 'Lộ trình có thể xác nhận',
    statusJejuFree: 'Có thể miễn thị thực Jeju',
    statusTransitNoVisa: 'Quá cảnh — không cần thị thực',
    statusTransitVisa: 'Quá cảnh thuần túy — cần thị thực',
    statusVisaRequired: 'Cần thị thực',
    statusNotAvailable: 'Không thể',
    statusCheck: 'Cần xác nhận chính thức',
    srcItemDate: 'ngày cơ sở',
    srcItemConfidence: 'độ tin cậy',
    dataNote: 'Lưu ý về tài liệu',
    srcDetailsSummary: 'Nguồn · căn cứ tài liệu (chi tiết)',
    srcBasisLine: 'Nguồn chính thức mà câu trả lời này dựa vào:',
    srcMetaLine: 'Toàn bộ siêu dữ liệu nguồn: data/short-stay/sources.json',
    srcLegalLine: 'Hướng dẫn này là thông tin tham khảo dựa trên bản sao đã lưu của các danh sách chính thức và không có hiệu lực pháp lý. Hãy xác nhận cuối cùng tại K-ETA · Cổng thị thực · cơ quan đại diện Hàn Quốc · 1345.',
    countrySuggestAria: 'Gợi ý quốc gia',
    dataLoadFailBadge: 'Tải dữ liệu thất bại — cần kiểm tra trực tiếp trên trang chính thức',
    ctaSuffix: ' — kiểm tra khả năng miễn thị thực · Jeju · C-3 cho quốc tịch của bạn',
    similarCountry: 'Quốc gia tương tự',
    notInListNote: 'Nếu một quốc gia không có trong dữ liệu danh sách hiện được tải, thông thường bạn cần xin thị thực (như C-3) hoặc xác nhận chính thức tại cơ quan đại diện Hàn Quốc hoặc 1345.',
    linkKeta: 'Kiểm tra K-ETA',
    linkVisaPortal: 'Kiểm tra Cổng thị thực',
    linkHikorea: 'HiKorea',
    link1345: 'Nên xác nhận qua 1345',
    linkMission: 'Kiểm tra tại cơ quan đại diện Hàn Quốc'
  };
  var STR_TL = {
    title: 'Pagsusuri ng short-stay entry route ayon sa nasyonalidad',
    titleEn: 'Short-stay entry checker',
    subtitle: 'Tingnan ang posibilidad ng visa-free entry, Jeju visa-free entry, at C-3 visa batay sa nasyonalidad, pasaporte, destinasyon, at layunin.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. Nasyonalidad (bansang nag-isyu ng pasaporte)',
    countryPlaceholder: 'hal. Vietnam, 베트남, Japan, United States',
    countryHelper: 'Mag-type ng pangalan ng bansa para makita ang mga kandidato.',
    countryMissing: 'Pakilagay muna ang iyong nasyonalidad.',
    countryNotFound: 'Hindi natagpuan ang bansa. Subukan muli gamit ang English o Korean na pangalan ng bansa.',
    passportLabel: '2. Uri ng pasaporte',
    purposeLabel: '3. Layunin ng pagbisita',
    destinationLabel: '4. Destinasyon',
    stayLabel: '5. Planong haba ng pananatili',
    stayHelper: 'Mga ilang araw kang planong manatili?',
    ageLabel: 'Pangkat ng edad (opsyonal)',
    submit: 'Tingnan ang ruta',
    reset: 'Magsimulang muli',
    loading: 'Naglo-load ng opisyal na datos ng listahan…',
    fetchFail: 'Hindi ma-load ang datos ng listahan ng bansa. Sa ganitong kalagayan, hindi namin masasabi kung posible ang visa-free entry. Pakitiyak nang direkta sa opisyal na K-ETA site, sa Visa Portal, o sa may hurisdiksyong misyon ng Korea.',
    resultPath: 'Inirerekomendang ruta',
    resultWhy: 'Bakit ang rutang ito?',
    resultNext: 'Susunod na gagawin',
    resultWarn: 'Siguraduhing tingnan',
    resultOfficial: 'Opisyal na pagtiyak',
    resultAlt: 'Ibang posibilidad',
    sourceBadgeVerified: 'Natiyak ang opisyal na pamantayan',
    sourceBadgeNeedsRefresh: 'Kailangang tiyakin ang opisyal na pagiging kasalukuyan',
    sourceBadgePartial: 'Batay sa bahagyang mga pinagmulan',
    sourceDatePrefix: 'Petsang batayan ng pinagmulan',
    statusLikely: 'Posibleng ruta',
    statusJejuFree: 'Posible ang Jeju visa-free',
    statusTransitNoVisa: 'Transit — walang visa',
    statusTransitVisa: 'Purong transit — kailangan ng visa',
    statusVisaRequired: 'Kailangan ng visa',
    statusNotAvailable: 'Hindi available',
    statusCheck: 'Kailangan ng opisyal na pagtiyak',
    srcItemDate: 'petsang batayan',
    srcItemConfidence: 'antas ng tiwala',
    dataNote: 'Paalala sa datos',
    srcDetailsSummary: 'Mga pinagmulan at batayan ng datos (detalye)',
    srcBasisLine: 'Opisyal na pinagmulan na pinagbabatayan ng sagot na ito:',
    srcMetaLine: 'Buong metadata ng pinagmulan: data/short-stay/sources.json',
    srcLegalLine: 'Ang gabay na ito ay reference na impormasyon batay sa naka-imbak na kopya ng mga opisyal na listahan at walang legal na bisa. Tiyakin ang pinal sa K-ETA, Visa Portal, misyon ng Korea, o 1345.',
    countrySuggestAria: 'Mga kandidatong bansa',
    dataLoadFailBadge: 'Bigong mag-load ng datos — tiyakin nang direkta sa opisyal na site',
    ctaSuffix: ' — tingnan ang posibilidad ng visa-free / Jeju / C-3 para sa iyong nasyonalidad',
    similarCountry: 'Mga katulad na bansa',
    notInListNote: 'Kung wala ang isang bansa sa kasalukuyang na-load na datos ng listahan, kadalasang kailangan mong mag-apply ng visa (tulad ng C-3) o magtiyak nang opisyal sa misyon ng Korea o 1345.',
    linkKeta: 'Tingnan ang K-ETA',
    linkVisaPortal: 'Tingnan ang Visa Portal',
    linkHikorea: 'HiKorea',
    link1345: 'Tiyakin sa 1345',
    linkMission: 'Tingnan sa misyon ng Korea'
  };
  var STR_ID = {
    title: 'Periksa jalur masuk jangka pendek per kewarganegaraan',
    titleEn: 'Short-stay entry checker',
    subtitle: 'Periksa kemungkinan masuk bebas visa, bebas visa Jeju, dan visa C-3 berdasarkan kewarganegaraan, paspor, wilayah tujuan, dan tujuan kunjungan.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. Kewarganegaraan (negara penerbit paspor)',
    countryPlaceholder: 'Contoh: Vietnam, 베트남, Jepang, United States',
    countryHelper: 'Ketik nama negara untuk melihat kandidat.',
    countryMissing: 'Silakan masukkan kewarganegaraan Anda terlebih dahulu.',
    countryNotFound: 'Negara tidak ditemukan. Coba lagi dengan nama negara dalam bahasa Inggris atau Korea.',
    passportLabel: '2. Jenis paspor',
    purposeLabel: '3. Tujuan kunjungan',
    destinationLabel: '4. Wilayah tujuan',
    stayLabel: '5. Perkiraan lama tinggal',
    stayHelper: 'Kira-kira berapa hari Anda berencana tinggal?',
    ageLabel: 'Kelompok usia (opsional)',
    submit: 'Periksa jalur',
    reset: 'Mulai ulang',
    loading: 'Memuat data daftar resmi…',
    fetchFail: 'Tidak dapat memuat data daftar per negara. Dalam keadaan ini, kami tidak dapat memberi tahu apakah masuk bebas visa dimungkinkan. Silakan periksa langsung di situs resmi K-ETA, Portal Visa, atau pada perwakilan Korea yang berwenang.',
    resultPath: 'Jalur yang disarankan',
    resultWhy: 'Mengapa jalur ini?',
    resultNext: 'Yang harus dilakukan selanjutnya',
    resultWarn: 'Wajib diperiksa',
    resultOfficial: 'Konfirmasi resmi',
    resultAlt: 'Kemungkinan lain',
    sourceBadgeVerified: 'Standar resmi terverifikasi',
    sourceBadgeNeedsRefresh: 'Perlu memverifikasi kemutakhiran resmi',
    sourceBadgePartial: 'Berdasarkan sebagian sumber',
    sourceDatePrefix: 'Tanggal dasar sumber',
    statusLikely: 'Jalur yang mungkin',
    statusJejuFree: 'Bebas visa Jeju dimungkinkan',
    statusTransitNoVisa: 'Transit — tanpa visa',
    statusTransitVisa: 'Transit murni — perlu visa',
    statusVisaRequired: 'Perlu visa',
    statusNotAvailable: 'Tidak tersedia',
    statusCheck: 'Perlu konfirmasi resmi',
    srcItemDate: 'tanggal dasar',
    srcItemConfidence: 'tingkat keyakinan',
    dataNote: 'Catatan data',
    srcDetailsSummary: 'Sumber & dasar data (rincian)',
    srcBasisLine: 'Sumber resmi yang menjadi dasar jawaban ini:',
    srcMetaLine: 'Seluruh metadata sumber: data/short-stay/sources.json',
    srcLegalLine: 'Panduan ini adalah informasi rujukan berdasarkan salinan tersimpan dari daftar resmi dan tidak memiliki kekuatan hukum. Konfirmasi akhir di K-ETA, Portal Visa, perwakilan Korea, atau 1345.',
    countrySuggestAria: 'Kandidat negara',
    dataLoadFailBadge: 'Gagal memuat data — perlu memeriksa langsung di situs resmi',
    ctaSuffix: ' — periksa kemungkinan bebas visa / Jeju / C-3 untuk kewarganegaraan Anda',
    similarCountry: 'Negara serupa',
    notInListNote: 'Jika suatu negara tidak ada dalam data daftar yang sedang dimuat, umumnya Anda perlu mengajukan visa (seperti C-3) atau melakukan konfirmasi resmi pada perwakilan Korea atau 1345.',
    linkKeta: 'Periksa K-ETA',
    linkVisaPortal: 'Periksa Portal Visa',
    linkHikorea: 'HiKorea',
    link1345: 'Disarankan konfirmasi melalui 1345',
    linkMission: 'Periksa pada perwakilan Korea'
  };
  var STR_RU = {
    title: 'Проверка путей краткосрочного въезда по гражданству',
    titleEn: 'Short-stay entry checker',
    subtitle: 'Проверьте возможность безвизового въезда, безвизового въезда на Чеджу и визы C-3 на основе гражданства, паспорта, региона назначения и цели поездки.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. Гражданство (страна выдачи паспорта)',
    countryPlaceholder: 'напр.: Вьетнам, Vietnam, Япония, United States',
    countryHelper: 'Введите название страны, чтобы увидеть варианты.',
    countryMissing: 'Сначала укажите гражданство.',
    countryNotFound: 'Страна не найдена. Попробуйте снова, введя название страны на английском или корейском языке.',
    passportLabel: '2. Тип паспорта',
    purposeLabel: '3. Цель поездки',
    destinationLabel: '4. Регион назначения',
    stayLabel: '5. Планируемое число дней пребывания',
    stayHelper: 'Примерно сколько дней вы планируете остаться?',
    ageLabel: 'Возрастная группа (необязательно)',
    submit: 'Проверить путь',
    reset: 'Начать заново',
    loading: 'Загрузка данных официального списка…',
    fetchFail: 'Не удалось загрузить данные списка по странам. В этом состоянии мы не можем сообщить, возможен ли безвизовый въезд. Пожалуйста, проверьте напрямую на официальном сайте K-ETA, на Визовом портале или в компетентном корейском представительстве.',
    resultPath: 'Рекомендуемый путь',
    resultWhy: 'Почему этот путь?',
    resultNext: 'Что делать дальше',
    resultWarn: 'Обязательно проверьте',
    resultOfficial: 'Официальная проверка',
    resultAlt: 'Другие возможности',
    sourceBadgeVerified: 'Официальный стандарт подтверждён',
    sourceBadgeNeedsRefresh: 'Требуется проверка актуальности официальных данных',
    sourceBadgePartial: 'На основе части источников',
    sourceDatePrefix: 'Дата источника',
    statusLikely: 'Возможный путь',
    statusJejuFree: 'Безвизовый въезд на Чеджу возможен',
    statusTransitNoVisa: 'Транзит — без визы',
    statusTransitVisa: 'Чистый транзит — нужна виза',
    statusVisaRequired: 'Нужна виза',
    statusNotAvailable: 'Недоступно',
    statusCheck: 'Нужна официальная проверка',
    srcItemDate: 'дата',
    srcItemConfidence: 'уровень достоверности',
    dataNote: 'Примечание к данным',
    srcDetailsSummary: 'Источники и основа данных (подробно)',
    srcBasisLine: 'Официальные источники, на которые опирается этот ответ:',
    srcMetaLine: 'Полные метаданные источников: data/short-stay/sources.json',
    srcLegalLine: 'Это руководство является справочной информацией на основе сохранённых копий официальных списков и не имеет юридической силы. Окончательно подтвердите в K-ETA, на Визовом портале, в корейском представительстве или по телефону 1345.',
    countrySuggestAria: 'Варианты стран',
    dataLoadFailBadge: 'Не удалось загрузить данные — проверьте напрямую на официальном сайте',
    ctaSuffix: ' — проверьте возможность безвизового въезда / Чеджу / C-3 для вашего гражданства',
    similarCountry: 'Похожие страны',
    notInListNote: 'Если страны нет в загруженных данных списка, как правило, требуется подать заявление на визу (например, C-3) либо официально уточнить в корейском представительстве или по телефону 1345.',
    linkKeta: 'Проверить K-ETA',
    linkVisaPortal: 'Проверить Визовый портал',
    linkHikorea: 'HiKorea',
    link1345: 'Рекомендуем уточнить по 1345',
    linkMission: 'Уточнить в корейском представительстве'
  };
  var STR_FR = {
    title: 'Vérification des parcours d’entrée de court séjour par nationalité',
    titleEn: 'Short-stay entry checker',
    subtitle: 'Vérifiez les possibilités d’entrée sans visa, d’entrée sans visa à Jeju et de visa C-3 en fonction de la nationalité, du passeport, de la destination et de l’objet de la visite.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. Nationalité (pays de délivrance du passeport)',
    countryPlaceholder: 'ex. : Vietnam, 베트남, Japon, United States',
    countryHelper: 'Saisissez un nom de pays pour voir les suggestions.',
    countryMissing: 'Veuillez d’abord saisir votre nationalité.',
    countryNotFound: 'Pays introuvable. Réessayez avec le nom du pays en anglais ou en coréen.',
    passportLabel: '2. Type de passeport',
    purposeLabel: '3. Objet de la visite',
    destinationLabel: '4. Destination',
    stayLabel: '5. Durée de séjour prévue',
    stayHelper: 'Combien de jours environ prévoyez-vous de rester ?',
    ageLabel: 'Tranche d’âge (facultatif)',
    submit: 'Vérifier le parcours',
    reset: 'Recommencer',
    loading: 'Chargement des données de la liste officielle…',
    fetchFail: 'Impossible de charger les données de la liste par pays. Dans cet état, nous ne pouvons pas vous indiquer si l’entrée sans visa est possible. Veuillez vérifier directement sur le site officiel K-ETA, sur le Portail des visas ou auprès de la mission coréenne compétente.',
    resultPath: 'Parcours recommandé',
    resultWhy: 'Pourquoi ce parcours ?',
    resultNext: 'Que faire ensuite',
    resultWarn: 'À vérifier impérativement',
    resultOfficial: 'Vérification officielle',
    resultAlt: 'Autres possibilités',
    sourceBadgeVerified: 'Norme officielle vérifiée',
    sourceBadgeNeedsRefresh: 'Vérifier l’actualité officielle',
    sourceBadgePartial: 'Basé sur des sources partielles',
    sourceDatePrefix: 'Source à la date du',
    statusLikely: 'Parcours possible',
    statusJejuFree: 'Entrée sans visa à Jeju possible',
    statusTransitNoVisa: 'Transit — sans visa',
    statusTransitVisa: 'Transit pur — visa requis',
    statusVisaRequired: 'Visa requis',
    statusNotAvailable: 'Non disponible',
    statusCheck: 'Vérification officielle nécessaire',
    srcItemDate: 'à la date du',
    srcItemConfidence: 'niveau de confiance',
    dataNote: 'Note sur les données',
    srcDetailsSummary: 'Sources et base des données (détails)',
    srcBasisLine: 'Sources officielles sur lesquelles repose cette réponse :',
    srcMetaLine: 'Métadonnées complètes des sources : data/short-stay/sources.json',
    srcLegalLine: 'Ces informations sont fournies à titre indicatif sur la base de copies enregistrées des listes officielles et n’ont aucune valeur juridique. Confirmez en dernier ressort auprès de K-ETA, du Portail des visas, d’une mission coréenne ou du 1345.',
    countrySuggestAria: 'Pays suggérés',
    dataLoadFailBadge: 'Échec du chargement des données — vérifiez directement sur le site officiel',
    ctaSuffix: ' — vérifiez les possibilités sans visa / Jeju / C-3 pour votre nationalité',
    similarCountry: 'Pays similaires',
    notInListNote: 'Si un pays ne figure pas dans les données de la liste actuellement chargées, vous devez en général demander un visa (tel que le C-3) ou obtenir une confirmation officielle auprès d’une mission coréenne ou du 1345.',
    linkKeta: 'Vérifier le K-ETA',
    linkVisaPortal: 'Vérifier le Portail des visas',
    linkHikorea: 'HiKorea',
    link1345: 'Vérification via le 1345 recommandée',
    linkMission: 'Vérifier auprès d’une mission coréenne'
  };
  var STR_ES = {
    title: 'Consulta de rutas de entrada de corta estancia por nacionalidad',
    titleEn: 'Short-stay entry checker',
    subtitle: 'Consulte las posibilidades de entrada sin visado, entrada sin visado a Jeju y visado C-3 según la nacionalidad, el pasaporte, el destino y el motivo de la visita.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. Nacionalidad (país emisor del pasaporte)',
    countryPlaceholder: 'p. ej.: Vietnam, 베트남, Japón, United States',
    countryHelper: 'Escriba el nombre de un país para ver los candidatos.',
    countryMissing: 'Introduzca primero su nacionalidad.',
    countryNotFound: 'País no encontrado. Inténtelo de nuevo con el nombre del país en inglés o en coreano.',
    passportLabel: '2. Tipo de pasaporte',
    purposeLabel: '3. Motivo de la visita',
    destinationLabel: '4. Destino',
    stayLabel: '5. Duración prevista de la estancia',
    stayHelper: '¿Cuántos días tiene previsto quedarse aproximadamente?',
    ageLabel: 'Grupo de edad (opcional)',
    submit: 'Consultar ruta',
    reset: 'Empezar de nuevo',
    loading: 'Cargando los datos de la lista oficial…',
    fetchFail: 'No se pudieron cargar los datos de la lista por países. En este estado no podemos indicarle si es posible la entrada sin visado. Verifíquelo directamente en el sitio oficial de K-ETA, en el Portal de Visados o en la misión coreana competente.',
    resultPath: 'Ruta recomendada',
    resultWhy: '¿Por qué esta ruta?',
    resultNext: 'Qué hacer a continuación',
    resultWarn: 'Asegúrese de comprobar',
    resultOfficial: 'Verificación oficial',
    resultAlt: 'Otras posibilidades',
    sourceBadgeVerified: 'Estándar oficial verificado',
    sourceBadgeNeedsRefresh: 'Verificar la actualidad oficial',
    sourceBadgePartial: 'Basado en fuentes parciales',
    sourceDatePrefix: 'Fuente con fecha de',
    statusLikely: 'Ruta posible',
    statusJejuFree: 'Entrada sin visado a Jeju posible',
    statusTransitNoVisa: 'Tránsito — sin visado',
    statusTransitVisa: 'Tránsito puro — se requiere visado',
    statusVisaRequired: 'Se requiere visado',
    statusNotAvailable: 'No disponible',
    statusCheck: 'Se requiere verificación oficial',
    srcItemDate: 'con fecha de',
    srcItemConfidence: 'nivel de confianza',
    dataNote: 'Nota sobre los datos',
    srcDetailsSummary: 'Fuentes y base de los datos (detalles)',
    srcBasisLine: 'Fuentes oficiales en las que se basa esta respuesta:',
    srcMetaLine: 'Metadatos completos de las fuentes: data/short-stay/sources.json',
    srcLegalLine: 'Esta orientación es información de referencia basada en copias almacenadas de listas oficiales y no tiene efecto jurídico. Confirme de forma definitiva en K-ETA, el Portal de Visados, una misión coreana o el 1345.',
    countrySuggestAria: 'Países candidatos',
    dataLoadFailBadge: 'Error al cargar los datos — verifíquelo directamente en el sitio oficial',
    ctaSuffix: ' — consulte las posibilidades sin visado / Jeju / C-3 para su nacionalidad',
    similarCountry: 'Países similares',
    notInListNote: 'Si un país no figura en los datos de la lista cargados actualmente, por lo general debe solicitar un visado (como el C-3) o confirmarlo oficialmente en una misión coreana o el 1345.',
    linkKeta: 'Consultar K-ETA',
    linkVisaPortal: 'Consultar el Portal de Visados',
    linkHikorea: 'HiKorea',
    link1345: 'Se recomienda verificar mediante el 1345',
    linkMission: 'Consultar en una misión coreana'
  };
  var STR_AR = {
    title: 'التحقق من مسارات الدخول قصير الأمد حسب الجنسية',
    titleEn: 'Short-stay entry checker',
    subtitle: 'تحقق من إمكانية الدخول دون تأشيرة، والدخول دون تأشيرة إلى جيجو، وتأشيرة C-3 بناءً على الجنسية وجواز السفر ومنطقة الوجهة والغرض.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. الجنسية (الدولة المُصدِّرة لجواز السفر)',
    countryPlaceholder: 'مثال: فيتنام، Vietnam، اليابان، United States',
    countryHelper: 'اكتب اسم الدولة لعرض المقترحات.',
    countryMissing: 'يرجى إدخال جنسيتك أولاً.',
    countryNotFound: 'لم يتم العثور على الدولة. أعد المحاولة باسم الدولة بالإنجليزية أو الكورية.',
    passportLabel: '2. نوع جواز السفر',
    purposeLabel: '3. غرض الزيارة',
    destinationLabel: '4. منطقة الوجهة',
    stayLabel: '5. عدد أيام الإقامة المتوقعة',
    stayHelper: 'كم يوماً تقريباً تنوي البقاء؟',
    ageLabel: 'الفئة العمرية (اختياري)',
    submit: 'تحقق من المسار',
    reset: 'إعادة الإدخال',
    loading: 'جارٍ تحميل بيانات القائمة الرسمية…',
    fetchFail: 'تعذّر تحميل بيانات القائمة حسب الدولة. في هذه الحالة لا يمكننا إخبارك بإمكانية الدخول دون تأشيرة. يرجى التحقق مباشرةً من موقع K-ETA الرسمي أو بوابة التأشيرات أو لدى البعثة الكورية المختصة.',
    resultPath: 'المسار الموصى به',
    resultWhy: 'لماذا هذا المسار؟',
    resultNext: 'ما يجب فعله بعد ذلك',
    resultWarn: 'تأكد من التحقق',
    resultOfficial: 'التحقق الرسمي',
    resultAlt: 'احتمالات أخرى',
    sourceBadgeVerified: 'تم التحقق من المعيار الرسمي',
    sourceBadgeNeedsRefresh: 'يلزم التحقق من حداثة المصدر الرسمي',
    sourceBadgePartial: 'استناداً إلى مصادر جزئية',
    sourceDatePrefix: 'تاريخ المصدر',
    statusLikely: 'مسار ممكن',
    statusJejuFree: 'الدخول دون تأشيرة إلى جيجو ممكن',
    statusTransitNoVisa: 'عبور — دون تأشيرة',
    statusTransitVisa: 'عبور بحت — تلزم تأشيرة',
    statusVisaRequired: 'تلزم تأشيرة',
    statusNotAvailable: 'غير متاح',
    statusCheck: 'يلزم التحقق الرسمي',
    srcItemDate: 'تاريخ المصدر',
    srcItemConfidence: 'درجة الموثوقية',
    dataNote: 'ملاحظة على البيانات',
    srcDetailsSummary: 'المصادر وأساس البيانات (التفاصيل)',
    srcBasisLine: 'المصادر الرسمية التي تستند إليها هذه الإجابة:',
    srcMetaLine: 'بيانات المصادر الوصفية الكاملة: data/short-stay/sources.json',
    srcLegalLine: 'هذا الإرشاد معلومات مرجعية تستند إلى نسخ مخزّنة من القوائم الرسمية وليس له أثر قانوني. للتأكيد النهائي راجع K-ETA أو بوابة التأشيرات أو البعثة الكورية أو 1345.',
    countrySuggestAria: 'الدول المقترحة',
    dataLoadFailBadge: 'فشل تحميل البيانات — يلزم التحقق مباشرةً من الموقع الرسمي',
    ctaSuffix: ' — تحقق من إمكانيات الدخول دون تأشيرة / جيجو / C-3 لجنسيتك',
    similarCountry: 'دول مشابهة',
    notInListNote: 'إذا لم تكن الدولة ضمن بيانات القائمة المحمّلة حالياً، فعادةً ما يلزم التقدّم بطلب تأشيرة (مثل C-3) أو التأكيد الرسمي لدى البعثة الكورية أو 1345.',
    linkKeta: 'تحقق من K-ETA',
    linkVisaPortal: 'تحقق من بوابة التأشيرات',
    linkHikorea: 'HiKorea',
    link1345: 'يُنصح بالتحقق عبر 1345',
    linkMission: 'تحقق لدى البعثة الكورية'
  };
  var STR_DE = {
    title: 'Prüfung der Kurzeinreisewege nach Staatsangehörigkeit',
    titleEn: 'Short-stay entry checker',
    subtitle: 'Prüfen Sie die Möglichkeiten der visafreien Einreise, der visafreien Einreise nach Jeju und des C-3-Visums anhand von Staatsangehörigkeit, Pass, Zielregion und Zweck.',
    eyebrow: 'Short-stay entry',
    countryLabel: '1. Staatsangehörigkeit (Ausstellungsland des Passes)',
    countryPlaceholder: 'z. B. Vietnam, 베트남, Japan, United States',
    countryHelper: 'Geben Sie einen Ländernamen ein, um Vorschläge zu sehen.',
    countryMissing: 'Bitte geben Sie zuerst Ihre Staatsangehörigkeit ein.',
    countryNotFound: 'Land nicht gefunden. Versuchen Sie es erneut mit dem englischen oder koreanischen Ländernamen.',
    passportLabel: '2. Passart',
    purposeLabel: '3. Zweck des Besuchs',
    destinationLabel: '4. Zielregion',
    stayLabel: '5. Geplante Aufenthaltsdauer',
    stayHelper: 'Wie viele Tage möchten Sie ungefähr bleiben?',
    ageLabel: 'Altersgruppe (optional)',
    submit: 'Weg prüfen',
    reset: 'Neu beginnen',
    loading: 'Offizielle Listendaten werden geladen…',
    fetchFail: 'Die Listendaten nach Ländern konnten nicht geladen werden. In diesem Zustand können wir nicht angeben, ob eine visafreie Einreise möglich ist. Bitte prüfen Sie es direkt auf der offiziellen K-ETA-Website, im Visa-Portal oder bei der zuständigen koreanischen Auslandsvertretung.',
    resultPath: 'Empfohlener Weg',
    resultWhy: 'Warum dieser Weg?',
    resultNext: 'Nächste Schritte',
    resultWarn: 'Unbedingt prüfen',
    resultOfficial: 'Offizielle Bestätigung',
    resultAlt: 'Weitere Möglichkeiten',
    sourceBadgeVerified: 'Offizieller Standard bestätigt',
    sourceBadgeNeedsRefresh: 'Aktualität der offiziellen Angaben prüfen',
    sourceBadgePartial: 'Auf Basis teilweiser Quellen',
    sourceDatePrefix: 'Quelle mit Stand vom',
    statusLikely: 'Möglicher Weg',
    statusJejuFree: 'Visafreie Einreise nach Jeju möglich',
    statusTransitNoVisa: 'Transit — kein Visum',
    statusTransitVisa: 'Reiner Transit — Visum erforderlich',
    statusVisaRequired: 'Visum erforderlich',
    statusNotAvailable: 'Nicht verfügbar',
    statusCheck: 'Offizielle Bestätigung erforderlich',
    srcItemDate: 'Stand',
    srcItemConfidence: 'Vertrauensgrad',
    dataNote: 'Hinweis zu den Daten',
    srcDetailsSummary: 'Quellen & Datengrundlage (Details)',
    srcBasisLine: 'Offizielle Quellen, auf die sich diese Antwort stützt:',
    srcMetaLine: 'Vollständige Quellen-Metadaten: data/short-stay/sources.json',
    srcLegalLine: 'Diese Hinweise sind Referenzinformationen auf Basis gespeicherter Kopien offizieller Listen und haben keine rechtliche Wirkung. Bestätigen Sie abschließend bei K-ETA, im Visa-Portal, bei einer koreanischen Auslandsvertretung oder unter 1345.',
    countrySuggestAria: 'Ländervorschläge',
    dataLoadFailBadge: 'Laden der Daten fehlgeschlagen — bitte direkt auf der offiziellen Website prüfen',
    ctaSuffix: ' — Möglichkeiten visafrei / Jeju / C-3 für Ihre Staatsangehörigkeit prüfen',
    similarCountry: 'Ähnliche Länder',
    notInListNote: 'Wenn ein Land nicht in den aktuell geladenen Listendaten enthalten ist, müssen Sie in der Regel ein Visum (z. B. C-3) beantragen oder es offiziell bei einer koreanischen Auslandsvertretung oder unter 1345 bestätigen lassen.',
    linkKeta: 'K-ETA prüfen',
    linkVisaPortal: 'Visa-Portal prüfen',
    linkHikorea: 'HiKorea',
    link1345: 'Bestätigung über 1345 empfohlen',
    linkMission: 'Bei einer koreanischen Auslandsvertretung prüfen'
  };
  var STR_TR = {
    "title": "Kısa süreli giriş rotası kontrolü",
    "titleEn": "Kısa süreli giriş kontrolü",
    "subtitle": "Uyruk, pasaport, gidilecek bölge ve amaca göre vizesiz giriş, Jeju vizesiz giriş ve C-3 vize olanaklarını kontrol edin.",
    "eyebrow": "Kısa süreli giriş",
    "countryLabel": "1. Uyruk (pasaportu veren ülke)",
    "countryPlaceholder": "örn. Vietnam, Japonya, Amerika Birleşik Devletleri",
    "countryHelper": "Aday ülkeleri görmek için bir ülke adı yazın.",
    "countryMissing": "Lütfen önce uyruğunuzu girin.",
    "countryNotFound": "Ülke bulunamadı. İngilizce veya Korece ülke adıyla tekrar deneyin.",
    "passportLabel": "2. Pasaport türü",
    "purposeLabel": "3. Ziyaret amacı",
    "destinationLabel": "4. Gidilecek bölge",
    "stayLabel": "5. Planlanan kalış süresi",
    "stayHelper": "Yaklaşık kaç gün kalmayı planlıyorsunuz?",
    "ageLabel": "Yaş grubu (isteğe bağlı)",
    "submit": "Rotayı kontrol et",
    "reset": "Baştan başla",
    "loading": "Resmi liste verileri yükleniyor…",
    "fetchFail": "Ülke listesi verileri yüklenemedi. Bu durumda vizesiz girişin mümkün olup olmadığını size bildiremeyiz. Lütfen doğrudan resmi K-ETA sitesinden, Vize Portalı'ndan veya yetkili Kore temsilciliğinden teyit edin.",
    "resultPath": "Önerilen yol",
    "resultWhy": "Neden bu yol?",
    "resultNext": "Sonra yapılacaklar",
    "resultWarn": "Mutlaka kontrol edin",
    "resultOfficial": "Resmi doğrulama",
    "resultAlt": "Diğer olasılıklar",
    "sourceBadgeVerified": "Resmi standart doğrulandı",
    "sourceBadgeNeedsRefresh": "Resmi güncelliği doğrulayın",
    "sourceBadgePartial": "Kısmi kaynaklara dayalı",
    "sourceDatePrefix": "Kaynak tarihi",
    "statusLikely": "Olası rota",
    "statusJejuFree": "Jeju vizesiz giriş mümkün",
    "statusTransitNoVisa": "Transit — vize gerekmez",
    "statusTransitVisa": "Salt transit — vize gerekli",
    "statusVisaRequired": "Vize gerekli",
    "statusNotAvailable": "Mevcut değil",
    "statusCheck": "Resmi kontrol gerekli",
    "srcItemDate": "geçerlilik tarihi",
    "srcItemConfidence": "güven düzeyi",
    "dataNote": "Veri notu",
    "srcDetailsSummary": "Kaynaklar ve veri dayanağı (ayrıntılar)",
    "srcBasisLine": "Bu yanıtın dayandığı resmi kaynaklar:",
    "srcMetaLine": "Tam kaynak meta verileri: data/short-stay/sources.json",
    "srcLegalLine": "Bu rehber, resmi listelerin saklanan kopyalarına dayanan referans bilgisidir ve hukuki bir etkisi yoktur. Son teyidi K-ETA, Vize Portalı, bir Kore temsilciliği veya 1345 üzerinden yapın.",
    "countrySuggestAria": "Aday ülkeler",
    "dataLoadFailBadge": "Veri yüklemesi başarısız — resmi siteden doğrudan doğrulayın",
    "ctaSuffix": " — uyruğunuz için vizesiz / Jeju / C-3 olanaklarını kontrol edin",
    "similarCountry": "Benzer ülkeler",
    "notInListNote": "Bir ülke şu anda yüklü liste verilerinde yoksa, genellikle bir vize (örneğin C-3) başvurusu yapmanız veya bir Kore temsilciliği ya da 1345 üzerinden resmi olarak teyit etmeniz gerekir.",
    "linkKeta": "K-ETA'yı kontrol et",
    "linkVisaPortal": "Vize Portalı'nı kontrol et",
    "linkHikorea": "HiKorea",
    "link1345": "1345 üzerinden doğrula",
    "linkMission": "Kore temsilciliğine danışın"
  };
  var STR_UK = {
    "title": "Перевірка маршруту короткострокового в'їзду",
    "titleEn": "Перевірка короткострокового в'їзду",
    "subtitle": "Перевірте можливості безвізового в'їзду, безвізового в'їзду на Чеджу та візи C-3 на основі громадянства, паспорта, регіону призначення та мети.",
    "eyebrow": "Короткостроковий в'їзд",
    "countryLabel": "1. Громадянство (країна видачі паспорта)",
    "countryPlaceholder": "напр. В'єтнам, Японія, Сполучені Штати",
    "countryHelper": "Введіть назву країни, щоб побачити варіанти.",
    "countryMissing": "Будь ласка, спочатку вкажіть своє громадянство.",
    "countryNotFound": "Країну не знайдено. Спробуйте ще раз, вказавши назву країни англійською або корейською.",
    "passportLabel": "2. Тип паспорта",
    "purposeLabel": "3. Мета візиту",
    "destinationLabel": "4. Регіон призначення",
    "stayLabel": "5. Запланована тривалість перебування",
    "stayHelper": "Приблизно скільки днів ви плануєте залишитися?",
    "ageLabel": "Вікова група (необов'язково)",
    "submit": "Перевірити маршрут",
    "reset": "Почати спочатку",
    "loading": "Завантаження офіційних даних списку…",
    "fetchFail": "Не вдалося завантажити дані списку країн. У такому стані ми не можемо повідомити, чи можливий безвізовий в'їзд. Будь ласка, перевірте безпосередньо на офіційному сайті K-ETA, у Візовому порталі або у відповідному корейському представництві.",
    "resultPath": "Рекомендований шлях",
    "resultWhy": "Чому цей шлях?",
    "resultNext": "Що робити далі",
    "resultWarn": "Обов'язково перевірте",
    "resultOfficial": "Офіційна перевірка",
    "resultAlt": "Інші можливості",
    "sourceBadgeVerified": "Офіційний стандарт підтверджено",
    "sourceBadgeNeedsRefresh": "Перевірте офіційну актуальність",
    "sourceBadgePartial": "На основі часткових джерел",
    "sourceDatePrefix": "Джерело станом на",
    "statusLikely": "Можливий маршрут",
    "statusJejuFree": "Можливий безвізовий в'їзд на Чеджу",
    "statusTransitNoVisa": "Транзит — віза не потрібна",
    "statusTransitVisa": "Чистий транзит — потрібна віза",
    "statusVisaRequired": "Потрібна віза",
    "statusNotAvailable": "Недоступно",
    "statusCheck": "Потрібна офіційна перевірка",
    "srcItemDate": "станом на",
    "srcItemConfidence": "достовірність",
    "dataNote": "Примітка щодо даних",
    "srcDetailsSummary": "Джерела та основа даних (детально)",
    "srcBasisLine": "Офіційні джерела, на які спирається ця відповідь:",
    "srcMetaLine": "Повні метадані джерел: data/short-stay/sources.json",
    "srcLegalLine": "Ця настанова є довідковою інформацією на основі збережених копій офіційних списків і не має юридичної сили. Остаточно підтвердьте через K-ETA, Візовий портал, корейське представництво або 1345.",
    "countrySuggestAria": "Варіанти країн",
    "dataLoadFailBadge": "Не вдалося завантажити дані — перевірте безпосередньо на офіційному сайті",
    "ctaSuffix": " — перевірте можливості безвізового / Чеджу / C-3 для вашого громадянства",
    "similarCountry": "Схожі країни",
    "notInListNote": "Якщо країни немає в наразі завантажених даних списку, зазвичай потрібно подати заявку на візу (наприклад, C-3) або офіційно підтвердити через корейське представництво чи 1345.",
    "linkKeta": "Перевірити K-ETA",
    "linkVisaPortal": "Перевірити Візовий портал",
    "linkHikorea": "HiKorea",
    "link1345": "Перевірити через 1345",
    "linkMission": "Уточніть у корейському представництві"
  };
  var STR_PACKS = {
    ko: STR_KO, en: STR_EN, 'zh-CN': STR_ZH,
    ja: STR_JA, vi: STR_VI, tl: STR_TL, id: STR_ID, ru: STR_RU,
    fr: STR_FR, es: STR_ES, ar: STR_AR, de: STR_DE, tr: STR_TR, uk: STR_UK
  };
  var STR = (typeof Proxy === 'function')
    ? new Proxy({}, { get: function (_t, k) { var p = STR_PACKS[sscLang()] || STR_KO; return (p[k] != null) ? p[k] : STR_KO[k]; } })
    : STR_KO;

  // Option labels are chrome; data carries label (ko) + labelEn. optionHtml()
  // picks the active-language label at render time.
  var OPT_LABEL_FIELD = {
    en: 'labelEn', 'zh-CN': 'labelZh', ja: 'labelJa', vi: 'labelVi', tl: 'labelTl',
    id: 'labelId', ru: 'labelRu', fr: 'labelFr', es: 'labelEs', ar: 'labelAr', de: 'labelDe', tr: 'labelTr', uk: 'labelUk'
  };
  function optLabel(o) {
    var field = OPT_LABEL_FIELD[sscLang()];
    return (field && o[field]) ? o[field] : o.label;
  }

  var PASSPORT_OPTIONS = [
    { value: 'ordinary', label: '일반여권', labelEn: 'Ordinary passport', labelZh: '普通护照', labelJa: '一般旅券', labelVi: 'Hộ chiếu phổ thông', labelTl: 'Ordinaryong pasaporte', labelId: 'Paspor biasa', labelRu: 'Обычный паспорт', labelFr: 'Passeport ordinaire', labelEs: 'Pasaporte ordinario', labelAr: 'جواز سفر عادي', labelDe: 'Reisepass (gewöhnlich)', labelTr: "Umuma mahsus pasaport", labelUk: "Звичайний паспорт" },
    { value: 'diplomatic', label: '외교여권', labelEn: 'Diplomatic passport', labelZh: '外交护照', labelJa: '外交旅券', labelVi: 'Hộ chiếu ngoại giao', labelTl: 'Diplomatikong pasaporte', labelId: 'Paspor diplomatik', labelRu: 'Дипломатический паспорт', labelFr: 'Passeport diplomatique', labelEs: 'Pasaporte diplomático', labelAr: 'جواز سفر دبلوماسي', labelDe: 'Diplomatenpass', labelTr: "Diplomatik pasaport", labelUk: "Дипломатичний паспорт" },
    { value: 'official', label: '관용/공무여권', labelEn: 'Official/service passport', labelZh: '公务护照', labelJa: '公用旅券', labelVi: 'Hộ chiếu công vụ', labelTl: 'Official/service na pasaporte', labelId: 'Paspor dinas', labelRu: 'Служебный паспорт', labelFr: 'Passeport de service', labelEs: 'Pasaporte oficial/de servicio', labelAr: 'جواز سفر خدمة/رسمي', labelDe: 'Dienstpass', labelTr: "Hizmet/resmi pasaport", labelUk: "Службовий паспорт" },
    { value: 'special', label: '특별/서비스여권', labelEn: 'Special/service passport', labelZh: '特别/服务护照', labelJa: '特別/サービス旅券', labelVi: 'Hộ chiếu đặc biệt/dịch vụ', labelTl: 'Special/service na pasaporte', labelId: 'Paspor khusus/layanan', labelRu: 'Специальный/служебный паспорт', labelFr: 'Passeport spécial/de service', labelEs: 'Pasaporte especial/de servicio', labelAr: 'جواز سفر خاص/خدمة', labelDe: 'Sonder-/Servicepass', labelTr: "Özel/hizmet pasaportu", labelUk: "Спеціальний/службовий паспорт" },
    { value: 'unknown', label: '잘 모르겠음', labelEn: 'Not sure', labelZh: '不太清楚', labelJa: 'よくわからない', labelVi: 'Không rõ', labelTl: 'Hindi sigurado', labelId: 'Tidak yakin', labelRu: 'Не знаю', labelFr: 'Je ne sais pas', labelEs: 'No estoy seguro', labelAr: 'غير متأكد', labelDe: 'Nicht sicher', labelTr: "Emin değilim", labelUk: "Не впевнений(-а)" }
  ];
  var PURPOSE_OPTIONS = [
    { value: 'tourism', label: '관광', labelEn: 'Tourism', labelZh: '观光', labelJa: '観光', labelVi: 'Du lịch', labelTl: 'Turismo', labelId: 'Wisata', labelRu: 'Туризм', labelFr: 'Tourisme', labelEs: 'Turismo', labelAr: 'سياحة', labelDe: 'Tourismus', labelTr: "Turizm", labelUk: "Туризм" },
    { value: 'family_visit', label: '가족·지인 방문', labelEn: 'Visiting family/friends', labelZh: '探访家人·熟人', labelJa: '家族・知人の訪問', labelVi: 'Thăm gia đình/người quen', labelTl: 'Pagbisita sa pamilya/kakilala', labelId: 'Mengunjungi keluarga/kenalan', labelRu: 'Визит к семье/знакомым', labelFr: 'Visite à la famille/aux proches', labelEs: 'Visita a familiares/conocidos', labelAr: 'زيارة الأسرة/المعارف', labelDe: 'Besuch von Familie/Bekannten', labelTr: "Aile/tanıdık ziyareti", labelUk: "Відвідування родини/знайомих" },
    { value: 'transit', label: '환승', labelEn: 'Transit', labelZh: '过境', labelJa: '乗り継ぎ', labelVi: 'Quá cảnh', labelTl: 'Transit', labelId: 'Transit', labelRu: 'Транзит', labelFr: 'Transit', labelEs: 'Tránsito', labelAr: 'عبور', labelDe: 'Transit', labelTr: "Transit", labelUk: "Транзит" },
    { value: 'business', label: '출장·상담·계약', labelEn: 'Business trip/consultation/contract', labelZh: '出差·洽谈·签约', labelJa: '出張・商談・契約', labelVi: 'Công tác/đàm phán/ký hợp đồng', labelTl: 'Business trip/konsultasyon/kontrata', labelId: 'Perjalanan dinas/konsultasi/kontrak', labelRu: 'Командировка/переговоры/договор', labelFr: 'Voyage d’affaires/consultation/contrat', labelEs: 'Viaje de negocios/consulta/contrato', labelAr: 'رحلة عمل/تشاور/تعاقد', labelDe: 'Geschäftsreise/Beratung/Vertrag', labelTr: "İş gezisi/görüşme/sözleşme", labelUk: "Відрядження/переговори/контракт" },
    { value: 'medical', label: '의료관광', labelEn: 'Medical tourism', labelZh: '医疗观光', labelJa: '医療観光', labelVi: 'Du lịch y tế', labelTl: 'Medical tourism', labelId: 'Wisata medis', labelRu: 'Медицинский туризм', labelFr: 'Tourisme médical', labelEs: 'Turismo médico', labelAr: 'سياحة علاجية', labelDe: 'Medizintourismus', labelTr: "Sağlık turizmi", labelUk: "Медичний туризм" },
    { value: 'event', label: '행사·회의', labelEn: 'Event/conference', labelZh: '活动·会议', labelJa: 'イベント・会議', labelVi: 'Sự kiện/hội nghị', labelTl: 'Event/kumperensya', labelId: 'Acara/konferensi', labelRu: 'Мероприятие/конференция', labelFr: 'Événement/conférence', labelEs: 'Evento/conferencia', labelAr: 'فعالية/مؤتمر', labelDe: 'Veranstaltung/Konferenz', labelTr: "Etkinlik/toplantı", labelUk: "Захід/конференція" },
    { value: 'overseas_korean', label: '동포 방문', labelEn: 'Overseas Korean visit', labelZh: '同胞探访', labelJa: '同胞訪問', labelVi: 'Thăm kiều bào', labelTl: 'Pagbisita ng overseas Korean', labelId: 'Kunjungan etnis Korea perantauan', labelRu: 'Визит этнического корейца', labelFr: 'Visite de Coréen de l’étranger', labelEs: 'Visita de coreano en el extranjero', labelAr: 'زيارة من كوري مقيم بالخارج', labelDe: 'Besuch von Auslandskoreanern', labelTr: "Yurt dışı Koreli ziyareti", labelUk: "Візит закордонного корейця" },
    { value: 'work_or_profit', label: '취업·영리활동', labelEn: 'Work/profit-making activity', labelZh: '就业·营利活动', labelJa: '就労・営利活動', labelVi: 'Làm việc/hoạt động sinh lợi', labelTl: 'Trabaho/aktibidad na pangkita', labelId: 'Kerja/kegiatan mencari laba', labelRu: 'Работа/коммерческая деятельность', labelFr: 'Travail/activité lucrative', labelEs: 'Trabajo/actividad lucrativa', labelAr: 'عمل/نشاط ربحي', labelDe: 'Arbeit/Erwerbstätigkeit', labelTr: "İş/kazanç sağlayan faaliyet", labelUk: "Праця/комерційна діяльність" },
    { value: 'unknown', label: '잘 모르겠음', labelEn: 'Not sure', labelZh: '不太清楚', labelJa: 'よくわからない', labelVi: 'Không rõ', labelTl: 'Hindi sigurado', labelId: 'Tidak yakin', labelRu: 'Не знаю', labelFr: 'Je ne sais pas', labelEs: 'No estoy seguro', labelAr: 'غير متأكد', labelDe: 'Nicht sicher', labelTr: "Emin değilim", labelUk: "Не впевнений(-а)" }
  ];
  var DESTINATION_OPTIONS = [
    { value: 'mainland', label: '한국 본토', labelEn: 'Korean mainland', labelZh: '韩国本土', labelJa: '韓国本土', labelVi: 'Đất liền Hàn Quốc', labelTl: 'Korean mainland', labelId: 'Daratan utama Korea', labelRu: 'Материковая Корея', labelFr: 'Corée continentale', labelEs: 'Corea continental', labelAr: 'البر الكوري الرئيسي', labelDe: 'Koreanisches Festland', labelTr: "Kore ana kıtası", labelUk: "Материкова Корея" },
    { value: 'jeju_only', label: '제주만 방문', labelEn: 'Jeju only', labelZh: '仅访问济州', labelJa: '済州のみ訪問', labelVi: 'Chỉ thăm Jeju', labelTl: 'Jeju lamang', labelId: 'Hanya Jeju', labelRu: 'Только Чеджу', labelFr: 'Jeju uniquement', labelEs: 'Solo Jeju', labelAr: 'جيجو فقط', labelDe: 'Nur Jeju', labelTr: "Yalnızca Jeju", labelUk: "Лише Чеджу" },
    { value: 'jeju_then_mainland', label: '제주 입국 후 본토 이동 희망', labelEn: 'Enter via Jeju, then move to the mainland', labelZh: '经济州入境后希望前往本土', labelJa: '済州から入国後、本土への移動を希望', labelVi: 'Nhập cảnh qua Jeju rồi đến đất liền', labelTl: 'Pumasok sa Jeju, tapos lumipat sa mainland', labelId: 'Masuk lewat Jeju lalu ke daratan utama', labelRu: 'Въезд через Чеджу, затем на материк', labelFr: 'Entrer par Jeju, puis aller sur le continent', labelEs: 'Entrar por Jeju y luego ir al continente', labelAr: 'الدخول عبر جيجو ثم الانتقال إلى البر الرئيسي', labelDe: 'Über Jeju einreisen, dann aufs Festland', labelTr: "Jeju üzerinden giriş, sonra ana kıtaya geçiş", labelUk: "Вʼїзд через Чеджу, потім перехід на материк" },
    { value: 'transit_only', label: '공항 환승만', labelEn: 'Airport transit only', labelZh: '仅机场过境', labelJa: '空港乗り継ぎのみ', labelVi: 'Chỉ quá cảnh sân bay', labelTl: 'Airport transit lamang', labelId: 'Hanya transit bandara', labelRu: 'Только транзит в аэропорту', labelFr: 'Transit aéroportuaire uniquement', labelEs: 'Solo tránsito en aeropuerto', labelAr: 'عبور المطار فقط', labelDe: 'Nur Flughafentransit', labelTr: "Yalnızca havaalanı transiti", labelUk: "Лише транзит через аеропорт" },
    { value: 'unknown', label: '잘 모르겠음', labelEn: 'Not sure', labelZh: '不太清楚', labelJa: 'よくわからない', labelVi: 'Không rõ', labelTl: 'Hindi sigurado', labelId: 'Tidak yakin', labelRu: 'Не знаю', labelFr: 'Je ne sais pas', labelEs: 'No estoy seguro', labelAr: 'غير متأكد', labelDe: 'Nicht sicher', labelTr: "Emin değilim", labelUk: "Не впевнений(-а)" }
  ];
  var AGE_OPTIONS = [
    { value: 'unknown', label: '선택 안 함', labelEn: 'No selection', labelZh: '不选择', labelJa: '選択しない', labelVi: 'Không chọn', labelTl: 'Walang pinili', labelId: 'Tidak dipilih', labelRu: 'Не выбрано', labelFr: 'Aucune sélection', labelEs: 'Sin selección', labelAr: 'بدون اختيار', labelDe: 'Keine Auswahl', labelTr: "Seçim yok", labelUk: "Без вибору" },
    { value: '17_or_younger', label: '만 17세 이하', labelEn: '17 or younger', labelZh: '17 周岁以下', labelJa: '満17歳以下', labelVi: '17 tuổi trở xuống', labelTl: '17 o mas bata', labelId: '17 tahun ke bawah', labelRu: '17 лет и младше', labelFr: '17 ans ou moins', labelEs: '17 años o menos', labelAr: '17 عاماً فأقل', labelDe: '17 Jahre oder jünger', labelTr: "17 yaş ve altı", labelUk: "17 років або менше" },
    { value: '18_to_64', label: '만 18~64세', labelEn: '18 to 64', labelZh: '18~64 周岁', labelJa: '満18〜64歳', labelVi: '18 đến 64 tuổi', labelTl: '18 hanggang 64', labelId: '18 hingga 64 tahun', labelRu: 'От 18 до 64 лет', labelFr: '18 à 64 ans', labelEs: '18 a 64 años', labelAr: 'من 18 إلى 64 عاماً', labelDe: '18 bis 64 Jahre', labelTr: "18-64 yaş", labelUk: "18-64 роки" },
    { value: '65_or_older', label: '만 65세 이상', labelEn: '65 or older', labelZh: '65 周岁以上', labelJa: '満65歳以上', labelVi: '65 tuổi trở lên', labelTl: '65 o mas matanda', labelId: '65 tahun ke atas', labelRu: '65 лет и старше', labelFr: '65 ans ou plus', labelEs: '65 años o más', labelAr: '65 عاماً فأكثر', labelDe: '65 Jahre oder älter', labelTr: "65 yaş ve üzeri", labelUk: "65 років або старше" }
  ];

  /* ------------------------------------------------------------ pure utils */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function normalizeCountryInput(input) {
    return String(input == null ? '' : input).toLowerCase().normalize('NFC')
      .replace(/[\s\-–—'’.()]/g, '');
  }
  /* 은/는 particle for natural Korean (final consonant check). */
  function topicParticle(word) {
    var s = String(word || '');
    var last = s.charCodeAt(s.length - 1);
    if (last >= 0xAC00 && last <= 0xD7A3) return ((last - 0xAC00) % 28) !== 0 ? '은' : '는';
    return '은(는)';
  }
  function withParticle(word) { return word + topicParticle(word); }
  function uniq(arr) {
    var out = [], seen = {};
    (arr || []).forEach(function (x) { if (x != null && !seen[x]) { seen[x] = true; out.push(x); } });
    return out;
  }

  function resolveCountryAlias(input, rules) {
    var norm = normalizeCountryInput(input);
    if (!norm || !rules) return { country: null, suggestions: [] };
    var iso = rules.aliases[norm];
    if (iso && rules.countries[iso]) return { country: rules.countries[iso], suggestions: [] };
    /* prefix / substring suggestions over alias keys */
    var seen = {};
    var suggestions = [];
    var keys = Object.keys(rules.aliases);
    for (var pass = 0; pass < 2 && suggestions.length < 7; pass++) {
      for (var i = 0; i < keys.length && suggestions.length < 7; i++) {
        var k = keys[i];
        var hit = pass === 0 ? k.indexOf(norm) === 0 : k.indexOf(norm) > 0;
        if (!hit) continue;
        var iso2 = rules.aliases[k];
        if (seen[iso2]) continue;
        seen[iso2] = true;
        var c = rules.countries[iso2];
        if (c) suggestions.push(c);
      }
    }
    return { country: null, suggestions: suggestions };
  }

  function parseStayDays(stay) {
    if (!stay) return null;
    var m = /(\d+)\s*일/.exec(stay);
    if (m) return parseInt(m[1], 10);
    m = /(\d+)\s*개월/.exec(stay);
    if (m) return parseInt(m[1], 10) * 30;
    return null;
  }

  /* ------------------------------------------------- deterministic wording */
  function phraseB21NotListed(c) {
    return '현재 반영된 공식 K-ETA 대상국 목록 기준으로, ' + c.nameKo +
      ' 일반여권은 일반 무사증/B-2-1·K-ETA 대상국으로 등재되어 있지 않습니다.';
  }
  function phraseB21Listed(c) {
    return '현재 반영된 공식 K-ETA 대상국 목록 기준으로, ' + withParticle(c.nameKo) +
      ' 일반 무사증/B-2-1·K-ETA 대상국으로 등재되어 있습니다(허용 체류 ' + c.b21.stay + ').';
  }
  function phraseB1Listed(c) {
    return '현재 반영된 사증면제협정 목록 기준으로, ' + c.nameKo +
      ' 일반여권은 사증면제협정(B-1) 대상국으로 등재되어 있습니다(협정상 체류 ' + c.b1.stay +
      (c.b1.stayNote ? ' · ' + c.b1.stayNote : '') + ').';
  }
  function phraseB1Suspended(c) {
    return '현재 반영된 사증면제협정 목록 기준으로, ' + c.nameKo +
      ' 일반여권은 협정 적용이 일시정지 상태로 등재되어 있습니다(' + (c.b1.suspensionNote || '일시정지') + ').';
  }
  function phraseJejuNotDenied(c) {
    return '현재 반영된 제주 무사증 고시 기준으로, ' + withParticle(c.nameKo) +
      ' 제주 무사증 입국불허 국가 목록에는 포함되어 있지 않습니다.';
  }
  function phraseJejuDenied(c) {
    return '현재 반영된 제주 무사증 고시 기준으로, ' + withParticle(c.nameKo) +
      ' 제주 무사증 입국불허 국가 목록에 포함되어 있습니다.';
  }
  /* Legal note reused by the Jeju → mainland resolution. The Jeju visa-free
     (B-2-2) stay area is limited to Jeju, and 체류지역 확대허가 (expanding it to the
     mainland) is, as a rule, NOT granted — it is an exceptional measure, not a
     planning route. So we never present a "Jeju visa-free + expansion permit"
     answer; instead we state the limitation plainly and steer to a route that
     actually reaches the mainland. */
  function phraseJejuStayAreaLimited(c) {
    var deniedPrefix = (c.b22Jeju && c.b22Jeju.jejuEntryDenied)
      ? (phraseJejuDenied(c) + ' 또한 ') : '';
    return deniedPrefix + '제주 무사증(B-2-2)은 체류지역이 제주특별자치도로 한정되는 별도 제도이며, ' +
      '제주에서 본토(타 지역)로 이동하는 체류지역 확대는 원칙적으로 허용되지 않습니다.';
  }

  var WARN_FINAL_DECISION = '최종 입국 여부는 입국심사관이 결정합니다. 어떤 경로도 입국을 보장하지 않습니다.';
  var WARN_AIRLINE = '항공사 탑승 가능 여부, 입국 경로, 최신 고시·목록을 출발 전에 반드시 확인하세요.';
  var WARN_KETA_NOT_VISA = 'K-ETA는 사증(비자)이 아닌 전자여행허가이며, K-ETA 승인 또는 무사증 대상 여부가 입국을 보장하지는 않습니다.';
  var WARN_JEJU_SEPARATE = '제주 무사증은 일반 무사증/B-2-1·K-ETA와 별도 제도입니다.';
  var WARN_NO_EXTENSION = 'B-1·B-2로 입국한 경우 원칙적으로 체류기간 연장·체류자격 변경이 허용되지 않습니다. 허용 기간을 초과해 머무르려면 사증을 받아 입국해야 합니다.';
  var WARN_CONSULATE_VARIES = '재외공관별 제출서류와 심사 기준은 다를 수 있습니다. 항공권 구매 전 관할 재외공관 또는 비자포털에서 확인하세요.';
  /* The stored Jeju list is a 2022 notice copy and a later official posting has
     been observed but not compared (data/short-stay/fixtures/jeju_b22_notice.json
     laterNoticeObserved). Never let the Jeju verdict read as current. */
  function jejuNoticeOutdatedWarning(rules) {
    var j = rules && rules.rules && rules.rules.b22JejuVisaFree;
    if (!j || !j.laterNoticeObserved) return null;
    var corr = j.laterNoticeObserved.corroboration;
    var deniedOk = corr && corr.entryDenied && corr.entryDenied.status === 'corroborated';
    return '반영된 제주 무사증 국가 목록은 ' + j.noticeNo + '(' + j.effectiveDate + ' 시행, 사본 ' + j.copyDate +
      ') 기준입니다. 이후 변경 고시가 게시된 것이 확인되었지만 그 내용은 아직 반영·대조하지 못했으므로, ' +
      (deniedOk
        ? '입국불허 국가(' + corr.entryDenied.count + '개국)는 이후 재외공관 공지와 같은 목록으로 확인되었으나 체류지역 확대허가 국가 목록은 다시 확인하지 못했어요. '
        : '') +
      '제주 입국 전 법무부·관할 재외공관의 최신 고시로 국가 목록을 반드시 확인하세요.';
  }
  function pushJejuWarnings(r, rules, rest) {
    var dated = jejuNoticeOutdatedWarning(rules);
    r.warnings.push.apply(r.warnings, [WARN_JEJU_SEPARATE].concat(dated ? [dated] : [], rest));
  }
  var WARN_TRANSIT_NOT_ENTRY = '공항 밖으로 나가는 것은 환승이 아니라 입국입니다. 입국이 필요하면 무사증·사증 등 입국 경로를 별도로 확인해야 합니다.';

  /* -------------------------------------------------------------- the engine */
  function getShortStayEntryOptions(input, rules) {
    var c = input.country;
    var passport = input.passportType || 'unknown';
    var purpose = input.purpose || 'unknown';
    var destination = input.destination || 'unknown';
    var stayDays = input.stayDays || null;
    var ageGroup = input.ageGroup || 'unknown';

    var r = {
      country: c,
      passportType: passport,
      purpose: purpose,
      destination: destination,
      stayDays: stayDays,
      primary: null,            /* { path, status, explanation[] } */
      alternatives: [],         /* [{ path, note }] */
      steps: [],
      warnings: [],
      officialLinks: defaultOfficialLinks(),
      sourceRefs: (c && c.sourceRefs) || [],
      sourceStatus: rules.sourceStatus,
      sourceDate: rules.lastUpdated,
      showKeta: false,
      provisional: false,
      verdict: null
    };

    var c3map = rules.rules.c3Fallback.purposeMap;
    var visaFreeB1 = !!(c.b1 && c.b1.ordinaryEligible);
    var visaFreeB21 = !!(c.b21 && c.b21.listed);
    var visaFree = visaFreeB1 || visaFreeB21;
    var ordinaryLike = passport === 'ordinary' || passport === 'unknown';

    if (passport === 'unknown') {
      r.warnings.push('여권 종류를 모르는 경우 일반여권 기준으로 안내합니다. 외교·관용·특별여권은 적용 범위가 다를 수 있습니다.');
    }

    /* --- pure airport transit (공항 환승만) ------------------------------------
       Resolved FIRST, before the passport/purpose branches: airside transit is
       not 입국 (출입국관리법 제7조), so the right answer depends on the C-3-10
       순수환승 nationality/passport rule, not on the entry-oriented logic below.
       Kept strictly separate from entry routes; never claims transit/boarding is
       guaranteed. */
    if (destination === 'transit_only' || (purpose === 'transit' && destination === 'unknown')) {
      resolveTransit(r, c, passport, rules);
      return finalizeResult(r, rules);
    }

    /* --- non-ordinary passports: stored data is partial → official check --- */
    if (!ordinaryLike) {
      var dipl = c.b1 && c.b1.diplomaticOfficialOnly;
      r.primary = {
        path: '관할 재외공관 공식 확인',
        status: 'needs_official_check',
        explanation: [
          '외교·관용·특별여권의 사증면제 적용 범위는 협정별로 달라, 현재 저장된 자료에는 일부 국가만 반영되어 있습니다.'
        ].concat(dipl ? ['마지막으로 반영된 공식 목록 기준으로는 ' + c.nameKo + ' ' + c.b1.diplomaticOfficialScope +
          ' 여권에 대해 사증면제협정(B-1)이 적용되는 것으로 기록되어 있습니다(체류 ' + c.b1.diplomaticOfficialStay + '). 최신 공식 확인이 필요합니다.'] : [])
      };
      r.steps = [
        '관할 재외공관 또는 소속 기관을 통해 해당 여권 종류의 사증면제 적용 여부를 확인하세요.',
        '적용되지 않으면 목적에 맞는 사증(C-3 계열 등)을 신청하세요.'
      ];
      r.warnings.push(WARN_FINAL_DECISION);
      return finalizeResult(r, rules);
    }

    /* --- profit-making work: never a B/C tourism answer --------------------- */
    if (purpose === 'work_or_profit') {
      r.primary = {
        path: '단기취업(C-4) 또는 취업 자격(D/E 계열) 공식 확인',
        status: 'needs_official_check',
        explanation: [
          '보수를 받는 활동·영리활동은 무사증(B-1·B-2)이나 단기방문(C-3)의 활동범위가 아닙니다.',
          '단기 보수 활동은 단기취업(C-4), 계속 취업은 D/E 계열 등 별도 체류자격이 필요할 수 있습니다.'
        ]
      };
      r.steps = [
        '활동 내용·기간·보수 여부를 정리하세요.',
        '관할 재외공관 또는 비자포털에서 해당 활동에 맞는 자격(C-4, E 계열 등)을 확인하세요.'
      ];
      r.warnings.push('무사증·관광 목적 입국 후 보수 활동을 하면 출입국관리법 위반이 될 수 있습니다.');
      r.warnings.push(WARN_FINAL_DECISION);
      return finalizeResult(r, rules);
    }

    /* --- overseas Korean ------------------------------------------------------ */
    if (purpose === 'overseas_korean') {
      r.primary = {
        path: '동포방문(C-3-8) 또는 재외동포(F-4) 경로 확인',
        status: 'needs_official_check',
        explanation: [
          '외국국적동포는 동포방문(C-3-8, 5년 유효 복수사증·90일) 또는 재외동포(F-4) 경로를 검토할 수 있습니다.',
          '단기 일반 무사증 입국이 가능한 국적이라도, 동포 자격 확인과 활동 범위는 별도 절차입니다.'
        ].concat(visaFree ? [visaFreeB21 ? phraseB21Listed(c) : phraseB1Listed(c)] : [])
      };
      r.steps = [
        '본인·부모·조부모의 한국 국적 이력 등 동포 해당 여부를 확인하세요.',
        '단순 방문이면 C-3-8, 장기 체류·취업 계획이 있으면 F-4 경로를 검토하세요(이 페이지의 "F-4 절차 확인하기" 안내 참고).',
        '관할 재외공관에서 제출서류를 확인하세요.'
      ];
      r.warnings.push('단기방문(C-3) 자격으로는 취업활동이 허용되지 않습니다.');
      r.warnings.push(WARN_FINAL_DECISION);
      r.showKeta = visaFree;
      return finalizeResult(r, rules);
    }

    /* --- Jeju destinations ----------------------------------------------------- */
    var jeju = c.b22Jeju || {};

    /* Jeju → mainland: the traveler ultimately wants to reach the Korean mainland.
       Legal basis (제주특별법 제197·198조): Jeju visa-free entry (B-2-2) is granted only
       "for the purpose of staying in Jeju" and, as an exception to 출입국관리법 제7조제1항;
       moving on to the mainland needs a discretionary 체류지역 확대 허가 (제198조). So we
       NEVER answer "Jeju visa-free + 체류지역 확대허가". We resolve by the route that
       actually reaches the mainland:
         - General visa-free (B-1 사증면제 / B-2-1 일반무사증) is a NATIONWIDE status, not
           the Jeju-only B-2-2 program: such travelers enter under general visa-free
           even via Jeju, so the B-2-2 Jeju-only limitation does NOT apply to them and
           must not be shown as a constraint on their trip.
         - Otherwise a proper visa is required, and the B-2-2 limitation note IS shown
           because the Jeju route genuinely cannot be expanded to the mainland.
       When the route is clearly determined we do not surface speculative "다른 가능성". */
    if (destination === 'jeju_then_mainland') {
      var purposeJTM = (purpose === 'unknown') ? 'tourism' : purpose;
      if (purpose === 'unknown') {
        r.provisional = true;
        r.warnings.push('방문 목적을 알 수 없어 관광 기준의 잠정 안내입니다. 목적을 선택하면 더 정확한 경로를 안내합니다.');
      }

      if (visaFree) {
        var phraseJTM = visaFreeB21 ? phraseB21Listed(c) : phraseB1Listed(c);
        var allowedJTM = parseStayDays(visaFreeB21 ? c.b21.stay : c.b1.stay);
        var explainJTM = [phraseJTM];
        if (purposeJTM === 'business') explainJTM.push('출장(회의·상담·계약 등 비영리 상용 활동)은 일반적으로 단기 방문 범위에서 검토되지만, 협정·제도별 활동범위 제한이 있을 수 있습니다.');
        if (purposeJTM === 'medical') explainJTM.push('의료관광 일정·기관에 따라 의료관광(C-3-3) 사증이 더 적합할 수 있습니다.');
        explainJTM.push('일반 무사증(B-1·B-2-1) 대상국은 제주로 입국하더라도 제주 무사증(B-2-2)이 아니라 일반 무사증 자격으로 입국하므로 체류지역이 제주로 한정되지 않습니다. 따라서 제주로 입국한 뒤 본토로 이동하거나 제주와 본토를 함께 방문하는 데 제약이 없으며, 별도의 체류지역 확대허가도 필요하지 않습니다.');
        r.primary = {
          path: visaFreeB21 ? '일반 무사증(B-2-1) + K-ETA 확인' : '사증면제협정(B-1) 무사증 입국 + K-ETA 확인',
          status: 'likely_available',
          explanation: explainJTM
        };
        r.showKeta = true;
        r.steps = [
          ketaStepText(c, rules, ageGroup),
          '여권 유효기간과 왕복 항공권 등 기본 요건을 확인하세요.',
          '입국심사 시 방문 목적과 일정을 설명할 수 있도록 준비하세요.'
        ];
        if (visaFreeB1) r.warnings.push('사증면제협정은 협정상 활동범위·기간 제한이 있을 수 있습니다. 협정 기간(' + c.b1.stay + ')을 초과하거나 영리활동을 하려면 사증이 필요합니다.');
        pushJejuWarnings(r, rules, [WARN_KETA_NOT_VISA, WARN_NO_EXTENSION, WARN_AIRLINE, WARN_FINAL_DECISION]);
        if (allowedJTM && stayDays && stayDays > allowedJTM) {
          r.primary.status = 'visa_required';
          r.primary.path = c3PathLabel(c3map, purposeJTM) + ' 신청 (무사증 허용기간 초과)';
          r.primary.explanation.push('예정 체류일수(' + stayDays + '일)가 무사증 허용 기간(' + (visaFreeB21 ? c.b21.stay : c.b1.stay) + ')을 초과하므로 사증을 발급받아 입국해야 합니다.');
          r.steps = c3Steps(purposeJTM);
          r.showKeta = false;
        }
        return finalizeResult(r, rules);
      }

      /* not general visa-free → a proper visa is required to reach the mainland.
         Here the B-2-2 limitation note IS shown: these nationals might consider the
         Jeju visa-free route, so we explain why it does not reach the mainland. */
      var jejuLimitNote = phraseJejuStayAreaLimited(c);
      var deniedNoteJTM = c.b1 && c.b1.suspended ? phraseB1Suspended(c) : null;
      var c3jtm = c3map[purposeJTM] || c3map.tourism;
      r.primary = {
        path: c3jtm.code ? (c3jtm.nameKo + ' 사증(' + c3jtm.code + ') 신청') : '목적에 맞는 사증 신청 또는 공식 확인',
        status: 'visa_required',
        explanation: [
          phraseB21NotListed(c),
          deniedNoteJTM,
          jejuLimitNote,
          '따라서 본토를 방문하려면 처음부터 목적에 맞는 사증을 받아 입국해야 합니다.'
        ].filter(Boolean)
      };
      r.steps = c3Steps(purposeJTM);
      pushJejuWarnings(r, rules, [WARN_CONSULATE_VARIES, WARN_FINAL_DECISION]);
      return finalizeResult(r, rules);
    }

    if (destination === 'jeju_only') {
      /* General visa-free (B-1 사증면제 / B-2-1 일반무사증) is a nationwide status that
         already covers Jeju. Such travelers enter under general visa-free — NOT the
         Jeju-only B-2-2 program (제주특별법 제197조) — so B-2-2's Jeju-only limitation /
         체류지역 확대 허가 (제198조) does not apply to them. We present the general
         visa-free route, not B-2-2. */
      if (visaFree) {
        var purposeJO = (purpose === 'unknown') ? 'tourism' : purpose;
        if (purpose === 'unknown') {
          r.provisional = true;
          r.warnings.push('방문 목적을 알 수 없어 관광 기준의 잠정 안내입니다. 목적을 선택하면 더 정확한 경로를 안내합니다.');
        }
        var allowedJO = parseStayDays(visaFreeB21 ? c.b21.stay : c.b1.stay);
        r.primary = {
          path: visaFreeB21 ? '일반 무사증(B-2-1) + K-ETA 확인' : '사증면제협정(B-1) 무사증 입국 + K-ETA 확인',
          status: 'likely_available',
          explanation: [
            visaFreeB21 ? phraseB21Listed(c) : phraseB1Listed(c),
            '일반 무사증(B-1·B-2-1) 대상국은 제주만 방문하더라도 제주 무사증(B-2-2)이 아니라 일반 무사증 자격으로 입국합니다. 일반 무사증은 체류지역이 제주로 한정되지 않으므로 제주 무사증의 제주 한정·체류지역 확대허가 제약은 적용되지 않습니다.'
          ]
        };
        r.showKeta = true;
        r.steps = [
          ketaStepText(c, rules, ageGroup),
          '여권 유효기간과 왕복 항공권 등 기본 요건을 확인하세요.',
          '입국심사 시 방문 목적과 일정을 설명할 수 있도록 준비하세요.'
        ];
        if (visaFreeB1) r.warnings.push('사증면제협정은 협정상 활동범위·기간 제한이 있을 수 있습니다. 협정 기간(' + c.b1.stay + ')을 초과하거나 영리활동을 하려면 사증이 필요합니다.');
        r.warnings.push(WARN_KETA_NOT_VISA, WARN_NO_EXTENSION, WARN_AIRLINE, WARN_FINAL_DECISION);
        if (allowedJO && stayDays && stayDays > allowedJO) {
          r.primary.status = 'visa_required';
          r.primary.path = c3PathLabel(c3map, purposeJO) + ' 신청 (무사증 허용기간 초과)';
          r.primary.explanation.push('예정 체류일수(' + stayDays + '일)가 무사증 허용 기간(' + (visaFreeB21 ? c.b21.stay : c.b1.stay) + ')을 초과하므로 사증을 발급받아 입국해야 합니다.');
          r.steps = c3Steps(purposeJO);
          r.showKeta = false;
        }
        return finalizeResult(r, rules);
      }

      /* non-visa-free nationals → the Jeju visa-free (B-2-2) program is the relevant
         route (subject to the entry-denied 고시 list). */
      if (jeju.jejuEntryDenied) {
        r.primary = {
          path: c3PathLabel(c3map, purpose) + ' 신청 또는 공식 확인',
          status: 'visa_required',
          explanation: [
            phraseJejuDenied(c),
            jeju.conflictNote ? '참고: ' + jeju.conflictNote : null,
            '따라서 제주 방문도 사증 경로로 준비해야 합니다.'
          ].filter(Boolean)
        };
        r.steps = c3Steps(purpose);
        pushJejuWarnings(r, rules, [WARN_CONSULATE_VARIES, WARN_FINAL_DECISION]);
        return finalizeResult(r, rules);
      }

      var jejuDays = jeju.jejuStayDays || 30;
      var jejuExplain = [phraseJejuNotDenied(c)];
      jejuExplain.push('따라서 제주만 방문하는 경우 사증 없이 제주 무사증(B-2-2)으로 입국할 수 있습니다(체류 ' + jejuDays + '일). 단, 제주 직항 등 제주 무사증이 인정되는 입국경로(항공편·선편)로 들어와야 합니다.');
      r.primary = {
        path: '제주 무사증(B-2-2) 무비자 입국',
        status: 'jeju_visa_free',
        explanation: jejuExplain
      };
      r.steps = [
        '제주 직항 등 제주 무사증 인정 입국 경로(항공편·선편)를 확인하세요.',
        '이용 항공사에 탑승 가능 여부를 확인하세요.',
        '최신 법무부 고시와 입국 요건을 출발 전에 다시 확인하세요.'
      ];
      addAlternative(r, '일반관광 사증(C-3-9)', '본토를 함께 방문하거나 일정이 바뀔 수 있다면 처음부터 사증 신청이 안전합니다.');
      pushJejuWarnings(r, rules, [WARN_AIRLINE, WARN_FINAL_DECISION]);
      if (stayDays && stayDays > (jeju.jejuStayDays || 30)) {
        r.warnings.push('예정 체류일수(' + stayDays + '일)가 제주 무사증 허용 기간(' + (jeju.jejuStayDays || 30) + '일)을 초과합니다. 사증 경로를 확인하세요.');
      }
      return finalizeResult(r, rules);
    }

    /* --- mainland (or unknown destination) ------------------------------------- */
    var purposeForC3 = (purpose === 'unknown') ? 'tourism' : purpose;
    if (purpose === 'unknown') {
      r.provisional = true;
      r.warnings.push('방문 목적을 알 수 없어 관광 기준의 잠정 안내입니다. 목적을 선택하면 더 정확한 경로를 안내합니다.');
    }

    if (visaFree) {
      var phrase = visaFreeB21 ? phraseB21Listed(c) : phraseB1Listed(c);
      var allowed = parseStayDays(visaFreeB21 ? c.b21.stay : c.b1.stay);
      var label = visaFreeB21 ? '일반 무사증(B-2-1) + K-ETA 확인' : '사증면제협정(B-1) 무사증 입국 + K-ETA 확인';
      var explain = [phrase];
      if (purpose === 'business') {
        explain.push('출장(회의·상담·계약 등 비영리 상용 활동)은 일반적으로 단기 방문 범위에서 검토되지만, 협정·제도별 활동범위 제한이 있을 수 있습니다.');
      }
      if (purpose === 'medical') {
        explain.push('의료관광 일정·기관에 따라 의료관광(C-3-3) 사증이 더 적합할 수 있습니다.');
      }
      r.primary = { path: label, status: 'likely_available', explanation: explain };
      r.showKeta = true;
      r.steps = [
        ketaStepText(c, rules, ageGroup),
        '여권 유효기간과 왕복 항공권 등 기본 요건을 확인하세요.',
        '입국심사 시 방문 목적을 명확히 설명할 수 있도록 준비하세요.'
      ];
      if (visaFreeB1) r.warnings.push('사증면제협정은 협정상 활동범위·기간 제한이 있을 수 있습니다. 협정 기간(' + c.b1.stay + ')을 초과하거나 영리활동을 하려면 사증이 필요합니다.');
      r.warnings.push(WARN_KETA_NOT_VISA, WARN_NO_EXTENSION, WARN_AIRLINE, WARN_FINAL_DECISION);
      if (allowed && stayDays && stayDays > allowed) {
        r.primary.status = 'visa_required';
        r.primary.path = c3PathLabel(c3map, purposeForC3) + ' 신청 (무사증 허용기간 초과)';
        r.primary.explanation.push('예정 체류일수(' + stayDays + '일)가 무사증 허용 기간(' + (visaFreeB21 ? c.b21.stay : c.b1.stay) + ')을 초과하므로 사증을 발급받아 입국해야 합니다.');
        r.steps = c3Steps(purposeForC3);
        r.showKeta = false;
      }
      addAlternative(r, c3PathLabel(c3map, purposeForC3), '무사증 요건이 맞지 않거나 장기 일정이면 사증 경로를 이용하세요.');
      return finalizeResult(r, rules);
    }

    /* visa required for mainland */
    var deniedNote = c.b1 && c.b1.suspended ? phraseB1Suspended(c) : null;
    var c3 = c3map[purposeForC3] || c3map.tourism;
    r.primary = {
      path: c3.code ? (c3.nameKo + ' 사증(' + c3.code + ') 신청' ) : '공식 확인 필요',
      status: 'visa_required',
      explanation: [
        phraseB21NotListed(c),
        deniedNote,
        purposeForC3 === 'tourism'
          ? '한국 본토 관광은 일반관광 사증(C-3-9)을 재외공관 또는 비자포털에서 신청해야 합니다.'
          : (c3.note + ' — 재외공관 또는 비자포털에서 신청해야 합니다.')
      ].filter(Boolean)
    };
    r.steps = c3Steps(purposeForC3);
    r.warnings.push(WARN_CONSULATE_VARIES, WARN_FINAL_DECISION);
    if (purposeForC3 === 'tourism') {
      addAlternative(r, '단체관광(C-3-2)', '지정 여행사를 통한 단체관광·보증된 개별관광이라면 별도 경로가 있습니다.');
    }
    return finalizeResult(r, rules);
  }

  function c3PathLabel(c3map, purpose) {
    var c3 = c3map[purpose] || c3map.tourism;
    return c3.code ? c3.nameKo + ' 사증(' + c3.code + ')' : '공식 확인';
  }
  function c3Steps(purpose) {
    var base = [
      '관할 재외공관(대사관·총영사관)과 비자포털에서 해당 사증의 제출서류를 확인하세요.',
      '서류를 준비해 재외공관 또는 비자포털(온라인 가능 시)로 신청하세요.',
      '심사 기간을 고려해 항공권 구매 전에 신청하세요.'
    ];
    if (purpose === 'group_tourism') base.unshift('법무부 지정 여행사를 통해서만 신청할 수 있습니다.');
    if (purpose === 'medical') base.unshift('법무부 지정 의료기관의 초청·예약을 먼저 확인하세요.');
    return base;
  }
  function transitNoVisaSteps() {
    return [
      '이용 항공사에 환승 가능 여부와 환승구역 통과 조건(연결편 항공권 등)을 확인하세요.',
      '공항 밖으로 나가거나 입국심사가 필요하면, 그것은 환승이 아니라 입국이므로 방문 지역을 선택해 입국 경로를 다시 확인하세요.',
      '최종 목적지(제3국)의 입국·비자 요건도 함께 확인하세요.'
    ];
  }
  /* Pure airport-transit (공항 환승만) resolver. Mutates r. Manual/legal basis is
     carried in rules.rules.c3Fallback.transitRule (순수환승 C-3-10). Distinguishes:
       (1) C-3-10 사증 대상 일반여권 (시리아·수단·예멘·이집트) → 사증 필요,
       (2) 같은 국적의 외교·관용여권 → 매뉴얼상 면제,
       (3) C-3-10 대상이나 특별/서비스여권 등 → 매뉴얼 미명시 → 공식 확인,
       (4) 그 밖의 국적 → 입국심사 없는 환승은 원칙적으로 별도 사증 불요.
     Never claims transit/boarding/entry is guaranteed. */
  function resolveTransit(r, c, passport, rules) {
    var tr = (rules.rules.c3Fallback && rules.rules.c3Fallback.transitRule) || {};
    var ordinaryLike = passport === 'ordinary' || passport === 'unknown';
    var diplomaticOfficial = passport === 'diplomatic' || passport === 'official';
    var listed = (tr.visaRequiredIso2 || []).indexOf(c.iso2) !== -1;
    var hours = tr.transitAreaHours || 72;
    /* attach the manual/law as the basis for this transit answer */
    r.sourceRefs = uniq((tr.sourceRefs || []).concat(r.sourceRefs || []));

    /* (1) C-3-10 사증 대상 일반여권 */
    if (listed && ordinaryLike) {
      r.primary = {
        path: '순수환승 사증(C-3-10) 신청',
        status: 'transit_visa_required',
        explanation: [
          c.nameKo + ' 일반여권 소지자가 대한민국을 경유해 제3국으로 가려면, 입국심사를 거치지 않는 공항 환승이라도 현재 반영된 공식 매뉴얼 기준 순수환승(C-3-10) 사증을 받아야 합니다.',
          '순수환승(C-3-10)은 ' + (tr.validity || '단수사증') + ' · ' + (tr.stayPeriod || '체류기간 0일') + '이며, 환승구역 내에서 ' + hours + '시간 동안 임시 체재만 가능합니다. 입국심사(입국) 목적으로는 사용할 수 없습니다.',
          (passport === 'unknown' ? '외교·관용여권 소지자는 순수환승(C-3-10) 사증 없이 환승할 수 있습니다.' : null)
        ].filter(Boolean)
      };
      r.steps = [
        tr.applicationDocsNote ? (tr.applicationDocsNote + '를 준비하세요.') : '여행계획서 등 제출서류를 준비하세요.',
        '관할 재외공관에 순수환승(C-3-10) 사증을 신청하세요.',
        '연결편 항공권과 최종 목적지(제3국)의 입국·비자 요건을 함께 확인하세요.'
      ];
      r.warnings.push('순수환승(C-3-10)으로는 대한민국에 입국(공항 밖 이동)할 수 없습니다. 한국을 방문하려면 목적에 맞는 사증을 별도로 받아 입국해야 합니다.');
      r.warnings.push(WARN_AIRLINE, WARN_FINAL_DECISION);
      return r;
    }

    /* (2) 같은 국적의 외교·관용여권 → 매뉴얼상 C-3-10 면제 */
    if (listed && diplomaticOfficial && tr.diplomaticOfficialExempt) {
      r.primary = {
        path: '공항 환승 (외교·관용여권 순수환승 사증 면제)',
        status: 'transit_no_visa',
        explanation: [
          '현재 반영된 공식 매뉴얼 기준, ' + c.nameKo + ' 외교·관용여권 소지자는 순수환승(C-3-10) 사증 없이 대한민국 공항에서 환승할 수 있습니다.',
          '입국심사를 거치지 않고 환승구역만 통과하는 환승은 출입국관리법 제7조의 사증이 필요한 입국에 해당하지 않습니다.',
          '같은 국적이라도 일반여권 소지자는 순수환승(C-3-10) 사증이 필요합니다.'
        ]
      };
      r.steps = transitNoVisaSteps();
      r.warnings.push(WARN_TRANSIT_NOT_ENTRY, WARN_AIRLINE, WARN_FINAL_DECISION);
      return r;
    }

    /* (3) C-3-10 대상국이나 일반/외교·관용 외 여권(특별·서비스 등) → 매뉴얼 미명시 */
    if (listed) {
      r.primary = {
        path: '환승 사증 필요 여부 공식 확인',
        status: 'needs_official_check',
        explanation: [
          c.nameKo + ' 일반여권은 순수환승(C-3-10) 사증이 필요하고 외교·관용여권은 면제되지만, 선택하신 여권 종류는 공식 매뉴얼에 환승 기준이 명시되어 있지 않아 단정하기 어렵습니다.',
          '관할 재외공관 또는 1345에서 해당 여권 종류의 순수환승(C-3-10) 사증 필요 여부를 확인하세요.'
        ]
      };
      r.steps = [
        '관할 재외공관 또는 1345에 해당 여권 종류의 순수환승(C-3-10) 사증 필요 여부를 문의하세요.',
        '연결편 항공권과 최종 목적지(제3국)의 입국·비자 요건을 함께 확인하세요.'
      ];
      r.warnings.push(WARN_TRANSIT_NOT_ENTRY, WARN_AIRLINE, WARN_FINAL_DECISION);
      return r;
    }

    /* (4) 그 밖의 모든 국적 → 입국심사 없는 공항 환승은 원칙적으로 별도 사증 불요 */
    r.primary = {
      path: '공항 환승 (입국심사 없이 환승구역 통과)',
      status: 'transit_no_visa',
      explanation: [
        '입국심사를 거치지 않고 공항 환승구역만 통과하는 환승은 대한민국 입국이 아니므로, 현재 반영된 공식 기준으로는 별도의 대한민국 사증이 필요하지 않은 경우가 많습니다.',
        '다만 순수환승(C-3-10) 사증 대상 국적(시리아·수단·예멘·이집트 일반여권)이거나 노선·항공사 규정에 따라 환승 조건이 달라질 수 있습니다.'
      ]
    };
    r.steps = transitNoVisaSteps();
    r.warnings.push(WARN_TRANSIT_NOT_ENTRY, WARN_AIRLINE, WARN_FINAL_DECISION);
    return r;
  }
  function ketaStepText(c, rules, ageGroup) {
    var b21node = rules.rules.b21GeneralVisaFreeKeta || {};
    var keta = b21node.ketaProgram || {};
    var exempt = b21node.ketaTemporaryExemption || {};
    var tmp = c.keta && c.keta.temporaryExemption;
    var t = 'K-ETA 공식 누리집에서 전자여행허가를 신청하세요(수수료 ' + Number(keta.feeKRW).toLocaleString('ko-KR') + '원).';
    if (tmp) {
      var through = exempt.lastVerifiedThrough;
      if (through && exempt.extensionUnverified === false) {
        /* Within a confirmed temporary-exemption window: no K-ETA application
           is required. Keep the forward caveat for travel after the end date. */
        t = 'K-ETA가 ' + through + '까지 한시 면제된 국가·지역이므로, 면제 기간 중 무사증 입국 시에는 K-ETA를 신청하지 않아도 됩니다. ' + through + ' 이후 출발한다면 면제 연장·종료 여부를 K-ETA 공식 누리집에서 확인하세요.';
      } else {
        t = '마지막으로 반영된 공식 목록 기준으로는 K-ETA 한시 면제 국가·지역에 포함되어 있으나, 면제 연장·종료 여부가 확인되지 않았으므로 출발 전 K-ETA 공식 누리집에서 반드시 확인하세요.';
      }
    } else if (ageGroup === '17_or_younger' || ageGroup === '65_or_older') {
      t += ' 저장된 자료 기준으로 만 17세 이하·만 65세 이상은 K-ETA 신청 면제 대상이지만, 공식 누리집에서 최신 기준을 확인하세요.';
    }
    return t;
  }
  function addAlternative(r, path, note) { r.alternatives.push({ path: path, note: note }); }
  function defaultOfficialLinks() {
    return [
      { label: STR.linkKeta, url: 'https://www.k-eta.go.kr' },
      { label: STR.linkVisaPortal, url: 'https://www.visa.go.kr' },
      { label: STR.linkHikorea, url: 'https://www.hikorea.go.kr' },
      { label: STR.link1345, url: 'tel:1345' },
      { label: STR.linkMission, url: 'https://www.mofa.go.kr' }
    ];
  }
  /* Map the internal primary.status into a single, scannable top-line verdict.
     The verdict is a clear conclusion based on the stored official lists; it does
     NOT replace the mandatory caveats, which stay visible in the "반드시 확인할 점"
     block (entry is never guaranteed, K-ETA is not a visa, no extension, etc.). */
  function passportLabelKo(v) {
    var m = { ordinary: '일반여권', diplomatic: '외교여권', official: '관용/공무여권', special: '특별/서비스여권', unknown: '일반여권' };
    return m[v] || '일반여권';
  }
  function computeVerdict(r) {
    var c = r.country, st = r.primary && r.primary.status, name = (c && c.nameKo) || '';
    if (st === 'likely_available') {
      var b21 = String(r.primary.path).indexOf('B-2-1') !== -1;
      var stay = b21 ? (c.b21 && c.b21.stay) : (c.b1 && c.b1.stay);
      return {
        tone: 'go',
        headline: '저장된 목록상 무사증 대상입니다',
        summary: name + ' ' + withParticle(passportLabelKo(r.passportType)) + ' 현재 저장된 공식 목록 기준 무사증 대상입니다'
          + (stay ? '(허용 체류 ' + stay + ').' : '.') + ' 아래 준비사항과 반드시 확인할 점을 함께 확인하세요.'
      };
    }
    if (st === 'visa_required') {
      return {
        tone: 'visa',
        headline: '사증(비자)을 받아야 입국할 수 있습니다',
        summary: '현재 저장된 공식 목록 기준 무사증 대상이 아니거나 예정 일정이 허용 기간을 넘습니다. 아래 경로로 재외공관·비자포털에서 신청하세요.'
      };
    }
    if (st === 'jeju_visa_free') {
      var jstay = (c.b22Jeju && c.b22Jeju.jejuStayDays) || 30;
      return {
        tone: 'jeju',
        headline: '제주만 방문할 때 무사증 조건을 확인하세요',
        summary: name + ' ' + withParticle(passportLabelKo(r.passportType)) +
          ' 현재 저장된 제주 무사증 고시의 입국불허 국가 목록에 없습니다. 제주 무사증(B-2-2)은 제주만 방문하는 경우에 검토할 수 있습니다(체류 ' + jstay + '일). 제주 직항 등 인정 입국경로 조건과 아래 “반드시 확인할 점”을 함께 확인하세요.'
      };
    }
    if (st === 'transit_visa_required') {
      return {
        tone: 'visa',
        headline: '환승에도 순수환승(C-3-10) 사증이 필요합니다',
        summary: name + ' ' + withParticle(passportLabelKo(r.passportType)) +
          ' 현재 저장된 공식 매뉴얼 기준 순수환승(C-3-10) 사증 대상입니다. 입국심사를 거치지 않는 공항 환승이라도 사증이 필요하며, 이 사증으로는 입국할 수 없습니다(체류 0일).'
      };
    }
    if (st === 'transit_no_visa') {
      return {
        tone: 'transit',
        headline: '사증 없이 공항 환승이 가능한 경우입니다',
        summary: '입국심사를 거치지 않고 환승구역만 통과하는 환승은 대한민국 입국이 아니므로 별도 사증이 필요하지 않은 경우가 많습니다. 공항 밖으로 나가려면 입국 경로를 별도로 확인하세요. 탑승·환승 가능 여부는 항공사·노선 규정에 따릅니다.'
      };
    }
    if (st === 'not_available') {
      return { tone: 'visa', headline: '무사증 입국이 어렵습니다 — 사증 경로 확인', summary: '아래 안내된 사증 경로를 확인하세요.' };
    }
    return {
      tone: 'check',
      headline: '공식 확인이 필요한 사례입니다',
      summary: '국적·여권·목적 조합상 저장된 자료만으로 단정하기 어렵습니다. 아래 안내에 따라 관할 재외공관·공식 누리집에서 확인하세요.'
    };
  }
  function finalizeResult(r, rules) {
    if (r.showKeta) {
      if (r.warnings.indexOf(WARN_KETA_NOT_VISA) === -1) r.warnings.push(WARN_KETA_NOT_VISA);
    }
    if (rules.sourceStatus !== 'verified') {
      r.warnings.push('현재 저장된 자료 기준입니다. 공식 목록이 업데이트되었을 수 있으므로 출발 전 공식 누리집에서 확인하세요.');
    }
    r.verdict = computeVerdict(r);
    r.alternatives = rankShortStayOptions(r.alternatives);
    return r;
  }
  function rankShortStayOptions(options) {
    /* stable, light ranking: keep insertion order but cap at 3 */
    return (options || []).slice(0, 3);
  }
  function getShortStayProcedureSteps(result) { return result && result.steps ? result.steps : []; }
  function formatShortStayWarnings(result) {
    var seen = {};
    return (result && result.warnings ? result.warnings : []).filter(function (w) {
      if (seen[w]) return false; seen[w] = true; return true;
    });
  }

  /* ----------------------------------------------------------------- badge */
  function renderSourceFreshnessBadge(sourceStatus, sourceDate) {
    var cls = sourceStatus === 'verified' ? 'ok' : (sourceStatus === 'partial' ? 'partial' : 'refresh');
    var label = sourceStatus === 'verified' ? STR.sourceBadgeVerified
      : sourceStatus === 'partial' ? STR.sourceBadgePartial : STR.sourceBadgeNeedsRefresh;
    return '<span class="ssc-badge ssc-badge-' + cls + '">' + esc(label) + '</span>' +
      (sourceDate ? '<span class="ssc-badge ssc-badge-date">' + esc(STR.sourceDatePrefix + ': ' + sourceDate) + '</span>' : '');
  }

  /* expose pure API for validation scripts / tests */
  var api = {
    STR: STR,
    normalizeCountryInput: normalizeCountryInput,
    resolveCountryAlias: resolveCountryAlias,
    getShortStayEntryOptions: getShortStayEntryOptions,
    rankShortStayOptions: rankShortStayOptions,
    getShortStayProcedureSteps: getShortStayProcedureSteps,
    formatShortStayWarnings: formatShortStayWarnings,
    renderSourceFreshnessBadge: renderSourceFreshnessBadge,
    topicParticle: topicParticle,
    parseStayDays: parseStayDays
  };
  if (typeof globalThis !== 'undefined') globalThis.ParadisoShortStay = api;

  /* ====================== DOM layer (browser only) ======================== */
  if (typeof document === 'undefined') return;

  var state = { rules: null, loadPromise: null, loadError: false, formRendered: false };

  function loadShortStayRules() {
    if (state.rules) return Promise.resolve(state.rules);
    if (state.loadPromise) return state.loadPromise;
    var abort = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = abort && setTimeout(function () { abort.abort(); }, 15000);
    state.loadPromise = fetch(RULES_URL, { cache: 'no-cache', signal: abort ? abort.signal : undefined })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        if (!json || json.schemaVersion !== 1 || !json.countries || !json.aliases ||
            !json.lastUpdated || !json.sourceStatus || !json.rules || !Array.isArray(json.sourceCatalog) ||
            !Object.keys(json.countries).length || !Object.keys(json.aliases).length ||
            Object.entries(json.countries).some(function (pair) {
              var c=pair[1];
              return !c || c.iso2 !== pair[0] || !c.nameKo || !c.nameEn;
            })) {
          throw new Error('unexpected rules schema');
        }
        clearTimeout(timer);
        state.rules = json;
        state.loadError = false;
        return json;
      })
      .catch(function (err) {
        clearTimeout(timer);
        state.loadError = true;
        state.loadPromise = null;
        throw err;
      });
    return state.loadPromise;
  }
  api.loadShortStayRules = loadShortStayRules;

  function injectStyles() {
    if (document.getElementById('shortStayCheckerStyles')) return;
    var css = '' +
'.short-stay-checker{margin:1.25rem 0;}' +
'.modal-body .short-stay-checker{margin:0;}' +
'.ssc-card{background:var(--bg1,#fff);border:1px solid var(--bd,#d1c6b4);border-radius:var(--radius-lg,16px);box-shadow:var(--sh1,0 1px 2px rgba(0,0,0,.05));padding:1.1rem 1.15rem;}' +
'.ssc-card-modal{background:transparent;border:0;border-radius:0;box-shadow:none;padding:0;}' +
'.ssc-eyebrow{font-size:.7rem;letter-spacing:.12em;text-transform:uppercase;color:var(--ac,#2f5e67);font-weight:800;margin:0 0 .3rem;}' +
'.ssc-title{font-size:1.15rem;font-weight:800;color:var(--t1,#202221);margin:0 0 .25rem;}' +
'.ssc-sub{font-size:.85rem;color:var(--t2,#4f5552);margin:0 0 .7rem;word-break:keep-all;}' +
'.ssc-badges{display:flex;flex-wrap:wrap;gap:.35rem;margin-bottom:.8rem;}' +
'.ssc-badge{display:inline-block;font-size:.75rem;font-weight:700;padding:.18rem .55rem;border-radius:999px;border:1px solid var(--bd,#d1c6b4);color:var(--t2,#4f5552);background:var(--bg2,#f1ece2);}' +
'.ssc-badge-refresh{border-color:var(--cWk,#E68A3A);color:var(--t1,#1d2523);background:color-mix(in srgb,var(--cWk,#E68A3A) 28%,var(--bg1,#fff));}' +
'.ssc-badge-ok{border-color:var(--cSt,#0EA37B);color:var(--cSt,#0a7a5c);background:transparent;}' +
'.ssc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:.7rem .8rem;margin-bottom:.8rem;}' +
'.ssc-field{display:flex;min-width:0;flex-direction:column;gap:.3rem;position:relative;}' +
'.ssc-field>span,.ssc-field>label{font-size:.94rem;font-weight:700;color:var(--t2,#4f5552);}' +
'.ssc-field input,.ssc-field select{font:inherit;min-height:46px;max-width:100%;font-size:1rem;padding:.55rem .6rem;border:1px solid var(--bd,#d1c6b4);border-radius:8px;background:var(--bgI,#fff);color:var(--t1,#202221);min-height:44px;}' +
'.ssc-field input:focus-visible,.ssc-field select:focus-visible,.ssc-btn:focus-visible,.ssc-sug button:focus-visible{outline:3px solid var(--ac,#2f5e67);outline-offset:1px;}' +
'.ssc-helper{font-size:.72rem;color:var(--t3,#757a76);}' +
'.ssc-sug{position:absolute;z-index:30;top:100%;left:0;right:0;background:var(--bg1,#fff);border:1px solid var(--bd,#d1c6b4);border-radius:8px;box-shadow:var(--sh2,0 8px 20px rgba(0,0,0,.1));max-height:220px;overflow:auto;margin-top:2px;}' +
'.ssc-sug button{display:block;width:100%;text-align:start;background:none;border:0;padding:.5rem .6rem;font:inherit;font-size:.85rem;color:var(--t1,#202221);cursor:pointer;min-height:44px;}' +
'.ssc-sug button:hover{background:var(--bg2,#f1ece2);}' +
'.ssc-actions{display:flex;gap:.5rem;flex-wrap:wrap;}' +
'.ssc-btn{font:inherit;font-weight:800;font-size:.9rem;border-radius:10px;padding:.6rem 1.1rem;cursor:pointer;min-height:44px;border:1px solid var(--ac,#2f5e67);}' +
'.ssc-btn-primary{background:var(--ac,#2f5e67);color:var(--vs-ac-ink,#fff);}' +
'.ssc-btn-ghost{background:transparent;color:var(--ac,#2f5e67);}' +
'.ssc-result{margin-top:1rem;border-top:2px solid var(--bd2,#ddd3c3);padding-top:1rem;}' +
'.ssc-status{display:inline-block;font-size:.75rem;font-weight:800;padding:.2rem .6rem;border-radius:999px;margin-left:.4rem;vertical-align:middle;}' +
'.ssc-status-likely{background:var(--acG,rgba(47,94,103,.1));color:var(--ac,#2f5e67);border:1px solid var(--ac,#2f5e67);}' +
'.ssc-status-jeju{background:var(--acG,rgba(14,163,123,.1));color:var(--cSt,#0a7a5c);border:1px solid var(--cSt,#0EA37B);}' +
'.ssc-status-visa{background:var(--cyL,#FFE2DB);color:var(--hlT,#8A3426);border:1px solid var(--cy,#FF6B5B);}' +
'.ssc-status-check{background:transparent;color:var(--t1);border:1px solid var(--cWk,#E68A3A);}' +
'.ssc-result h4{font-size:1rem;font-weight:800;color:var(--t2,#4f5552);margin:1rem 0 .35rem;}' +
'.ssc-result h3{font-size:1.05rem;font-weight:800;color:var(--t1,#202221);margin:.1rem 0 .2rem;word-break:keep-all;}' +
'.ssc-result p,.ssc-result li{font-size:1rem;line-height:1.65;color:var(--t1,#202221);word-break:keep-all;}' +
'.ssc-result ul,.ssc-result ol{margin:.2rem 0 .2rem;padding-left:1.2rem;}' +
'.ssc-warn{background:var(--cyL,#FFE2DB);border:1px solid var(--cy,#FF6B5B);border-radius:10px;padding:.7rem .8rem;margin-top:.4rem;}' +
'.ssc-warn li{color:var(--hlT,#8A3426);}' +
'.ssc-links{display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.4rem;}' +
'.ssc-links a{display:inline-flex;align-items:center;min-height:44px;padding:.35rem .8rem;border:1px solid var(--ac,#2f5e67);border-radius:999px;font-size:.82rem;font-weight:700;color:var(--ac,#2f5e67);text-decoration:none;background:transparent;}' +
'.ssc-links a:hover{background:var(--acG,rgba(47,94,103,.1));}' +
'.ssc-alt{border:1px dashed var(--bd,#d1c6b4);border-radius:10px;padding:.55rem .7rem;margin-top:.35rem;}' +
'.ssc-alt strong{font-size:.85rem;}' +
'.ssc-error{background:var(--cyL,#FFE2DB);border:1px solid var(--cy,#FF6B5B);border-radius:10px;padding:.8rem;font-size:.88rem;color:var(--hlT,#8A3426);word-break:keep-all;}' +
'.ssc-result .ssc-confirm{margin:.65rem 0;color:var(--t2);font-size:.94rem;}' +
'.ssc-result .ssc-verdict-head{color:var(--t1);}' +
'.ssc-field [aria-invalid=true]{border:2px solid var(--hlT,#8a3426);}' +
'.ssc-field .ssc-error{line-height:1.55;font-size:.94rem;}' +
'.ssc-result:focus-visible{outline:2px solid var(--ac);outline-offset:3px;}' +
'.ssc-field .ssc-helper{font-size:.875rem;font-weight:400;color:var(--t2);}' +
'.ssc-details summary{cursor:pointer;min-height:44px;line-height:1.45;padding-block:.65rem;}' +
'.ssc-details{margin-top:.6rem;}' +
'.ssc-details summary{cursor:pointer;font-size:.8rem;font-weight:700;color:var(--t2,#4f5552);min-height:32px;}' +
'.ssc-srcline{font-size:.74rem;color:var(--t3,#757a76);margin-top:.55rem;}' +
'.ssc-verdict{display:flex;gap:.6rem;align-items:flex-start;border-radius:12px;padding:.8rem .9rem;margin:.2rem 0 .7rem;border:1px solid var(--bd,#d1c6b4);}' +
'.ssc-verdict-icon{font-size:1.45rem;line-height:1.15;flex:0 0 auto;display:inline-flex;}' +
'.ssc-verdict-head{font-size:1.08rem;font-weight:800;margin:0 0 .2rem;color:var(--t1,#202221);word-break:keep-all;}' +
'.ssc-verdict-sum{font-size:.85rem;line-height:1.6;margin:0;color:var(--t2,#4f5552);word-break:keep-all;}' +
'.ssc-verdict-go{background:var(--acG,rgba(14,163,123,.10));border-color:var(--cSt,#0EA37B);}' +
'.ssc-verdict-go .ssc-verdict-head{color:var(--cSt,#0a7a5c);}' +
'.ssc-verdict-jeju{background:var(--acG,rgba(14,163,123,.10));border-color:var(--cSt,#0EA37B);}' +
'.ssc-verdict-jeju .ssc-verdict-head{color:var(--cSt,#0a7a5c);}' +
'.ssc-verdict-transit{background:var(--acG,rgba(47,94,103,.10));border-color:var(--ac,#2f5e67);}' +
'.ssc-verdict-transit .ssc-verdict-head{color:var(--ac,#2f5e67);}' +
'.ssc-verdict-visa{background:var(--cyL,#FFE2DB);border-color:var(--cy,#FF6B5B);}' +
'.ssc-verdict-visa .ssc-verdict-head{color:var(--hlT,#8A3426);}' +
'.ssc-verdict-check{background:var(--bg2,#f7f3ea);border-color:var(--cWk,#E68A3A);}' +
'.ssc-verdict-check .ssc-verdict-head{color:var(--t1);}' +
'.ssc-route{font-size:.95rem;font-weight:700;color:var(--t1,#202221);margin:.1rem 0 .2rem;word-break:keep-all;}' +
'.ssc-must{background:var(--cyL,#FFF4E6);border:1px solid var(--cWk,#E68A3A);border-radius:10px;padding:.4rem .85rem .7rem;margin-top:.5rem;}' +
'.ssc-result .ssc-must h4{margin:.55rem 0 .3rem;color:var(--t1);}' +
'.ssc-must li{color:var(--t1,#202221);}' +
'.ssc-note{border:1px solid var(--bd,#d1c6b4);border-left:3px solid var(--ac,#2f5e67);border-radius:8px;padding:.45rem .8rem .55rem;margin-top:.55rem;background:var(--bg2,#f7f3ea);}' +
'.ssc-note strong{font-size:.8rem;color:var(--ac,#2f5e67);}' +
'.ssc-note li{font-size:.82rem;color:var(--t2,#4f5552);}' +
'.ssc-srcrefs{margin:.2rem 0 .2rem;padding-left:1.1rem;}' +
'.ssc-srcrefs li{font-size:.74rem;color:var(--t3,#757a76);line-height:1.5;}' +
'@media (max-width:480px){.ssc-grid{grid-template-columns:1fr;}.ssc-card{padding:.9rem .8rem;}.ssc-verdict-head{font-size:1rem;}}' +
'@media (prefers-reduced-motion: no-preference){.ssc-result{animation:sscFade .25s ease-out;}@keyframes sscFade{from{opacity:0;transform:translateY(4px);}to{opacity:1;transform:none;}}}';
    var style = document.createElement('style');
    style.id = 'shortStayCheckerStyles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  // Only the ISO key links translated display names to our source. Do not
  // add countries or infer eligibility from Intl's more extensive list.
  var localeIndex = new Map();
  function countryRows(rules) {
    var lang = sscLang();
    if (localeIndex.has(lang)) return localeIndex.get(lang);
    var names;
    try { names = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }); } catch (_) {}
    var rows = Object.values(rules.countries).map(function (country) {
      var label;
      try { label = names && names.of(country.iso2); } catch (_) {}
      if (lang === 'ko') label = country.nameKo;
      else if (lang === 'en' || !label) label = country.nameEn;
      return { country: country, label: label, norm: normalizeCountryInput(label) };
    });
    localeIndex.set(lang, rows);
    return rows;
  }
  function countryLabel(country, rules) {
    var row = countryRows(rules).find(function (row) { return row.country === country; });
    return row && row.label || country.nameEn || country.nameKo;
  }
  function localizedMatch(raw, rules) {
    var known = resolveCountryAlias(raw, rules);
    var norm = normalizeCountryInput(raw);
    if (!norm || known.country) return known;
    var rows = countryRows(rules);
    var exact = rows.filter(function (row) { return row.norm === norm; });
    if (exact.length === 1) return {country: exact[0].country, suggestions: []};
    var prefixes = rows.filter(function (row) { return row.norm.startsWith(norm); });
    var more = rows.filter(function (row) { return row.norm.includes(norm); });
    var choices = prefixes.map(function(row) {return row.country;})
      .concat(known.suggestions, more.map(function(row) {return row.country;}));
    return {country:null,suggestions:Array.from(new Set(choices)).slice(0,7)};
  }
  function countryOption(c, rules) {
    return uniq([countryLabel(c,rules),c.nameKo,c.nameEn]).join(' · ');
  }

  function optionHtml(opts, selected) {
    return opts.map(function (o) {
      return '<option value="' + esc(o.value) + '"' + (o.value === selected ? ' selected' : '') + '>' + esc(optLabel(o)) + '</option>';
    }).join('');
  }

  function renderShortStayChecker(container) {
    injectStyles();
    /* When rendered inside the page popup (modal), the modal header already
       carries the title, so drop the redundant eyebrow/title here (and avoid a
       duplicate #shortStayCheckerTitle id). The subtitle stays as a description. */
    var inModal = !!(container.closest && container.closest('.modal-body'));
    container.innerHTML =
      '<div class="ssc-card' + (inModal ? ' ssc-card-modal' : '') + '">' +
        (inModal ? '' :
          '<p class="ssc-eyebrow">' + esc(STR.eyebrow) + '</p>' +
          '<h2 class="ssc-title" id="shortStayCheckerTitle">' + esc(STR.title) + (sscLang() === 'en' ? '' : ' <span lang="en" style="font-weight:600;font-size:.8rem;color:var(--t3,#757a76);">' + esc(STR.titleEn) + '</span>') + '</h2>') +
        '<p class="ssc-sub">' + esc(STR.subtitle) + '</p>' +
        '<div class="ssc-badges" data-ssc-badges></div>' +
        '<form data-ssc-form novalidate>' +
          '<div class="ssc-grid">' +
            '<div class="ssc-field ssc-nationality" style="grid-column:1/-1;">' +
              '<label for="ssc-country">' + esc(STR.countryLabel) + '</label>' +
              '<input type="text" name="country" id="ssc-country" dir="auto" maxlength="80" enterkeyhint="search" aria-controls="ssc-countries" autocomplete="off" spellcheck="false" placeholder="' + esc(STR.countryPlaceholder) + '" aria-describedby="sscCountryHelp" role="combobox" aria-expanded="false" aria-autocomplete="list">' +
              '<span class="ssc-helper" id="sscCountryHelp">' + esc(STR.countryHelper) + '</span>' +
              '<div class="ssc-sug" id="ssc-countries" data-ssc-sug role="listbox" aria-label="' + esc(STR.countrySuggestAria) + '" hidden></div>' +
            '</div>' +
            '<label class="ssc-field"><span>' + esc(STR.passportLabel) + '</span><select name="passport">' + optionHtml(PASSPORT_OPTIONS, 'ordinary') + '</select></label>' +
            '<label class="ssc-field"><span>' + esc(STR.purposeLabel) + '</span><select name="purpose">' + optionHtml(PURPOSE_OPTIONS, 'tourism') + '</select></label>' +
            '<label class="ssc-field"><span>' + esc(STR.destinationLabel) + '</span><select name="destination">' + optionHtml(DESTINATION_OPTIONS, 'mainland') + '</select></label>' +
            '<label class="ssc-field"><span>' + esc(STR.stayLabel) + '</span><input type="number" name="stayDays" min="1" max="365" inputmode="numeric" aria-describedby="sscStayHelp"><span class="ssc-helper" id="sscStayHelp">' + esc(STR.stayHelper) + '</span></label>' +
            '<label class="ssc-field"><span>' + esc(STR.ageLabel) + '</span><select name="age">' + optionHtml(AGE_OPTIONS, 'unknown') + '</select></label>' +
          '</div>' +
          '<div class="ssc-actions">' +
            '<button type="submit" class="ssc-btn ssc-btn-primary">' + esc(STR.submit) + '</button>' +
            '<button type="reset" class="ssc-btn ssc-btn-ghost">' + esc(STR.reset) + '</button>' +
          '</div>' +
        '</form>' +
        '<div class="ssc-result" data-ssc-result tabindex="-1" hidden></div>' +
      '</div>';
    bindForm(container);
    if (state.rules || state.loadError) refreshBadges(container);
  }

  function statusBadge(status) {
    if (status === 'likely_available') return '<span class="ssc-status ssc-status-likely">' + esc(STR.statusLikely) + '</span>';
    if (status === 'jeju_visa_free') return '<span class="ssc-status ssc-status-jeju">' + esc(STR.statusJejuFree) + '</span>';
    if (status === 'transit_no_visa') return '<span class="ssc-status ssc-status-jeju">' + esc(STR.statusTransitNoVisa) + '</span>';
    if (status === 'transit_visa_required') return '<span class="ssc-status ssc-status-visa">' + esc(STR.statusTransitVisa) + '</span>';
    if (status === 'visa_required') return '<span class="ssc-status ssc-status-visa">' + esc(STR.statusVisaRequired) + '</span>';
    if (status === 'not_available') return '<span class="ssc-status ssc-status-visa">' + esc(STR.statusNotAvailable) + '</span>';
    return '<span class="ssc-status ssc-status-check">' + esc(STR.statusCheck) + '</span>';
  }

  function renderShortStayResult(result) {
    var alt = result.alternatives.map(function (a) {
      return '<div class="ssc-alt"><strong>' + esc(a.path) + '</strong><p>' + esc(a.note) + '</p></div>';
    }).join('');
    /* (A) Map the answer's source IDs to readable titles + 기준일 + 신뢰도 via the
       sourceCatalog baked into rules.json (single source of truth, no extra fetch). */
    var catalog = (state.rules && state.rules.sourceCatalog) || [];
    var catById = {};
    catalog.forEach(function (s) { catById[s.id] = s; });
    var srcItems = (result.sourceRefs || []).map(function (id) {
      var s = catById[id];
      return s ? (esc(s.title) + ' · ' + esc(STR.srcItemDate) + ' ' + esc(s.sourceDate) + ' · ' + esc(STR.srcItemConfidence) + ' ' + esc(s.confidence)) : esc(id);
    });
    var srcListHtml = srcItems.length
      ? '<ul class="ssc-srcrefs">' + srcItems.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>'
      : '<p class="ssc-srcline">—</p>';
    /* (B) Per-country data notes (source conflicts, designation revocations) are
       recorded in rules.json; surface them so the basis/uncertainty is visible. */
    var countryNotes = (result.country && result.country.notes) || [];
    var notesHtml = countryNotes.length
      ? '<div class="ssc-note"><strong>' + esc(STR.dataNote) + '</strong><ul>' +
        countryNotes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>'
      : '';
    var v = result.verdict || { tone: 'check', headline: result.primary.path, summary: '' };
    var toneClass = { go: 'ssc-verdict-go', jeju: 'ssc-verdict-jeju', transit: 'ssc-verdict-transit', visa: 'ssc-verdict-visa', check: 'ssc-verdict-check' }[v.tone] || 'ssc-verdict-check';
    var toneIcon = { go: 'circle-check', jeju: 'plane', transit: 'plane', visa: 'clipboard', check: 'alert' }[v.tone] || 'alert';
    return '<div class="ssc-badges">' + renderSourceFreshnessBadge(result.sourceStatus,result.sourceDate) + '</div>' +
      '<div class="ssc-verdict ' + toneClass + '" role="status">' +
        '<span class="ssc-verdict-icon" aria-hidden="true"><span class="pg pg-' + toneIcon + ' pg-solo"></span></span>' +
        '<div><p class="ssc-verdict-head"><span lang="ko">' + esc(v.headline) + '</span>' + statusBadge(result.primary.status) + '</p>' +
          (v.summary ? '<p class="ssc-verdict-sum" lang="ko">' + esc(v.summary) + '</p>' : '') +
        '</div>' +
      '</div>' +
      '<p class="ssc-confirm">' + esc(STR.srcLegalLine) + '</p>' +
      '<h4>' + esc(STR.resultPath) + '</h4>' +
      '<p class="ssc-route" lang="ko">' + esc(result.primary.path) + '</p>' +
      '<h4>' + esc(STR.resultWhy) + '</h4>' +
      result.primary.explanation.map(function (p) { return '<p lang="ko">' + esc(p) + '</p>'; }).join('') +
      '<h4>' + esc(STR.resultNext) + '</h4>' +
      '<ol lang="ko">' + getShortStayProcedureSteps(result).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<div class="ssc-must">' +
        '<h4>' + esc(STR.resultWarn) + '</h4>' +
        '<ul lang="ko">' + formatShortStayWarnings(result).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' +
      '</div>' +
      notesHtml +
      '<h4>' + esc(STR.resultOfficial) + '</h4>' +
      '<div class="ssc-links">' + result.officialLinks.map(function (l) {
        var external = l.url.indexOf('http') === 0;
        return '<a href="' + esc(l.url) + '"' + (external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(l.label) + '</a>';
      }).join('') + '</div>' +
      (alt ? '<details class="ssc-details"><summary>' + esc(STR.resultAlt) + '</summary>' + alt + '</details>' : '') +
      '<details class="ssc-details"><summary>' + esc(STR.srcDetailsSummary) + '</summary>' +
        '<p class="ssc-srcline">' + renderSourceFreshnessBadge(result.sourceStatus, result.sourceDate) + '</p>' +
        '<p class="ssc-srcline">' + esc(STR.srcBasisLine) + '</p>' +
        srcListHtml +
        '<p class="ssc-srcline">' + esc(STR.srcMetaLine) + '</p>' +
        '<p class="ssc-srcline">' + esc(STR.srcLegalLine) + '</p>' +
      '</details>';
  }

  /* After a result renders, gently bring the verdict into view. Inside the page
     popup the modal body is the scroll container, so a short result is already
     visible; on small screens this scrolls the verdict to the top so the user
     sees the answer immediately instead of an unchanged-looking form. */
  function revealResult(resultHost) {
    try {
      resultHost.focus({preventScroll:true});
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultHost.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    } catch (e) { /* non-fatal */ }
  }

  function bindForm(container) {
    var form = container.querySelector('[data-ssc-form]');
    var resultHost = container.querySelector('[data-ssc-result]');
    var countryInput = form.elements.country;
    var days = form.elements.stayDays;
    var sugHost = form.querySelector('[data-ssc-sug]');
    var submit = form.querySelector('[type="submit"]');
    var revision = 0;
    var suggestionsRevision = 0;
    var busy = false;

    function hideSug() {
      suggestionsRevision++;
      sugHost.hidden = true;
      sugHost.replaceChildren();
      countryInput.setAttribute('aria-expanded','false');
    }
    function waiting(value) {
      busy = value;
      submit.setAttribute('aria-disabled', String(value));
      resultHost.setAttribute('aria-busy', String(value));
    }
    function invalidate() {
      // A result is specific to all six inputs. Invalidate synchronously, even
      // if the first request is still pending or a language change is underway.
      revision++;
      countryInput.removeAttribute('aria-invalid');
      countryInput.setAttribute('aria-describedby','sscCountryHelp');
      days.removeAttribute('aria-invalid');
      days.setAttribute('aria-describedby','sscStayHelp');
      form.querySelector('#ssc-problem')?.remove();
      resultHost.hidden = true;
      resultHost.replaceChildren();
      delete form.dataset.checked;
      waiting(false);
    }
    function problem(input, message) {
      resultHost.replaceChildren();
      resultHost.hidden = true;
      var alert = document.createElement('span');
      alert.className = 'ssc-error';
      alert.id = 'ssc-problem';
      alert.setAttribute('role','alert');
      alert.textContent = message;
      input.after(alert);
      input.setAttribute('aria-invalid','true');
      input.setAttribute('aria-describedby','ssc-problem');
      if (input.getClientRects().length) {
        input.focus({preventScroll:true});
        input.scrollIntoView({block:'center'});
      }
    }
    function offerCountries() {
      hideSug();
      var token = suggestionsRevision;
      var raw = countryInput.value.trim();
      if (!raw) return;
      ensureRules().then(function (rules) {
        if (!form.isConnected || token !== suggestionsRevision || !form.contains(document.activeElement)) return;
        var res = localizedMatch(raw,rules);
        if (!res.suggestions.length) return;
        sugHost.innerHTML = res.suggestions.map(function (c) {
          return '<button type="button" role="option" tabindex="-1" data-iso="' + esc(c.iso2) + '">' + esc(countryOption(c,rules)) + '</button>';
        }).join('');
        sugHost.hidden = false;
        countryInput.setAttribute('aria-expanded','true');
      }).catch(function () { if (token === suggestionsRevision) hideSug(); });
    }
    form.addEventListener('input',invalidate);
    form.addEventListener('change',function (e) {
      if (e.target.tagName === 'SELECT') invalidate();
    });
    countryInput.addEventListener('input',function (e) {
      delete countryInput.dataset.iso;
      if (e.isComposing) hideSug();
      else offerCountries();
    });
    countryInput.addEventListener('compositionend',offerCountries);
    countryInput.addEventListener('keydown', function (e) {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && !sugHost.hidden) {
        e.preventDefault();
        e.stopPropagation();
        hideSug();
      } else if (e.key === 'ArrowDown') {
        if (sugHost.hidden) offerCountries();
        var first = sugHost.querySelector('button');
        if (first) { e.preventDefault(); first.focus(); }
      } else if (e.key === 'Tab') hideSug();
    });
    sugHost.addEventListener('keydown', function (e) {
      var items = Array.from(sugHost.querySelectorAll('button'));
      var idx = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && idx < items.length - 1) { e.preventDefault(); items[idx + 1].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (idx <= 0 ? countryInput : items[idx - 1]).focus(); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hideSug(); countryInput.focus(); }
    });
    sugHost.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-iso]');
      if (!btn) return;
      var rules = state.rules;
      var c = rules && rules.countries[btn.dataset.iso];
      if (c) {
        invalidate();
        countryInput.value = countryLabel(c, rules);
        countryInput.dataset.iso = c.iso2;
      }
      hideSug();
      countryInput.focus();
    });
    form.addEventListener('focusin',function (e) {
      if (!e.target.closest('.ssc-nationality')) hideSug();
    });
    // Keep no document-level listeners on removed forms.
    if (state.dismissCountry) document.removeEventListener('click',state.dismissCountry);
    state.dismissCountry=function(e) { if (!form.contains(e.target)) hideSug(); };
    document.addEventListener('click',state.dismissCountry);
    form.addEventListener('reset', function () {
      delete countryInput.dataset.iso;
      invalidate();
      hideSug();
      countryInput.focus();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      hideSug();
      invalidate();
      var raw = countryInput.value.trim();
      if (!raw) {
        problem(countryInput,STR.countryMissing);
        return;
      }
      var stay = days.value ? Number(days.value) : null;
      if (days.validity.badInput || (stay !== null && (!Number.isInteger(stay) || !/^\d+$/.test(days.value) || stay < 1 || stay > 365))) {
        problem(days, STR.stayLabel+' · 1 – 365');
        return;
      }
      var token = revision;
      var restore = form.dataset.resuming;
      delete form.dataset.resuming;
      form.dataset.checked = 'true';
      waiting(true);
      resultHost.innerHTML = '<p class="ssc-srcline" role="status">' + esc(STR.loading) + '</p>';
      resultHost.hidden = false;
      ensureRules().then(function (rules) {
        if (revision !== token || !form.isConnected) return;
        var res = localizedMatch(raw,rules);
        var country = rules.countries[countryInput.dataset.iso] || res.country;
        if (!country) {
          var sug = res.suggestions.map(function (c) { return countryOption(c,rules); }).join(', ');
          problem(countryInput,STR.countryNotFound+' '+(sug ? STR.similarCountry+' · '+sug+' ' : '')+STR.notInListNote);
          return;
        }
        countryInput.dataset.iso=country.iso2;
        var result = getShortStayEntryOptions({
          country:country,
          passportType:form.elements.passport.value,
          purpose:form.elements.purpose.value,
          destination:form.elements.destination.value,
          stayDays:stay,
          ageGroup:form.elements.age.value
        },rules);
        resultHost.innerHTML=renderShortStayResult(result);
        if (!restore && resultHost.getClientRects().length) revealResult(resultHost);
      }).catch(function () {
        if (token !== revision || !form.isConnected) return;
        resultHost.innerHTML = '<div class="ssc-error" role="alert">' + esc(STR.fetchFail) + '</div>' +
          '<div class="ssc-links" style="margin-top:.5rem;">' + defaultOfficialLinks().map(function (l) {
            var external = l.url.indexOf('http') === 0;
            return '<a href="' + esc(l.url) + '"' + (external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(l.label) + '</a>';
          }).join('') + '</div>';
        var retry = document.createElement('button');
        retry.className='ssc-btn ssc-btn-ghost';
        retry.type='button';
        retry.textContent=window.VisableJourneyText?.().retry || STR.submit;
        retry.onclick=function () { submit.click(); };
        resultHost.prepend(retry);
        if (!restore && resultHost.getClientRects().length) revealResult(resultHost);
      }).finally(function () {
        if (token === revision && form.isConnected) waiting(false);
      });
    });
  }

  function refreshBadges(section) {
    var badgesEl = section && section.querySelector('[data-ssc-badges]');
    if (!badgesEl) return;
    if (state.loadError || !state.rules) {
      badgesEl.innerHTML = '<span class="ssc-badge ssc-badge-refresh">' + esc(STR.dataLoadFailBadge) + '</span>';
    } else {
      badgesEl.innerHTML = renderSourceFreshnessBadge(state.rules.sourceStatus, state.rules.lastUpdated);
    }
  }

  function ensureRules() {
    var section = document.getElementById('shortStayChecker');
    return loadShortStayRules().then(function (rules) {
      if (section) refreshBadges(section);
      return rules;
    }).catch(function (err) {
      if (section) refreshBadges(section);
      throw err;
    });
  }

  /* ------------------------------------------------ search-result integration */
  var SHORT_STAY_CODE = /^(b-?1|b-?2(-?[12])?|c-?3(-?\d{1,2})?|k-?eta)$/i;
  var SHORT_STAY_KEYWORDS = ['무사증', '무비자', '제주', 'k-eta', 'keta', '케이이티에이', '전자여행허가', '단기방문', '관광통과', '사증면제', '비자면제', '협정국', '단기 입국', '관광비자', '관광 비자'];

  function queryIsShortStayRelevant(detail) {
    var q = String((detail && detail.query) || '').toLowerCase();
    var qNorm = q.replace(/\s+/g, '');
    if (!q) return false;
    var tokens = q.split(/\s+/);
    for (var i = 0; i < tokens.length; i++) {
      if (SHORT_STAY_CODE.test(tokens[i])) return true;
    }
    for (var j = 0; j < SHORT_STAY_KEYWORDS.length; j++) {
      var kw = SHORT_STAY_KEYWORDS[j].replace(/\s+/g, '');
      if (qNorm.indexOf(kw) !== -1) return true;
    }
    var codes = (detail && detail.codes) || [];
    return codes.indexOf('B-1') !== -1 || codes.indexOf('B-2') !== -1 || codes.indexOf('C-3') !== -1;
  }

  function mountIfNeeded() {
    var section = document.getElementById('shortStayChecker');
    if (!section) return null;
    if (!state.formRendered) {
      renderShortStayChecker(section);
      state.formRendered = true;
      /* lazy data: load when the section first becomes visible */
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) { ensureRules().catch(function () {}); io.disconnect(); }
          });
        }, { rootMargin: '200px' });
        io.observe(section);
      } else {
        ensureRules().catch(function () {});
      }
    }
    return section;
  }

  function injectCardCta(detail) {
    var codes = ['B-1', 'B-2', 'C-3'];
    for (var i = 0; i < codes.length; i++) {
      var slot = document.querySelector('.external-guide-slot[data-guide-slot="' + codes[i] + '"]');
      if (!slot || slot.querySelector('.ssc-cta')) continue;
      var cta = document.createElement('button');
      cta.type = 'button';
      cta.className = 'ssc-btn ssc-btn-ghost ssc-cta';
      cta.style.cssText = 'margin:.5rem 0;width:100%;text-align:left;';
      cta.setAttribute('data-pg', 'compass');
      cta.textContent = STR.title + STR.ctaSuffix;
      cta.addEventListener('click', openShortStayUI);
      slot.appendChild(cta);
    }
  }

  /* ------------------------------------------------------ popup (modal) host */
  /* The checker lives inside a page popup (#shortStayModalOverlay in index.html)
     instead of expanding the landing page. Opening renders the form lazily and
     shows the modal via the host page's modal helpers (focus-trap + ESC + overlay
     click), falling back to a self-managed reveal if no modal host is present. */
  function focusCountrySoon(section) {
    var input = section && section.querySelector('input[name="country"]');
    if (input) {
      var trigger = document.activeElement;
      requestAnimationFrame(function () {
        if (input.isConnected && input.getClientRects().length && document.activeElement === trigger) input.focus();
      });
    }
  }
  function openShortStayUI() {
    var section = mountIfNeeded();
    if (!section) return;
    ensureRules().catch(function () {});
    var overlay = document.getElementById('shortStayModalOverlay');
    if (overlay) {
      if (typeof window.openModal === 'function') {
        window.openModal('shortStayModalOverlay');
      } else {
        overlay.classList.add('active');
        overlay.setAttribute('aria-hidden', 'false');
      }
      focusCountrySoon(section);
      return;
    }
    /* fallback: no modal host on this page — reveal inline as before */
    section.hidden = false;
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    focusCountrySoon(section);
  }
  function closeShortStayUI() {
    var overlay = document.getElementById('shortStayModalOverlay');
    if (overlay && overlay.classList.contains('active')) {
      if (typeof window.closeModal === 'function') {
        window.closeModal('shortStayModalOverlay');
      } else {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
      }
    } else {
      var section = document.getElementById('shortStayChecker');
      if (section && !overlay) section.hidden = true;
    }
  }

  document.addEventListener('paradiso:results-rendered', function (e) {
    if (!document.getElementById('shortStayChecker')) return;
    /* Pre-render the form on a relevant search so the popup opens instantly, but
       never auto-expand the landing page — entry is via the CTA / utility button. */
    if (queryIsShortStayRelevant(e.detail || {})) mountIfNeeded();
    injectCardCta(e.detail || {});
  });
  document.addEventListener('paradiso:landing-reset', closeShortStayUI);

  // Live language switch: re-render the form chrome in the active language (the
  // Proxy already keeps reopened popups correct). Keep only the inputs in
  // the open form. Nationality, age and travel plans never leave the tab.
  window.addEventListener('paradiso-language-applied', function () {
    var section = document.getElementById('shortStayChecker');
    if (section && state.formRendered) {
      var previous = section.querySelector('[data-ssc-form]');
      var fields = previous ? new FormData(previous) : null;
      var chosen = previous?.elements.country.dataset.iso;
      var resume = previous?.dataset.checked && !section.querySelector('.ssc-error');
      renderShortStayChecker(section);
      var next = section.querySelector('[data-ssc-form]');
      if (fields) fields.forEach(function (value, name) { next.elements[name].value = value; });
      if (chosen && state.rules?.countries[chosen]) {
        next.elements.country.value = countryLabel(state.rules.countries[chosen], state.rules);
        next.elements.country.dataset.iso = chosen;
      }
      if (resume) {
        next.dataset.resuming='true';
        next.querySelector('[type="submit"]').click();
      }
    }
    document.querySelectorAll('.ssc-cta').forEach(function (cta) {
      cta.setAttribute('data-pg', 'compass');
      cta.textContent = STR.title + STR.ctaSuffix;
    });
  });

  /* Public entry points: a landing-page button (data-action="open-short-stay")
     opens the popup directly, not only as a contextual panel after a search. */
  api.open = openShortStayUI;
  api.close = closeShortStayUI;
})();
