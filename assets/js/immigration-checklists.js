/* Visable checklists: sourced snapshots + Human-First progressive disclosure + non-publishing editing drafts. */
(function () {
'use strict';

var base = 'data/immigration-checklists/';
var N_KEY = 'visable.checklists.nationalDrafts.v1';
var O_KEY = 'visable.checklists.officeDrafts.v1';

var state = {
  procedure: 'extension',
  query: '',
  office: '',
  limit: 30,
  step: 1, // 1: task, 2: status, 3: scenario, 4: checklist
  status_code: '',
  unsure_code: '',
  scenario_id: '',
  selected_item: null,
  lang: 'ko',
  operator_mode: false,
  datasets: {},
  offices: [],
  overrides: [],
  nationalDrafts: {},
  officeDrafts: {},
  editing_item: null,
  preview: false,
  temporary: new Map(),
  notes: null
};

var $ = function (id) { return document.getElementById(id); };
var FIELDS = ['required_text', 'conditional_text', 'application_text', 'note_text'];

// Standard visa status dictionary for human-friendly plain language discovery
// Older aliases supplement the source-backed directory. D-2-7, D-2-8 and
// E-7-Y use the current manual names only. See SOURCES.md for the crosswalk.
var VISA_DESCRIPTIONS = {
  'A-1': { name: '외교', en: 'Diplomat', 'zh-CN': '外交', vi: 'Ngoại giao', id: 'Diplomat', ja: '外交', ar: 'دبلوماسي', desc: '주한 공관원 및 동등 외교관' },
  'A-2': { name: '공무', en: 'Official Duty', 'zh-CN': '公务', vi: 'Công vụ', id: 'Tugas Resmi', ja: '公務', ar: 'مهمة رسمية', desc: '외국 정부 또는 국제기구의 공무 수행자' },
  'A-3': { name: '협정', en: 'Treaty', 'zh-CN': '协定', vi: 'Hiệp định', id: 'Perjanjian', ja: '協定', ar: 'اتفاقية', desc: '협정에 따른 주한미군 및 관계자' },
  'B-1': { name: '사증면제', en: 'Visa Exemption', 'zh-CN': '免签证协定', vi: 'Miễn thị thực', id: 'Bebas Visa', ja: '査証免除', ar: 'إعفاء من التأشيرة', desc: '협정에 따른 단기 무사증 체류' },
  'B-2': { name: '관광통과', en: 'Tourist/Transit', 'zh-CN': '观光通过(免签证)', vi: 'Du lịch quá cảnh', id: 'Wisata & Transit', ja: '観光通過', ar: 'سياحة وعبور', desc: '무사증 관광 및 통과 체류' },
  'C-1': { name: '일시취재', en: 'Temporary Journalism', 'zh-CN': '临时采访', vi: 'Báo chí tạm thời', id: 'Jurnalisme Sementara', ja: '一時取材', ar: 'صحافة مؤقتة', desc: '일시적인 보도·취재 활동' },
  'C-3': { name: '단기방문', en: 'Short-term Visit', 'zh-CN': '短期访问', vi: 'Lưu trú ngắn hạn', id: 'Kunjungan Singkat', ja: '短期滞在', ar: 'زيارة قصيرة', desc: '90일 이내 단기 관광·출장·친지방문' },
  'C-4': { name: '단기취업', en: 'Short-term Employment', 'zh-CN': '短期就业', vi: 'Lao động ngắn hạn', id: 'Bekerja Singkat', ja: '短期就労', ar: 'عمل قصير الأجل', desc: '90일 이내의 일시 공연·계절근로·취업' },
  'D-1': { name: '문화예술', en: 'Culture & Arts', 'zh-CN': '文化艺术', vi: 'Văn hóa nghệ thuật', id: 'Seni Budaya', ja: '文化芸術', ar: 'ثقافة وفنون', desc: '학술·예술활동 및 전통문화 연구' },
  'D-2': { name: '유학', en: 'Study (Degree)', 'zh-CN': '留学', vi: 'Du học', id: 'Studi (Gelar)', ja: '留学', ar: 'الدراسة (درجة جامعية)', desc: '대학·대학원의 전문학사, 학사, 석사, 박사 학위과정' },
  'D-2-1': { name: '전문학사 유학', en: 'Associate Degree', 'zh-CN': '专科学位留学', vi: 'Du học cao đẳng', id: 'Studi Diploma', ja: '専門学士留学', ar: 'دراسة دبلوم', desc: '전문대학 유학 학위과정' },
  'D-2-2': { name: '학사 유학', en: 'Bachelor Degree', 'zh-CN': '学士学位留学', vi: 'Du học cử nhân', id: 'Studi Sarjana', ja: '学士留学', ar: 'دراسة بكالوريوس', desc: '4년제 대학교 학부과정' },
  'D-2-3': { name: '석사 유학', en: 'Master Degree', 'zh-CN': '硕士学位留学', vi: 'Du học thạc sĩ', id: 'Studi Magister', ja: '修士留学', ar: 'دراسة ماجستير', desc: '대학원 석사학위 정규과정' },
  'D-2-4': { name: '박사 유학', en: 'Doctoral Degree', 'zh-CN': '博士学位留学', vi: 'Du học tiến sĩ', id: 'Studi Doktoral', ja: '博士留学', ar: 'دراسة دكتوراه', desc: '대학원 박사학위 정규과정' },
  'D-2-6': { name: '교환학생', en: 'Exchange Student', 'zh-CN': '交换学生', vi: 'Sinh viên trao đổi', id: 'Pertukaran Pelajar', ja: '交換留学', ar: 'طالب تبادل', desc: '국내외 대학 협정에 따른 교환학생' },
  'D-3': { name: '기술연수', en: 'Industrial Trainee', 'zh-CN': '技术研修', vi: 'Thực tập kỹ thuật', id: 'Pelatihan Industri', ja: '技術研修', ar: 'تدريب صناعي', desc: '국내 기업체 기술·기능 연수' },
  'D-4': { name: '일반연수', en: 'General Training', 'zh-CN': '一般研修', vi: 'Đào tạo tổng quát', id: 'Pelatihan Umum', ja: '一般研修', ar: 'تدريب عام', desc: '대학 부설 어학원 어학연수 및 초중고 연수' },
  'D-4-1': { name: '어학연수', en: 'Korean Language Trainee', 'zh-CN': '韩国语研修(语学院)', vi: 'Học tiếng Hàn', id: 'Bahasa Korea', ja: '韓国語研修', ar: 'تدريب لغة كورية', desc: '대학 어학당 한국어 어학연수과정' },
  'D-4-2K': { name: '기업 맞춤형 연수(K-Trainee)', en: 'Customized Corporate Trainee', 'zh-CN': '企业定制研修(K-Trainee)', vi: 'Thực tập doanh nghiệp K-Trainee', id: 'Pelatihan Perusahaan K-Trainee', ja: '企業研修(K-Trainee)', ar: 'تدريب 기업 K-Trainee', desc: '외투기업 및 해외투자 연계 맞춤형 기업 연수' },
  'D-5': { name: '취재', en: 'Journalism', 'zh-CN': '采访', vi: 'Phóng viên thường trú', id: 'Jurnalisme', ja: '取材', ar: 'تغطية إخبارية', desc: '외국 언론사 국내 상주 파견 기자' },
  'D-6': { name: '종교', en: 'Religion', 'zh-CN': '宗教', vi: 'Tôn giáo', id: 'Keagamaan', ja: '宗教', ar: 'شؤون دينية', desc: '외국 종교단체 파견 종교 활동' },
  'D-7': { name: '주재', en: 'Intra-Company Transferee', 'zh-CN': '驻在', vi: 'Chuyển công tác nội bộ', id: 'Transfer Internal', ja: '駐在', ar: 'انتداب داخلي للشركة', desc: '외국 본사에서 국내 지사·영업소 파견 주재원' },
  'D-8': { name: '기업투자', en: 'Foreign Investor', 'zh-CN': '企业投资', vi: 'Đầu tư doanh nghiệp', id: 'Investasi Perusahaan', ja: '企業投資', ar: 'استثمار شركات', desc: '외국인투자촉진법에 따른 법인 투자 및 경영' },
  'D-8-1': { name: '법인투자', en: 'Incorporated Enterprise', 'zh-CN': '法人投资', vi: 'Đầu tư pháp nhân', id: 'Investasi Korporat', ja: '法人投資', ar: 'استثمار شركات اعتبارية', desc: '외국인투자기업 국내 경영·관리자' },
  'D-8-4': { name: '기술창업', en: 'Tech Startup', 'zh-CN': '技术创业', vi: 'Khởi nghiệp công nghệ', id: 'Startup Teknologi', ja: '技術創業', ar: 'شركات تكنولوجية ناشئة', desc: 'OASIS 기술창업 프로그램 참여 및 스타트업' },
  'D-9': { name: '무역경영', en: 'Trade & Business', 'zh-CN': '贸易经营', vi: 'Thương mại quản lý', id: 'Perdagangan & Manajemen', ja: '貿易経営', ar: 'إدارة وتجارة', desc: '외국인 무역업 영위 및 전문설비 도입·선박 감리' },
  'D-10': { name: '구직', en: 'Job Seeking', 'zh-CN': '求职', vi: 'Tìm việc làm', id: 'Pencari Kerja', ja: '求職', ar: 'البحث عن عمل', desc: '전문인력 취업 준비 및 스타트업 창업 준비' },
  'D-10-1': { name: '일반 구직', en: 'General Job Seeking', 'zh-CN': '一般求职', vi: 'Tìm việc thông thường', id: 'Pencari Kerja Umum', ja: '一般求職', ar: 'بحث عام عن عمل', desc: '국내외 대학 졸업자 전문직 구직활동' },
  'D-10-2': { name: '기술창업 준비', en: 'Tech Startup Prep', 'zh-CN': '技术创业准备', vi: 'Chuẩn bị khởi nghiệp', id: 'Persiapan Startup Teknologi', ja: '技術創業準備', ar: 'إعداد شركات ناشئة', desc: '기술창업 OASIS 프로그램 및 법인설립 준비' },
  'D-10-T': { name: '톱티어 구직', en: 'Top-Tier Job Seeking', 'zh-CN': '顶尖求职', vi: 'Tìm việc nhân tài hàng đầu', id: 'Pencari Kerja Top-Tier', ja: 'トップ層求職', ar: 'بحث عن عمل للنخبة', desc: '세계 유수대학 졸업자 및 글로벌 첨단인재 국내 구직활동' },
  'E-1': { name: '교수', en: 'Professor', 'zh-CN': '教授', vi: 'Giáo sư', id: 'Profesor', ja: '教授', ar: 'أستاذ جامعي', desc: '대학교원 및 전문대학 연구교수' },
  'E-2': { name: '회화지도', en: 'Foreign Language Instructor', 'zh-CN': '会话指导', vi: 'Giảng dạy ngoại ngữ', id: 'Pengajar Bahasa Asing', ja: '会話指導', ar: 'مدرس محادثة أجنبية', desc: '외국어 학원 및 초중고 외국어 원어민 강사' },
  'E-3': { name: '연구', en: 'Research', 'zh-CN': '研究', vi: 'Nghiên cứu', id: 'Peneliti', ja: '研究', ar: 'أبحاث', desc: '연구기관의 자연과학·공학 등 전문 연구원' },
  'E-4': { name: '기술지도', en: 'Technology Transfer', 'zh-CN': '技术指导', vi: 'Chuyển giao công nghệ', id: 'Instruktur Teknis', ja: '技術指導', ar: 'توجيه تقني', desc: '자연과학·첨단산업 기술 도입 제공자' },
  'E-5': { name: '전문직업', en: 'Professional Employment', 'zh-CN': '专门职业', vi: 'Nghề nghiệp chuyên môn', id: 'Profesional', ja: '専門職業', ar: 'مهن متخصصة', desc: '의사, 변호사, 회계사, 항공기 조종사 등' },
  'E-6': { name: '예술흥행', en: 'Arts & Entertainment', 'zh-CN': '艺术演艺', vi: 'Nghệ thuật giải trí', id: 'Seni & Hiburan', ja: '芸術興行', ar: 'فنون وترفيه', desc: '방송·음악·공연·호텔공연 및 프로운동선수' },
  'E-7': { name: '특정활동', en: 'Special Ability', 'zh-CN': '特定活动', vi: 'Hoạt động chuyên biệt', id: 'Kegiatan Khusus', ja: '特定活動', ar: 'أنشطة محددة خاصة', desc: '법무부가 지정한 직종에서 일하는 활동' },
  'E-7-1': { name: '전문인력', en: 'Professional Personnel', 'zh-CN': '专业人才', vi: 'Nhân lực chuyên môn', id: 'Tenaga Profesional', ja: '専門人材', ar: 'كوادر مهنية متخصصة', desc: '관리자 및 첨단·전문가 (IT, 엔지니어, 마케팅 등)' },
  'E-7-2': { name: '준전문인력', en: 'Semi-Professional Personnel', 'zh-CN': '准专业人才', vi: 'Bán chuyên môn', id: 'Tenaga Semi-Profesional', ja: '準専門人材', ar: 'شبه متخصصين', desc: '면세점 판매원, 항공운송 사무원 등' },
  'E-7-3': { name: '일반기능인력', en: 'General Skilled Worker', 'zh-CN': '一般技能人才', vi: 'Lao động kỹ năng', id: 'Pekerja Terampil Umum', ja: '一般技能人材', ar: 'عمالة ماهرة عامة', desc: '조선용접공, 뿌리기업 기능인력 등' },
  'E-7-4': { name: '숙련기능인력', en: 'Skilled Technician (K-point)', 'zh-CN': '熟练技能人才', vi: 'Lao động lành nghề điểm số', id: 'Teknisi Terampil (K-point)', ja: '熟練技能人材', ar: 'فنيون مهرة', desc: 'E-9/E-10 장기근무자 숙련기능 점수제 전환' },
  'E-7-4R': { name: '지역특화 숙련기능', en: 'Regional Skilled Technician', 'zh-CN': '地域特化熟练技能', vi: 'Lao động lành nghề khu vực', id: 'Teknisi Khusus Daerah', ja: '地域特化熟練技能', ar: 'فنيون مهرة مناطقيون', desc: '인구감소지역 장기체류 숙련기능 점수제 특례' },
  'E-7-S': { name: '혁신인재 네거티브', en: 'Innovative Talent (Negative List)', 'zh-CN': '创新人才', vi: 'Nhân tài đổi mới', id: 'Talenta Inovatif', ja: '革新人材', ar: 'مواهب ابتكارية', desc: '첨단 신산업·혁신분야 네거티브 규제 적용 전문인력' },
  'E-7-T': { name: '톱티어 전문인력', en: 'Top-Tier Professional', 'zh-CN': '顶尖专业人才', vi: 'Nhân tài đỉnh cao', id: 'Profesional Top-Tier', ja: 'トップ人材', ar: 'كوادر نخبة', desc: 'AI·반도체 등 첨단 과학기술 분야 최고급 인재' },
  'E-8': { name: '계절근로', en: 'Seasonal Worker', 'zh-CN': '季节性劳动', vi: 'Lao động thời vụ', id: 'Pekerja Musiman', ja: '季節労働', ar: 'عمالة موسمية', desc: '농번기·어번기 단기 계절근로' },
  'E-9': { name: '비전문취업', en: 'Non-Professional (EPS)', 'zh-CN': '非专门就业', vi: 'Lao động phổ thông (EPS)', id: 'Pekerja Non-Profesional', ja: '非専門就労', ar: 'توظيف غير مهني', desc: '고용허가제 제조업·농축산업·어업·건설업' },
  'E-10': { name: '선원취업', en: 'Vessel Crew', 'zh-CN': '船员就业', vi: 'Thủy thủ tàu thuyền', id: 'Awak Kapal', ja: '船員就労', ar: 'طاقم سفن', desc: '연근해 어선 및 내항여객선 선원' },
  'F-1': { name: '방문동거', en: 'Visiting & Joining Family', 'zh-CN': '访问同居', vi: 'Thăm thân cư trú', id: 'Tinggal Bersama Keluarga', ja: '訪問同居', ar: 'إقامة عائلية', desc: '친척 방문, 가사보조, 동반 가족의 거주' },
  'F-2': { name: '거주', en: 'Resident', 'zh-CN': '居住', vi: 'Cư trú', id: 'Tempat Tinggal', ja: '居住', ar: 'إقامة', desc: '점수제 우수인재, 영주자격 이전 장기 거주' },
  'F-2-7': { name: '점수제 우수인재', en: 'Points-based Resident', 'zh-CN': '打分制优秀人才', vi: 'Cư trú tính điểm', id: 'Poin Talenta Unggul', ja: '点数制優秀人材', ar: 'إقامة بنظام النقاط', desc: '학력·소득·한국어 점수제 우수인재 거주' },
  'F-2-7S': { name: 'K-STAR·잠재적 우수인재', en: 'K-STAR & Potential Talent', 'zh-CN': 'K-STAR优秀人才', vi: 'Nhân tài K-STAR', id: 'Talenta K-STAR', ja: 'K-STAR優秀人材', ar: 'مواهب K-STAR', desc: '이공계 특성화대학 졸업자 및 K-STAR 우수인재 거주' },
  'F-2-R': { name: '지역특화형 거주', en: 'Regional Specialized Resident', 'zh-CN': '地域特化型居住', vi: 'Cư trú vùng địa phương', id: 'Residen Khusus Daerah', ja: '地域特化型居住', ar: 'إقامة مخصصة للمناطق', desc: '인구감소지역 우수인재 및 동포 정착 지원' },
  'F-2-T': { name: '톱티어 우수인재', en: 'Top-Tier Resident', 'zh-CN': '顶尖优秀人才居住', vi: 'Cư trú nhân tài hàng đầu', id: 'Residen Top-Tier', ja: 'トップ層居住', ar: 'إقامة نخبوية', desc: '글로벌 톱티어 첨단인재 대상 장기 거주' },
  'F-3': { name: '동반', en: 'Dependent Family', 'zh-CN': '同伴', vi: 'Gia đình phụ thuộc', id: 'Keluarga Pendamping', ja: '家族滞在(同伴)', ar: 'مرافقون', desc: '전문인력(D·E 계열) 및 동포(F-4·H-2) 등록자의 동반 가족' },
  'F-3-19': { name: '재외동포 동반가족', en: 'Overseas Korean Dependent', 'zh-CN': '在外同胞同伴家属', vi: 'Thân nhân Hàn kiều', id: 'Keluarga F-4', ja: '在外同胞同伴', ar: 'مرافقو الكوريين بالخارج', desc: '재외동포(F-4) 자격 소지자의 배우자 및 미성년 자녀' },
  'F-3-20': { name: '방문취업 동반가족', en: 'Working Visit Dependent', 'zh-CN': '访问就业同伴家属', vi: 'Thân nhân thăm viếng', id: 'Keluarga H-2', ja: '訪問就業同伴', ar: 'مرافقو عمالة الزيارة', desc: '방문취업(H-2) 자격 소지자의 배우자 및 미성년 자녀' },
  'F-4': { name: '재외동포', en: 'Overseas Korean', 'zh-CN': '在外同胞', vi: 'Hàn kiều', id: 'Warga Keturunan Korea', ja: '在外同胞', ar: 'كوري بالخارج', desc: '대한민국 국적을 보유했던 자 및 직계비속 동포' },
  'F-4-R': { name: '지역특화 재외동포', en: 'Regional Overseas Korean', 'zh-CN': '地域特化在外同胞', vi: 'Hàn kiều vùng địa phương', id: 'Keturunan Korea Daerah', ja: '地域特化在外同胞', ar: 'كوريون بالخارج للمناطق', desc: '인구감소지역 거주 재외동포 특례 거소신고' },
  'F-5': { name: '영주', en: 'Permanent Resident', 'zh-CN': '永住', vi: 'Vĩnh trú', id: 'Tinggal Tetap', ja: '永住', ar: 'إقامة دائمة', desc: '체류기간 제한 없는 영주자격 (10년 주기 영주증 갱신 대상)' },
  'F-5-S1': { name: 'K-STAR 영주', en: 'K-STAR Permanent Resident', 'zh-CN': 'K-STAR永住', vi: 'Vĩnh trú K-STAR', id: 'Tinggal Tetap K-STAR', ja: 'K-STAR永住', ar: 'إقامة دائمة K-STAR', desc: '이공계 첨단인재 K-STAR 트랙 영주' },
  'F-5-T': { name: '톱티어 영주', en: 'Top-Tier Permanent Resident', 'zh-CN': '顶尖永住', vi: 'Vĩnh trú nhân tài hàng đầu', id: 'Tinggal Tetap Top-Tier', ja: 'トップ層永住', ar: 'إقامة دائمة للنخبة', desc: '세계 최고급 첨단인재 톱티어 패스트트랙 영주' },
  'F-6': { name: '결혼이민', en: 'Marriage Migrant', 'zh-CN': '结婚移民', vi: 'Kết hôn nhập cư', id: 'Imigran Menikah', ja: '結婚移民', ar: 'هجرة بالزواج', desc: '대한민국 국민과 혼인 관계를 유지하는 배우자' },
  'F-6-1': { name: '국민의 배우자', en: 'Spouse of Korean National', 'zh-CN': '国民配偶', vi: 'Vợ/chồng người Hàn', id: 'Pasangan WN Korea', ja: '国民の配偶者', ar: 'زوج مواطن كوري', desc: '한국인 배우자와 정상적인 혼인 유지' },
  'F-6-2': { name: '자녀양육', en: 'Child Rearing', 'zh-CN': '育儿', vi: 'Nuôi con nhỏ', id: 'Pengasuhan Anak', ja: '子育て', ar: 'تربية أطفال', desc: '국민과의 혼인관계 종료 후 미성년 자녀 양육' },
  'F-6-3': { name: '귀책사유 혼인단절', en: 'Non-Fault Divorce', 'zh-CN': '无责破裂婚姻', vi: 'Ly hôn không lỗi', id: 'Perceraian Tanpa Kesalahan', ja: '帰責事由婚姻途絶', ar: 'طلاق بغير خطأ', desc: '배우자 사망·실종 또는 배우자 귀책사유로 인한 이혼 후 체류' },
  'G-1': { name: '기타', en: 'Miscellaneous', 'zh-CN': '其他', vi: 'Lưu trú nhân đạo khác', id: 'Lainnya (Kemanusiaan)', ja: 'その他', ar: 'أخرى (إنسانية)', desc: '산재 치료, 소송 수행, 난민인정 신청 등 인도적 체류' },
  'G-1-1': { name: '산재 치료', en: 'Industrial Accident Care', 'zh-CN': '工伤治疗', vi: 'Điều trị tai nạn lao động', id: 'Perawatan Kecelakaan Kerja', ja: '労災治療', ar: 'علاج إصابة عمل', desc: '업무상 재해로 인한 치료 및 요양' },
  'G-1-2': { name: '질병·사고 치료', en: 'Medical Treatment', 'zh-CN': '医疗照护', vi: 'Điều trị y tế', id: 'Perawatan Medis', ja: '医療照護', ar: 'علاج طبي', desc: '질병 또는 사고로 인한 치료 및 간병' },
  'G-1-3': { name: '소송 수행', en: 'Lawsuit / Legal Action', 'zh-CN': '诉讼进行', vi: 'Kiện tụng pháp lý', id: 'Proses Hukum', ja: '訴訟遂行', ar: 'إجراءات قضائية', desc: '임금체불 등 재판 및 소송 수행' },
  'G-1-5': { name: '난민신청자', en: 'Refugee Applicant', 'zh-CN': '难民申请人', vi: 'Người xin tị nạn', id: 'Pemohon Suaka', ja: '難民申請者', ar: 'طالب لجوء', desc: '대한민국 난민인정 심사 진행 중 체류' },
  'G-1-6': { name: '인도적 체류자', en: 'Humanitarian Status', 'zh-CN': '人道居留', vi: 'Cư trú nhân đạo', id: 'Tinggal Kemanusiaan', ja: '人道滞在', ar: 'إقامة إنسانية', desc: '난민 불인정자 중 인도적 사유로 인한 체류' },
  'H-1': { name: '관광취업', en: 'Working Holiday', 'zh-CN': '观光就业', vi: 'Kỳ nghỉ làm việc', id: 'Liburan Kerja', ja: 'ワーキングホリデー', ar: 'عطلة عمل', desc: '협정국 청년의 관광 및 단기취업' },
  'H-2': { name: '방문취업', en: 'Working Visit', 'zh-CN': '访问就业', vi: 'Thăm viếng việc làm', id: 'Kunjungan Kerja', ja: '訪問就業', ar: 'زيارة عمل', desc: '외국국적동포(중국·CIS 등) 단순노무·서비스업 취업' }
};

function element(tag, cls, textContent) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (textContent !== undefined && textContent !== null) e.textContent = String(textContent);
  return e;
}

function pictogram(name, cls) {
  var ns = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'document-pictogram' + (cls ? ' ' + cls : ''));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  var use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#document-icon-' + name);
  svg.appendChild(use);
  return svg;
}

