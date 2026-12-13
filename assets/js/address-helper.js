(()=>{"use strict";
/* Visable Address Helper — ported from club-paradiso/jusoyuno app.js when
   JUSOYUNO was folded into Visable as a tool. Changes vs the original:
   - official search calls /api/address/search (Visable api/<domain>/<action> layout)
   - the optional Azure handwriting block is NOT ported (separate, paid, consent-gated)
   - default UI language is Korean (Visable convention), ?lang= wins when supported */
const EN={hero:"Can't write your address in Korean? Scan the document, check the official record, and write it yourself. No guessing, no hand-offs.",privacyBadge:"Photo stays on your device",noLogin:"No account needed",sectionTitle:"Find your Korean address",sectionSubtitle:"Take a photo of the address area, or type an address to search.",step1:"Read your document",step2:"Check & write it",noticeTitle:"Only the address, please.",noticeText:"Cover names, ID numbers, contract amounts, and signatures. Photograph just the address area.",upload:"Take photo / choose image",uploadHint:"JPG, PNG, WebP · 12 MB max · processed on-device",cropHint:"Move the orange selection over the address. Drag its corner to resize.",recognize:"Recognize address",remove:"Remove image",or:"OR TYPE IT",addressLabel:"Korean address or building name",searchHint:"You can edit any text recognized from your photo.",searchBtn:"Search official address",emptyTitle:"Your address appears here.",emptyText:"Search, select the matching official address, and check the building and unit numbers.",official:"OFFICIAL BASE ADDRESS",copyKo:"Copy Korean",copyEn:"Copy English",unitLabel:"Building / apartment / unit (if applicable)",unitNotice:"You enter and verify this yourself. It is not checked by official address search.",copyCombined:"Copy address + unit",startOver:"Start over",warning:"This tool does not verify residence, ownership, or document authenticity. Review and write your own application.",manualTitle:"Official search isn't connected yet.",manualHelp:"An API key is required. You may copy recognized text after checking it; OCR text is never an official result.",copyInput:"Copy my text (unverified)",officialLink:"Official address site ↗",qa1:"Photos stay local",qa1t:"OCR runs on your device. Language files may download from third-party CDNs.",qa2:"Only address queries leave the browser",qa2t:"With official lookup enabled, the address keyword is sent to the official API. Never include private identifiers.",qa3:"You're in control",qa3t:"An address record cannot prove your residence. Always verify your building and unit.",working:"Recognizing the selected area on this device…",success:"Text recognized. Check and correct it before searching.",imageError:"Select a JPG, PNG or WebP under 12 MB.",ocrError:"Could not recognize text. Please type the address manually.",enter:"Enter an address or building name first.",searching:"Checking official address records…",none:"No matches. Try a different address or building name.",select:"Select the matching address below.",unavailable:"Official address search is not configured yet.",network:"Could not connect to official address search.",copied:"Copied.",copyError:"Copy failed. Select and copy the text manually.",sensitive:"Remove personal identifiers such as phone numbers, identity numbers, or emails before searching.",authProblem:"Official address API key is invalid or expired. An administrator must check the search-API key.",queryRejected:"The official service rejected this search term. Try a more precise road name and building number.",timeout:"The address service timed out. Please retry.",providerError:"Official address search is temporarily unavailable. Try again or use the official website.",postal:"Postal code",rateLimited:"Too many searches. Please wait a moment and try again."};
const KO={hero:"한국어 주소를 적기 어렵나요? 서류의 주소를 촬영하고 공식 주소와 대조한 뒤 본인이 직접 작성하세요.",privacyBadge:"사진은 기기에서만 처리",noLogin:"회원가입 불필요",sectionTitle:"한국어 주소 찾기",sectionSubtitle:"서류의 주소 부분만 촬영하거나 직접 검색하세요.",step1:"서류에서 주소 읽기",step2:"확인하고 직접 작성하기",noticeTitle:"주소 부분만 촬영하세요.",noticeText:"이름, 등록번호, 계약금액, 서명은 가리고 주소 부분만 촬영하세요.",upload:"사진 촬영 / 이미지 선택",uploadHint:"JPG, PNG, WebP · 최대 12MB · 기기 내부 처리",cropHint:"주황색 영역을 주소 위로 이동하고 모서리를 끌어 크기를 조절하세요.",recognize:"주소 인식하기",remove:"사진 삭제",or:"또는 직접 입력",addressLabel:"한국어 주소 또는 건물명",searchHint:"인식된 글자는 검색 전에 수정할 수 있어요.",searchBtn:"공식 주소 검색",emptyTitle:"검색한 주소가 여기에 표시됩니다.",emptyText:"검색 후 일치하는 공식 주소를 선택하고 건물번호 및 동·호수를 확인하세요.",official:"공식 기본주소",copyKo:"한글 주소 복사",copyEn:"영문 주소 복사",unitLabel:"동·호수 또는 상세주소 (해당 시)",unitNotice:"상세주소는 본인이 직접 확인하세요. 공식 검색으로 확인한 정보가 아닙니다.",copyCombined:"주소 + 상세주소 복사",startOver:"처음부터",warning:"이 도구는 실제 거주 사실, 소유권 또는 서류 진위를 확인하지 않습니다. 신청서는 본인이 확인하고 직접 작성해야 합니다.",manualTitle:"공식 주소 검색 연결이 필요합니다.",manualHelp:"실시간 검색에는 API 승인키가 필요합니다. OCR 결과는 공식 주소가 아니니 확인한 뒤 복사하세요.",copyInput:"입력 주소 복사 (미검증)",officialLink:"공식 주소 사이트 ↗",qa1:"사진은 기기에만 남습니다",qa1t:"OCR은 브라우저에서 실행됩니다. 인식에 필요한 파일은 외부 CDN에서 다운로드될 수 있습니다.",qa2:"주소 검색어만 전송합니다",qa2t:"공식 검색을 설정하면 주소 검색어만 주소 API로 전달됩니다. 개인정보는 입력하지 마세요.",qa3:"최종 확인은 본인이",qa3t:"기본주소 결과는 거주 사실의 증명이 아닙니다. 동·호수도 직접 확인하세요.",working:"기기에서 주소 영역을 인식하는 중…",success:"인식 완료. 확인·수정한 뒤 검색하세요.",imageError:"12MB 이하 JPG, PNG, WebP 파일을 사용하세요.",ocrError:"인식에 실패했습니다. 주소를 직접 입력하세요.",enter:"주소 또는 건물명을 먼저 입력하세요.",searching:"공식 주소 정보 확인 중…",none:"검색 결과가 없습니다. 주소를 수정해 보세요.",select:"아래에서 일치하는 주소를 선택하세요.",unavailable:"공식 주소 검색 기능이 아직 설정되지 않았습니다.",network:"주소 검색 서비스에 연결할 수 없습니다.",copied:"복사했습니다.",copyError:"복사 실패. 직접 선택해 복사하세요.",sensitive:"전화번호, 주민·외국인등록번호, 이메일 등 개인정보를 삭제하고 주소만 검색하세요.",authProblem:"공식 주소 검색 API의 승인키가 잘못되었거나 만료되었습니다. 관리자에게 알려주세요.",queryRejected:"공식 주소 검색 서비스에서 검색어를 거부했습니다. 도로명과 건물번호를 확인하세요.",timeout:"주소 검색 시간이 초과됐습니다. 다시 시도해 주세요.",providerError:"공식 주소 검색 서비스를 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.",postal:"우편번호",rateLimited:"검색 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요."};
const ZH={hero:"不会填写韩文地址？拍摄地址部分、查询官方记录，然后自行填写。",privacyBadge:"照片仅在设备上处理",noLogin:"无需注册",sectionTitle:"查找韩文地址",sectionSubtitle:"拍摄文件中的地址，或直接输入地址。",step1:"识别文件地址",step2:"核对并自行填写",noticeTitle:"只拍摄地址部分",noticeText:"请遮盖姓名、证件号码、合同金额和签名。",upload:"拍照 / 选择图片",uploadHint:"JPG、PNG、WebP · 最大12MB",cropHint:"将橙色框移到地址上，拖动右下角调整大小。",recognize:"识别地址",remove:"移除图片",or:"或手动输入",addressLabel:"韩文地址或建筑物名称",searchHint:"识别结果可编辑。",searchBtn:"查询官方地址",emptyTitle:"地址将显示在这里",emptyText:"选择相符地址，并核对楼栋和房间号。",official:"官方基础地址",copyKo:"复制韩文地址",copyEn:"复制英文地址",unitLabel:"楼栋及房号（如有）",unitNotice:"需自行确认；该信息未经官方查询验证。",copyCombined:"复制地址及房号",startOver:"重新开始",warning:"本工具不能验证居住事实、所有权或文件真实性。请自行核对并填写申请表。",manualTitle:"官方查询尚未连接",manualHelp:"实时查询需要API密钥。OCR内容不属于已验证的官方结果。",copyInput:"复制输入内容（未经验证）",officialLink:"打开官方地址网站 ↗",qa1:"照片保留在设备上",qa1t:"OCR在浏览器运行，语言文件可能从第三方CDN下载。",qa2:"仅发送地址搜索词",qa2t:"启用查询后仅发送地址搜索词，勿输入个人识别号码。",qa3:"请自行确认",qa3t:"基础地址不能证明居住事实，请自行确认房号。",working:"正在本机识别…",success:"识别完成，请检查。",imageError:"请选择12MB以下的JPG/PNG/WebP。",ocrError:"识别失败，请手动输入。",enter:"请先输入地址。",searching:"正在查询官方地址…",none:"没有匹配结果。",select:"请选择相符的地址。",unavailable:"官方查询尚未配置。",network:"无法连接地址服务。",copied:"已复制。",copyError:"复制失败。",sensitive:"请删除电话号码、身份证号码或电子邮箱，只搜索地址。",postal:"邮政编码",authProblem:"官方地址 API 密钥无效或已过期，请联系管理员检查搜索 API 密钥。",queryRejected:"官方服务拒绝了该搜索词，请使用更准确的道路名和建筑物编号。",timeout:"地址服务超时，请重试。",providerError:"官方地址搜索暂时不可用，请稍后重试。",rateLimited:"搜索次数过多，请稍候再试。"};
const VI={hero:"Khó viết địa chỉ bằng tiếng Hàn? Chụp phần địa chỉ, tra cứu chính thức và tự điền.",privacyBadge:"Ảnh xử lý trên thiết bị",noLogin:"Không cần tài khoản",sectionTitle:"Tìm địa chỉ tiếng Hàn",sectionSubtitle:"Chụp phần địa chỉ hoặc nhập để tìm.",step1:"Đọc địa chỉ trên giấy tờ",step2:"Kiểm tra và tự điền",noticeTitle:"Chỉ chụp phần địa chỉ",noticeText:"Che tên, mã số giấy tờ, số tiền và chữ ký.",upload:"Chụp / chọn ảnh",uploadHint:"JPG, PNG, WebP · tối đa 12MB",cropHint:"Kéo khung cam đến địa chỉ; kéo góc để thay đổi kích thước.",recognize:"Nhận dạng địa chỉ",remove:"Xóa ảnh",or:"HOẶC NHẬP",addressLabel:"Địa chỉ hoặc tên tòa nhà bằng tiếng Hàn",searchHint:"Có thể sửa văn bản nhận dạng.",searchBtn:"Tìm địa chỉ chính thức",emptyTitle:"Địa chỉ sẽ hiển thị ở đây",emptyText:"Chọn địa chỉ phù hợp và kiểm tra số tòa, số phòng.",official:"ĐỊA CHỈ CƠ BẢN CHÍNH THỨC",copyKo:"Sao chép tiếng Hàn",copyEn:"Sao chép tiếng Anh",unitLabel:"Tòa / số phòng (nếu có)",unitNotice:"Bạn cần tự xác minh phần này.",copyCombined:"Sao chép địa chỉ + phòng",startOver:"Bắt đầu lại",warning:"Công cụ không xác minh nơi cư trú, sở hữu hay giấy tờ. Tự kiểm tra và điền đơn.",manualTitle:"Chưa kết nối tìm kiếm chính thức",manualHelp:"Cần khóa API. Kết quả OCR chưa được xác minh.",copyInput:"Sao chép văn bản (chưa xác minh)",officialLink:"Trang địa chỉ chính thức ↗",qa1:"Ảnh ở trên thiết bị",qa1t:"OCR chạy trong trình duyệt; dữ liệu ngôn ngữ có thể tải từ CDN.",qa2:"Chỉ gửi từ khóa địa chỉ",qa2t:"Không nhập số định danh cá nhân.",qa3:"Bạn tự xác nhận",qa3t:"Địa chỉ cơ bản không chứng minh cư trú. Hãy xác nhận số phòng.",working:"Đang nhận dạng trên thiết bị…",success:"Đã nhận dạng. Hãy kiểm tra.",imageError:"Chọn JPG/PNG/WebP dưới 12MB.",ocrError:"Không thể nhận dạng. Hãy nhập thủ công.",enter:"Vui lòng nhập địa chỉ.",searching:"Đang tra cứu…",none:"Không có kết quả.",select:"Chọn địa chỉ phù hợp.",unavailable:"Chưa cấu hình tra cứu chính thức.",network:"Không thể kết nối dịch vụ.",copied:"Đã sao chép.",copyError:"Sao chép thất bại.",sensitive:"Vui lòng xóa số điện thoại, số định danh hoặc email. Chỉ tìm địa chỉ.",postal:"Mã bưu chính",authProblem:"Khóa API địa chỉ chính thức không hợp lệ hoặc đã hết hạn. Quản trị viên cần kiểm tra khóa API tìm kiếm.",queryRejected:"Dịch vụ chính thức đã từ chối từ khóa này. Hãy dùng tên đường và số tòa chính xác hơn.",timeout:"Dịch vụ địa chỉ đã hết thời gian chờ. Vui lòng thử lại.",providerError:"Tìm kiếm địa chỉ chính thức tạm thời không khả dụng. Hãy thử lại sau.",rateLimited:"Quá nhiều lượt tìm kiếm. Vui lòng đợi một lát rồi thử lại."};
const ID={hero:"Sulit menulis alamat Korea? Foto bagian alamat, cocokkan data resmi, lalu isi sendiri.",privacyBadge:"Foto tetap di perangkat",noLogin:"Tanpa akun",sectionTitle:"Cari alamat Korea",sectionSubtitle:"Foto bagian alamat atau ketik untuk mencari.",step1:"Baca alamat dokumen",step2:"Periksa & isi sendiri",noticeTitle:"Foto bagian alamat saja",noticeText:"Tutupi nama, nomor identitas, nilai kontrak, dan tanda tangan.",upload:"Ambil / pilih foto",uploadHint:"JPG, PNG, WebP · maks. 12MB",cropHint:"Geser kotak jingga ke alamat. Seret sudut untuk mengubah ukuran.",recognize:"Kenali alamat",remove:"Hapus foto",or:"ATAU KETIK",addressLabel:"Alamat atau nama gedung (Korea)",searchHint:"Teks hasil pengenalan bisa diedit.",searchBtn:"Cari alamat resmi",emptyTitle:"Alamat muncul di sini",emptyText:"Pilih alamat yang sesuai dan periksa nomor gedung serta kamar.",official:"ALAMAT DASAR RESMI",copyKo:"Salin Korea",copyEn:"Salin Inggris",unitLabel:"Gedung / kamar (jika ada)",unitNotice:"Anda wajib memverifikasi sendiri informasi ini.",copyCombined:"Salin alamat + kamar",startOver:"Mulai ulang",warning:"Alat ini tidak membuktikan tempat tinggal, kepemilikan, atau keaslian dokumen. Periksa formulir sendiri.",manualTitle:"Pencarian resmi belum terhubung",manualHelp:"Diperlukan kunci API. Teks OCR belum diverifikasi.",copyInput:"Salin teks (belum diverifikasi)",officialLink:"Situs alamat resmi ↗",qa1:"Foto tetap lokal",qa1t:"OCR berjalan di browser; berkas bahasa dapat diunduh dari CDN.",qa2:"Hanya kata pencarian dikirim",qa2t:"Jangan masukkan nama atau nomor identitas.",qa3:"Periksa sendiri",qa3t:"Alamat dasar tidak membuktikan tempat tinggal. Periksa nomor unit.",working:"Mengenali pada perangkat…",success:"Teks dikenali. Periksa kembali.",imageError:"Gunakan JPG/PNG/WebP di bawah 12MB.",ocrError:"Pengenalan gagal. Ketik manual.",enter:"Masukkan alamat dulu.",searching:"Mencari alamat resmi…",none:"Tidak ada hasil.",select:"Pilih alamat yang cocok.",unavailable:"Pencarian resmi belum dikonfigurasi.",network:"Layanan alamat tidak tersedia.",copied:"Tersalin.",copyError:"Gagal menyalin.",sensitive:"Hapus nomor telepon, nomor identitas, atau email sebelum mencari alamat.",postal:"Kode pos",authProblem:"Kunci API alamat resmi tidak valid atau kedaluwarsa. Admin perlu memeriksa kunci API pencarian.",queryRejected:"Layanan resmi menolak kata pencarian ini. Gunakan nama jalan dan nomor gedung yang lebih tepat.",timeout:"Layanan alamat kehabisan waktu. Silakan coba lagi.",providerError:"Pencarian alamat resmi sementara tidak tersedia. Coba lagi nanti.",rateLimited:"Terlalu banyak pencarian. Tunggu sebentar lalu coba lagi."};
const HI={hero:"कोरियाई पता लिखना कठिन है? पते की फ़ोटो लें, आधिकारिक रिकॉर्ड जाँचें और खुद फ़ॉर्म भरें।",privacyBadge:"फ़ोटो आपके डिवाइस पर",noLogin:"खाते की ज़रूरत नहीं",sectionTitle:"कोरियाई पता खोजें",sectionSubtitle:"पते की फ़ोटो लें या पता टाइप करें।",step1:"दस्तावेज़ से पता पढ़ें",step2:"जाँचें और स्वयं लिखें",noticeTitle:"सिर्फ पते की फ़ोटो लें",noticeText:"नाम, पहचान नंबर, रकम और हस्ताक्षर ढकें।",upload:"फ़ोटो लें / चुनें",uploadHint:"JPG, PNG, WebP · अधिकतम 12MB",cropHint:"नारंगी चयन पते पर रखें और कोने से आकार बदलें।",recognize:"पता पहचानें",remove:"फ़ोटो हटाएँ",or:"या टाइप करें",addressLabel:"कोरियाई पता या भवन का नाम",searchHint:"पहचाने गए पाठ को सुधार सकते हैं।",searchBtn:"आधिकारिक पता खोजें",emptyTitle:"पता यहाँ दिखेगा",emptyText:"सही पता चुनें और भवन एवं कमरे का नंबर जाँचें।",official:"आधिकारिक मूल पता",copyKo:"कोरियाई कॉपी",copyEn:"अंग्रेज़ी कॉपी",unitLabel:"भवन / कमरा (यदि हो)",unitNotice:"इसे स्वयं सत्यापित करें।",copyCombined:"पता + कमरा कॉपी",startOver:"फिर से शुरू करें",warning:"यह उपकरण निवास, स्वामित्व या दस्तावेज़ की प्रामाणिकता प्रमाणित नहीं करता। आवेदन स्वयं जाँचें।",manualTitle:"आधिकारिक खोज अभी जुड़ी नहीं है",manualHelp:"API कुंजी चाहिए। OCR पाठ सत्यापित नहीं है।",copyInput:"असत्यापित पाठ कॉपी",officialLink:"आधिकारिक पता साइट ↗",qa1:"फ़ोटो स्थानीय रहती है",qa1t:"OCR ब्राउज़र में चलता है; भाषा फ़ाइलें CDN से आ सकती हैं।",qa2:"केवल पता खोज भेजी जाती है",qa2t:"व्यक्तिगत पहचान संख्या न लिखें।",qa3:"अंतिम पुष्टि स्वयं करें",qa3t:"मूल पता निवास का प्रमाण नहीं है। कमरे का नंबर जाँचें।",working:"डिवाइस पर पहचान जारी…",success:"पाठ पहचाना गया। जाँचें।",imageError:"12MB से छोटी JPG/PNG/WebP फ़ाइल चुनें।",ocrError:"पहचान विफल। पता टाइप करें।",enter:"पहले पता लिखें।",searching:"पता खोज रहे हैं…",none:"कोई परिणाम नहीं।",select:"मिलता पता चुनें।",unavailable:"आधिकारिक खोज उपलब्ध नहीं है।",network:"पता सेवा से नहीं जुड़ सका।",copied:"कॉपी हो गया।",copyError:"कॉपी विफल।",sensitive:"खोजने से पहले फ़ोन नंबर, पहचान संख्या और ईमेल हटाएँ।",postal:"पिन कोड",authProblem:"आधिकारिक पता API कुंजी अमान्य या समाप्त है। व्यवस्थापक को खोज API कुंजी जाँचनी होगी।",queryRejected:"आधिकारिक सेवा ने यह खोज शब्द अस्वीकार किया। अधिक सटीक सड़क नाम और भवन नंबर आज़माएँ।",timeout:"पता सेवा का समय समाप्त। कृपया फिर से प्रयास करें।",providerError:"आधिकारिक पता खोज अस्थायी रूप से उपलब्ध नहीं है। बाद में फिर प्रयास करें।",rateLimited:"बहुत अधिक खोजें। कृपया थोड़ी देर प्रतीक्षा करके फिर प्रयास करें।"};
const dict={en:EN,ko:KO,zh:ZH,vi:VI,id:ID,hi:HI};
const OCR_COPY={"en":{"ocrCandidatesTitle":"Possible address readings (NOT VERIFIED)","ocrHint":"Handwriting and faint text can be misread. Choose or edit an option, then check against official address records.","ocrOption":"Use this reading","ocrNoCandidates":"We could not reliably read an address. Try a clearer, closer photo or type it.","ocrLowConfidence":"Low-confidence reading. Carefully correct errors before searching.","ocrProgress":"Reading locally, pass","ocrNotVerified":"OCR guesses are not official address verification.","ocrNewImage":"Image updated. Run recognition again.","ocrImageDecodeError":"This image cannot be opened on your device. Try JPEG, PNG or WebP."},"ko":{"ocrCandidatesTitle":"주소 인식 후보 (미검증)","ocrHint":"악필·흐린 글씨는 잘못 인식될 수 있습니다. 후보를 선택하거나 수정한 뒤 공식 주소를 검색하세요.","ocrOption":"이 후보 사용","ocrNoCandidates":"주소를 충분히 인식하지 못했습니다. 주소 부분을 더 크게 다시 촬영하거나 직접 입력하세요.","ocrLowConfidence":"정확도가 낮은 후보입니다. 검색 전 오타를 꼭 수정하세요.","ocrProgress":"기기 내부 인식 중 · 단계","ocrNotVerified":"OCR 후보는 공식 주소 확인 결과가 아닙니다.","ocrNewImage":"사진이 변경됐습니다. 다시 인식하세요.","ocrImageDecodeError":"기기에서 이미지를 열 수 없습니다. JPEG·PNG·WebP로 다시 시도하세요."},"zh":{"ocrCandidatesTitle":"可能的地址识别结果（未经验证）","ocrHint":"潦草手写和模糊文字可能识别错误。请选择并修改，再查询官方地址。","ocrOption":"使用此结果","ocrNoCandidates":"无法可靠识别地址。请拍摄更清晰的近照或手动输入。","ocrLowConfidence":"识别可信度较低，请仔细核对。","ocrProgress":"本地识别，第","ocrNotVerified":"OCR识别不等于官方地址核实。","ocrNewImage":"图片已更换，请重新识别。","ocrImageDecodeError":"无法打开此图片。请使用 JPEG、PNG 或 WebP。"},"vi":{"ocrCandidatesTitle":"Các địa chỉ nhận dạng được (CHƯA XÁC MINH)","ocrHint":"Chữ viết tay và ảnh mờ dễ bị đọc sai. Chọn hoặc sửa trước khi tra cứu chính thức.","ocrOption":"Dùng kết quả này","ocrNoCandidates":"Không đọc được địa chỉ rõ ràng. Hãy chụp gần hơn hoặc nhập thủ công.","ocrLowConfidence":"Độ tin cậy thấp. Kiểm tra kỹ trước khi tìm.","ocrProgress":"Nhận dạng trên máy, lượt","ocrNotVerified":"Kết quả OCR không phải xác minh địa chỉ chính thức.","ocrNewImage":"Ảnh đã thay đổi. Vui lòng nhận dạng lại.","ocrImageDecodeError":"Không mở được ảnh. Hãy thử JPEG, PNG hoặc WebP."},"id":{"ocrCandidatesTitle":"Kemungkinan hasil baca alamat (BELUM DIVERIFIKASI)","ocrHint":"Tulisan tangan dan foto buram mudah salah dibaca. Pilih atau perbaiki sebelum mencari alamat resmi.","ocrOption":"Gunakan hasil ini","ocrNoCandidates":"Alamat tidak terbaca dengan yakin. Ambil foto lebih dekat atau ketik sendiri.","ocrLowConfidence":"Keyakinan rendah. Periksa dan perbaiki.","ocrProgress":"Membaca secara lokal, tahap","ocrNotVerified":"Hasil OCR bukan verifikasi alamat resmi.","ocrNewImage":"Foto berubah. Jalankan OCR lagi.","ocrImageDecodeError":"Gambar tidak dapat dibuka. Gunakan JPEG, PNG, atau WebP."},"hi":{"ocrCandidatesTitle":"संभावित पता पहचान (असत्यापित)","ocrHint":"अस्पष्ट हस्तलिपि गलत पढ़ी जा सकती है। आधिकारिक खोज से पहले चुनें या सुधारें।","ocrOption":"यह पाठ उपयोग करें","ocrNoCandidates":"पता स्पष्ट नहीं पढ़ा जा सका। पास से फ़ोटो लें या लिखें।","ocrLowConfidence":"विश्वास कम है। खोजने से पहले सावधानी से जाँचें।","ocrProgress":"डिवाइस पर पढ़ना, चरण","ocrNotVerified":"OCR परिणाम आधिकारिक पता सत्यापन नहीं है।","ocrNewImage":"फ़ोटो बदली गई। फिर से पहचानें।","ocrImageDecodeError":"छवि नहीं खुल सकी। JPEG, PNG या WebP आज़माएँ।"}};
for(const language of Object.keys(OCR_COPY))OCR_COPY[language].galleryLabel={en:"Choose from photos instead",ko:"사진 보관함에서 선택",zh:"从相册选择",vi:"Chọn từ thư viện ảnh",id:"Pilih dari galeri",hi:"फ़ोटो गैलरी से चुनें"}[language];
for(const language of Object.keys(OCR_COPY))OCR_COPY[language].matchCheck={en:"One official address matched your photo. Check it against your document.",ko:"사진과 일치하는 공식 주소 1건을 찾았습니다. 서류와 같은지 확인하세요.",zh:"找到1个与照片匹配的官方地址，请与文件核对。",vi:"Tìm thấy 1 địa chỉ chính thức khớp với ảnh. Hãy đối chiếu với giấy tờ.",id:"Ditemukan 1 alamat resmi yang cocok. Cocokkan dengan dokumen Anda.",hi:"फ़ोटो से मेल खाता 1 आधिकारिक पता मिला। अपने दस्तावेज़ से मिलाएँ।"}[language];
for(const language of Object.keys(OCR_COPY))OCR_COPY[language].ocrLoading={en:"Preparing the Korean text reader (first time only, a few MB)",ko:"한국어 인식 엔진 준비 중 (처음 한 번만, 몇 MB)",zh:"正在准备韩文识别引擎（仅首次，约几MB）",vi:"Đang chuẩn bị bộ đọc tiếng Hàn (chỉ lần đầu, vài MB)",id:"Menyiapkan pembaca teks Korea (hanya pertama kali, beberapa MB)",hi:"कोरियाई टेक्स्ट रीडर तैयार हो रहा है (केवल पहली बार, कुछ MB)"}[language];
const extras={
 en:['Copy postal code','Copy lot address','Choose another result','Lot address','Check the recognized text. Remove any unit number before searching.','Enter the street or building only, without an apartment or unit number.'],
 ko:['우편번호 복사','지번주소 복사','다른 결과 선택','지번주소','인식한 내용을 확인하고 동·호수를 지운 뒤 검색하세요.','동·호수는 제외하고 도로명과 건물번호 또는 건물명만 입력하세요.'],
 zh:['复制邮编','复制地号地址','选择其他结果','地号地址','请核对识别内容，删除楼栋和房号后再搜索。','只输入道路名与门牌号或建筑名称，不要输入楼栋或房号。'],
 vi:['Sao chép mã bưu chính','Sao chép địa chỉ lô đất','Chọn kết quả khác','Địa chỉ lô đất','Kiểm tra văn bản đã nhận dạng và xóa số căn hộ trước khi tìm.','Chỉ nhập đường hoặc tòa nhà, không nhập số căn hộ.'],
 id:['Salin kode pos','Salin alamat persil','Pilih hasil lain','Alamat persil','Periksa teks hasil pemindaian dan hapus nomor unit sebelum mencari.','Masukkan jalan atau gedung saja, tanpa nomor unit.'],
 hi:['पिन कोड कॉपी करें','प्लॉट का पता कॉपी करें','दूसरा परिणाम चुनें','प्लॉट का पता','पहचाना गया पाठ जाँचें और खोज से पहले फ़्लैट नंबर हटाएँ।','केवल सड़क या भवन का नाम दर्ज करें, फ़्लैट नंबर नहीं।']
};
for(const [locale,words] of Object.entries(extras)){
 ["copyZip","copyLot","otherMatches","lot","reviewScan","unitOnly"].forEach((key,i)=>{dict[locale][key]=words[i];});
}
const $=id=>document.getElementById(id);
const requestedLang=new URLSearchParams(location.search).get("lang");
let lang="ko",selected=null,photoURL=null,drag=null;
const t=k=>(OCR_COPY[lang]&&OCR_COPY[lang][k])||(dict[lang]&&dict[lang][k])||EN[k]||k;
function translate(){document.documentElement.lang=lang;keys.textContent=hints[lang]||hints.en;crop.setAttribute("aria-label",t("cropHint"));document.querySelectorAll("[data-i18n]").forEach(n=>n.textContent=t(n.dataset.i18n));if(scanResults?.length)showOcrCandidates(scanResults);if(selected)writeAddress(selected);}
if(requestedLang&&Object.prototype.hasOwnProperty.call(dict,requestedLang))lang=requestedLang;
if(requestedLang==="zh-CN"||requestedLang==="zh-TW")lang="zh";
$("language").addEventListener("change",e=>{lang=e.target.value;translate();});
function status(id,value,kind=""){const el=$(id);el.hidden=!value;el.textContent=value||"";el.className="status"+(kind?" "+kind:"");}

let scanResults=[],ocrGeneration=0;
let lookupVersion=0, pendingLookup=null;
function invalidateLookup(){
 lookupVersion++;
 pendingLookup?.abort();
 pendingLookup=null;
 $("search").disabled=false;
 $("search").removeAttribute("aria-busy");
 clear();
 status("searchStatus","");
}
$("keyword").addEventListener("input",()=>{
 // A manual correction wins over both an outstanding scan and an HTTP response.
 ocrGeneration++;
 invalidateLookup();
 if($("runOcr").disabled)status("ocrStatus","");
});
function resetPhoto(){
 invalidateLookup();
 ocrGeneration++;
 if(photoURL){URL.revokeObjectURL(photoURL);photoURL=null;}
 $("previewArea").hidden=true;$("photo").value="";$("galleryPhoto").value="";
 $("previewImage").removeAttribute("src");
 $("ocrCandidates").replaceChildren();$("ocrCandidates").hidden=true;
 scanResults=[];status("ocrStatus","");
}
async function installPhoto(file){
 if(!file)return;
 $("photo").value="";$("galleryPhoto").value="";
 const accepted=["image/jpeg","image/png","image/webp","image/heic","image/heif"];
 if(file.type ? !accepted.includes(file.type) : !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name||"")){
  status("ocrStatus",t("imageError"),"error");return;
 }
 if(!file.size||file.size>12*1024*1024){status("ocrStatus",t("imageError"),"error");return;}
 if(typeof URL.createObjectURL!=="function"){status("ocrStatus",t("ocrImageDecodeError"),"error");return;}
 resetPhoto();
 const gen=ocrGeneration;
 const image=$("previewImage");
 try{
  photoURL=URL.createObjectURL(file);
  if(typeof image.decode==="function"){
   image.src=photoURL;
   await image.decode();
  }else{
   await new Promise((resolve,reject)=>{
    image.onload=resolve;image.onerror=reject;image.src=photoURL;
   });
  }
  if(gen!==ocrGeneration)return;
  $("previewArea").hidden=false;
  const selection=$("crop");selection.style.cssText="left:6%;top:22%;width:88%;height:50%";
  status("ocrStatus",t("ocrNewImage"));
  preloadWorker();
 }catch(_){if(gen===ocrGeneration){resetPhoto();status("ocrStatus",t("ocrImageDecodeError"),"error");}}
}
$("photo").addEventListener("change",e=>{void installPhoto(e.target.files[0]);});
// Desktop: drop an image onto the upload area. Same checks as the file picker
// (installPhoto validates type and size); only a single dropped file is accepted.
(function(){
 const zone=document.querySelector("label.upload");if(!zone)return;
 const over=on=>zone.classList.toggle("is-drag",on);
 ["dragenter","dragover"].forEach(ev=>zone.addEventListener(ev,e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes("Files")){e.preventDefault();e.dataTransfer.dropEffect="copy";over(true);}}));
 ["dragleave","dragend"].forEach(ev=>zone.addEventListener(ev,()=>over(false)));
 zone.addEventListener("drop",e=>{
  over(false);
  const files=e.dataTransfer&&e.dataTransfer.files;
  if(!files||!files.length)return;
  e.preventDefault();
  if(files.length===1)void installPhoto(files[0]);
  else status("ocrStatus",t("imageError"),"error");
 });
})();
$("galleryPhoto").addEventListener("change",e=>{void installPhoto(e.target.files[0]);});
$("removePhoto").addEventListener("click",resetPhoto);
const crop=$("crop"),frame=$("imageFrame");
const hints={ko:"방향키로 이동 · Shift와 방향키로 크기 조절",en:"Arrow keys to move · Shift + arrows to resize",zh:"方向键移动 · Shift 加方向键调整大小",vi:"Phím mũi tên để di chuyển · Shift + mũi tên để đổi kích thước",id:"Panah untuk bergerak · Shift + panah untuk mengubah ukuran",hi:"तीर से खिसकाएँ · Shift और तीर से आकार बदलें"};
crop.tabIndex=0;
crop.setAttribute("role","group");
crop.setAttribute("aria-describedby","cropKeys");
const keys=document.createElement("p");
keys.id="cropKeys";keys.className="fine";
frame.after(keys);
crop.addEventListener("keydown",e=>{
 const delta={ArrowUp:[0,-2],ArrowDown:[0,2],ArrowLeft:[-2,0],ArrowRight:[2,0]}[e.key];
 if(!delta||e.altKey||e.ctrlKey||e.metaKey)return;
 e.preventDefault();
 const [dx,dy]=delta;
 const [x,y,w,h]=["left","top","width","height"].map(k=>parseFloat(crop.style[k]));
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 if(e.shiftKey){
  crop.style.width=clamp(w+dx,12,100-x)+"%";
  crop.style.height=clamp(h+dy,10,100-y)+"%";
 }else{
  crop.style.left=clamp(x+dx,0,100-w)+"%";
  crop.style.top=clamp(y+dy,0,100-h)+"%";
 }
});
crop.addEventListener("pointerdown",e=>{
 const r=frame.getBoundingClientRect(),c=crop.getBoundingClientRect();
 drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,left:(c.left-r.left)/r.width*100,top:(c.top-r.top)/r.height*100,w:c.width/r.width*100,h:c.height/r.height*100,resize:e.clientX>=c.right-42&&e.clientY>=c.bottom-42};
 crop.setPointerCapture?.(e.pointerId);e.preventDefault();
});
crop.addEventListener("pointermove",e=>{
 if(!drag||e.pointerId!==drag.pointer)return;
 const r=frame.getBoundingClientRect(),dx=(e.clientX-drag.x)/r.width*100,dy=(e.clientY-drag.y)/r.height*100;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 if(drag.resize){crop.style.width=clamp(drag.w+dx,12,100-drag.left)+"%";crop.style.height=clamp(drag.h+dy,10,100-drag.top)+"%";}
 else{crop.style.left=clamp(drag.left+dx,0,100-drag.w)+"%";crop.style.top=clamp(drag.top+dy,0,100-drag.h)+"%";}
});
["pointerup","pointercancel","lostpointercapture"].forEach(ev=>crop.addEventListener(ev,()=>drag=null));
function imageRegion(){
 const img=$("previewImage");
 const l=Math.max(0,Math.min(100,parseFloat(crop.style.left)||0));
 const top=Math.max(0,Math.min(100,parseFloat(crop.style.top)||0));
 const w=Math.max(1,Math.min(100-l,parseFloat(crop.style.width)||88));
 const h=Math.max(1,Math.min(100-top,parseFloat(crop.style.height)||50));
 const pixelW=Math.max(1,Math.round(img.naturalWidth*w/100));
 const pixelH=Math.max(1,Math.round(img.naturalHeight*h/100));
 // Upscale small address crops before recognition; never exceed mobile memory bounds.
 const wanted=Math.max(1,Math.min(2.1,1100/Math.max(pixelW,pixelH)));
 const ratio=Math.min(wanted,1900/pixelW,1900/pixelH,Math.sqrt(2300000/(pixelW*pixelH)));
 const c=document.createElement("canvas");
 c.width=Math.max(1,Math.round(pixelW*ratio));
 c.height=Math.max(1,Math.round(pixelH*ratio));
 const x=c.getContext("2d",{willReadFrequently:true});
 if(!x)throw Error("Canvas unsupported");
 x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);
 x.drawImage(img,img.naturalWidth*l/100,img.naturalHeight*top/100,pixelW,pixelH,0,0,c.width,c.height);
 return c;
}
function variation(canvas,mode){
 if(mode==="original")return canvas;
 const image=document.createElement("canvas");image.width=canvas.width;image.height=canvas.height;
 const context=image.getContext("2d",{willReadFrequently:true});
 const input=canvas.getContext("2d",{willReadFrequently:true}).getImageData(0,0,canvas.width,canvas.height);
 const output=window.JusoOCRCore.enhancePixels(input.data,canvas.width,canvas.height,mode);
 input.data.set(output);context.putImageData(input,0,0);return image;
}
function showOcrCandidates(items){
 scanResults=items;
 const container=$("ocrCandidates");container.replaceChildren();container.hidden=!items.length;
 if(!items.length)return;
 const title=document.createElement("strong");title.className="ocr-list-title";title.textContent=t("ocrCandidatesTitle");
 const help=document.createElement("p");help.className="fine";help.textContent=t("ocrHint");
 container.append(title,help);
 items.forEach((item,i)=>{
  const button=document.createElement("button");button.type="button";button.className="candidate ocr-candidate";
  const number=document.createElement("span");number.className="candidate-no";number.textContent=String(i+1).padStart(2,"0");
  const word=document.createElement("b");word.textContent=item.text;
  const label=document.createElement("small");label.textContent=t("ocrOption")+(i===0?" · "+t("ocrLowConfidence"):"");
  button.append(number,word,label);
  button.addEventListener("click",()=>{
   invalidateLookup();
   $("keyword").value=item.text;status("ocrStatus",t("ocrNotVerified"),"ok");
   $("keyword").focus();$("keyword").scrollIntoView({block:"center"});
  });
  container.append(button);
 });
}
function candidateFromRecords(records){
 if(!window.JusoOCRCore)throw Error("OCR parser unavailable");
 return window.JusoOCRCore.extractCandidates(records,6);
}
// One shared Korean-only worker: kor+eng doubled both the first download and every pass.
// It starts loading as soon as a photo is chosen and is reused for later scans.
let workerPromise=null,ocrActive=null;
function onOcrProgress(progress){
 if(!ocrActive||ocrActive.gen!==ocrGeneration||progress.status!=="recognizing text")return;
 status("ocrStatus",t("ocrProgress")+" "+ocrActive.pass+"/4 · "+Math.round((progress.progress||0)*100)+"%");
}
let scriptReady;
function loadReader(){
 if(window.Tesseract?.createWorker)return Promise.resolve();
 if(!scriptReady)scriptReady=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=document.querySelector('meta[name="ocr-library"]').content;
  script.crossOrigin='anonymous';script.referrerPolicy='no-referrer';
  const fail=()=>{script.remove();reject(Error('ocr unavailable'));};
  const timer=setTimeout(fail,15000);
  script.onload=()=>{clearTimeout(timer);if(window.Tesseract?.createWorker)resolve();else fail();};
  script.onerror=()=>{clearTimeout(timer);fail();};
  document.head.append(script);
 }).catch(error=>{scriptReady=null;throw error;});
 return scriptReady;
}
function getWorker(){
 if(!workerPromise){
  const loading=loadReader().then(()=>window.Tesseract.createWorker("kor",1,{logger:onOcrProgress}));
  // A worker that fails while loading (e.g. blocked WebAssembly) never settles; give up instead of spinning forever.
  const timeout=new Promise((_,reject)=>setTimeout(()=>reject(Error("OCR engine load timed out")),90000));
  workerPromise=Promise.race([loading,timeout]).catch(error=>{
   workerPromise=null;loading.then(w=>w.terminate()).catch(()=>{});throw error;
  });
 }
 return workerPromise;
}
function preloadWorker(){getWorker().catch(()=>{});}
async function waitForWorker(gen){
 const started=Date.now();
 const tick=()=>{if(gen===ocrGeneration)status("ocrStatus",t("ocrLoading")+" · "+Math.round((Date.now()-started)/1000)+"s");};
 let timer=null;
 const pending=getWorker();
 // Only show the download message when the engine is actually still loading.
 const shown=setTimeout(()=>{tick();timer=setInterval(tick,1000);},150);
 try{return await pending;}finally{clearTimeout(shown);if(timer)clearInterval(timer);}
}
$("runOcr").addEventListener("click",async()=>{
 const btn=$("runOcr"),img=$("previewImage");
 if(!img.naturalWidth||!window.JusoOCRCore){status("ocrStatus",t("ocrError"),"error");return;}
 invalidateLookup();
 const gen=ocrGeneration;btn.disabled=true;$("runOcr").setAttribute("aria-busy","true");
 showOcrCandidates([]);
 let worker=null;
 try{
  const original=imageRegion();
  const passes=["original","sharpen","contrast","binary"],records=[];
  worker=await waitForWorker(gen);
  if(typeof worker.setParameters==="function")await worker.setParameters({tessedit_pageseg_mode:"6",preserve_interword_spaces:"1"});
  for(let i=0;i<passes.length;i++){
   if(gen!==ocrGeneration)break;
   ocrActive={gen,pass:i+1};
   status("ocrStatus",t("ocrProgress")+" "+(i+1)+"/4");
   if(typeof worker.setParameters==="function"&&i===1)await worker.setParameters({tessedit_pageseg_mode:"7"});
   if(typeof worker.setParameters==="function"&&i===2)await worker.setParameters({tessedit_pageseg_mode:"6"});
   const result=await worker.recognize(variation(original,passes[i]));
   records.push({text:result.data.text||"",confidence:result.data.confidence||0,source:passes[i]});
   // Clear printed addresses are done after one pass; extra passes are for faint print and handwriting.
   if(window.JusoOCRCore.isConfidentRead(candidateFromRecords(records)))break;
  }
  if(gen!==ocrGeneration)return;
  const results=candidateFromRecords(records);
  showOcrCandidates(results);
  if(results.length){
   // OCR is local. An actual search requires a separate user action after
   // reviewing the exact text, even on a high-confidence recognition.
   $("keyword").value=results[0].text;
   status("ocrStatus",t("reviewScan"));
   $("keyword").focus();
  }else{
   status("ocrStatus",t("ocrNoCandidates"),"error");
  }
 }catch(_){
  if(gen===ocrGeneration)status("ocrStatus",t("ocrError"),"error");
  // A worker that failed mid-recognition is discarded so the next attempt starts clean.
  if(worker){workerPromise=null;try{await worker.terminate();}catch(_){}}
 }
 finally{
  ocrActive=null;
  btn.disabled=false;btn.removeAttribute("aria-busy");
 }
});
// Manual address entry does not require a worker or language downloads.

