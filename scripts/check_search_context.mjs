// Confirm retrieval and preserved context against public datasets. These are
// routing contracts, not scores for eligibility or legal correctness.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../assets/js/status-guidance.js';
import '../assets/js/search-router.js';
import '../assets/js/search-suggest.js';

const SG = globalThis.VisableStatusGuidance;
const R = globalThis.VisableSearchRouter;
const S = globalThis.VisableSearchSuggest;
const data = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
const bundle = data('status-guidance-202609');
const index = data('search-suggest-index');
const forms = data('form_definitions');
const exact = [
  ['D-2 → D-10', 'D-2', 'D-10'], ['D-2 to E-7-1', 'D-2', 'E-7-1'],
  ['D-2 sang E-7-4', 'D-2', 'E-7-4'], ['D-2 إلى D-10', 'D-2', 'D-10'],
  ['E-7-1에서 E-7-4로 변경', 'E-7-1', 'E-7-4'], ['D-2 到 D-10', 'D-2', 'D-10'],
  ['E-7-4로 변경 D-2인데', 'D-2', 'E-7-4'], ['D-2에서 F-2-7으로', 'D-2', 'F-2-7'],
];
assert(S.isIndex(index));
assert(!S.isIndex({...index, codes: {}}));
assert(!S.isIndex({...index, aliases: [{ terms: 9 }]}));
assert(!S.isIndex({...index, source_sha256: ''}));
assert(!S.isIndex({...index, __hydrated: {}}));
for (const [query, from, to] of exact) {
  const route = R.route(query, bundle);
  const standalone = R.statusRoles(query, new Set(Object.keys(bundle.codes)));
  for (const value of [route, standalone]) {
    assert.deepEqual([value.currentStatus, value.targetStatus, value.needsRoleConfirmation], [from,to,false], query);
  }
  assert.equal(route.procedure, 'status_change', query);
  for (const lang of ['ko','en']) {
    const [first] = S.suggest(query, index, {lang}).items;
    assert.equal(first.code, to, query);
    assert.equal(first.procedure, 'status_change', query);
    assert.equal(R.route(first.query, bundle).currentStatus, from, query);
  }
}
function rendered(query) {
  const interp = SG.interpret(query, bundle);
  const state = {query,interp,answers:{},history:[],lang:'ko'};
  const step = SG.nextStep(state, bundle);
  return SG.renderModel(step, state, bundle);
}
for (const [query, procedure, form] of [['주소 변경 신고','residence_report','F08'],['D-2 연장','extension','F01'],['외국인등록증 재발급','card_reissue','F01']]) {
  assert.equal(forms.waymaker[procedure].form, form);
  assert(rendered(query).html.includes('form-helper.html?procedure='+procedure+'&amp;from=search'));
}
assert(rendered('F-4 연장').html.includes('form=F04&amp;type=extension'));
const reissue = rendered('외국인등록증 재발급').model;
assert.equal(reissue.docCounts.required, 2);
assert.deepEqual(reissue.documentGroups.find(g=>g.key==='recommended').items.map(d=>d.ref), ['passport_original','passport_copy']);
// Synthetic failure probes; these do not have a gold immigration answer.
for (const query of ['D-2 vs D-10', 'D-2 → D-10 연장', 'D-2 or E-7', 'F-6 혹은 D-2', 'D-2 → F-2 → F-5']) {
  assert.equal(R.route(query,bundle).needsRoleConfirmation, true, query);
  assert.equal(rendered(query).model.step.dimension, '__status2',query);
}
for (const q of ['D-2 → E-7-99','D-2 to Z-9']) {
  assert.equal(R.route(q,bundle).targetStatus, null);
  assert(S.suggest(q,index).notes.length);
}
for (const q of ['proof of address','search booking','prepare','steps']) {
  assert.equal(R.route(q,bundle).status, null,q);
}
assert.equal(S.suggest('D-2 extention',index).items[0].match,'spelling');
assert.equal(R.route('D-2 extention', bundle).procedure, null);
assert.equal(R.route('E-7-4 말고 D-2 연장',bundle).currentStatus, 'D-2');
assert.deepEqual(S.suggest('',index).items,[]);
console.log('PASS: 8 directional pairs × 2 suggestion languages, 4 form links, ambiguity, typo and malformed-index probes');