function append(parent, children) {
  children.forEach(function (x) { if (x) parent.appendChild(x); });
  return parent;
}

function safeRead(key) {
  try {
    var val = JSON.parse(localStorage.getItem(key) || '{}');
    return val && typeof val === 'object' && !Array.isArray(val) ? val : {};
  } catch (e) {
    return {};
  }
}

function safeSave(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch (e) {
    window.alert('이 기기에는 저장할 수 없습니다. JSON을 먼저 내려받으세요.');
    return false;
  }
}

function normalize(s) {
  return String(s || '').normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '');
}

function meta(item) {
  return [item.status_code, item.scenario, item.required_text, item.conditional_text, item.note_text, item.application_text].join(' ');
}

var DOCUMENT_ALIASES = [
  {
    canonical: '재학증명서',
    terms: [
      '재학증명서', '재학증명', '재학', 'certificate of enrollment', 'enrollment certificate', 'proof of enrollment',
      'student certificate', 'certificate of student status', '在学证明', '在读证明', '在学证明书',
      'giấy xác nhận nhập học', 'giấy chứng nhận sinh viên', 'chứng nhận đang học',
      'surat keterangan mahasiswa', 'surat keterangan kuliah', 'bukti mahasiswa aktif',
      '在学証明書', 'شهادة القيد', 'شهادة التسجيل الجامعي', 'إثبات الدراسة'
    ]
  },
  {
    canonical: '근로계약서',
    terms: [
      '근로계약서', '표준근로계약서', '고용계약서', '근로계약', '고용계약', 'employment contract', 'labor contract', 'standard labor contract',
      'work contract', 'job contract', '劳动合同', '雇用合同', '标准劳动合同',
      'hợp đồng lao động', 'hợp đồng làm việc',
      'kontrak kerja', 'perjanjian kerja', 'kontrak ketenagakerjaan',
      '雇用契約書', '労働契約書', 'عقد العمل', 'عقد توظيف'
    ]
  },
  {
    canonical: '체류지 입증서류',
    terms: [
      '체류지 입증서류', '체류지입증서류', '체류지 증명', '체류지입증', '임대차계약서', '임대차 계약서', '숙소제공확인서', '거주 증명',
      'proof of residence', 'proof of address', 'proof of place of stay', 'lease agreement', 'rental contract', 'housing proof',
      '滞留地证明', '居住证明', '租房合同', '租赁合同', '住宿提供确认书',
      'chứng minh nơi cư trú', 'hợp đồng thuê nhà', 'giấy xác nhận chỗ ở',
      'bukti tempat tinggal', 'surat sewa rumah', 'bukti domisili', 'konfirmasi tempat tinggal',
      '滞在地立証書類', '賃貸借契約書', 'إثبات الإقامة', 'عقد الإيجار', 'إثبات السكن', 'تأكيد توفير السكن'
    ]
  },
  {
    canonical: '잔고증명서',
    terms: [
      '잔고증명서', '잔액증명서', '예금잔고증명서', '은행잔고', 'bank statement', 'bank balance certificate', 'certificate of balance',
      'financial proof', 'proof of funds', 'bank balance', '存款证明', '银行存款证明', '余额证明',
      'chứng minh tài chính', 'sổ tiết kiệm', 'sao kê ngân hàng', 'chứng nhận số dư',
      'bukti saldo', 'rekening koran', 'surat referensi bank',
      '残高証明書', 'كشف حساب بنكي', 'شهادة رصيد', 'إثبات مالي'
    ]
  },
  {
    canonical: '사업자등록증',
    terms: [
      '사업자등록증', '사업자등록증명', '사업자등록증 사본', 'business registration certificate', 'business license', 'certificate of business registration',
      '营业执照', '营业执照复印件', 'giấy phép kinh doanh', 'đăng ký kinh doanh',
      'surat izin usaha', 'nomor induk berusaha', 'nib', 'bukti registrasi bisnis',
      '事業者登録証', 'السجل التجاري', 'رخصة العمل'
    ]
  },
  {
    canonical: '납세증명서',
    terms: [
      '납세증명서', '소득금액증명원', '소득금액증명', '원천징수영수증', 'tax certificate', 'certificate of income', 'proof of income', 'withholding tax receipt',
      '纳税证明', '所得金额证明', '收入证明', 'giấy chứng nhận nộp thuế', 'chứng minh thu nhập',
      'bukti pembayaran pajak', 'surat keterangan penghasilan', 'spt',
      '納税証明書', '所得証明書', 'شهادة دفع الضرائب', 'إثبات الدخل'
    ]
  },
  {
    canonical: '결핵진단서',
    terms: [
      '결핵진단서', '결핵 검진', '결핵검진확인서', 'tuberculosis test', 'tb test', 'tb certificate', 'tuberculosis certificate',
      '结核诊断书', '结核检查', 'giấy khám bệnh lao', 'chứng nhận kiểm tra lao',
      'tes tbc', 'surat bebas tbc', 'hasil tes tuberkulosis',
      '結核診断書', 'شهادة فحص السل', 'تقرير فحص السل'
    ]
  },
  {
    canonical: '여권',
    terms: [
      '여권', '여권 사본', 'passport', 'passport copy', '护照', '护照复印件',
      'hộ chiếu', 'bản sao hộ chiếu', 'paspor', 'salinan paspor',
      '旅券', 'パスポート', 'جواز السفر', 'نسخة من جواز السفر'
    ]
  },
  {
    canonical: '외국인등록증',
    terms: [
      '외국인등록증', '외국인등록증 사본', '거소신고증', 'alien registration card', 'residence card', 'arc', 'arc copy',
      '外国人登录证', '居留证', '居留卡', 'thẻ cư trú', 'thẻ arc', 'thẻ người nước ngoài',
      'kartu tinggal', 'kartu registrasi orang asing', 'kartu arc',
      '外国人登録証', 'بطاقة الإقامة', 'بطاقة تسجيل الأجانب'
    ]
  },
  {
    canonical: '통합신청서',
    terms: [
      '통합신청서', '신청서', '신청서(별지 제34호)', 'integrated application form', 'application form', 'form 34',
      '综合申请书', '申请书', 'đơn tổng hợp', 'đơn xin visa', 'formulir terpadu', 'formulir aplikasi',
      '統合申請書', 'استمارة طلب موحدة', 'نموذج طلب'
    ]
  },
  {
    canonical: '표준입학허가서',
    terms: [
      '표준입학허가서', '입학허가서', 'standard admission letter', 'certificate of admission', 'admission letter',
      '标准入学许可书', '录取通知书', 'giấy báo nhập học', 'thư mời nhập học',
      'surat penerimaan universitas', 'loa', 'surat izin masuk kuliah',
      '標準入学許可書', 'خطاب القبول الجامعي القياسي', 'إشعار القبول'
    ]
  }
];

function findDocumentAliases(query) {
  var q = normalize(query);
  if (!q) return [];
  var matchedCanonicals = [];
  DOCUMENT_ALIASES.forEach(function (doc) {
    var match = doc.terms.some(function (term) {
      var nTerm = normalize(term);
      return nTerm === q || nTerm.includes(q) || (q.length >= 4 && q.includes(nTerm));
    });
    if (match && !matchedCanonicals.includes(doc.canonical)) {
      matchedCanonicals.push(doc.canonical);
    }
  });
  return matchedCanonicals;
}

// Only a *whole* code is an identifier. Search every named member of a
// grouped row, but always present and select the original group as a unit.
function codeQuery(query) {
  if (!query || String(query).length > 48) return '';
  var value = String(query || '').normalize('NFKC').trim().toUpperCase()
    .replace(/[‐‑‒–—―−－]/g,'-').replace(/\s*-\s*/g,'-')
    .replace(/^([A-H])\s+(?=\d)/,'$1').replace(/(\d)\s+(?=\d)/g,'$1-');
  if (/^[A-H]\d{1,5}(?:[A-Z]\d{0,2})?$/.test(value)) return value;
  var match = /^([A-H])-?(\d{1,2})(-[A-Z0-9]{1,8})?$/.exec(value);
  return match ? match[1]+'-'+match[2]+(match[3] || '') : '';
}

function splitQuery(query) {
  var single = codeQuery(query);
  if (single) return {codes:[single], words:''};
  // Match a code and a document independently. A match for “passport”
  // elsewhere in the corpus must not override the requested status.
  var codes = [];
  var words = [];
  String(query || '').normalize('NFKC').split(/\s+/).forEach(function (term) {
    var code = codeQuery(term);
    if (code) codes.push(code);
    else if (term) words.push(term);
  });
  return {codes:codes, words:words.join(' ')};
}

function codeMembers(rawCode) {
  return String(rawCode || '').split('·').map(function (s) {
    var code = s.trim();
    return code === 'F-5 전체' ? 'F-5' : code;
  });
}

function codeMatch(rawCode, typed) {
  return codeMembers(rawCode).some(function (code) {
    if (!/^[A-H]-\d{1,2}(?:-[A-Z0-9]{1,8})?$/.test(code)) return false;
    var parent = code.split('-').slice(0,2).join('-');
    // Explicit dashes always constrain the boundaries (F-21 is not F-2-1).
    if (typed.includes('-')) return code === typed || parent === typed;
    return code.replace(/-/g,'') === typed || parent.replace('-','') === typed;
  });
}

// Expand a compact handoff only when one status in this procedure matches.
// Never turn a partial, unknown or grouped code into a specific scenario.
function procedureCode(value, rows) {
  var typed = codeQuery(value);
  if (!typed || typed.includes('-')) return typed;
  var matches = new Set();
  rows.forEach(function (item) {
    codeMembers(item.status_code).forEach(function (code) {
      if (!codeMatch(code, typed)) return;
      var parent = code.split('-').slice(0,2).join('-');
      matches.add(parent.replace('-','')===typed ? parent : code);
    });
  });
  return matches.size === 1 ? matches.values().next().value : typed;
}

// The secondary caption is independent of required_text and any saved draft.
// Resolve late text in place. Never redraw a checked item or an open disclosure.
var caseLabels = new WeakMap();
function captionText(item, lang) {
  return window.VisableChecklistCases?.label(item.scenario,lang || state.lang) || '';
}
function captionSlot(parent, item, skip, prefix) {
  if (state.lang==='ko') return;
  var slot = element('bdi');
  slot.className = 'ic-case-caption';
  parent.appendChild(slot);
  caseLabels.set(slot,{item:item,lang:state.lang,skip:skip,prefix:prefix});
  fillCaption(slot);
}
function fillCaption(slot) {
  var ref = caseLabels.get(slot);
  if (!ref || ref.lang!==state.lang) return;
  var label = captionText(ref.item,ref.lang);
  if (!label || label===ref.skip || label===ref.item.scenario) {
    slot.hidden=true;
    return;
  }
  // Trim only an exact, already visible status at the start of a longer
  // label. Leave every qualifier, exception and the complete source intact.
  var prefix = ref.prefix && ref.prefix+' · ';
  slot.textContent=prefix && label.startsWith(prefix) ? label.slice(prefix.length) : label;
  slot.lang=ref.lang;
  slot.dir=ref.lang==='ar'?'rtl':'ltr';
  slot.hidden=false;
}
function prepareCaseLabels(lang) {
  var request = window.VisableChecklistCases?.prepare(lang);
  if (!request) return;
  request.then(function (loaded) {
    if (!loaded || lang!==state.lang) return;
    document.querySelectorAll('.ic-case-caption').forEach(fillCaption);
    if (!getDataset()) return;
    var cards=$('cards');
    if (state.query && !cards.contains(document.activeElement) && !cards.querySelector('details[open]')) render();
    if (state.step===2 && $('status-picker-input').value &&
        !$('status-candidate-grid').contains(document.activeElement)) renderStatusCandidates();
  });
}

// Only the static status directory goes into this per-language cache.
// Neither the entered search text nor any edited documents belong here.
var wordLanguage;
var statusWordIndex = new Map();
function statusWords(code, lang, includeDescription) {
  var locale = lang || state.lang;
  if (wordLanguage!==locale) {
    statusWordIndex.clear();
    wordLanguage=locale;
  }
  var words = statusWordIndex.get(code);
  if (!words) {
    words = buildStatusWords(code,locale);
    statusWordIndex.set(code,words);
  }
  return includeDescription ? words.details : words.names;
}

function buildStatusWords(code, lang) {
  var record = Object.hasOwn(VISA_DESCRIPTIONS, code) ? VISA_DESCRIPTIONS[code] : {};
  var info = getVisaInfo(code, lang);
  if (info.review?.separate) return {names:searchTerm(code),details:searchTerm(code)};
  var names = window.VisableStatusDirectory?.names(info.code) || {};
  var index = [code,info.name_ko,info.localized_name,info.en,record.name,record.en,
    record['zh-CN'],record.vi,record.id,record.ja,record.ar,
    ...Object.values(names)].filter(Boolean).map(searchTerm).join('\n');
  return {names:index,details:index+'\n'+searchTerm(info.desc)};
}

function searchTerm(value) {
  return normalize(value).replace(/[’‘]/g,"'");
}

// A complete case title can cite another status (e.g. the sponsor's
// F-2-99). Only a verbatim title can override the usual code filter.
// A bare code, or a code plus a document, must stay within that code.
function caseMatch(row, lang, words, title) {
  if (!words && !title) return false;
  var source = searchTerm(row.scenario);
  var caption = searchTerm(captionText(row,lang));
  if (title && (source===title || caption===title)) return true;
  return !!words && (source.includes(words) || caption.includes(words));
}

function candidateFilter(query, lang) {
  var parts = splitQuery(query);
  var words = searchTerm(parts.words);
  var title = words && parts.codes.length ? searchTerm(query) : '';
  return function (code, rows) {
    var within = parts.codes.every(function (typed) { return codeMatch(code,typed); });
    if (within && (!words || statusWords(code,lang,true).includes(words))) return true;
    if (!rows || !words || (!within && !title)) return false;
    return rows.find(function (row) {
      return row.status_code===code && caseMatch(row,lang,within ? words : '',title);
    }) || false;
  };
}

function filterStatusCandidatesByQuery(candidateCodes, query, lang, groups, hits) {
  var match = candidateFilter(query,lang);
  return candidateCodes.filter(function (code) {
    var hit = match(code,groups?.get(code));
    if (hit && hit!==true && hits) hits.set(code,hit);
    return !!hit;
  });
}

// No queries leave this page. Warm one small title pack on locale change,
// independently from the source and the guided flow. Never replace an
// expanded reference or take focus from someone already reading a result.
var checkSearch = new Map();
function prepareDocumentSearch(lang) {
  var library = window.VisableDocuments;
  if (lang==='ko' || !library?.vocabulary || checkSearch.has(lang)) return;
  checkSearch.set(lang,null);
  library.labels(lang).then(function (names) {
    var lookup = library.vocabulary(names);
    checkSearch.set(lang,lookup);
    var cards = $('cards');
    if (lang===state.lang && state.query && getDataset() && !cards.contains(document.activeElement)
        && !cards.querySelector('details[open]')) render();
  }, function () { checkSearch.delete(lang); });
}