function clear(){
 selected=null;
 $("selected").hidden=true;$("candidates").hidden=true;$("candidates").replaceChildren();
 $("manualHelp").hidden=true;$("empty").hidden=false;
 for(const id of ["krResult","enResult","zipResult","extraResult"])$(id).textContent="";
 status("copyStatus","");
}
function writeAddress(result){
 $("krResult").textContent=result.roadAddr;
 $("enResult").textContent=result.engAddr||"—";
 $("copyEn").hidden=!result.engAddr;
 $("zipResult").textContent=result.zipNo?t("postal")+" · "+result.zipNo:"";
 $("copyZip").hidden=!result.zipNo;
 const extra=[result.buildingName,result.jibunAddr?t("lot")+" · "+result.jibunAddr:""].filter(Boolean).join(" · ");
 $("extraResult").textContent=extra;$("extraResult").hidden=!extra;
 $("copyLot").hidden=!result.jibunAddr;
 $("otherMatches").hidden=$("candidates").childElementCount<2;
}
function choose(result){
 selected=result;$("candidates").hidden=true;$("selected").hidden=false;$("empty").hidden=true;
 writeAddress(result);status("searchStatus","");status("copyStatus","");
 $("result-title").focus({preventScroll:true});
 $("result-title").scrollIntoView?.({block:"nearest"});
}
$("otherMatches").addEventListener("click",()=>{
 $("selected").hidden=true;$("candidates").hidden=false;
 $("candidates").firstElementChild?.focus();
});
$("copyZip").addEventListener("click",()=>{if(selected?.zipNo)copy(selected.zipNo);});
$("copyLot").addEventListener("click",()=>{if(selected?.jibunAddr)copy(selected.jibunAddr);});

