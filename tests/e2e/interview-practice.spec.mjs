import { test, expect } from '@playwright/test';

const base='/nationality-interview-hub.html';
const mock='/api/nationality-coach';
const answer='저는 한국어를 매일 연습합니다. 예를 들어 친구와 함께 한국어로 대화합니다.';
const feedback={mode:'naturalization_interview_prep',ai_available:true,provider:'private-provider',model:'internal-model',strengths:['연습 확인']};
async function openRoom(page,room='mock'){
  await page.goto(base+'?lang=ko#interview');
  await page.locator('#tab-'+room).click();
}
async function submit(page){
  await page.locator('#mockShare').check();
  await page.locator('#mockWaymaker').click();
}
test('52 questions are accessible in batches with keyboard tabs, filters and a stable draft',async({page})=>{
  await openRoom(page,'topics');
  await page.keyboard.press('ArrowRight');
  const questions=page.locator('#qGrid .ni-q-card');
  await expect(page.locator('#tab-questions')).toBeFocused();
  await expect(questions).toHaveCount(6);
  for(let i=0;i<8;i++) await page.locator('#qMore').click();
  await expect(questions).toHaveCount(52);
  await expect(page.locator('#qMore')).toBeHidden();
  await page.fill('#qSearch','please tell me');
  await page.selectOption('#qDiff','easy');
  await page.selectOption('#qCat','korean_language');
  await page.locator('#qRandom').click();
  await expect(questions).toHaveCount(1);
  const current=await questions.first().getAttribute('data-q');
  await page.locator('#qGrid [data-practice]').first().click();
  const question=await page.locator('#mockQBox .ni-q-text').innerText();
  await page.fill('#mockAnswer',answer);
  await page.locator('#mockLocal').click();
  await expect(page.locator('#niProgress output')).toContainText('1 / 52');
  await page.selectOption('#langToggle','vi');
  await expect(page.locator('#mockAnswer')).toHaveValue(answer);
  await page.locator('#mockNext').click();
  await expect(page.locator('#mockAnswer')).toHaveValue('');
  await expect(page.locator('#mockQBox .ni-q-text')).not.toHaveText(question);
  await page.locator('#tab-questions').click();
  await expect(page.locator('#qSearch')).toHaveValue('please tell me');
  await expect(page.locator('#qCat')).toHaveValue('korean_language');
  await expect(page.locator('#qDiff')).toHaveValue('easy');
  await expect(questions.first()).toHaveAttribute('data-q',current);
  await page.locator('#qGrid [data-practice]').first().click();
  await expect(page.locator('#mockAnswer')).toHaveValue(answer);
  page.once('dialog',d=>d.accept());
  await page.locator('#niClear').click();
  await expect(page.locator('#mockAnswer')).toHaveValue('');
  await expect(page.locator('#niProgress output')).toContainText('0 / 52');
});
test('coaching is opt-in once per answer and a local check sends nothing',async({page})=>{
  const sent=[];
  await page.route('**'+mock,async r=>{sent.push(r.request().postDataJSON());await r.fulfill({json:feedback});});
  await openRoom(page);
  await page.locator('#mockLocal').click();
  await expect(page.locator('#mockFeedback')).not.toBeEmpty();
  await expect(page.locator('#niProgress output')).toContainText('0 / 52');
  await expect(page.locator('#mockWaymaker')).toBeDisabled();
  await page.fill('#mockAnswer','sample@example.invalid');
  await submit(page);
  await expect(page.locator('#mockFeedback')).toContainText('연락처');
  await page.fill('#mockAnswer','０１０－００００－００００');
  await submit(page);
  await expect(page.locator('#mockShare')).not.toBeChecked();
  await page.fill('#mockAnswer',answer);
  await page.locator('#mockLocal').click();
  await expect(page.locator('#mockFeedback .ni-fb-card').first()).toBeVisible();
  expect(sent).toEqual([]);
  await submit(page);
  await expect(page.locator('#mockFeedback')).toContainText('연습 확인');
  await expect(page.locator('#mockFeedback')).not.toContainText(/private-provider|internal-model/);
  await expect(page.locator('#mockShare')).not.toBeChecked();
  await expect(page.locator('#mockWaymaker')).toBeDisabled();
  expect(sent).toHaveLength(1);
  expect(sent[0].answer).toBe(answer);
  expect(sent[0].is_official_past_question).toBe(false);
  expect(await page.evaluate(()=>JSON.stringify([location.href,history.state,sessionStorage,localStorage]))).not.toContain(answer);
  await page.reload();
  await page.locator('#tab-mock').click();
  await expect(page.locator('#mockAnswer')).toHaveValue('');
});
test('cancel, input edits and a different question invalidate in-flight feedback',async({page})=>{
  const calls=[];
  await page.route('**'+mock,r=>new Promise(resolve=>calls.push(async()=>{
    await r.fulfill({json:feedback}).catch(()=>{});
    resolve();
  })));
  await openRoom(page);
  let index=0;
  for(const control of ['cancel','edit','next']){
    await page.fill('#mockAnswer',answer+control);
    await submit(page);
    await expect(page.locator('#mockCancel')).toBeVisible();
    await expect(page.locator('#mockWaymaker')).toBeDisabled();
    await expect.poll(()=>calls.length).toBe(index+1);
    if(control==='cancel') await page.locator('#mockCancel').click();
    if(control==='edit') await page.fill('#mockAnswer',answer);
    if(control==='next') await page.locator('#mockNext').click();
    await calls[index++]();
    await expect(page.locator('#mockShare')).toBeEnabled();
    await expect(page.locator('#mockCancel')).toBeHidden();
    await expect(page.locator('#mockFeedback')).toBeEmpty();
  }
  await expect(page.locator('#niProgress output')).toContainText('0 / 52');
});
test('outages and unsafe or empty AI replies are labelled local, never a fabricated success',async({page})=>{
  let attempt=0;
  await page.route('**'+mock,r=>{
    attempt++;
    if(attempt===1) return r.abort();
    if(attempt===2) return r.fulfill({json:{}});
    return r.fulfill({json:{...feedback,strengths:['합격합니다','<span>injected</span>'],revisedAnswer:'한국에서 13년을 지냈습니다.'}});
  });
  await openRoom(page);
  await page.fill('#mockAnswer',answer);
  for(let i=0;i<3;i++){
    await submit(page);
    await expect.poll(()=>attempt).toBe(i+1);
    await expect(page.locator('#mockFeedback .ni-fb-improve').first()).toBeVisible();
    await expect(page.locator('#mockFeedback')).not.toContainText(/injected|합격합니다|13년/);
    await expect(page.locator('.ni-ai-label')).toHaveCount(0);
    await expect(page.locator('#mockAnswer')).toHaveValue(answer);
  }
});
test('navigate individual guides, related steps, every source, KIIP and the six existing videos',async({page})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const goto=async key=>{
    if (await page.locator('#niJump').isVisible()) await page.selectOption('#niJump',key);
    else await page.locator('.ni-nav a[href="#'+key+'"]').click();
    await expect(page.locator('#'+key)).toBeVisible();
  };
  await page.goto(base+'?lang=en#about');
  await expect(page.locator('#guideGrid .ni-card')).toHaveCount(15);
  await page.fill('#guideSearch','no such guide');
  await expect(page.locator('#guideGrid .ni-empty')).toBeVisible();
  await page.fill('#guideSearch','restoration');
  const card=page.locator('#guideGrid article').filter({has:page.locator('h3',{hasText:'국적회복'})}).first();
  await card.locator('summary').click();
  await card.locator('.ni-flow-jump').click();
  await expect(page.locator('#flowSelect option:checked')).toContainText('국적회복');
  for (const option of await page.locator('#flowSelect option').all()){
    await page.selectOption('#flowSelect',await option.getAttribute('value'));
    await expect(page.locator('#flowView h3')).toHaveText(await option.innerText());
    await expect(page.locator('#flowView .ni-flow li').first()).toBeVisible();
  }
  await page.goBack();
  await expect(page.locator('#guideSearch')).toHaveValue('restoration');
  await expect(card.locator('details')).toHaveAttribute('open','');
  await goto('laws');
  await expect(page.locator('#sourceList a[href^="https://"]')).toHaveCount(18);
  await page.locator('#sourceTabs [aria-selected=true]').press('ArrowRight');
  await expect(page.locator('#source-law')).toBeFocused();
  await goto('kiip');
  await expect(page.locator('#kiipFlow li').first()).toBeVisible();
  await goto('videos');
  await expect(page.locator('#videoGrid a[href^="https://youtube.com"]')).toHaveCount(6);
  await expect(page.locator('iframe')).toHaveCount(0);
  await goto('interview');
  await page.locator('#tab-topics').click();
  await expect(page.locator('#panel-topics article')).toHaveCount(8);
  await page.locator('#tab-videos').click();
  await expect(page.locator('#panel-videos .ni-video-card')).toHaveCount(6);
  await goto('waymaker');
  await expect(page.locator('#wmInterviewCta')).toHaveAttribute('href',/mode=naturalization_interview_prep/);
  expect(errors).toEqual([]);
});
test('video or question metadata failures offer a retry without fabricated material', async({page})=>{
  await page.route('**/data/naturalization_interview_questions.json',r=>r.abort(),{times:1});
  await page.goto(base+'?lang=en#interview');
  await expect(page.locator('#niRetry')).toBeVisible();
  await expect(page.locator('#mockAnswer')).toHaveCount(0);
  await page.locator('#niRetry').click();
  await expect(page.locator('#tab-mock')).toBeVisible();
});
