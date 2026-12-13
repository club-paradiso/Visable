/**
 * Local lookup aliases only. A suggestion must never determine an office,
 * registration or test availability. Keys for the actual decision always
 * come from the source table, after a user selection.
 */
const provinces = [
  '서울특별시 서울 Seoul 首尔 首爾', '부산광역시 부산 Busan 釜山', '대구광역시 대구 Daegu 大邱',
  '인천광역시 인천 Incheon 仁川', '광주광역시 광주 Gwangju 光州', '대전광역시 대전 Daejeon 大田',
  '울산광역시 울산 Ulsan 蔚山','세종특별자치시 세종 Sejong 世宗',
  '경기도 경기 Gyeonggi 京畿道 Gyeonggi-do','강원특별자치도 강원 Gangwon 江原道 강원도 Gangwon-do',
  '충청북도 충북 Chungbuk 忠清北道 Chungcheongbuk-do','충청남도 충남 Chungnam 忠清南道 Chungcheongnam-do',
  '전북특별자치도 전북 Jeonbuk 全北 전라북도 Jeollabuk-do','전라남도 전남 Jeonnam 全南 Jeollanam-do',
  '경상북도 경북 Gyeongbuk 慶北 庆北 Gyeongsangbuk-do','경상남도 경남 Gyeongnam 慶南 庆南 Gyeongsangnam-do',
  '제주특별자치도 제주 Jeju 濟州 济州 제주도 Jeju-do',
  '전남광주통합특별시 전남광주 Gwangju·Jeonnam 전남 광주 Gwangju Jeonnam 전라남도 광주광역시 全南 光州'
].map(row => row.split(' '));

// Search hints for the Korean district names in JUR_DB. Do not match by the
// order of the source rows, which may change with the jurisdiction tables.
const roman = new Map(`
종로:Jongno 중:Jung 은평:Eunpyeong 동대문:Dongdaemun 중랑:Jungnang 도봉:Dobong 성북:Seongbuk 강북:Gangbuk 노원:Nowon 관악:Gwanak 광진:Gwangjin 강남:Gangnam 강동:Gangdong 동작:Dongjak 송파:Songpa 성동:Seongdong 서초:Seocho 용산:Yongsan 서대문:Seodaemun 마포:Mapo 강서:Gangseo 양천:Yangcheon 영등포:Yeongdeungpo 구로:Guro 금천:Geumcheon
남동:Namdong 부평:Bupyeong 계양:Gyeyang 미추홀:Michuhol 연수:Yeonsu 강화:Ganghwa 옹진:Ongjin 제물포:Jemulpo 영종:Yeongjong 검단:Geomdan 서해:Seohae
수원:Suwon 용인:Yongin 화성:Hwaseong 의왕:Uiwang 이천:Icheon 광주:Gwangju 양평:Yangpyeong 여주:Yeoju 평택:Pyeongtaek 안성:Anseong 오산:Osan 안산:Ansan 시흥:Siheung 안양:Anyang 군포:Gunpo 광명:Gwangmyeong 성남:Seongnam 하남:Hanam 과천:Gwacheon 부천:Bucheon 김포:Gimpo 의정부:Uijeongbu 동두천:Dongducheon 구리:Guri 남양주:Namyangju 양주:Yangju 연천:Yeoncheon 포천:Pocheon 고양:Goyang 파주:Paju 가평:Gapyeong
동:Dong 서:Seo 남:Nam 북:Buk 수성:Suseong 달서:Dalseo 달성:Dalseong 군위:Gunwi 영도:Yeongdo 부산진:Busanjin 동래:Dongnae 해운대:Haeundae 사하:Saha 금정:Geumjeong 연제:Yeonje 수영:Suyeong 사상:Sasang 기장:Gijang 울주:Ulju 유성:Yuseong 대덕:Daedeok 세종:Sejong
춘천:Chuncheon 원주:Wonju 홍천:Hongcheon 횡성:Hoengseong 인제:Inje 양구:Yanggu 화천:Hwacheon 철원:Cheorwon 강릉:Gangneung 동해:Donghae 삼척:Samcheok 태백:Taebaek 정선:Jeongseon 영월:Yeongwol 평창:Pyeongchang 속초:Sokcho 양양:Yangyang 고성:Goseong
청주:Cheongju 충주:Chungju 제천:Jecheon 보은:Boeun 옥천:Okcheon 영동:Yeongdong 증평:Jeungpyeong 진천:Jincheon 괴산:Goesan 음성:Eumseong 단양:Danyang
천안:Cheonan 아산:Asan 공주:Gongju 보령:Boryeong 논산:Nonsan 계룡:Gyeryong 당진:Dangjin 금산:Geumsan 부여:Buyeo 서천:Seocheon 청양:Cheongyang 홍성:Hongseong 예산:Yesan 태안:Taean 서산:Seosan
전주:Jeonju 군산:Gunsan 익산:Iksan 정읍:Jeongeup 남원:Namwon 김제:Gimje 완주:Wanju 진안:Jinan 무주:Muju 장수:Jangsu 임실:Imsil 순창:Sunchang 고창:Gochang 부안:Buan
포항:Pohang 경주:Gyeongju 영덕:Yeongdeok 울진:Uljin 울릉:Ulleung 구미:Gumi 상주:Sangju 문경:Mungyeong 김천:Gimcheon 안동:Andong 영주:Yeongju 영천:Yeongcheon 칠곡:Chilgok 경산:Gyeongsan 청도:Cheongdo 고령:Goryeong 성주:Seongju 의성:Uiseong 청송:Cheongsong 영양:Yeongyang 봉화:Bonghwa 예천:Yecheon
창원:Changwon 진주:Jinju 통영:Tongyeong 사천:Sacheon 김해:Gimhae 밀양:Miryang 거제:Geoje 양산:Yangsan 의령:Uiryeong 함안:Haman 창녕:Changnyeong 남해:Namhae 하동:Hadong 산청:Sancheong 함양:Hamyang 거창:Geochang 합천:Hapcheon
제주:Jeju 서귀포:Seogwipo 광산:Gwangsan 광양:Gwangyang 여수:Yeosu 순천:Suncheon 고흥:Goheung 보성:Boseong 화순:Hwasun 장흥:Jangheung 강진:Gangjin 해남:Haenam 완도:Wando 진도:Jindo 목포:Mokpo 신안:Sinan 영암:Yeongam 무안:Muan 함평:Hampyeong 영광:Yeonggwang 장성:Jangseong 담양:Damyang 곡성:Gokseong 구례:Gurye 나주:Naju
`.trim().split(/\s+/).map(pair => /** @type {[string, string]} */ (pair.split(':'))));