// A compiled row may say “신청서” without giving the full document title.
// Use the same guarded resolution as the checklist. Keep a draft separate
// from its original row and never turn translations into submission rules.
var lineRefs = new WeakMap();
function documentLinks(row) {
  var record = lineRefs.get(row);
  if (record && record.text===row.required_text && record.status===row.status_code) return record.lines;
  var lines = parseRequiredDocsStructured(row.required_text, row).items.map(function (entry) {
    var id = entry.type==='alternative' ? '' : entry.applicationRef || window.VisableDocuments.reference(entry.label,row.status_code);
    return {id:id || window.VisableDocuments.readingKey?.(entry.label), wording:entry.label, search:searchTerm(entry.label)};
  });
  lineRefs.set(row,{text:row.required_text,status:row.status_code,lines:lines});
  return lines;
}

function lookupWords(query, lang) {
  var parts = splitQuery(query);
  var q = searchTerm(parts.words);
  var localized = q && checkSearch.get(lang || state.lang)?.(parts.words);
  var original = q && window.VisableDocuments?.reference(parts.words);
  var aliases = localized ? Array.from(localized.words) : q && !original ? findDocumentAliases(parts.words).map(normalize) : [];
  return {
    codes: parts.codes,
    term: q,
    documents: localized ? localized.refs : original ? new Set([original]) : null,
    mentions: function (text) { return !!q && (text.includes(q) || aliases.some(function (word) { return text.includes(word); })); }
  };
}

function searchChecklistsByDocQuery(query, items, lang, readRow, lookup) {
  var pool = items || (getDataset() && getDataset().items) || [];
  var search = lookup || lookupWords(query, lang);
  var q = search.term;
  var title = q && search.codes.length ? searchTerm(query) : '';
  return pool.filter(function (original) {
    var code = original.status_code;
    var within = search.codes.every(function (typed) { return codeMatch(code, typed); });
    if (!q) return within;
    var row = readRow ? readRow(original) : original;
    if (!within) return caseMatch(row,lang,'',title);
    var content = searchTerm(meta(row));
    if (search.mentions(content) || caseMatch(row,lang,q,title)) return true;
    if (search.documents && documentLinks(row).some(function (line) { return search.documents.has(line.id); })) return true;
    return statusWords(code,lang,false).includes(q);
  });
}

function note(parent, title, value, cls) {
  if (!value || value === '별도 기재 없음') return;
  var block = element('section', 'doc-block ' + (cls || ''));
  var h = element('h4', '', title);
  block.appendChild(h);
  if (title === getNoteTitle('required') && String(value).includes('; ')) {
    var ul = element('ul', 'doc-list');
    String(value).split(/;\s*/).map(function (v) { return v.trim(); }).filter(Boolean).forEach(function (v) {
      ul.appendChild(element('li', '', v));
    });
    ul.lang='ko';
    ul.dir='ltr';
    block.appendChild(ul);
  } else {
    var original = element('p', '', value);
    original.lang='ko';
    original.dir='ltr';
    block.appendChild(original);
  }
  parent.appendChild(block);
}

function getDataset() {
  return state.datasets[state.procedure];
}

// Editions belong to the selected dataset. An older reference table is
// retained as a separately dated link, never evidence for the current date.
function sourceMonth(data) {
  var value = data?.source_document_date;
  if (typeof value==='string' && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(value)) return value.replace('-','.');
  return !value && state.releaseTag==='baseline-202609' ? '2026.09' : '';
}

function compilationDate(data) {
  var value = data?.compiled_date;
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  var date = new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value ? value.replace(/-/g,'.') : '';
}

var editionContext;
function renderEdition(data, lang) {
  if (editionContext?.data===data && editionContext.lang===lang) return;
  var c = window.VisableChecklistText(lang);
  var edition = sourceMonth(data);
  var compiled = compilationDate(data);
  var named = edition ? c.editionLabel+' '+edition : c.unconfirmedEdition;
  var reference = named+' · '+c.reference;
  var count = $('hero-meta-cases').textContent;
  document.querySelector('#search-section .scope-note').textContent=count;
  document.querySelector('#results .notice strong').textContent=reference;
  document.querySelector('.cautions-content .caution-item:nth-child(2) p').textContent=reference+'. '+c.latestGuide;
  document.querySelector('.footer-meta').textContent=[
    named,compiled ? c.compiledOn+' '+compiled : '',count
  ].filter(Boolean).join(' · ');
  editionContext={data:data,lang:lang};
}

function activeRow(original) {
  var patch = state.nationalDrafts[original.id] || null;
  if (!patch) return original;
  var copy = Object.assign({}, original);
  FIELDS.forEach(function (k) {
    if (typeof patch[k] === 'string') copy[k] = patch[k];
  });
  return copy;
}

// Office notices must come from a published immigration source, not a draft
// or a link that only contains an official hostname in its path or user info.
function officeNoticeUrl(value) {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value) || /[\\\s\u0000-\u001f\u007f]/.test(value)) return '';
  try {
    var url = new URL(value);
    return !url.port && !url.username && !url.password &&
      /^(?:www\.)?(?:hikorea|immigration|moj)\.go\.kr$/.test(url.hostname) ? url.href : '';
  } catch (_) { return ''; }
}

function isCorroborated(evidence) {
  var count = evidence?.count;
  return evidence?.type==='corroborated_reports' &&
    (typeof count==='number' || (typeof count==='string' && /^\d+$/.test(count))) &&
    Number.isSafeInteger(Number(count)) && Number(count)>=2;
}

function approvedOverride(entry) {
  if (!entry?.id || !entry.office_id || !entry.item_id || entry.procedure !== state.procedure) return false;
  if (!FIELDS.some(function (k) { return typeof entry.changes?.[k] === 'string' && entry.changes[k].trim(); })) return false;
  if (!Array.isArray(entry.evidence) || !entry.evidence.length) return false;
  if (entry.expires_on != null) {
    var date = entry.expires_on;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    var stamp = Date.parse(date+'T00:00:00Z');
    if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0,10) !== date) return false;
    // Publication validity is a Korean calendar date, not a user's deadline.
    if (date < new Date(Date.now() + 9*3600000).toISOString().slice(0,10)) return false;
  }
  if (entry.review_state === 'OFFICIAL_LOCAL_GUIDANCE') {
    return entry.evidence.some(function (e) { return e?.type === 'office_notice' && officeNoticeUrl(e.url); });
  }
  if (entry.review_state === 'VERIFIED_LOCAL_PRACTICE') {
    return entry.evidence.some(isCorroborated);
  }
  return false;
}

// Romanised place names come from the existing office directory. Put the
// branch before the parent so a narrow select cannot conflate two offices.
function officePlace(record, lang) {
  if (!record) return '';
  var en = record.name_en || '';
  var branch = record.kind==='branch' && /^(.+) Immigration Office — (.+) Branch$/.exec(en);
  if (lang==='ko' || !en) {
    var name = record.name_ko;
    var suffix = branch && name.split(' ').pop();
    return suffix && suffix.endsWith('출장소') ? suffix+' · '+name.slice(0,-suffix.length).trim() : name;
  }
  if (branch) return branch[2]+' · '+window.VisableChecklistText(lang).officeBranch+' ('+branch[1]+')';
  return en.replace(/ Immigration Office$/, '');
}

function translateOfficeOptions(lang) {
  [$('office'),$('checklist-office-select')].forEach(function (select) {
    if (!select) return;
    state.offices.forEach(function (record, index) {
      var option = select.options[index+1];
      if (!option || option.value!==record.id) return;
      var place = officePlace(record,lang);
      option.textContent = place;
      option.title = record.name_ko + (lang!=='ko' && record.name_en ? ' · '+record.name_en : '');
      option.dir='ltr';
    });
  });
}

function officeName(id) {
  var p = state.offices.find(function (x) { return x.id === id; });
  return p ? p.name_ko : id;
}

function localNotes(item, includeDraft) {
  var found = state.overrides.filter(function (o) {
    return o?.item_id === item.id && o.office_id === state.office && approvedOverride(o);
  });
  var draft = state.officeDrafts[item.id + '@' + state.office];
  if (draft && includeDraft) {
    found.push(Object.assign({}, draft, { review_state: 'DRAFT', office_id: state.office, evidence: [] }));
  }
  return found;
}

function officeCallout(entry) {
  var card = element('div', 'office-specific');
  card.lang = 'ko';
  card.dir = 'ltr';
  var head = element('h4', '', entry.review_state === 'DRAFT' ? '관서별 편집 초안 · 공개되지 않음' : entry.review_state === 'OFFICIAL_LOCAL_GUIDANCE' ? '관서 공식 안내 · 전국 기준과 별도' : '검증된 관서 실무 · 전국 기준과 별도');
  append(card, [head, element('p', '', officeName(entry.office_id))]);
  FIELDS.forEach(function (k) {
    if (entry.changes && typeof entry.changes[k] === 'string' && entry.changes[k].trim()) {
      note(card, ({ 'required_text': '관서별 요청 서류', 'conditional_text': '관서별 조건·생략', 'application_text': '관서별 본인·대리 안내', 'note_text': '관서별 추가 정보' })[k], entry.changes[k]);
    }
  });
  if (entry.evidence && entry.evidence.length) {
    entry.evidence.forEach(function (evidence) {
      var url = evidence?.type === 'office_notice' && officeNoticeUrl(evidence.url);
      if (url) {
        var link = element('a', 'evidence', window.VisableJourneyText(state.lang).source + ' ↗');
        link.lang = state.lang;
        link.dir = 'auto';
        link.href = url;
        link.rel = 'noopener noreferrer';
        link.target = '_blank';
        card.appendChild(link);
      } else if (isCorroborated(evidence)) {
        card.appendChild(element('p', 'evidence', '근거: 일치하는 제보 ' + Number(evidence.count) + '건'));
      }
    });
  }
  if (entry.review_state==='DRAFT' && entry.editor_note) {
    append(card, [element('p', 'evidence', '검토 메모: ' + entry.editor_note)]);
  }
  return card;
}

function getProcedureTitle(proc, optLang) {
  var lang = optLang || state.lang || (window.VisableI18n ? window.VisableI18n.getLocale() : 'ko');
  var c=window.VisableChecklistText?.(lang);
  // Keep everyday choices in the picker and formal procedure names in the full index.
  if (lang==='en' && proc==='extension') return 'Extension of Stay';
  if (lang==='en' && proc==='change') return 'Change of Status';
  if (c) return proc==='registration'?c.registration+' / '+c.f4:c[proc];
  if (window.VisableI18n && window.VisableI18n.getProcedureName) {
    return window.VisableI18n.getProcedureName(proc, lang);
  }
  if (proc === 'extension') return '체류기간 연장';
  if (proc === 'change') return '체류자격 변경';
  if (proc === 'registration') return '외국인등록·국내거소신고';
  return proc;
}

function getVisaInfo(rawCode, optLang) {
  var lang = optLang || state.lang || (window.VisableI18n ? window.VisableI18n.getLocale() : 'ko');
  if (!rawCode) {
    return { name: '알 수 없음', en: 'Unknown', desc: '체류자격 정보', name_ko: '알 수 없음', localized_name: 'Unknown' };
  }
  // Some rows describe several codes or an administrative notation. Never
  // substitute the first part before "·", or invent a subtype from a parent.
  var clean = String(rawCode).trim();
  var code = clean==='F-5 전체' ? 'F-5' : clean;
  var local = Object.hasOwn(VISA_DESCRIPTIONS, code) ? VISA_DESCRIPTIONS[code] : {};
  var directory = window.VisableStatusDirectory;
  var names = directory?.names(code) || {};
  var korean = directory?.name(code, 'ko') || local.name || code;
  var english = names.en || local.en;
  var translated = names[lang] || window.VisableStatusLabels?.get(code,lang) || local[lang];
  if (lang==='ko') translated = korean;
  if (!translated && lang==='zh-TW' && local['zh-CN']) {
    translated = window.ParadisoZhT?.convert(local['zh-CN']) || local['zh-CN'];
  }
  var label = translated || english || korean;
  var labelLang = translated ? lang : english ? 'en' : 'ko';
  var desc = local['desc_'+lang] || local.desc_en || local.desc;
  if (lang==='zh-CN' || lang==='zh-TW') {
    desc = local.desc_zh || desc;
    if (desc && lang==='zh-TW') desc = window.ParadisoZhT?.convert(desc) || desc;
  }
  return {
    code: code,
    name: label===korean ? korean : korean+' ('+label+')',
    name_ko: korean,
    en: english || korean,
    localized_name: label,
    labelLang: labelLang,
    zh: names['zh-CN'] || local['zh-CN'] || english,
    vi: names.vi || local.vi || english,
    id: names.id || local.id || english,
    ja: names.ja || local.ja || english,
    ar: names.ar || local.ar || english,
    desc: desc || '',
    review: window.VisableStatusLabels?.review?.(code,lang,korean),
    caution: directory?.caution(code,lang) || ''
  };
}

// Only a standalone application in a domestic checklist inherits the
// procedure's form. A different numbered attachment or an alternative group
// must remain verbatim. Never offer the generic Form 34 in an F-4 workflow.
function checklistApplication(text, statusCode) {
  var match = /^(재외동포(?:\(F-4\))?)?(?:통합)?신청서(?:\(신고서\))?(?:\((?:별지제?)?(34|1)호(?:서식)?\))?$/.exec(
    String(text || '').replace(/\s+/g, '')
  );
  if (!match) return '';
  if (/^F-4(?:-|$)/i.test(String(statusCode || ''))) {
    return match[2] === '34' ? '' : 'doc_form_f04';
  }
  return match[1] || match[2] === '1' ? '' : 'doc_app_form';
}

// Normalize display labels only; the compiled 647-row dataset, editor text,
// provenance and persisted checkbox keys stay untouched.
function canonicalChecklistApplicationFormText(text, statusCode) {
  return String(text || '').replace(/[^,;、]+/g, function (part) {
    var ref = checklistApplication(part, statusCode);
    if (!ref) return part;
    return part.replace(part.trim(), ref === 'doc_form_f04' ? '재외동포 통합신청서' : '통합신청서');
  });
}