const restricted=/(?:\d{6}[-\s]?\d{7}|01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i;
const privateUnit=/(?:\d{1,5}\s*동\s*\d{1,5}\s*호|(?:^|[\s,])\d{1,5}\s*호(?:실)?(?:$|\s)|\b(?:unit|apt\.?|apartment|suite)\s*#?\s*\d+)/i;
// Tries each query in turn until JUSO returns something; photo lookups pass several OCR-tolerant queries.
async function lookupOfficial(queries,fromPhoto){
 invalidateLookup();
 const version=lookupVersion;
 const controller=typeof AbortController==="function"?new AbortController():null;
 pendingLookup=controller;
 $("search").setAttribute("aria-busy","true");
 const btn=$("search");btn.disabled=true;status("searchStatus",t("searching"));
 try{
  for(let i=0;i<queries.length;i++){
   const keyword=queries[i],last=i===queries.length-1;
   if(restricted.test(keyword.normalize("NFKC")) || privateUnit.test(keyword.normalize("NFKC"))){
    status("searchStatus",t(restricted.test(keyword.normalize("NFKC"))?"sensitive":"unitOnly"),"error");return;
   }
   const res=await fetch("/api/address/search",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({keyword}),cache:"no-store",credentials:"omit",signal:controller?.signal});
   const data=await res.json();
   if(version!==lookupVersion)return;
   if(data.code==="NOT_CONFIGURED"){status("searchStatus",t("unavailable"),"error");$("manualHelp").hidden=false;return;}
   if(data.code==="SENSITIVE_QUERY"){status("searchStatus",t("sensitive"),"error");return;}
   if(data.code==="JUSO_AUTH_FAILED"){status("searchStatus",t("authProblem"),"error");return;}
   if(!last&&(data.code==="INVALID_QUERY"||data.code==="JUSO_QUERY_REJECTED"))continue;
   if(data.code==="JUSO_QUERY_REJECTED"){status("searchStatus",t("queryRejected"),"error");return;}
   if(data.code==="RATE_LIMITED"){status("searchStatus",t("rateLimited"),"error");return;}
   if(data.code==="UPSTREAM_TIMEOUT"){status("searchStatus",t("timeout"),"error");return;}
   if(!res.ok){status("searchStatus",t("providerError"),"error");return;}
   const results=Array.isArray(data.results)?data.results.filter(r=>r&&typeof r.roadAddr==="string"&&r.roadAddr.trim()):[];
   if(!results.length){if(last)status("searchStatus",t("none"));continue;}
   if(fromPhoto)$("keyword").value=keyword;
   if(fromPhoto&&results.length===1){
    choose(results[0]);status("searchStatus",t("matchCheck"),"ok");
    return;
   }
   status("searchStatus",t("select"));$("empty").hidden=true;$("candidates").hidden=false;
   results.forEach(r=>{const b=document.createElement("button");b.type="button";b.className="candidate";const title=document.createElement("b"),subtitle=document.createElement("small");title.textContent=r.roadAddr;subtitle.textContent=[r.buildingName,r.engAddr,r.jibunAddr,r.zipNo].filter(Boolean).join(" · ");b.append(title,subtitle);b.addEventListener("click",()=>choose(r));$("candidates").append(b);});
   $("candidates").firstElementChild?.focus();
   return;
  }
 }catch(_){if(version!==lookupVersion)return;status("searchStatus",t("network"),"error");$("manualHelp").hidden=false;}
 finally{if(version===lookupVersion){pendingLookup=null;btn.disabled=false;btn.removeAttribute("aria-busy");}}
}
$("search").addEventListener("click",()=>{const keyword=$("keyword").value.trim();if(keyword.length<2){clear();status("searchStatus",t("enter"),"error");return;}const reviewed=scanResults.some(item=>item.text===keyword);
 if(restricted.test(keyword.normalize("NFKC")) || privateUnit.test(keyword.normalize("NFKC"))){
  invalidateLookup();status("searchStatus",t(restricted.test(keyword.normalize("NFKC"))?"sensitive":"unitOnly"),"error");return;
 }
 void lookupOfficial(reviewed?window.JusoOCRCore.addressQueries(keyword):[keyword],reviewed);});
$("keyword").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$("search").click();}});
async function copy(s){try{await navigator.clipboard.writeText(s);status(selected?"copyStatus":"searchStatus",t("copied"),"ok");}catch(_){status(selected?"copyStatus":"searchStatus",t("copyError"),"error");}}
$("copyKr").addEventListener("click",()=>{if(selected)copy(selected.roadAddr);});$("copyEn").addEventListener("click",()=>{if(selected&&selected.engAddr)copy(selected.engAddr);});$("copyComplete").addEventListener("click",()=>{if(selected)copy(selected.roadAddr+($("unit").value.trim()?" "+$("unit").value.trim():""));});$("copyInput").addEventListener("click",()=>{if($("keyword").value.trim())copy($("keyword").value.trim());});$("restart").addEventListener("click",()=>{resetPhoto();clear();$("keyword").value="";$("unit").value="";status("searchStatus","");$("keyword").focus();});
$("language").value=lang;
translate();clear();
})();