export function districtHint(district) {
  const suffix = {시:'si', 군:'gun', 구:'gu'}[district.slice(-1)];
  const name = roman.get(district.slice(0, -1));
  return name && suffix ? name + '-' + suffix : '';
}

export function regionAliases(name) {
  return provinces.find(row => row.includes(name)) || [name];
}

export function areaText(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[\s.,·-]+/g, '');
}

/** Do not stash a personal address or copy it into a URL, log or map query. */
export function districtMatches(table, text) {
  const query = areaText(text).replace(/[0-9].*$/, '');
  if (!query) return [];
  const found = [];
  for (const [province, districts] of Object.entries(table)) {
    const variants = regionAliases(province).map(areaText);
    for (const [district, office] of Object.entries(districts)) {
      const hint = districtHint(district);
      const words = [district, areaText(hint)].filter(Boolean);
      const score = words.some(w => w === query) ? 5 :
        variants.some(p => words.some(w => p + w === query || w + p === query)) ? 4 :
        words.some(w => w.startsWith(query)) ? 3 :
        variants.some(p => words.some(w => (p + w).startsWith(query) || (w + p).startsWith(query))) ? 2 :
        query.length >= 2 && areaText(office).includes(query) ? 1 : 0;
      if (score) found.push({ province, district, hint, score });
    }
  }
  const candidates = found.some(row => row.score > 1) ? found.filter(row => row.score > 1) : found;
  return candidates.sort((a,b) => b.score - a.score);
}

/** Build once per source row, then match tokens in any order, without regex input. */
export function directoryText(province, district, ...fields) {
  return [regionAliases(province).join(' '), districtHint(district), district, ...fields].map(areaText).join('|');
}

export function makeMatcher(raw) {
  const words = raw.trim().slice(0,80).split(/\s+/).map(areaText).filter(Boolean);
  return hay => words.length && words.every(term => hay.includes(term));
}

// A range or extension in an official record isn't a continuous telephone
// number. Keep its full printed form, dial only an unambiguous main number.
export function telephone(value) {
  const text = String(value || '').normalize('NFKC').trim();
  const main = text.match(/^([0-9 -]+)(?:~[0-9]+|\(내[0-9]+\))?$/)?.[1].replace(/[ -]/g,'');
  return /^(?:0[0-9]{8,10}|050[0-9]{9}|1[0-9]{7})$/.test(main || '') ? main : '';
}