function splitParenSafe(text) {
  if (!text) return [];
  var chunks = [];
  var current = '';
  var parenDepth = 0;
  var bracketDepth = 0;

  for (var i = 0; i < text.length; i++) {
    var ch = text[i];
    if (ch === '(') parenDepth++;
    else if (ch === ')') { if (parenDepth > 0) parenDepth--; }
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') { if (bracketDepth > 0) bracketDepth--; }

    var isDelimiter = (ch === ';' || ch === '\n' || ch === '、' ||
      (ch === ',' && parenDepth === 0 && bracketDepth === 0 &&
       /,\s*(?=(?:(?:여권(?: 원본| 사본| 및 사본 1부)?|외국인등록증|수수료|사진(?: 1매)?|신분증 사본|통합신청서|표준규격사진 1매|체류지 입증(?:서류)?)(?=\s*[,;、(\n]|$)|(?:단기취업 관련 )?연장 필요성 소명서류|[가-힣A-Za-z0-9]+[의·\s]*(?:서류|증명|신청서|사본|계약서|여권|사진|확인서|동의서|등록증|진술서|표|공문|영수증|소견서|통장|납세)))/
       .test(text.slice(i, i + 35))));

    if (isDelimiter && parenDepth === 0 && bracketDepth === 0) {
      if (current.trim()) chunks.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function parseRequiredDocsStructured(text, item) {
  if (!text || text === '별도 기재 없음') {
    return {
      restrictions: [],
      unlisted: true,
      unlistedText: '원문에 명시된 기본 제출 서류가 기재되지 않았습니다. 관할 출입국·외국인관서 또는 1345에 확인하세요.',
      items: []
    };
  }

  var chunks = splitParenSafe(String(text));
  var restrictions = [];
  var docs = [];
  var unlistedText = null;

  chunks.forEach(function (c, idx) {
    var trimmed = c.trim();
    if (!trimmed) return;

    // Check for ineligibility or domestic change prohibition
    if (/(?:대상|목적\s*자격)이?\s*아님|해당(?:사항)?\s*없음|(?:변경|신청)\s*불가(?!피)/i.test(trimmed)) {
      restrictions.push(trimmed);
      return;
    }

    // Check for unlisted standalone manual requirements
    if (/확인\s*불가|원문\s*미기재|별도\s*기재\s*없음|목록\s*미기재|(?:목록|제출서류표).{0,24}(?:없음|하지\s*않음)|해당\s*행\s*참조|^일반 D-2 해당 세부코드의 연장서류$|^각 원자격의 연장서류/i.test(trimmed)) {
      unlistedText = trimmed;
      return;
    }

    var reqType = 'mandatory';
    // These are prompts to read the source, never approval of an exception.
    // An option can itself be conditional. Preserve a single checkbox even
    // when only part of the line is an alternative, such as utilities.
    var isAlternative = /또는|혹은|갈음(?!\s*불가)|대체\s*가능|선택\s*경로|(?:택\s*(?:1|일)|중\s*(?:1|하나|한\s*가지))(?=\s|[),.·]|$)/.test(trimmed);
    var isConditional = /해당자|소지자에\s*한함|경우(?:에만)?(?:[),.·]|\s|$)|(?:면제자?|기제출)\s*제외|^(?:임신|변경)\s+시\s+|(?:^|[,(\s])다만\s/.test(trimmed);

    if (isAlternative) reqType = 'alternative';
    else if (isConditional) reqType = 'conditional';

    var applicationRef = checklistApplication(trimmed, item && item.status_code);
    docs.push({
      id: (item ? item.id : 'doc') + '-' + idx,
      label: trimmed,
      displayLabel: canonicalChecklistApplicationFormText(trimmed, item && item.status_code),
      type: reqType,
      conditional: isConditional,
      applicationRef: applicationRef,
      isFormHelper: applicationRef === 'doc_app_form'
    });
  });

  return {
    restrictions: restrictions,
    unlisted: Boolean(unlistedText),
    unlistedText: unlistedText,
    // Some compiled rows prefix an unavailable or restricted procedure with
    // boilerplate forms. The original remains visible, never as actionable items.
    items: restrictions.length || unlistedText ? [] : docs
  };
}

function parseRequiredDocs(text) {
  var structured = parseRequiredDocsStructured(text);
  if (structured.items.length) {
    return structured.items.map(function (d) { return d.label; });
  }
  if (structured.restrictions.length || structured.unlisted) {
    return [];
  }
  return text ? [text.trim()] : [];
}

function getNoteTitle(key) {
  var lang = state.lang || 'ko';
  var c=window.VisableChecklistText(lang);
  return {required:c.asListed,conditional:c.condition,application:c.byProxy,notes:c.notes}[key];
}

/* ------------------------------------------------------------------------- */
/* CARD RENDERING (Results Section in Direct Search)                         */
/* ------------------------------------------------------------------------- */
function listCaution(row, labels) {
  var parsed = parseRequiredDocsStructured(row.required_text,row);
  if (parsed.restrictions.length) return labels.restriction;
  if (parsed.unlisted) return labels.gap;
  return '';
}

function card(original, search) {
  var item = activeRow(original);
  var cardEl = element('article', 'doc-card');
  cardEl.dataset.scenario = original.id;
  var lang = state.lang || 'ko';

  var head = element('div', 'card-head');
  var left = element('div', 'card-key');
  var code = element('span', 'code-pill', item.status_code);
  var title=element('h3', '', item.scenario);
  title.lang='ko';
  title.dir='ltr';
  code.dir='ltr';
  var labels=window.VisableChecklistText(lang);
  var info=getVisaInfo(item.status_code,lang);
  left.appendChild(code);
  if (!info.review && info.localized_name !== info.name_ko) {
    var name = element('bdi','',info.localized_name);
    name.lang=info.labelLang;
    left.appendChild(name);
  }
  if (state.nationalDrafts[item.id]) left.appendChild(element('span', 'chip', labels.local));
  head.appendChild(left);
  captionSlot(head,item,info.review ? '' : info.localized_name);
  head.appendChild(title);
  var warning=info.review?.message || info.caution;
  if (warning) head.appendChild(element('p','ic-result-alert',warning));
  var limit = listCaution(original,labels);
  if (limit) head.appendChild(element('p','ic-result-alert',limit));
  if (mentionsExemption(item)) head.appendChild(element('p','ic-result-alert',labels.exemption));
  cardEl.appendChild(head);

  // Quote complete matching lines together or leave the text in Details.
  // The same case can mention both the applicant and the principal holder.
  if (search?.term && window.VisableDocuments) {
    var hits = documentLinks(item).filter(function (line) {
      return search.mentions(line.search) || search.documents?.has(line.id);
    });
    if (hits.length && hits.reduce(function (n,line) { return n+line.wording.length; },0)<=80) {
      var excerpt = element('p','ic-excerpt');
      excerpt.append((window.VisableSourceText?.(lang).sourceText || labels.asListed)+' · ');
      hits.forEach(function (line, index) {
        var phrase = element('q','',line.wording);
        phrase.lang = 'ko';
        phrase.dir = 'ltr';
        if (index) excerpt.append(' · ');
        excerpt.appendChild(phrase);
      });
      cardEl.appendChild(excerpt);
    }
  }

  var body = element('div', 'card-body');
  note(body, getNoteTitle('required'), canonicalChecklistApplicationFormText(item.required_text, item.status_code));
  note(body, getNoteTitle('conditional'), item.conditional_text, 'conditional');
  note(body, getNoteTitle('application'), item.application_text);
  if (state.procedure==='registration') {
    var rules = element('section','doc-block ic-application');
    rules.lang=lang;
    rules.appendChild(element('h4','',labels.byProxy));
    appendRegistrationRule(rules,item,labels);
    body.appendChild(rules);
  }
  note(body, getNoteTitle('notes'), item.note_text);
  var details = element('details', 'ic-reference');
  var label = window.VisableJourneyText?.(lang).detail || 'Details';
  var summary = element('summary', '', label);
  summary.setAttribute('aria-label', label+' · '+item.status_code+' '+item.scenario);
  details.append(summary,body);
  cardEl.appendChild(details);

  if (state.office) {
    localNotes(item, true).forEach(function (o) { cardEl.appendChild(officeCallout(o)); });
  }

  var tail = element('div', 'card-tail');
  var prov = element('div', 'card-provenance');
  var provLine = labels.sourceLocation+' '+item.source_line;
  var provReview = labels.reference;
  var sourceSection = element('bdi', '', item.source_section || '');
  sourceSection.lang='ko';
  sourceSection.dir='ltr';
  append(prov, [
    element('span', '', provLine),
    element('span', '', '·'),
    sourceSection,
    element('span', '', '·'),
    element('span', '', provReview)
  ]);

  var quickBtnText = (window.VisableI18n && window.VisableI18n.t)
    ? window.VisableI18n.t('stepperStep4', null, '맞춤 체크리스트로 열기 →')
    : '맞춤 체크리스트로 열기 →';
  var quickBtn = element('button', 'card-quick-cta', quickBtnText);
  quickBtn.type = 'button';
  quickBtn.setAttribute('aria-label', quickBtnText + ' · ' + item.status_code + ' ' + item.scenario);
  quickBtn.addEventListener('click', function () {
    openListItem(original, quickBtn);
  });

  details.appendChild(prov);
  tail.appendChild(quickBtn);
  // An edit is a local copy, never a revision of a published source.
  var edit = element('button','ic-edit',labels.edit);
  edit.type='button';
  edit.setAttribute('aria-label', labels.edit+' · '+item.status_code+' '+item.scenario);
  edit.addEventListener('click',function () { openEditor(original); });
  tail.appendChild(edit);
  cardEl.appendChild(tail);
  return cardEl;
}

function filtered(search) {
  var data = getDataset();
  if (!data || !Array.isArray(data.items)) return [];
  if (!state.query) return data.items;
  return searchChecklistsByDocQuery(state.query, data.items, state.lang, activeRow, search);
}

function render(appendFrom) {
  var search = lookupWords(state.query,state.lang);
  var results = filtered(search);
  var target = $('cards');
  var dataset = getDataset();
  if (!dataset) return;
  var lang = state.lang || 'ko';
  renderEdition(dataset,lang);

  // Append a page only while the prefix is still current. Keep open
  // disclosures and the DOM the reader is using intact.
  var start = appendFrom && target.childElementCount === appendFrom &&
    Array.from(target.children).every(function (el, i) {
      return el.dataset.scenario === results[i]?.id;
    }) ? appendFrom : 0;
  target.setAttribute('aria-busy', 'true');
  target.dataset.procedure = state.procedure;
  var frag = document.createDocumentFragment();

  if (!results.length) {
    var empty = element('div', 'empty');
    var emptyTitle = window.VisableChecklistText(lang).empty;
    var emptyDesc = window.VisableChecklistText(lang).byCode + ' · D-2, E-7-1';
    append(empty, [
      element('strong', '', emptyTitle),
      element('p', '', emptyDesc)
    ]);
    frag.appendChild(empty);
  } else {
    results.slice(start, state.limit).forEach(function (i) {
      frag.appendChild(card(i,search));
    });
  }

  if (start) target.appendChild(frag);
  else target.replaceChildren(frag);
  target.setAttribute('aria-busy', 'false');

  var labels=window.VisableChecklistText(lang);
  var count=lang==='ko'?results.length+'건의 상황별 항목':labels.lists+' · '+results.length;
  $('count').textContent=count+(state.office?' · '+officeName(state.office):'');
  var more = $('show-more');
  more.hidden = results.length <= state.limit;
  if (!more.hidden) more.textContent = PrepScope.copy(lang).more+' ('+(results.length-state.limit)+') ↓';

  $('export-drafts').hidden = !Object.keys(state.nationalDrafts).some(function (id) {
    return dataset.items.some(function (i) { return i.id === id; });
  });
  $('export-office-drafts').hidden = !Object.keys(state.officeDrafts).length;

  // Sync Guided Step 2 candidates if in guided mode
  if (state.step === 2) {
    renderStatusCandidates();
  }
}

function renderNotes() {
  var parent = $('common-notes');
  if (!parent) return;
  parent.replaceChildren();
  (state.notes && state.notes.proxy_principles || []).slice(0, 12).forEach(function (n) {
    append(parent, [element('dl', '', undefined)]);
    var dl = parent.lastElementChild;
    append(dl, [element('dt', '', n.topic), element('dd', '', n.guidance)]);
  });
}

/* ------------------------------------------------------------------------- */
/* GUIDED STEPPER & PROGRESSIVE DISCLOSURE                                   */
/* ------------------------------------------------------------------------- */
// The URL stays bookmarkable for published inbound links. Guided navigation
// restores only a validated public code/scenario in this tab. User searches,
// selected offices, draft text and document marks are never history entries.
var walkKey = 'visable.checklists.navigation.v1';
var routeReady = false;
var restoring = false;
var memoryWalk = [];
var listOrigins = [];
var directReturn = null;
function readWalk() {
  try {
    if (memoryWalk.length) return memoryWalk;
    var data = JSON.parse(sessionStorage.getItem(walkKey) || '[]');
    return Array.isArray(data) ? data.filter(function(x) {
      return x && /^[a-f0-9]{24}$/.test(x.key) && [1,2,3,4].includes(x.step) &&
        ['change','registration','extension'].includes(x.procedure) &&
        typeof x.code==='string' && x.code.length<=40 &&
        typeof x.id==='string' && (!x.id || /^[erc]-[0-9]{4}$/.test(x.id));
    }) : memoryWalk;
  } catch {return memoryWalk;}
}
function rememberStep(replace) {
  if (!routeReady || restoring || state.preview || state.operator_mode) return;
  try {
    var key=Array.from(crypto.getRandomValues(new Uint8Array(12)),function(n){return n.toString(16).padStart(2,'0');}).join('');
    var rows=readWalk().slice(-39);
    rows.push({key:key,procedure:state.procedure,step:state.step,code:state.step>=3 ? state.status_code : '',id:state.scenario_id});
    memoryWalk = rows;
    try { sessionStorage.setItem(walkKey,JSON.stringify(rows)); } catch { /* This document only. */ }
    var next = Object.assign({},history.state,{checklistWalk:key});
    if (replace) history.replaceState(next,'');
    else history.pushState(next,'',location.pathname+'?lang='+encodeURIComponent(state.lang));
    return key;
  } catch { /* The stepper and direct links still work without history. */ }
}

// A direct list and a guided route occupy different parts of this same
// page. Keep return positions for this document only. No free text, office
// or progress goes in a URL, sessionStorage or history.state.
function openListItem(item, trigger) {
  var origin = {
    key: rememberStep(true),
    top: trigger.getBoundingClientRect().top,
    id: item.id,
    query: state.query,
    limit: state.limit,
    open: Array.from($('cards').querySelectorAll('details[open]'), function (detail) {
      return detail.closest('.doc-card').dataset.scenario;
    })
  };
  var alreadyOpen = state.step === 4;
  state.status_code = item.status_code;
  state.selected_item = item;
  state.scenario_id = item.id;
  setStep(4);
  if (alreadyOpen) rememberStep(false);
  origin.next = history.state?.checklistWalk;
  if (origin.key && origin.next && origin.next !== origin.key) {
    listOrigins = listOrigins.slice(-9);
    listOrigins.push(origin);
  }
  showListReturn(origin);
}

function showListReturn(origin) {
  directReturn = origin || null;
  $('ic-list-back').hidden = !directReturn;
  var t = window.VisableI18n?.t;
  $('step-4-back').textContent = directReturn
    ? (t?.('stepperStep3') || '세부 상황')
    : (t?.('step4BackBtn') || '← 이전: 세부 상황 변경');
}

function returnToList(origin) {
  var currentKey = history.state?.checklistWalk;
  var changed = $('cards').dataset.procedure !== state.procedure ||
    state.limit !== origin.limit || state.query !== origin.query;
  state.query = $('query').value = origin.query;
  state.limit = origin.limit;
  if (changed) render();
  var trigger;
  Array.from($('cards').children).forEach(function (row) {
    var id = row.dataset.scenario;
    if (id) row.querySelector('details').open = origin.open.includes(id);
    if (id === origin.id) trigger = row.querySelector('.card-quick-cta');
  });
  // popstate runs before the browser restores scroll and form controls.
  // Do not steal focus if a newer navigation has already replaced the list.
  requestAnimationFrame(function () {
    if ((trigger && !trigger.isConnected) || history.state?.checklistWalk !== currentKey) return;
    if (!trigger) {
      $('query').focus();
      return;
    }
    trigger.focus({preventScroll:true});
    alignListButton(trigger, origin);
  });
}

function alignListButton(trigger, origin) {
  var rect = trigger.getBoundingClientRect();
  var top = Math.max(0, Math.min(origin.top, innerHeight - rect.height));
  if (Math.abs(rect.top - top) >= 1) window.scrollBy({top:rect.top - top,behavior:'instant'});
}

// WebKit can jump to #search-section *after* restoring the previous scroll
// position. Correct just that traversal, and only if focus hasn't moved.
window.addEventListener('hashchange', function () {
  var trigger = document.activeElement;
  if (!location.hash || !trigger?.matches?.('.card-quick-cta')) return;
  var list = listOrigins.find(function (origin) { return origin.key === history.state?.checklistWalk; });
  if (list && trigger.closest('.doc-card')?.dataset.scenario === list.id) alignListButton(trigger, list);
});

function restoreStep() {
  if (!history.state?.checklistWalk || state.preview || state.operator_mode) return false;
  var point=readWalk().find(function(x){return x.key===history.state.checklistWalk;});
  if (!point) return false;
  var rows=state.datasets[point.procedure]?.items;
  if (!rows) return false;
  var item=rows.find(function(row){return row.id===point.id;});
  if ((point.step===4 && (!item || !matchesStatus(item.status_code,point.code))) ||
      (point.step===3 && !rows.some(function(row){return matchesStatus(row.status_code,point.code);}))) return false;
  restoring = true;
  try {
    state.procedure=point.procedure;
    state.status_code=point.code;
    state.selected_item=point.step===4?item:null;
    state.scenario_id=point.step===4?point.id:'';
    state.unsure_code='';
    document.querySelector('[name="procedure"][value="'+state.procedure+'"]').checked=true;
    var list = listOrigins.find(function (origin) { return origin.key === point.key; });
    setStep(point.step, !!list);
    if (list) returnToList(list);
    else if ($('cards').dataset.procedure !== state.procedure) render();
    if (point.step === 4) {
      showListReturn(listOrigins.find(function (origin) { return origin.next === point.key; }));
    }
  } finally {restoring=false;}
  return true;
}
window.addEventListener('popstate',function(){
  if (!routeReady || state.preview || state.operator_mode) return;
  rememberLocale(state.lang, true);
  if (location.hash && !history.state?.checklistWalk) return;
  if (!restoreStep()) {
    restoring=true;
    try {setStep(1);} finally {restoring=false;}
  }
});
window.addEventListener('pageshow',function(e){
  if (e.persisted && state.step===4 && state.selected_item) renderBaselineChecklist(state.selected_item);
});

function setStep(stepNumber, keepPosition) {
  var from=state.step;
  showListReturn(null);
  state.step = stepNumber;
  $('guided-discovery').dataset.step = String(stepNumber);
  if (stepNumber === 1) {
    state.unsure_code = '';
    $('status-picker-input').value = '';
    $('subtab-know').click();
  }
  if (stepNumber < 4) {
    state.selected_item = null;
    state.scenario_id = '';
    $('baseline-docs-list').replaceChildren();
    if (stepNumber < 3) state.status_code = '';
  }
  if (stepNumber >= 3) updateScenarioStatus();
  var items = document.querySelectorAll('.stepper-item');
  items.forEach(function (el) {
    var s = Number(el.getAttribute('data-step'));
    el.classList.toggle('active', s === stepNumber);
    el.classList.toggle('completed', s < stepNumber);
    var btn = el.querySelector('.stepper-btn');
    if (btn) {
      btn.disabled = (s > stepNumber);
      if (s === stepNumber) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
    }
  });

  [1, 2, 3, 4].forEach(function (n) {
    var panel = $('guided-step-' + n);
    if (panel) {
      panel.hidden = (n !== stepNumber);
      panel.classList.toggle('active', n === stepNumber);
    }
  });

  if (stepNumber === 2) {
    renderGuidedStep2();
  } else if (stepNumber === 3) {
    renderGuidedStep3();
  } else if (stepNumber === 4) {
    renderGuidedStep4();
  }

  if (keepPosition) return;
  if (from !== stepNumber) rememberStep(stepNumber < from);
  var container = $('guided-discovery');
  if (container) {
    var title = $('step-' + stepNumber + '-title');
    if (title) { title.tabIndex = -1; title.focus({preventScroll:true}); }
    var align=function() {
      if (state.step===stepNumber) container.scrollIntoView({block:'start',behavior:!routeReady||restoring||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    };
    if (!routeReady) requestAnimationFrame(function(){if(state.step===stepNumber)container.scrollIntoView({block:'start',behavior:'instant'});});
    else align();
  }
}

function renderGuidedStep2() {
  $('step-2-proc-badge').textContent = getProcedureTitle(state.procedure, state.lang);
  var changeNotice = $('change-target-notice');
  if (changeNotice) {
    changeNotice.hidden = (state.procedure !== 'change');
    var strong = changeNotice.querySelector('strong');
    if (strong) strong.textContent = window.VisableChecklistText(state.lang).change;
    changeNotice.querySelector('p').textContent=PrepScope.copy(state.lang).target;
  }

  var t = function (k, vars, fallback) {
    return (window.VisableI18n && window.VisableI18n.t) ? window.VisableI18n.t(k, vars, fallback) : (fallback || k);
  };

  if (state.procedure === 'change') {
    $('step-2-title').textContent = t('step2TitleTarget', null, '어떤 체류자격으로 변경하고자 하나요?');
  } else if (state.procedure === 'registration') {
    $('step-2-title').textContent = t('step2TitleRegister', null, '등록 또는 거소신고할 체류자격을 선택하세요');
  } else {
    $('step-2-title').textContent = t('step2TitleCurrent', null, '현재 어떤 체류자격으로 머무르고 있나요?');
  }

  const copy = PrepScope.copy(state.lang);
  $('step-2-desc').textContent = copy.hint;
  $('subtab-dont-know').textContent = state.unsure_code ? copy.unsure : copy.unknown;
  $('checklist-scope').textContent = (state.unsure_code ? state.unsure_code + ' · ' : '') + copy.scope;
  $('checklist-ask').textContent = copy.ask;
  var next = $('checklist-continue');
  next.hidden = state.procedure === 'change';
  next.textContent = copy.next;
  if (!next.hidden) {
    var status = state.unsure_code ? {current:state.unsure_code} : {status:'unknown'};
    next.href = 'prepare.html?' + new URLSearchParams({procedure:state.procedure, ...status, lang:state.lang});
  } else next.removeAttribute('href');

  renderStatusCandidates();
}

function renderStatusCandidates() {
  var dataset = getDataset();
  if (!dataset || !dataset.items) return;

  var grid = $('status-candidate-grid');
  grid.replaceChildren();

  var codesMap = new Map();
  dataset.items.forEach(function (item) {
    var code = item.status_code;
    if (!codesMap.has(code)) codesMap.set(code, []);
    codesMap.get(code).push(item);
    var sub = /^([A-H]-\d{1,2})-[A-Z0-9]+$/.exec(code);
    if (sub) {
      if (!codesMap.has(sub[1])) codesMap.set(sub[1], []);
      codesMap.get(sub[1]).push(item);
    }
  });

  var query = $('status-picker-input').value;
  var matchingCodes = Array.from(codesMap.keys()).sort();
  document.querySelector('.popular-chips-wrap').hidden = !!query.trim();

  var matches = new Map();
  if (query) {
    matchingCodes = filterStatusCandidatesByQuery(matchingCodes, query, state.lang, codesMap, matches);
    // Keep the full source order for exports and references. In the chooser,
    // a direct family match comes before a joint programme such as D-2·E-7.
    var exact = procedureCode(query,dataset.items);
    var index = matchingCodes.indexOf(exact);
    if (index>0) matchingCodes.unshift(matchingCodes.splice(index,1)[0]);
  }

  var t = function (k, vars, fallback) {
    return (window.VisableI18n && window.VisableI18n.t) ? window.VisableI18n.t(k, vars, fallback) : (fallback || k);
  };

  grid.setAttribute('aria-labelledby','candidate-count');
  $('candidate-count').textContent = t('candidateCountLabel', { count: matchingCodes.length }, matchingCodes.length + '개 체류자격 선택 가능');

  if (!matchingCodes.length) {
    var empty = element('div', 'empty');
    append(empty, [
      element('strong', '', t('candidateEmptyTitle', null, '일치하는 체류자격을 찾지 못했어요.')),
      element('p', '', t('candidateEmptyDesc', null, '코드(예: D-2, E-7-1) 또는 명칭(예: 유학, 특정활동)으로 검색하거나 인기 체류자격을 눌러보세요.'))
    ]);
    grid.appendChild(empty);
    return;
  }

  var countTemplate = window.VisableChecklistText(state.lang).caseCount;

  // Render a short page first. A new filter always starts with its first match.
  var offset = 0;
  function showBatch() {
    var count = 12;
    matchingCodes.slice(offset, offset + count).forEach(appendCandidate);
    offset += count;
    if (offset < matchingCodes.length) {
      var more = element('button', 'back-link-btn', PrepScope.copy(state.lang).more + ' (' + (matchingCodes.length - offset) + ')');
      more.type = 'button';
      more.addEventListener('click', function () {
        more.remove();
        var start = grid.children.length;
        showBatch();
        grid.children[start].focus();
      });
      grid.appendChild(more);
    }
  }
  showBatch();
  function appendCandidate(code) {
    var info = getVisaInfo(code, state.lang);
    var count = codesMap.get(code).length;

    var btn = element('button', 'candidate-item-btn');
    btn.type = 'button';

    var codeCol = element('div', 'candidate-code-col');
    var pill = element('bdi','code-pill',code);
    pill.dir='ltr';
    codeCol.appendChild(pill);

    var textCol = element('div', 'candidate-text-col');
    var name = element('h4');
    var matched = matches.get(code);
    var subject = matched || ((code.indexOf('·')>=0 || info.review) && count===1 && codesMap.get(code)[0]);
    var official = element('bdi','ic-candidate-source',subject ? subject.scenario : info.name_ko);
    official.lang='ko';
    if (subject) captionSlot(name,subject);
    name.appendChild(official);
    if (!subject && info.localized_name!==info.name_ko) {
      var title = element('bdi','',info.localized_name);
      title.lang=info.labelLang;
      name.append(' ',title);
    }
    textCol.appendChild(name);
    // Parent examples explain a purpose, not a guarantee for any child.
    var sample = window.PrepStatusCodes?.copy?.[state.lang];
    var example = sample?.examples?.[info.code];
    if (!matched && info.desc && state.lang==='ko' && !example && !info.caution) {
      textCol.appendChild(element('p','',info.desc));
    } else if (!matched && !info.caution && example) {
      textCol.appendChild(element('p','',sample.example+' · '+example));
    }
    textCol.appendChild(element('p','ic-count',countTemplate.replace('{n}',String(count))));
    var warning=info.review?.message || info.caution;
    if (warning) textCol.appendChild(element('p', 'candidate-warning', warning));

    append(btn, [codeCol, textCol]);

    btn.addEventListener('click', function () {
      selectStatusCode(code, codesMap.get(code));
    });

    grid.appendChild(btn);
  }
}

function matchesStatus(actual, code) {
  return actual === code || (/^[A-H]-\d{1,2}$/.test(code) && actual.indexOf(code + '-') === 0);
}

function selectStatusCode(code, items) {
  state.unsure_code = '';
  state.status_code = code;

  // A lone parent-tagged row can be just one special case (E-7).
  // Conflicting labels need an explicit case choice, even with one row.
  if (items.length === 1 && !getVisaInfo(code).review && items[0].status_code === code && /^[A-H]-\d{1,2}-[A-Z0-9]+$/.test(code)) {
    state.selected_item = items[0];
    state.scenario_id = items[0].id;
    setStep(4);
  } else {
    setStep(3);
  }
}

function caseWarning(id, info) {
  var warning = $(id);
  warning.hidden = !info.review;
  warning.textContent = info.review?.message || '';
  warning.lang = state.lang;
}
function updateScenarioStatus() {
  $('step-3-code-pill').textContent = state.status_code;
  var info = getVisaInfo(state.status_code,state.lang);
  $('step-3-name-label').textContent = info.review || info.name_ko===info.code ? '' : info.name_ko;
  $('step-3-status-tag').hidden = info.review || info.name_ko===info.localized_name || info.name_ko===info.code;
  caseWarning('step-3-review',info);
}

function caseSource(parent, item, skip, prefix) {
  captionSlot(parent,item,skip,prefix);
  var original = element('bdi','ic-case-source',item.scenario);
  original.lang='ko';
  original.dir='ltr';
  parent.appendChild(original);
}

// Adjacent subtypes from the same chapter often have identical headings.
// Share that line only if each choice has a distinct, unambiguous title.
// Never group the document lists: a click still selects exactly one row.
function caseGroups(grid, rows, renderChoice) {
  var start = 0;
  while (start<rows.length) {
    var end=start+1;
    while (end<rows.length && rows[end].scenario===rows[start].scenario) end++;
    var batch=rows.slice(start,end);
    var common = batch.length>2 && new Set(batch.map(function (row) {
      return row.status_code;
    })).size===batch.length && batch.every(function (row) {
      var info=getVisaInfo(row.status_code,state.lang);
      return info.code!==state.status_code && !info.review && info.localized_name!==info.code;
    });
    var target=grid;
    if (common) {
      target=element('div','ic-common');
      target.setAttribute('role','group');
      var groupTitle=element('h4','ic-common-title');
      groupTitle.id='ic-common-'+start;
      target.setAttribute('aria-labelledby',groupTitle.id);
      caseSource(groupTitle,batch[0]);
      target.appendChild(groupTitle);
      grid.appendChild(target);
    }
    batch.forEach(function (row) { renderChoice(row,target,common); });
    start=end;
  }
}

function renderGuidedStep3() {
  var dataset = getDataset();
  if (!dataset || !dataset.items) return;

  var grid = $('scenario-selection-grid');
  grid.replaceChildren();

  var matching = dataset.items.filter(function (i) {
    return matchesStatus(i.status_code, state.status_code);
  });
  $('scenario-unsure').textContent = PrepScope.copy(state.lang).unsure;
  var info = getVisaInfo(state.status_code, state.lang);
  var t = function (k, vars, fallback) {
    return (window.VisableI18n && window.VisableI18n.t) ? window.VisableI18n.t(k, vars, fallback) : (fallback || k);
  };
  var caption = info.review || info.code===info.name_ko ? '' : info.localized_name;
  var title = t('step3TitlePattern', {code:state.status_code, name:caption}, state.status_code + ' 세부 상황 선택').replace(/\s*[（(][)）]/g,'');
  var at = title.indexOf(state.status_code);
  var pill = $('step-3-code-pill');
  $('step-3-title').replaceChildren(title.slice(0,at),pill,title.slice(at+state.status_code.length));

  // Lead with the case the person looked up, keeping all other published
  // options selectable. This is not an eligibility determination.
  var find = candidateFilter($('status-picker-input').value,state.lang);
  var match = find(state.status_code,matching);
  if (match && match!==true) matching.unshift(matching.splice(matching.indexOf(match),1)[0]);
  var labels=window.VisableChecklistText(state.lang);
  caseGroups(grid,matching,function (item,target,common) {
    var cardEl = element('button', 'scenario-choice-card');
    cardEl.type = 'button';

    var direction = element('span','ic-case-direction',state.lang==='ar'?'‹':'›');
    direction.setAttribute('aria-hidden','true');
    var body = element('div', 'scenario-card-body');
    var heading = element(common ? 'h5' : 'h4','ic-choice-title');
    var childName = '';
    var child = getVisaInfo(item.status_code);
    if (state.status_code!==item.status_code) {
      var id = element('bdi','',item.status_code);
      id.dir='ltr';
      heading.append(id,' · ');
      if (common || (state.lang!=='ko' && !child.review && child.localized_name!==child.name_ko)) {
        childName=child.localized_name;
        var name = element('bdi','ic-case-status',childName);
        name.lang=child.labelLang;
        heading.append(name);
      }
    }
    if (!common) caseSource(heading,item,childName,childName || caption);
    body.appendChild(heading);
    if (child.review && !info.review) {
      body.appendChild(element('div','ic-result-alert',child.review.message));
    }
    var limit = listCaution(item,labels);
    if (limit) body.appendChild(element('div','ic-result-alert',limit));

    // Full document conditions and source references follow the choice.
    var metaRow = element('div', 'scenario-meta-row');
    var lineLabel = labels.sourceLocation+' '+item.source_line;
    metaRow.appendChild(element('span', '', lineLabel));
    body.appendChild(metaRow);

    append(cardEl, [body, direction]);

    cardEl.addEventListener('click', function () {
      state.selected_item = item;
      state.scenario_id = item.id;
      setStep(4);
    });

    target.appendChild(cardEl);
  });
}

function renderGuidedStep4() {
  var item = state.selected_item;
  if (!item) return;

  var info = getVisaInfo(item.status_code, state.lang);
  $('step-4-title').textContent = info.review ? window.VisableChecklistText(state.lang).lists :
    window.VisableI18n?.t('step4Title', null, '맞춤 서류 준비 체크리스트') || '서류 준비 체크리스트';
  $('summary-proc-tag').textContent = getProcedureTitle(state.procedure, state.lang);
  var tag = $('summary-code-tag');
  var title = $('summary-scenario-title');
  tag.textContent = item.status_code;
  if (!info.review && info.name_ko !== item.status_code) {
    tag.append(' ');
    var canonical = element('bdi','',info.name_ko);
    canonical.lang='ko';
    tag.appendChild(canonical);
  }
  title.replaceChildren();
  if (!info.review && info.localized_name!==info.name_ko) {
    var translated = element('bdi','',info.localized_name);
    translated.lang=info.labelLang;
    title.appendChild(translated);
  }
  captionSlot(title,item,info.review ? '' : info.localized_name);
  var scenario = element('bdi','',item.scenario);
  scenario.lang='ko';
  // Preserve the English cross-reference previously used for a missing
  // local heading. It is not a translation of the case-specific wording.
  var reference = window.PrepStatusCodes?.codes?.[info.code];
  if (!info.review && reference?.parent && info.labelLang!=='ko' && info.labelLang!=='en' &&
      !VISA_DESCRIPTIONS[info.code]?.[info.labelLang] && reference.names.en &&
      info.localized_name!==reference.names.en) {
    var row = element('span','ic-scenario-reference');
    var en = element('bdi','',reference.names.en);
    en.lang='en';
    row.append(en, ' · ', scenario);
    title.appendChild(row);
  } else title.appendChild(scenario);
  caseWarning('summary-review-scope',info);
  var notice = $('summary-publication');
  if (notice) {
    notice.hidden=!info.caution || !!info.review;
    notice.textContent=notice.hidden ? '' : info.caution;
  }
  var labels = window.VisableChecklistText(state.lang);
  var date = sourceMonth(getDataset()) || labels.unconfirmedEdition;
  $('summary-provenance').textContent = date+' · '+labels.sourceLocation+' '+item.source_line;
  $('summary-provenance').dir = 'auto';
  $('summary-code-tag').dir = 'ltr';
  title.dir = 'auto';
  // Never print the internal review enum: every compiled checklist is reference guidance.
  $('summary-review-tag').textContent = window.VisableChecklistText(state.lang).reference;

  $('checklist-office-select').value = state.office;

  renderBaselineChecklist(item);
  renderConditionalDocs(item);
  renderApplicationGuidance(item);
  renderOfficeDifferences(item);
}

// A dictionary entry names a concept, not the required version of it.
// Translate only a known complete line. Preserve copy/original instructions,
// the Korean source and checkbox identity even if the glossary is delayed.
function checklistCaption(entry, headings, words) {
  var title = headings[entry.ref];
  if (!title) return '';
  var raw = entry.docItem.label.replace(/\s+/g, '');
  switch (raw) {
    case '표준입학허가서': return words.standardAdmission;
    case '재학증명(재학자)':
    case '재학증명서': return words.proofEnrolled;
    case '재학(연구생)증명서': return words.researchEnrollment;
    case '표준근로계약서사본': return words.standardContract;
    case '사진1매': return words.onePhoto;
    case '여권사본1부': return headings.doc_passport + ' · ' + words.oneCopy;
    case '외국인등록증(등록자지참)': return title + ' · ' + words.bringCard;
    case '자녀명의가족관계증명서(2명이상이면모두)': return title + ' · ' + words.eachChild;
    case '사업자등록증사본':
    case '고용허가서사본': return title + ' · ' + words.listedCopy;
    case '신원보증서원본': return title + ' · ' + words.listedOriginal;
    case '고용계약사본':
    case '고용계약서사본': return title + ' · ' + words.listedCopy;
    case '고용계약서원본·사본':
    case '고용계약원본·사본': return title + ' · ' + words.originalAndCopy;
    case '국내법인납세증명서': return title + ' · ' + words.domesticCorp;
  }
  return title;
}

function translateChecklist(entries, lang) {
  if (!entries.length || lang==='ko' || !window.VisableDocuments?.labels) return;
  var words = window.VisableChecklistText(lang);
  window.VisableDocuments.labels(lang).then(function (headings) {
    if (!headings || state.lang!==lang) return;
    entries.forEach(function (entry) {
      if (!entry.label.isConnected) return;
      var title = checklistCaption(entry, headings, words);
      if (!title) return;
      var translated = element('bdi','ic-doc-translation',title);
      translated.lang=lang;
      if (lang==='zh-TW') {
        translated.dataset.s2t='off';
        entry.help.dataset.s2t='off';
      }
      entry.label.prepend(translated);
      entry.label.classList.add('translated');
      entry.help.setAttribute('aria-label',[entry.caption,title,entry.docItem.displayLabel].join(' · '));
    });
  }).catch(function () { /* The complete original is already visible. */ });
}

function renderBaselineChecklist(item) {
  var container = $('baseline-docs-list');
  container.replaceChildren();

  var t = function (k, vars, fallback) {
    return (window.VisableI18n && window.VisableI18n.t) ? window.VisableI18n.t(k, vars, fallback) : (fallback || k);
  };

  var structured = parseRequiredDocsStructured(item.required_text, item);
  var qualifier = window.VisableChecklistText(state.lang);
  var raw = $('ic-raw');
  raw.replaceChildren();
  raw.appendChild(element('summary','',window.VisableSourceText?.(state.lang).sourceText || window.VisableJourneyText(state.lang).source));
  raw.appendChild(element('p','',item.source_section));
  raw.appendChild(element('p','',item.required_text));
  raw.appendChild(element('p','',item.note_text));
  raw.querySelectorAll('p').forEach(function(p){p.lang='ko';p.dir='ltr';});
  raw.open = !structured.items.length;

  // 1. Legal restrictions or ineligibility
  if (structured.restrictions.length) {
    var resCard = element('div', 'restriction-card');
    var resHead = element('div', 'restriction-head');
    resHead.appendChild(pictogram('ban', 'restriction-icon'));
    resHead.appendChild(element('h4', '', qualifier.restriction));
    resCard.appendChild(resHead);

    var resBody = element('div', 'restriction-body');
    structured.restrictions.forEach(function (r) {
      var original = element('p', '', r);
      original.lang = 'ko';
      original.dir = 'auto';
      resBody.appendChild(original);
    });

    if (state.procedure === 'extension' && PrepScope.permanent(item.status_code)) {
      PrepScope.cardNotice(resBody, state.lang);
    } else if (state.procedure === 'change' && structured.restrictions.some(r=>/변경\s*불가/.test(r))) {
      resBody.appendChild(element('p', 'restriction-note', qualifier.restrictionChangeNote));
    }

    resCard.appendChild(resBody);
    container.appendChild(resCard);
  }

  // 2. Unlisted in manual
  if (structured.unlisted) {
    var unCard = element('div', 'unlisted-card');
    var unHead = element('div', 'unlisted-head');
    unHead.appendChild(pictogram('info', 'unlisted-icon'));
    unHead.appendChild(element('h4', '', qualifier.gap));
    unCard.appendChild(unHead);
    unCard.appendChild(element('p', '', structured.unlistedText || qualifier.noList));
    unCard.appendChild(element('p', 'muted', qualifier.noList));
    container.appendChild(unCard);
  }

  // 3. Document items
  var docs = structured.items;
  $('ic-progress').replaceChildren();
  $('ic-progress').hidden = true;
  $('checklist-clear-checks-btn').disabled = true;
  $('checklist-clear-checks-btn').onclick = null;
  $('checklist-progress-track').hidden = !docs.length;
  if (!docs.length) {
    if (!structured.restrictions.length && !structured.unlisted) {
      container.appendChild(element('p', 'muted', (state.lang === 'en')
        ? 'No mandatory baseline documents listed in official source. Check requirements with the local office or HiKorea.'
        : '명시된 기본 제출 서류가 원문에 기재되지 않았습니다. 관할 출입국관서 또는 하이코리아에 서류 요건을 확인하세요.'));
    }
    updateProgressBar(0,0,structured.restrictions.length && state.lang === 'ko' ? '신청 제한 / 별도 절차 대상' : qualifier.noList);
    return;
  }

  // A previous checklist may have referred to a different version. Only
  // restore marks that match the exact record and the current parser output.
  var text = window.VisableChecklistText(state.lang);
  var labels = docs.map(function (d) { return d.label; });
  var progress = window.VisableChecklistProgress;
  var snapshot = progress && !state.preview ? progress.read(item.id) : null;
  var restored = snapshot ? progress.markSet(snapshot, item, labels) : {labels:[]};
  var temporary = !snapshot || snapshot.error === 'blocked';
  var checkedSet = new Set(temporary ? state.temporary.get(item.id) : restored.labels);
  var scope = window.VisableEvidence && ['extension', 'registration'].includes(state.procedure)
    && /^[er]-[0-9]{4}$/.test(item.id) && window.VisableEvidence.get(state.procedure, item.status_code);
  var resume;
  var storage = $('ic-progress');
  storage.hidden = false;
  var bar = element('div','ic-save-actions');
  var place = element('span','');
  var storeButton = element('button','ic-action');
  storeButton.type = 'button';
  storeButton.id = 'ic-save';
  var stay = element('a','ic-action',text.stay);
  stay.id = 'ic-stay';
  stay.href = 'prepare.html?lang=' + encodeURIComponent(state.lang) + '#my-checklists';
  var privacy = element('details','ic-privacy');
  append(privacy,[element('summary','',text.privacyTitle),element('p','',text.private)]);
  var warning = element('p','ic-status');
  warning.setAttribute('role','status');
  warning.id = 'ic-status';
  append(bar,[place,storeButton,stay]);
  append(storage,[bar,privacy,warning]);
  function report(error) {
    warning.textContent = error === 'review' ? text.review : error === 'blocked' ? text.error : text.changed;
  }
  function refresh() {
    var disabled = !snapshot || snapshot.error || restored.review;
    storeButton.hidden = !!disabled;
    place.textContent = disabled ? '' : snapshot.persistent ? text.device : text.tab;
    storeButton.textContent = snapshot?.persistent ? text.tab : text.save;
    stay.hidden = !snapshot?.record;
    privacy.hidden = !snapshot;
    if (temporary) warning.textContent = (state.preview ? '' : text.error+' ')+text.saveFailed;
    else if (snapshot.error) report(snapshot.error);
    else if (restored.review) report('review');
    else warning.textContent = '';
    $('checklist-clear-checks-btn').disabled = !snapshot?.record;
  }
  function clear(old) {
    if (!snapshot || !confirm((old ? text.legacy + ' · ' : '') + text.clear)) return;
    var next = progress.erase(snapshot,old);
    if (next.error) return report(next.error);
    renderBaselineChecklist(item);
    $('progress-title').tabIndex = -1;
    $('progress-title').focus();
  }
  function commit(nextSet,persistent) {
    if (temporary) {
      checkedSet = nextSet;
      state.temporary.set(item.id, nextSet);
      updateProgressBar(checkedSet.size,docs.length);
      return true;
    }
    if (snapshot.error || restored.review) return false;
    var next = progress.save(snapshot,item,labels,nextSet,persistent);
    if (next.error) {
      report(next.error);
      return false;
    }
    checkedSet = nextSet;
    snapshot = next;
    refresh();
    showImport();
    updateProgressBar(checkedSet.size,docs.length);
    return true;
  }
  $('checklist-clear-checks-btn').onclick = function () { clear(false); };
  storeButton.onclick = function () {
    if (commit(checkedSet,!snapshot.persistent)) warning.textContent = place.textContent;
  };
  if (snapshot?.legacy.length) {
    var old = element('details','ic-old');
    var remove = element('button','ic-action',text.remove);
    remove.type = 'button';
    remove.onclick = function () { clear(true); };
    append(old,[element('summary','',text.legacy),element('p','',text.review)]);
    var exact = labels.filter(function (s) {return snapshot.legacy.includes(s);});
    if (exact.length) {
      var list = element('ul','');
      list.lang = 'ko';
      list.dir = 'ltr';
      exact.forEach(function (label) { list.appendChild(element('li','',label)); });
      var copy = element('button','ic-action',text.oldApply);
      copy.type = 'button';
      copy.onclick = function () {
        if (!commit(new Set([...checkedSet,...exact]),snapshot.persistent)) return;
        renderBaselineChecklist(item);
        $('ic-save').focus();
      };
      append(old,[list,copy]);
    }
    append(old,[remove]);
    storage.appendChild(old);
  }
  refresh();
  function showImport() {
    if (!snapshot || !scope || !scope.supported || restored.review) return;
    var matches = scope.requirements.some(function (r) {
      return r.kind === 'required' && progress.has(snapshot,item,r.labelKo);
    });
    if (!matches) {
      if (resume) resume.remove();
      return;
    }
    if (!resume) {
      resume = element('a', 'checklist-preparation-import', text.import);
      resume.href = 'prepare.html?' + new URLSearchParams({procedure:state.procedure, current:item.status_code, scenario:item.id, lang:state.lang});
      if (!snapshot.legacy.length) window.VisablePreparationTransfer?.bind(resume);
    }
    if (!resume.isConnected) container.appendChild(resume);
  }
  var totalCount = docs.length;
  var checkedCount = 0;

  var altBadgeText = text.alternative;
  var condBadgeText = t('badgeConditional', null, text.condition);
  var formHelperText = t('formHelperLinkText', null, 'VISABLE 서식 도우미에서 바로 작성하기 ↗');

  var translations = [];
  docs.forEach(function (docItem, idx) {
    var itemId = 'doc-chk-' + item.id + '-' + idx;
    var isChecked = checkedSet.has(docItem.label);
    if (isChecked) checkedCount++;

    var row = element('div', 'checklist-item' + (isChecked ? ' checked' : ''));
    var chkWrap = element('label', 'checklist-checkbox-wrap');
    chkWrap.htmlFor = itemId;

    var input = document.createElement('input');
    input.type = 'checkbox';
    input.id = itemId;
    input.checked = isChecked;
    input.disabled = !temporary && !!restored.review;
    chkWrap.appendChild(input);

    var textWrap = element('div', 'checklist-text-wrap');
    var label = document.createElement('label');
    label.htmlFor = itemId;
    label.className = 'checklist-doc-name';
    var sourceName=element('bdi','',docItem.displayLabel);
    sourceName.lang='ko';
    sourceName.dir='ltr';
    label.appendChild(sourceName);

    var applies = docItem.type === 'alternative'
      ? (docItem.conditional ? text.mixedChoice : altBadgeText)
      : docItem.conditional ? (/\(해당자\)$/.test(docItem.label) ? condBadgeText : text.condition) : '';
    if (docItem.type === 'alternative') {
      var altBadge = element('span', 'item-badge alternative-badge', applies);
      label.appendChild(altBadge);
    } else if (docItem.type === 'conditional') {
      var condBadge = element('span', 'item-badge conditional-badge-inline', applies);
      label.appendChild(condBadge);
    }

    textWrap.appendChild(label);
    if (window.VisableDocuments && window.VisableJourneyText) {
      var single=docItem.type!=='alternative';
      var ref=single ? (docItem.applicationRef || window.VisableDocuments.reference(docItem.label,item.status_code)) : '';
      var word=!ref && window.VisableDocuments.readingKey?.(docItem.label);
      var related=!ref && (word || window.VisableDocuments.related(docItem.label,item.status_code).length);
      var sourceLabels=window.VisableSourceText?.(state.lang);
      var caption=ref || !sourceLabels ? window.VisableJourneyText().detail : related ? sourceLabels.readTerms : sourceLabels.sourceText;
      var help=element('button','vs-doc-open',caption);
      help.type='button';
      window.VisableDocuments.bind(help, ref, {
        status:item.status_code,
        procedure:state.procedure==='change'?'status_change':state.procedure,
        task:getProcedureTitle(state.procedure,state.lang)+' · '+item.status_code,
        item:docItem.label, language:'ko',
        applies:applies,
        source: {
          status:item.status_code,location:$('summary-provenance').textContent,scenario:item.scenario,
          section:item.source_section,text:item.required_text,note:item.note_text,
          caseConditions:item.conditional_text, caveat:docItem.label.includes('다만')
        }
      });
      help.setAttribute('aria-haspopup','dialog');
      help.setAttribute('aria-label',caption+' · '+docItem.displayLabel);
      textWrap.appendChild(help);
      if (ref || word) translations.push({ref:ref || word, label:label, docItem:docItem, help:help, caption:caption});
    }

    if (docItem.isFormHelper) {
      var link = document.createElement('a');
      link.href = 'form-helper.html?' + new URLSearchParams({procedure:state.procedure === 'change' ? 'status_change' : state.procedure, lang:state.lang});
      link.className = 'checklist-form-helper-link';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = formHelperText;
      textWrap.appendChild(link);
    }

    append(row, [chkWrap, textWrap]);

    input.addEventListener('change', function () {
      var next = new Set(checkedSet);
      if (input.checked) next.add(docItem.label);
      else next.delete(docItem.label);
      if (!commit(next,!!snapshot?.persistent)) input.checked = checkedSet.has(docItem.label);
      row.classList.toggle('checked',input.checked);
    });

    container.appendChild(row);
  });

  translateChecklist(translations, state.lang);

  // Statutory supremacy legal warning banner
  var legalNote = element('div', 'legal-warning-banner');
  legalNote.appendChild(pictogram('scale', 'legal-warning-icon'));
  legalNote.appendChild(element('p', '', t('legalWarningNote')));
  container.appendChild(legalNote);
  showImport();

  updateProgressBar(checkedCount, totalCount);
}

function updateProgressBar(checked, total, customText) {
  var percent = total > 0 ? Math.round((checked / total) * 100) : 0;
  var fill = $('checklist-progress-fill');
  var track = $('checklist-progress-track');
  var label = $('progress-fraction');

  if (fill) fill.style.width = percent + '%';
  if (track) {track.setAttribute('aria-valuenow', String(percent));track.setAttribute('aria-labelledby','progress-title');}
  if (label) {
    if (customText) {
      label.textContent = customText;
    } else {
      var t = function (k, vars, fallback) {
        return (window.VisableI18n && window.VisableI18n.t) ? window.VisableI18n.t(k, vars, fallback) : (fallback || k);
      };
      label.textContent = t('progressPattern', { checked: checked, total: total, percent: percent }, checked + ' / ' + total + '개 준비 완료 (' + percent + '%)');
    }
  }
}

function renderConditionalDocs(item) {
  var container = $('conditional-docs-content');
  container.replaceChildren();

  if (!item.conditional_text || item.conditional_text === '별도 기재 없음') {
    var emptyText = window.VisableChecklistText(state.lang).noextra;
    container.appendChild(element('p', 'muted', emptyText));
    return;
  }

  var cardEl = element('div', 'condition-card');
  var cardTitle = window.VisableChecklistText(state.lang).condition;
  cardEl.appendChild(element('h4', '', cardTitle));
  var conditions=element('p','',item.conditional_text);
  conditions.lang='ko';conditions.dir='ltr';
  cardEl.appendChild(conditions);
  container.appendChild(cardEl);
}

function mentionsExemption(item) {
  return state.procedure==='registration' && /^외국인등록\s*면제대상[. ]/.test(item.note_text || '');
}

function appendRegistrationRule(card, item, text) {
  var overseas = /^F-4(?:-|$)/i.test(item.status_code);
  // Immigration Act, effective 2026-10-02. Art 38(1)1(a) excludes
  // voluntary registrations. Art 38(1)1(b) separately covers residence
  // reports. Art 79 item 5 addresses those obliged to register under Art 31.
  if (overseas) {
    card.appendChild(element('p', '', text.overseas));
  } else {
    card.appendChild(element('p', '', text.biometric));
    card.appendChild(element('p', '', text.voluntary));
    card.appendChild(element('p', '', text.under17));
  }
  var sources = element('div', 'ic-law');
  sources.appendChild(element('span', '', text.actName));
  (overseas ? [38] : [31, 38, 79]).forEach(function (article) {
    var title = '제' + article + '조';
    var link = element('a', '', title);
    link.href = 'https://www.law.go.kr/법령/출입국관리법/' + title;
    link.lang = 'ko';
    link.dir = 'ltr';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', '출입국관리법 ' + title);
    sources.appendChild(link);
  });
  card.appendChild(sources);
}

function renderApplicationGuidance(item) {
  var container = $('application-docs-content');
  container.replaceChildren();

  var text = window.VisableChecklistText(state.lang);
  // A status alone cannot decide whether the exemption applies.
  var exempt = mentionsExemption(item);
  var alert = $('summary-exception');
  if (alert) {
    alert.hidden = !exempt;
    alert.textContent = exempt ? text.exemption : '';
  }
  var card = element('div', 'app-guidance-card');
  if (item.application_text) {
    var published = element('p', '', item.application_text);
    published.lang = 'ko';
    published.dir = 'ltr';
    card.appendChild(published);
  }
  if (state.procedure==='registration') appendRegistrationRule(card,item,text);
  if (card.childNodes.length) container.appendChild(card);
}

function renderOfficeDifferences(item) {
  var container = $('office-docs-content');
  container.replaceChildren();
  var copy = window.VisableChecklistText(state.lang);
  var jump = $('ic-office');
  var badge = $('office-status-badge');
  var record = state.offices.find(function (o) { return o.id===state.office; });
  var diffs = record ? localNotes(item) : [];
  var notice = element('div', 'office-transparent-notice');
  var picker = $('checklist-office-select');
  picker.dir = record ? 'ltr' : 'auto';
  jump.textContent = '↓ ' + copy.office;
  badge.textContent = diffs.length ? window.VisableI18n.t('groupOfficeBadge') : copy.officeNational;
  if (record) {
    jump.append(' · ', element('bdi', '', officePlace(record,state.lang)));
    if (state.lang==='ko') badge.textContent = record.name_ko + ' ' + (diffs.length ? '추가 확인' : copy.officeNational);
    var name = element('strong', '', record.name_ko);
    name.lang='ko';
    name.dir='ltr';
    notice.appendChild(name);
    if (state.lang!=='ko' && record.name_en) {
      var original = element('span', 'ic-office-name', record.name_en);
      original.lang='en';
      original.dir='ltr';
      notice.appendChild(original);
    }
  }
  if (diffs.length) {
    diffs.forEach(function (entry) { notice.appendChild(officeCallout(entry)); });
  } else {
    notice.appendChild(element('p','',record ? copy.officeVerify : copy.noList));
  }
  container.appendChild(notice);
  var actions = element('div','ic-office-links');
  var lookup = element('a','',copy.officeFind);
  lookup.href='index.html?lang='+encodeURIComponent(state.lang)+'#prepare-office';
  lookup.rel='noreferrer';
  var help = element('a','','1345');
  help.href='tel:1345';
  actions.append(lookup,help);
  container.appendChild(actions);
}

/* ------------------------------------------------------------------------- */
/* LOCAL DRAFT EXPORT & EDITOR                                               */
/* ------------------------------------------------------------------------- */
function exportFile(name, value) {
  var blob = new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  try { a.click(); } finally {
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }
}

function exportNational() {
  var d = JSON.parse(JSON.stringify(getDataset()));
  var edited = 0;
  d.items.forEach(function (item) {
    var p = state.nationalDrafts[item.id];
    if (!p) return;
    FIELDS.forEach(function (k) {
      if (typeof p[k] === 'string') item[k] = p[k];
    });
    item.editor_note = p.editor_note || '';
    item.curation_review = 'DRAFT_NEEDS_HUMAN_VERIFICATION';
    edited++;
  });
  if (!edited) return;
  d.editor_export = {
    exported_at: new Date().toISOString(),
    changed_rows: edited,
    warning: '초안입니다. 원문 검증 및 GitHub 코드 리뷰 후 적용하세요.'
  };
  exportFile(state.procedure + '-202609.json', d);
}

function exportOffice() {
  var list = Object.keys(state.officeDrafts).sort().map(function (k) {
    var o = state.officeDrafts[k];
    return {
      id: o.id,
      office_id: o.office_id,
      item_id: o.item_id,
      procedure: o.procedure,
      review_state: 'DRAFT',
      changes: o.changes,
      evidence: o.evidence || [],
      editor_note: o.editor_note || '',
      edited_at: o.edited_at
    };
  });
  exportFile('local-overrides.draft.json', {
    schema_version: 1,
    policy: 'DRAFT entries are never rendered publicly. Verification and review state promotion required.',
    overrides: list
  });
}

function updateEditorDiff() {
  var diffBox = $('edit-diff-container');
  var diffContent = $('edit-diff-content');
  if (!diffBox || !diffContent) return;

  var item = state.editing_item;
  if (!item) {
    diffBox.hidden = true;
    return;
  }
  var row = activeRow(item);
  var form = $('edit-form');
  var changes = [];

  var fieldLabels = {
    required_text: '기본·명시 서류',
    conditional_text: '조건부·대체·생략',
    application_text: '본인·대리 신청 안내',
    note_text: '비고·근거'
  };

  FIELDS.forEach(function (k) {
    var originalVal = String(row[k] || '').trim();
    var fieldEl = form.elements.namedItem(k);
    var currentVal = String(fieldEl ? fieldEl.value : '').trim();
    if (originalVal !== currentVal) {
      changes.push({
        label: fieldLabels[k] || k,
        oldVal: originalVal || '(기존 비어있음)',
        newVal: currentVal || '(내용 삭제됨)'
      });
    }
  });

  if (!changes.length) {
    diffBox.hidden = true;
    diffContent.replaceChildren();
    return;
  }

  diffBox.hidden = false;
  diffContent.replaceChildren();
  changes.forEach(function (ch) {
    var rowEl = element('div', 'diff-row');
    rowEl.appendChild(element('span', 'diff-label', ch.label));
    rowEl.appendChild(element('span', 'diff-val diff-val-old', '- 원본: ' + ch.oldVal));
    rowEl.appendChild(element('span', 'diff-val diff-val-new', '+ 수정: ' + ch.newVal));
    diffContent.appendChild(rowEl);
  });
}

function openEditor(item) {
  state.editing_item = item;
  var row = activeRow(item);
  var dialog = $('edit-dialog');
  var form = $('edit-form');
  form.reset();

  $('edit-context').textContent = item.status_code + ' · ' + item.scenario + ' · ' + item.id;
  $('edit-scope').value = 'national';
  FIELDS.forEach(function (k) {
    form.elements.namedItem(k).value = row[k] || '';
  });
  form.elements.namedItem('editor_note').value = (state.nationalDrafts[item.id] || {}).editor_note || '';
  toggleScope();
  updateEditorDiff();

  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function toggleScope() {
  var national = $('edit-scope').value === 'national';
  var item = state.editing_item;
  var form = $('edit-form');
  $('edit-office-wrap').hidden = national;
  $('edit-evidence-wrap').hidden = national;

  if (national) {
    var row = activeRow(item);
    FIELDS.forEach(function (k) { form.elements.namedItem(k).value = row[k] || ''; });
    form.elements.namedItem('editor_note').value = (state.nationalDrafts[item.id] || {}).editor_note || '';
  } else {
    if (state.office) $('edit-office').value = state.office;
    var patch = state.officeDrafts[item.id + '@' + $('edit-office').value] || null;
    FIELDS.forEach(function (k) { form.elements.namedItem(k).value = patch && patch.changes[k] || ''; });
    form.elements.namedItem('editor_note').value = patch && patch.editor_note || '';
    $('edit-evidence').value = patch && patch.evidence?.[0]?.url || '';
  }
  updateEditorDiff();
}

function saveDraft(e) {
  e.preventDefault();
  var item = state.editing_item;
  if (!item) return;
  var form = $('edit-form');
  var values = {};
  FIELDS.forEach(function (k) {
    values[k] = String(form.elements.namedItem(k).value || '').trim();
  });
  var noteText = String(form.elements.namedItem('editor_note').value || '').trim();
  if (!noteText) {
    window.alert('수정 근거·검토 메모가 필요합니다.');
    return;
  }
  var now = new Date().toISOString();

  if ($('edit-scope').value === 'national') {
    if (!values.required_text) {
      window.alert('기본·명시 서류는 빈 값으로 저장하지 않습니다.');
      return;
    }
    state.nationalDrafts[item.id] = Object.assign(values, { editor_note: noteText, edited_at: now });
    safeSave(N_KEY, state.nationalDrafts);
  } else {
    var office = $('edit-office').value;
    if (!office) {
      window.alert('관할 출입국관서를 선택해 주세요.');
      return;
    }
    var key = item.id + '@' + office;
    var ev = $('edit-evidence').value.trim();
    if (ev && !/^https:\/\//i.test(ev)) {
      window.alert('근거 주소는 HTTPS 링크를 입력해 주세요.');
      return;
    }
    state.officeDrafts[key] = {
      id: 'draft-' + item.id + '-' + office,
      office_id: office,
      item_id: item.id,
      procedure: state.procedure,
      review_state: 'DRAFT',
      changes: values,
      evidence: ev ? [{ type: 'office_notice_candidate', url: ev }] : [],
      editor_note: noteText,
      edited_at: now
    };
    safeSave(O_KEY, state.officeDrafts);
  }

  if (typeof $('edit-dialog').close === 'function') $('edit-dialog').close();
  else $('edit-dialog').removeAttribute('open');

  render();
  if (state.step === 4 && state.selected_item) {
    renderGuidedStep4();
  }
}

function validateData(data, type) {
  if (!data || data.procedure !== type || !Array.isArray(data.items)) {
    throw Error(type + ' 데이터 구조를 확인할 수 없습니다.');
  }
  var seen = new Set();
  for (var item of data.items) {
    if (!item || typeof item.id!=='string' || !/^[ecr]-[0-9]{4}$/.test(item.id) ||
        item.id[0]!==type[0] || seen.has(item.id) || !Number.isInteger(item.source_line) ||
        item.source_line<=0 || !['status_code','scenario','source_section','review_state',...FIELDS]
          .every(key=>typeof item[key]==='string') || !item.status_code.trim() ||
        !item.scenario.trim() || !item.review_state.trim() || item.editor_note || item.curation_review ||
        (!state.preview && !['COMPILED_NEEDS_REVIEW','PUBLISHED','APPROVED'].includes(item.review_state))) {
      throw Error(type + ' 데이터 형식 또는 검토 상태를 확인하세요.');
    }
    seen.add(item.id);
  }
  var count = { extension: 224, change: 251, registration: 172 }[type];
  if (data.items.length !== count || (data.row_count!=null && data.row_count!==count)) {
    throw Error(type + ' 행 수 불일치: ' + data.items.length);
  }
}

// Validate the whole release before replacing any of the compiled baseline.
// Empty arrays are truthy: an empty active release must not erase all three
// public checklists, and a partly valid release must not mix editions.
function applyReleaseDatasets(release) {
  var procedures = ['extension', 'change', 'registration'];
  if (!release || release.editor_export || (release.total_items!=null && release.total_items!==647))
    throw Error('incomplete_checklist_release');
  procedures.forEach(function (type) {
    var published=release[type];
    validateData(published,type);
    var baseIds=new Set(state.datasets[type].items.map(item=>item.id));
    if (published.editor_export || published.items.some(item=>!baseIds.has(item.id))) throw Error('unrecognized_checklist_row');
  });
  procedures.forEach(function (type) { state.datasets[type] = release[type]; });
  state.releaseTag = release.release_tag;
}

/* ------------------------------------------------------------------------- */
/* MULTILINGUAL LOCALIZATION CONTROLLER (R4)                                 */
/* ------------------------------------------------------------------------- */
function updateLanguage(locale, deferList) {
  var loc = locale || (window.VisableI18n ? window.VisableI18n.getLocale() : 'ko');
  state.lang = loc;
  prepareDocumentSearch(loc);
  prepareCaseLabels(loc);
  var c = window.VisableChecklistText(loc);
  var journey = window.VisableJourneyText(loc);

  var t = function (k, vars, fallback) {
    return (window.VisableI18n && window.VisableI18n.t) ? window.VisableI18n.t(k, vars, fallback) : (fallback || k);
  };

  // Sync lang select dropdown
  var sel = $('lang-select');
  if (sel && sel.value !== loc) {
    sel.value = loc;
  }

  // HTML lang & direction attributes
  if (window.VisableI18n && window.VisableI18n.applyRTL) {
    window.VisableI18n.applyRTL(loc);
  } else {
    document.documentElement.lang = loc;
    if (loc === 'ar') {
      document.documentElement.dir = 'rtl';
      document.body.classList.add('rtl-layout');
    } else {
      document.documentElement.dir = 'ltr';
      document.body.classList.remove('rtl-layout');
    }
  }

  // Document Title
  document.title = c.director+' | VISABLE';

  // Skip links
  var skip1 = document.querySelector('a.skip[href="#main-content"]');
  if (skip1) skip1.textContent = loc==='ko'?'본문 바로가기':c.steps;
  var skip2 = document.querySelector('a.skip[href="#results"]');
  if (skip2) skip2.textContent = loc==='ko'?'전체 검색 결과로 이동':t('navSearch');

  // Topbar
  var barName = document.querySelector('.bar-name');
  if (barName) barName.textContent = c.director;

  var jumpGuided = document.querySelector('#jump-guided-btn span:last-child');
  if (jumpGuided) jumpGuided.textContent = t('navGuided', null, '맞춤 안내');

  var jumpSearch = document.querySelector('#jump-search-btn span:last-child');
  if (jumpSearch) jumpSearch.textContent = t('navSearch', null, '전체 검색');

  var feedbackButton = $('open-feedback-btn');
  if (feedbackButton) {
    feedbackButton.querySelector('span').textContent = t('navFeedback', null, '의견 보내기');
    feedbackButton.title = t('navFeedback', null, '의견 보내기');
  }
  var formHelperAnchor = document.querySelector('a.header-link[href^="form-helper.html"]');
  var formHelperLink = formHelperAnchor && formHelperAnchor.querySelector('span:first-child');
  if (formHelperLink) formHelperLink.textContent = t('navFormHelper', null, '서식 작성');
  if (formHelperAnchor) {
    formHelperAnchor.href = 'form-helper.html' + (loc !== 'ko' ? ('?lang=' + encodeURIComponent(loc)) : '');
  }

  var opPillText = document.querySelector('#operator-mode-toggle .op-text');
  if (opPillText) opPillText.textContent = t('operatorMode', null, '운영자 모드');

  // Hero Section
  if (window.VisableJourneyText) {
    var copy=window.VisableJourneyText(loc);
    $('ic-library').textContent=copy.docs;
    $('ic-source').textContent=copy.source;
    $('ic-manual').textContent=copy.detail;
    $('ic-manual').href='manual.html?lang='+encodeURIComponent(loc);
  }

  var pageTitle = $('page-title');
  if (pageTitle) {
    pageTitle.textContent = t('pageTitleMain',null,c.director).replace(/[,，]$/,'');
  }

  var heroCopy = $('hero-copy');
  if (heroCopy) heroCopy.textContent = t('heroCopy',null,PrepScope.copy(loc).hint);

  var metaCases = $('hero-meta-cases');
  // This count covers the complete published September snapshot, including
  // scenarios outside the selected status. Keep it visible before filtering.
  if (metaCases) {
    var captions = {ko:'647개 세부 상황', en:'647 scenarios', 'zh-CN':'647 个细分情形', 'zh-TW':'647 個細分情形',
      ja:'647 通りの状況', vi:'647 trường hợp', id:'647 skenario', tl:'647 sitwasyon', ru:'647 ситуаций',
      fr:'647 situations', es:'647 situaciones', de:'647 Situationen', tr:'647 durum', uk:'647 ситуацій', ar:'647 حالة'};
    metaCases.textContent = captions[loc] || captions.en;
  }
  var metaOffices = $('hero-meta-offices');
  if (metaOffices && metaOffices.parentElement) {
    metaOffices.textContent = loc === 'ko' ? '26개' : '26';
    metaOffices.nextSibling.textContent = loc === 'ko' ? ' 관할관서 대응' : ' offices';
  }
  var metaSource = document.querySelector('.hero-meta .meta-badge:last-child');
  if (metaSource) metaSource.textContent = t('metaManualSource', null, '법무부 매뉴얼 편집본');

  $('lang-select').setAttribute('aria-label',t('languageSelectLabel'));
  $('lang-selector-label').setAttribute('aria-label',t('languageSelectLabel'));
  document.querySelector('.guided-stepper').setAttribute('aria-label',c.steps);
  document.querySelector('.mode-nav').setAttribute('aria-label',c.director);
  document.querySelector('.subtabs-bar').setAttribute('aria-label',journey.status);
  $('baseline-docs-list').setAttribute('aria-label',c.lists);
  $('checklist-copy-link-btn').title=c.share;
  $('ic-share-note').textContent=c.share;
  document.querySelector('#guided-step-3 .step-desc').textContent = t('step3Subtitle');

  // Stepper Header & Items
  var guidedSecTitle = $('guided-sec-title');
  if (guidedSecTitle) guidedSecTitle.textContent = c.steps;

  var step1Label = document.querySelector('#stepper-btn-1 .step-label');
  if (step1Label) step1Label.textContent = t('stepperStep1', null, '업무 선택');
  var step2Label = document.querySelector('#stepper-btn-2 .step-label');
  if (step2Label) step2Label.textContent = t('stepperStep2', null, '체류자격');
  var step3Label = document.querySelector('#stepper-btn-3 .step-label');
  if (step3Label) step3Label.textContent = t('stepperStep3', null, '세부 상황');
  var step4Label = document.querySelector('#stepper-btn-4 .step-label');
  if (step4Label) step4Label.textContent = t('stepperStep4', null, '서류 체크리스트');

  document.querySelectorAll('.stepper-btn').forEach(function(btn,index){
    btn.setAttribute('aria-label', (index+1) + ' · ' + btn.querySelector('.step-label').textContent);
  });

  // Step 1: Task Selection Cards
  var step1Title = $('step-1-title');
  if (step1Title) step1Title.textContent = t('step1Title', null, '한국에서 어떤 일을 하려고 하나요?');
  var step1Desc = document.querySelector('#guided-step-1 .step-desc');
  if (step1Desc) step1Desc.textContent = PrepScope.copy(loc).hint;

  document.querySelectorAll('.task-card').forEach(function(card,index) {
    var proc = card.dataset.sub === 'residence' ? 'f4' : card.dataset.procedure;
    var title = c[proc] + (proc === 'f4' ? ' (F-4)' : '');
    var desc = proc === 'change' ? PrepScope.copy(loc).target : c[proc+'Desc'];
    card.querySelector('.task-title').textContent = title;
    card.querySelector('.task-desc').textContent = desc;
    var guide = document.querySelectorAll('.procedure-guide-grid .guide-item')[[1,2,0,3][index]];
    if (guide) {
      var detail = guide.querySelector('p');
      if (detail) detail.lang = 'ko';
      var intro = guide.querySelector('.ic-guide-intro') || element('div','ic-guide-intro');
      intro.textContent = desc;
      intro.hidden = loc === 'ko';
      guide.prepend(intro);
    }
  });
  $('task-help-title').textContent = loc==='ko'?'출입국 행정 절차, 어떤 차이가 있나요?':t('taskUnsure');
  $('task-help-close').textContent = journey.back;
  document.querySelector('#task-help-dialog .dialog-head .muted').textContent = PrepScope.copy(loc).hint;
  document.querySelector('#task-help-dialog .guide-help-foot p').textContent = c.noList;
  var taskHelpTextStrong = document.querySelector('.task-help-text strong');
  if (taskHelpTextStrong) taskHelpTextStrong.textContent = t('taskUnsure', null, '어떤 절차에 해당하는지 잘 모르겠나요?');
  var taskHelpTextSpan = document.querySelector('.task-help-text span');
  if (taskHelpTextSpan) taskHelpTextSpan.textContent = c.noList;
  var taskHelpBtn = $('task-help-btn');
  if (taskHelpBtn) taskHelpBtn.textContent = journey.detail;

  // Step 2
  var step2Back = $('step-2-back');
  if (step2Back) step2Back.textContent = t('step2BackBtn', null, '← 이전: 업무 선택으로');
  var subtabKnow = $('subtab-know');
  if (subtabKnow) subtabKnow.textContent = t('subtabKnow', null, '체류자격을 알고 있어요');
  var subtabDontKnow = $('subtab-dont-know');
  if (subtabDontKnow) subtabDontKnow.textContent = PrepScope.copy(loc).unknown;
  var searchLabelSpan = document.querySelector('.status-search-label span');
  if (searchLabelSpan) searchLabelSpan.textContent = journey.status;
  var pickerInput = $('status-picker-input');
  if (pickerInput) pickerInput.placeholder = t('step2SearchPlaceholder', null, '예: D-2, E-7-1, 유학, 특정활동, 결혼이민...');
  var mutedHint = document.querySelector('.status-search-box .muted-hint');
  if (mutedHint) mutedHint.textContent = PrepScope.copy(loc).hint;
  var chipsLabel = document.querySelector('.chips-label');
  if (chipsLabel) chipsLabel.textContent = t('popularChipsLabel', null, '자주 찾는 체류자격:');

  document.querySelectorAll('.popular-chip').forEach(function(btn){
    var code = btn.dataset.code;
    var info = getVisaInfo(code, loc);
    var badge = element('bdi','',code);
    badge.dir='ltr';
    var label = element('bdi','',info.localized_name);
    label.lang=info.labelLang;
    btn.replaceChildren(badge, ' ', label);
  });
  $('switch-to-picker-btn').textContent = PrepScope.copy(loc).edit;

  // Step 3
  var step3Back = $('step-3-back');
  if (step3Back) step3Back.textContent = t('step3BackBtn', null, '← 이전: 체류자격 변경');
  if (state.step >= 3) updateScenarioStatus();
  var scenarioDisclaimer = document.querySelector('.scenario-disclaimer-note span');
  if (scenarioDisclaimer) scenarioDisclaimer.textContent = PrepScope.copy(loc).scope;

  // Step 4
  $('ic-list-back').textContent = c.backToResults;
  showListReturn(directReturn);
  var guidedResetBtn = $('guided-reset-btn');
  if (guidedResetBtn) guidedResetBtn.textContent = t('startOverBtn', null, '처음부터 다시 찾기 ↺');
  var step4Title = $('step-4-title');
  if (step4Title) step4Title.textContent = t('step4Title', null, '맞춤 서류 준비 체크리스트');
  var step4Desc = document.querySelector('#guided-step-4 .step-desc');
  if (step4Desc) step4Desc.textContent = PrepScope.copy(loc).scope;

  translateOfficeOptions(loc);
  var officeLbl = document.querySelector('.office-lbl');
  if (officeLbl) officeLbl.textContent = c.office;
  $('ic-office').textContent = c.office;
  $('ic-back-to-items').textContent = '↑ ' + c.director;
  var checkOfficeSelect = $('checklist-office-select');
  if (checkOfficeSelect && checkOfficeSelect.options.length > 0) {
    checkOfficeSelect.options[0].textContent = c.officeBase;
  }

  var progressTitle = $('progress-title');
  if (progressTitle) progressTitle.textContent = c.label;
  var progressNote = document.querySelector('.progress-note');
  if (progressNote) progressNote.textContent = c.notice;

  var baselineGroupTitle = $('baseline-group-title');
  if (baselineGroupTitle) baselineGroupTitle.textContent = c.director;
  var baselineGroupDesc = document.querySelector('.baseline-group .group-desc');
  if (baselineGroupDesc) baselineGroupDesc.textContent = c.condition;

  var conditionalGroupTitle = $('conditional-group-title');
  if (conditionalGroupTitle) conditionalGroupTitle.textContent = t('groupConditionalTitle', null, '상황에 따라 필요한 서류 (해당자 제출)');
  var conditionalBadge = document.querySelector('.conditional-group .group-badge');
  if (conditionalBadge) conditionalBadge.textContent = t('badgeConditional', null, '조건부 확인');
  var conditionalGroupDesc = document.querySelector('.conditional-group .group-desc');
  if (conditionalGroupDesc) conditionalGroupDesc.textContent = t('groupConditionalDesc', null, '개별 체류조건, 소득 증명, 가족 동반, 고위험국 결핵검진 등 특정 요건이 충족될 때 제출합니다.');

  var appGroupTitle = $('application-group-title');
  if (appGroupTitle) appGroupTitle.textContent = t('groupApplicationTitle', null, '방문 및 대리 신청 안내');
  var appBadge = document.querySelector('.application-group .group-badge');
  if (appBadge) appBadge.textContent = t('groupApplicationBadge', null, '출석·대리 절차');
  var appGroupDesc = document.querySelector('.application-group .group-desc');
  if (appGroupDesc) appGroupDesc.textContent = t('groupApplicationDesc', null, '대리인이 서류를 낼 수 있는지, 본인이 직접 해야 할 절차가 있는지 관할 사무소에 각각 확인하세요.');

  var officeGroupTitle = $('office-group-title');
  if (officeGroupTitle) officeGroupTitle.textContent = t('groupOfficeTitle', null, '관할 출입국관서별 안내');

  var cautionsGroupTitle = $('cautions-group-title');
  if (cautionsGroupTitle) cautionsGroupTitle.textContent = t('groupCautionsTitle', null, '방문 전 확인사항 및 법적 한계');
  var cautionsBadge = document.querySelector('.cautions-group .group-badge');
  if (cautionsBadge) cautionsBadge.textContent = t('groupCautionsBadge', null, '유의사항');

  var caution1Strong = document.querySelector('.cautions-content .caution-item:nth-child(1) strong');
  if (caution1Strong) caution1Strong.textContent = t('cautionApprovalTitle', null, '체류허가 보장 여부');
  var caution1P = document.querySelector('.cautions-content .caution-item:nth-child(1) p');
  if (caution1P) caution1P.textContent = t('cautionApprovalDesc', null, '체류서류를 모두 준비했다고 해서 법적으로 체류기간 연장이나 자격변경 허가가 보장되는 것은 아닙니다. 심사 과정에서 관할 청 심사관의 판단에 따라 추가 소명자료 제출을 요구받을 수 있습니다.');

  var caution2Strong = document.querySelector('.cautions-content .caution-item:nth-child(2) strong');
  if (caution2Strong) caution2Strong.textContent = t('cautionVersionTitle', null, '자료 기준 시점 및 검증 상태');
  var hikoreaBtn = document.querySelector('.official-links-row a.ext-btn:first-child');
  if (hikoreaBtn) hikoreaBtn.textContent = t('hikoreaBtn', null, '하이코리아 바로가기 (온라인 방문예약·전자민원) ↗');
  var snapshotBtn = document.querySelector('.official-links-row a.ext-btn.secondary-ext');
  var archivedTable = c.baselineTable+' · 2026.09 · 한국어 ↗';
  if (snapshotBtn) snapshotBtn.textContent = archivedTable;

  var printBtnSpan = document.querySelector('#checklist-print-btn span:last-child');
  if (printBtnSpan) printBtnSpan.textContent = t('checklistPrintBtn', null, '체크리스트 인쇄 / PDF 저장');
  var copyLinkBtnSpan = document.querySelector('#checklist-copy-link-btn span:last-child');
  if (copyLinkBtnSpan) copyLinkBtnSpan.textContent = t('checklistCopyLinkBtn', null, '결과 링크 복사');
  var clearChecksBtn = $('checklist-clear-checks-btn');
  if (clearChecksBtn) clearChecksBtn.textContent = t('checklistClearBtn', null, '체크 상태 초기화');

  // Direct Search Section
  $('search-title').textContent = loc==='ko'?'서류 찾아보기':t('navSearch');
  var segmented=document.querySelector('.segmented');
  segmented.querySelector('legend').textContent=t('stepperStep1');
  segmented.setAttribute('aria-label',t('stepperStep1'));
  segmented.querySelectorAll('input').forEach(function(input){
    input.nextElementSibling.textContent=loc==='ko'&&input.value==='registration'
      ? '외국인등록·거소신고' : getProcedureTitle(input.value,loc);
  });
  document.querySelector('.filters .field:first-child small').textContent=c.byCode;
  document.querySelector('.filters .field:last-child small').textContent=c.noList;
  document.querySelector('#results .notice p').textContent=c.latestGuide;
  var side=document.querySelector('.side-panel');
  side.setAttribute('aria-label',c.beforeVisit);
  side.querySelector('h3').textContent=c.beforeVisit;
  var before=side.querySelectorAll('.aside-card li');
  [t('stepperStep1')+' · '+journey.status,t('stepperStep3'),c.condition+' · '+c.byProxy,c.noList].forEach(function(str,index){
    before[index].textContent=str;
  });
  side.querySelector('.aside-card a').textContent='HiKorea ↗';
  side.querySelector('.aside-card a[href$=".md"]').textContent=archivedTable;
  side.querySelector('.aside-details summary').textContent=c.notes+' · 2026.09 · 한국어';
  side.querySelector('.aside-note').textContent=t('cautionApprovalDesc');
  $('common-notes').lang='ko';
  $('common-notes').dir='ltr';
  var querySpan = document.querySelector('.filters .field:first-child span');
  if (querySpan) querySpan.textContent = journey.status+" · "+c.director;
  var queryInput = $('query');
  if (queryInput) queryInput.placeholder = loc==='ko'?'예: E-7-1, D-2, 재학증명서':'E-7-1, D-2';
  var officeSpan = document.querySelector('.filters .field:last-child span');
  if (officeSpan) officeSpan.textContent = c.office;
  var officeSelect0 = document.querySelector('#office option[value=""]');
  if (officeSelect0) officeSelect0.textContent = c.officeBase;
  var resetBtn = $('reset');
  if (resetBtn) resetBtn.textContent=c.reset;

  // Re-render active guided step
  if (state.step === 2) {
    renderGuidedStep2();
  } else if (state.step === 3) {
    renderGuidedStep3();
  } else if (state.step === 4) {
    renderGuidedStep4();
  }
  if (!deferList) render();
}

/* ------------------------------------------------------------------------- */
/* INITIALIZATION & EVENT LISTENERS                                          */
/* ------------------------------------------------------------------------- */
async function loadJson(url,timeout) {
  var controller=typeof AbortController==='function'?new AbortController():null;
  var timer=controller && setTimeout(function(){controller.abort();},timeout);
  try{
    var response=await fetch(url,{cache:'no-cache',referrerPolicy:'no-referrer',signal:controller?.signal});
    if(!response.ok)throw Error('checklist_unavailable');
    return await response.json();
  } finally {if(timer)clearTimeout(timer);}
}
async function load() {
  try {
    var files = ['extension-202609.json', 'change-202609.json', 'registration-202609.json', 'reference-notes-202609.json', 'local-overrides.json'];
    var urls = files.map(function (f) { return base + f; });
    urls.push('data/local-practice-202609.json');

    var response = await Promise.all(urls.map(function (u) {
      return loadJson(u,15000);
    }));

    ['extension', 'change', 'registration'].forEach(function (t, i) {
      validateData(response[i], t);
      state.datasets[t] = response[i];
    });

    state.releaseTag = '';
    state.notes = response[3];
    state.overrides = Array.isArray(response[4].overrides) ? response[4].overrides : [];
    state.offices = Array.isArray(response[5].offices) ? response[5].offices : [];

    // Candidate Preview & Published API integration (R3.1)
    var params = new URLSearchParams(window.location.search);
    var previewRelease = params.get('preview_release') || params.get('preview');

    state.preview = Boolean(previewRelease);
    if (previewRelease) {
      try {
        var previewApiUrl = (window.VisableBackend && window.VisableBackend.url)
          ? window.VisableBackend.url('/api/checklists/preview?release_id=' + encodeURIComponent(previewRelease))
          : ('/api/checklists/preview?release_id=' + encodeURIComponent(previewRelease));
        var prevRes = await fetch(previewApiUrl, { cache: 'no-cache' });
        if (prevRes.ok) {
          var prevData = await prevRes.json();
          if (prevData && prevData.extension && prevData.change && prevData.registration) {
            // The operator is in preview mode either way, so the banner (and its
            // exit link) always shows. An empty or malformed candidate keeps the
            // compiled baseline on screen, and the banner says so.
            var previewRejected = null;
            try { applyReleaseDatasets(prevData); } catch (applyErr) { previewRejected = applyErr; }
            renderPreviewBanner(prevData, { fallback: !!previewRejected });
            if (previewRejected) console.warn('Candidate preview rejected, showing baseline:', previewRejected);
          }
        }
      } catch (prevErr) {
        console.warn('Candidate preview fetch failed, using baseline:', prevErr);
      }
    } else {
      try {
        var pubApiUrl = (window.VisableBackend && window.VisableBackend.url)
          ? window.VisableBackend.url('/api/checklists/published')
          : '/api/checklists/published';
        var pubData = await loadJson(pubApiUrl,3500);
        if (pubData && pubData.extension && pubData.change && pubData.registration) applyReleaseDatasets(pubData);
      } catch (_) {
        // Fallback to static datasets
      }
    }

    var officeSelect = $('office');
    var editorOffice = $('edit-office');
    var checkOffice = $('checklist-office-select');

    [officeSelect,editorOffice,checkOffice].forEach(function(select) {
      if (select) while (select.options.length>1) select.remove(1);
    });
    state.offices.forEach(function (o) {
      [officeSelect, editorOffice, checkOffice].forEach(function (select) {
        if (!select) return;
        var opt = document.createElement('option');
        opt.value = o.id;
        opt.textContent = o.name_ko;
        select.appendChild(opt);
      });
    });

    state.nationalDrafts = safeRead(N_KEY);
    state.officeDrafts = safeRead(O_KEY);

    renderNotes();
    // Resolve procedure, scope and office before drawing the direct list.
    // The registration view must not retain the default extension rows.
    updateLanguage(window.VisableI18n?.getLocale() || 'ko',true);
    var resumed = restoreStep();
    if (!resumed) {
      handleUrlParams();
      render();
    }
    routeReady = true;
    if (!resumed && state.step>=2) rememberStep(true);
    if (state.step===1 && !history.state?.checklistWalk) {
      try {history.replaceState(Object.assign({},history.state,{checklistStart:true}), '');}catch{}
    }
    $('ic-load').hidden=true;
  } catch (err) {
    var notice=$('ic-load');
    var locale=window.VisableI18n?.getLocale()||'ko';
    var message=window.VisableChecklistText?.(locale)?.reload || '서류 목록을 불러오지 못했어요. / Could not load checklists.';
    notice.replaceChildren();
    notice.hidden=false;
    notice.setAttribute('role','alert');
    var retry=element('button','ic-action',window.VisableJourneyText?.(locale)?.retry || '다시 시도 / Retry');
    retry.type='button';
    retry.onclick=function(){
      retry.disabled=true;
      if(!window.VisableChecklistText||!window.VisableJourneyText||!window.PrepScope) { location.reload();return; }
      $('cards').setAttribute('aria-busy','true');
      load();
    };
    append(notice,[element('strong','',message),retry]);
    var cards = $('cards');
    if (cards) {
      cards.replaceChildren();
      var div = element('div', 'empty');
      append(div, [
        element('strong','',message)
      ]);
      cards.appendChild(div);
      cards.setAttribute('aria-busy', 'false');
    }
    if ($('count')) $('count').textContent = message;
  }
}

function renderPreviewBanner(data, opts) {
  opts = opts || {};
  var existing = document.getElementById('release-preview-banner');
  if (existing) existing.remove();

  var banner = document.createElement('aside');
  banner.id = 'release-preview-banner';
  banner.className = 'release-preview-banner';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-label', '배포 후보 릴리스 미리보기');

  var content = document.createElement('div');
  content.className = 'release-preview-content';

  var badge = document.createElement('span');
  badge.className = 'release-preview-badge';
  badge.textContent = 'CANDIDATE PREVIEW';

  var info = document.createElement('div');
  info.className = 'release-preview-info';

  var labelText = document.createElement('strong');
  labelText.textContent = '배포 후보 미리보기 모드';

  var tagSpan = document.createElement('span');
  tagSpan.className = 'release-preview-tag';
  tagSpan.textContent = data.release_tag || data.release_id || 'candidate';

  info.appendChild(labelText);
  info.appendChild(document.createTextNode(' · 릴리스: '));
  info.appendChild(tagSpan);

  if (data.checksum_sha256) {
    var checkSpan = document.createElement('span');
    checkSpan.className = 'release-preview-checksum';
    checkSpan.textContent = 'SHA: ' + data.checksum_sha256.substring(0, 10) + '...';
    info.appendChild(document.createTextNode(' · '));
    info.appendChild(checkSpan);
  }

  if (opts.fallback) {
    var fallbackNote = document.createElement('span');
    fallbackNote.className = 'release-preview-fallback';
    fallbackNote.textContent = '이 후보 릴리스는 비어 있거나 형식이 맞지 않아 기본 자료를 표시합니다.';
    info.appendChild(document.createTextNode(' · '));
    info.appendChild(fallbackNote);
    banner.setAttribute('data-preview-fallback', 'true');
  }

  content.appendChild(badge);
  content.appendChild(info);

  var exitLink = document.createElement('a');
  exitLink.className = 'release-preview-exit';
  exitLink.href = 'immigration-checklists.html';
  exitLink.textContent = '미리보기 종료 ✕';

  banner.appendChild(content);
  banner.appendChild(exitLink);

  var topbar = document.querySelector('.topbar');
  if (topbar && topbar.parentNode) {
    topbar.parentNode.insertBefore(banner, topbar);
  } else {
    document.body.prepend(banner);
  }
}

function handleUrlParams() {
  var handoff = window.VisablePreparationTransfer?.take();
  var params = handoff?.params || new URLSearchParams(window.location.search);
  if (handoff?.missing) {
    var note = element('p','scenario-disclaimer-note',PrepScope.copy(state.lang).hint);
    note.setAttribute('role','alert');
    $('main-content').prepend(note);
  }
  var proc = params.get('procedure') || params.get('proc');
  var code = params.get('code') || params.get('status');
  var scenarioId = params.get('scenario');
  var office = params.get('office');
  var lang = params.get('lang');

  if (lang && lang !== state.lang && window.VisableI18n) {
    window.VisableI18n.setLocale(lang);
    state.lang = window.VisableI18n.getLocale();
  }

  if (proc && ['extension', 'change', 'registration'].includes(proc)) {
    state.procedure = proc;
    var radio = document.querySelector('[name="procedure"][value="' + proc + '"]');
    if (radio) radio.checked = true;
  }
  if (office && state.offices.some(function(o){return o.id === office;})) {
    state.office = office;
    if ($('office')) $('office').value = office;
    if ($('checklist-office-select')) $('checklist-office-select').value = office;
  }
  if (scenarioId && state.datasets[state.procedure]) {
    var found = state.datasets[state.procedure].items.find(function (i) { return i.id === scenarioId; });
    if (found && (!code || matchesStatus(found.status_code, String(code).trim().toUpperCase()))) {
      state.selected_item = found;
      state.scenario_id = found.id;
      state.status_code = found.status_code;
      setStep(4);
    }
  }

  // Search-result handoff: jump directly to the matching procedure and its
  // status/scenario choices. Never auto-pick an ambiguous checklist scenario.
  if (!state.selected_item && proc && ['extension', 'change', 'registration'].includes(proc)) {
    var rows = state.datasets[proc]?.items || [];
    var selectedCode = procedureCode(code, rows);
    var matchingItems = selectedCode && selectedCode.includes('-') ? rows.filter(function (item) {
      return matchesStatus(item.status_code, selectedCode);
    }) : [];
    if (matchingItems.length) selectStatusCode(selectedCode, matchingItems);
    else {
      setStep(2);
      if (selectedCode) {
        $('status-picker-input').value = selectedCode;
        renderStatusCandidates();
      }
    }
  }

  // Keep the dedicated maintainer entry point. The public task flow
  // needs no studio links. The server continues to enforce access.
  if (window.location.hash === '#operator') {
    $('operator-mode-toggle').hidden=false;
    toggleOperatorMode(true);
  }
}

function toggleOperatorMode(forceState) {
  state.operator_mode = (forceState !== undefined) ? forceState : !state.operator_mode;
  document.body.setAttribute('data-operator', String(state.operator_mode));
  var pill = $('operator-mode-toggle');
  if (pill) pill.setAttribute('aria-pressed', String(state.operator_mode));
  var banner = $('operator-banner');
  if (banner) banner.hidden = !state.operator_mode;
}

// Stepper buttons
[1, 2, 3, 4].forEach(function (n) {
  var btn = $('stepper-btn-' + n);
  if (btn) {
    btn.addEventListener('click', function () {
      if (n <= state.step) setStep(n);
    });
  }
});

// Step 1: Task Selection Cards
document.querySelectorAll('.task-card').forEach(function (cardEl) {
  cardEl.addEventListener('click', function () {
    var proc = cardEl.getAttribute('data-procedure');
    state.procedure = proc;
    var radio = document.querySelector('[name="procedure"][value="' + proc + '"]');
    if (radio) radio.checked = true;
    render();
    $('status-picker-input').value = cardEl.dataset.sub === 'residence' ? 'F-4' : '';
    setStep(2);
  });
});

// Task Help Modal
$('task-help-btn').addEventListener('click', function () {
  var d = $('task-help-dialog');
  if (typeof d.showModal === 'function') d.showModal();
  else d.setAttribute('open', '');
});
$('task-help-close').addEventListener('click', function () {
  var d = $('task-help-dialog');
  if (typeof d.close === 'function') d.close();
  else d.removeAttribute('open');
});

// Step 2: Back button
$('step-2-back').addEventListener('click', function () { setStep(1); });

// Step 2: Sub-tabs
var statusTabs = [$('subtab-know'), $('subtab-dont-know')];
statusTabs.forEach(function (tab,index) {
  tab.tabIndex = index === 0 ? 0 : -1;
  tab.addEventListener('click', function () {
    statusTabs.forEach(function (candidate) { candidate.tabIndex = candidate === tab ? 0 : -1; });
  });
  tab.addEventListener('keydown', function (event) {
    var target = event.key === 'Home' ? 0 : event.key === 'End' ? 1 :
      ['ArrowRight', 'ArrowLeft'].includes(event.key) ? 1 - index : null;
    if (target === null) return;
    event.preventDefault();
    statusTabs[target].click();
    statusTabs[target].focus();
  });
});
$('subtab-know').addEventListener('click', function () {
  if (state.unsure_code) {
    state.unsure_code = '';
    renderGuidedStep2();
  }
  $('subtab-know').classList.add('active');
  $('subtab-know').setAttribute('aria-selected', 'true');
  $('subtab-dont-know').classList.remove('active');
  $('subtab-dont-know').setAttribute('aria-selected', 'false');
  $('subtab-panel-know').hidden = false;
  $('subtab-panel-dont-know').hidden = true;
});
$('subtab-dont-know').addEventListener('click', function () {
  $('subtab-dont-know').classList.add('active');
  $('subtab-dont-know').setAttribute('aria-selected', 'true');
  $('subtab-know').classList.remove('active');
  $('subtab-know').setAttribute('aria-selected', 'false');
  $('subtab-panel-dont-know').hidden = false;
  $('subtab-panel-know').hidden = true;
});
$('switch-to-picker-btn').addEventListener('click', function () {
  $('subtab-know').click();
  $('status-picker-input').focus();
});

// Step 2: Status Picker Search Input
$('status-picker-input').addEventListener('input', renderStatusCandidates);

// Step 2: Popular Chips
document.querySelectorAll('.popular-chip').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var code = btn.getAttribute('data-code');
    $('status-picker-input').value = code;
    renderStatusCandidates();
    // The shortcuts just closed. Move focus to a choice, not to the body.
    var first = $('status-candidate-grid').querySelector('button');
    (first || $('status-picker-input')).focus();
  });
});

$('scenario-unsure').addEventListener('click', function () {
  state.unsure_code = state.status_code;
  $('status-picker-input').value = state.status_code;
  setStep(2);
  $('subtab-dont-know').click();
  $('subtab-dont-know').focus();
});

// Step 3: Back button
$('step-3-back').addEventListener('click', function () { setStep(2); });

// Step 4: Back button & Reset
$('ic-list-back').addEventListener('click', function () {
  var origin = directReturn;
  if (!origin) return;
  if (origin.key && origin.next !== origin.key && history.state?.checklistWalk === origin.next) {
    history.back();
    return;
  }
  showListReturn(null);
  returnToList(origin);
});
$('step-4-back').addEventListener('click', function () { setStep(3); });
$('guided-reset-btn').addEventListener('click', function () {
  state.status_code = '';
  state.scenario_id = '';
  state.selected_item = null;
  setStep(1);
});

// Keep the office selector with its local notes. Do not write the office,
// scenario or checklist marks to history when moving within the step.
function focusChecklistSection(id) {
  var target = $(id);
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center',inline:'nearest'});
}
$('ic-office').addEventListener('click', function () { focusChecklistSection('checklist-office-select'); });
$('ic-back-to-items').addEventListener('click', function () { focusChecklistSection('progress-title'); });

// Step 4: Checklist Office Select
$('checklist-office-select').addEventListener('change', function (e) {
  state.office = e.target.value;
  $('office').value = e.target.value;
  renderOfficeDifferences(state.selected_item);
  render();
});

// Step 4: Action Buttons (Print, Copy Link, Clear Checks)
$('checklist-print-btn').addEventListener('click', function () {
  window.print();
});
$('checklist-copy-link-btn').addEventListener('click', function () {
  var url = new URL('immigration-checklists.html',window.location.href);
  url.searchParams.set('procedure', state.procedure);
  if (state.scenario_id) url.searchParams.set('scenario', state.scenario_id);
  // A shared link identifies only a public catalogue row, never the visitor's office or marks.
  if (state.lang) url.searchParams.set('lang', state.lang);
  var alertMsg = (window.VisableI18n && window.VisableI18n.t)
    ? window.VisableI18n.t('linkCopiedAlert', null, '맞춤 서류 체크리스트 링크가 복사되었습니다!')
    : '맞춤 서류 체크리스트 링크가 복사되었습니다!';
  var manual = function () { window.prompt('URL', url.toString()); };
  if (!navigator.clipboard || !navigator.clipboard.writeText) return manual();
  navigator.clipboard.writeText(url.toString()).then(function () {
    window.alert(alertMsg);
  }, manual);
});
// Operator Mode Toggle
$('operator-mode-toggle').addEventListener('click', function () {
  toggleOperatorMode();
});

// A direct selection invalidates the old guided context, not the user's
// saved progress. Preserve the list focus and avoid reopening the old
// scenario on reload, even when session storage has been disabled.
function applyProcedureFilter(value, anchor) {
  var top = anchor?.getBoundingClientRect().top;
  state.procedure = value;
  state.limit = 30;
  if (state.step>1) setStep(1,true);
  if (!state.preview && !state.operator_mode) {
    var url = new URL(location.href);
    ['procedure','proc','status','code','scenario','office'].forEach(function (key) { url.searchParams.delete(key); });
    try { history.replaceState(history.state,'',url.href); } catch { /* Optional on a restricted device. */ }
    rememberStep(true);
  }
  render();
  // The guided view above this radio can shrink by a whole checklist.
  // Compensate only for the movement Safari/Chromium did not anchor.
  if (anchor) {
    var shift = anchor.getBoundingClientRect().top - top;
    if (Math.abs(shift)>1) window.scrollBy({top:shift,behavior:'instant'});
  }
}

// Direct filters
document.querySelectorAll('[name="procedure"]').forEach(function (input) {
  input.addEventListener('change', function () {
    if (!input.checked) return;
    applyProcedureFilter(input.value, input);
  });
});

$('query').addEventListener('input', function (e) {
  state.query = e.target.value;
  state.limit = 30;
  render();
});

$('office').addEventListener('change', function (e) {
  state.office = e.target.value;
  state.limit = 30;
  if ($('checklist-office-select')) $('checklist-office-select').value = e.target.value;
  render();
  if (state.step === 4 && state.selected_item) {
    renderOfficeDifferences(state.selected_item);
  }
});

$('reset').addEventListener('click', function () {
  listOrigins = [];
  state.query = '';
  state.office = '';
  $('query').value = '';
  $('office').value = '';
  if ($('checklist-office-select')) $('checklist-office-select').value = '';
  var rad = document.querySelector('[name="procedure"][value="extension"]');
  if (rad) rad.checked = true;
  applyProcedureFilter('extension');
  $('query').focus();
});

$('show-more').addEventListener('click', function () {
  var start = state.limit;
  state.limit += 30;
  render(start);
  var first = $('cards').children[start];
  if (first) {
    first.querySelector('summary')?.focus({preventScroll:true});
    first.scrollIntoView({block:'nearest',behavior:'instant'});
  }
});

$('draft-toggle').addEventListener('click', function () {
  var p = $('draft-info');
  p.hidden = !p.hidden;
  this.setAttribute('aria-expanded', String(!p.hidden));
  if (!p.hidden) p.scrollIntoView({ block: 'nearest' });
});

$('edit-scope').addEventListener('change', toggleScope);
$('edit-office').addEventListener('change', toggleScope);
$('edit-form').addEventListener('input', updateEditorDiff);
$('edit-cancel').addEventListener('click', function () {
  if (typeof $('edit-dialog').close === 'function') $('edit-dialog').close();
  else $('edit-dialog').removeAttribute('open');
});
$('edit-form').addEventListener('submit', saveDraft);
$('export-drafts').addEventListener('click', exportNational);
$('export-office-drafts').addEventListener('click', exportOffice);

// Back/Forward should not change the language on the next reload.
function rememberLocale(lang, existingOnly) {
  if (state.operator_mode || state.preview) return;
  var url = new URL(location.href);
  if (url.searchParams.get('lang') === lang || (existingOnly && !url.searchParams.has('lang'))) return;
  url.searchParams.set('lang', lang);
  try { history.replaceState(history.state, '', url.href); } catch { /* The UI can still switch. */ }
}
$('lang-select').addEventListener('change', function (e) {
  var newLang = e.target.value;
  rememberLocale(newLang);
  if (window.VisableI18n) {
    window.VisableI18n.setLocale(newLang);
  } else {
    updateLanguage(newLang);
  }
});

window.addEventListener('visable-language-changed', function (e) {
  var newLocale = (e.detail && e.detail.locale) ? e.detail.locale : (window.VisableI18n ? window.VisableI18n.getLocale() : 'ko');
  if (newLocale !== state.lang) {
    updateLanguage(newLocale);
  }
});

var api = {
  findDocumentAliases: findDocumentAliases,
  filterStatusCandidatesByQuery: filterStatusCandidatesByQuery,
  searchChecklistsByDocQuery: searchChecklistsByDocQuery,
  getVisaInfo: getVisaInfo,
  VISA_DESCRIPTIONS: VISA_DESCRIPTIONS,
  DOCUMENT_ALIASES: DOCUMENT_ALIASES
};
if (typeof window !== 'undefined') {
  window.VisableChecklistSearch = api;
}
if (typeof globalThis !== 'undefined') {
  globalThis.VisableChecklistSearch = api;
}

window.__VISABLE_INTERNALS = {
  splitParenSafe: splitParenSafe,
  parseRequiredDocsStructured: parseRequiredDocsStructured,
  canonicalChecklistApplicationFormText: canonicalChecklistApplicationFormText,
  getVisaInfo: getVisaInfo,
  updateLanguage: updateLanguage,
  findDocumentAliases: findDocumentAliases,
  filterStatusCandidatesByQuery: filterStatusCandidatesByQuery,
  searchChecklistsByDocQuery: searchChecklistsByDocQuery,
  VISA_DESCRIPTIONS: VISA_DESCRIPTIONS,
  DOCUMENT_ALIASES: DOCUMENT_ALIASES,
  state: state
};

// The CLI benchmarks evaluate the pure search helpers with no browser page.
if (document.documentElement) load();
})();
