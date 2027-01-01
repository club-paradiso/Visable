// Test-only browser probe. Grade the visible answer paragraphs, never the
// source panel, search snippets, hidden section, user bubble or canned hints.
import {chromium} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {scenarios} from './check-manual.mjs';

export const fixed=[...scenarios.map(([q])=>q.startsWith('유학생')?[q,'D-2']:q),'F-6 연장 수수료'];
export const probes=[
  ['D-2 연장하려는데 기숙사에 살아요.', '그럼 비자 신청 서류는요?'],
  ['사증발급인정서 어디서 신청하지?', 'E-7','그럼 F6은요?'],
  ['F-6 연장 서류 뭐 내요?', 'F-6-1', '최초'],
  ['F-6 연장 서류 뭐 내요?', 'F-6-2', '재연장'],
  '한국어 연수 비자 잔고증명서 언제 발급받아야 해요?',
  'F-6-1 별거 중 재연장 서류', 'F-6 혼인 단절 후 연장 서류',
  'F6 연장 등록증 재발급 합계 얼마?', 'F-6 연장 감면 비용', 'F-6 부여 수수료',
  'D-2 비자 잔고증명서 얼마가 있어야 해요?', 'D-2 비자 잔고증명서 처리 기간',
  'D-2 비자 신청 서류는 얼마나 걸리나요?', 'D2 연장 여권번호 01234567',
  'D-2 비자 잔고증명서는 언제까지 잔고를 유지해야 하나요?',
  'D-2 비자 신청 서류 중 사진은 몇 장인가요?',
  'D-2 연장 기숙사에 안 살아요. 임대차계약서도 되나요?',
  'D-2 연장 기숙사에 살아야 하나요?',
  'D-2 연장 기숙사비 영수증만 내면 되나요?',
  'D-2 연장 휴학하면 무조건 허가되나요?',
  'D-2 외국인등록할 때 재정 증빙이 필요한가요?',
  'D-2 비자 신청 처리일은 언제예요?',
  'E-7 사증발급인정서 대리인 신청 서류',
  'E-7 사증발급인정서 온라인 신청 가능한가요?',
  'F-6-1 재연장 처리일이 언제죠?',
  '한국어 연수 비자 잔고증명서 발급 기한이 며칠인가요?',
  'D2 비자 잔고증명서 발급 후 며칠까지 유효해요?',
  '연장 후 2년 보장되나요?',
  'D-2 연장하려는데 기숙사에 살아요.',
  'D-10 연장 서류',
  'E-7 변경 허가 관련 절',
];
export async function run(file,questions,each,follow=false){
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},offline:true});
    const network=[];
    page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
    await page.goto(pathToFileURL(file).href);
    const editions=await page.evaluate(()=>window.ArtemisCatalog.editions);
    for(const d of Object.values(editions)){
      assert.equal(d.sha256,createHash('sha256').update(readFileSync(new URL('../../'+d.file,import.meta.url))).digest('hex'));
    }
    for(const question of questions){
      await page.locator('#reset').click();
      const turns=[];
      const inputs=[question].flat();
      for(const input of inputs){
        if(input===null){
          assert.ok(turns.length<5, 'Dialogue loop');
          await page.locator('article').last().locator('.choices button').first().click();
        }else{
          await page.locator('#question').fill(input);
          await page.locator('#send').click();
        }
        const article=page.locator('article').last();
        await article.locator(':scope > p').first().waitFor({state:'visible',timeout:15000});
        const observation=await article.evaluate(async el=>{
          const paragraphs=[];
          for(const p of el.querySelectorAll(':scope > p')){
            if(!p.getClientRects().length||getComputedStyle(p).visibility!=='visible')continue;
            const links=[];
            for(const a of p.querySelectorAll('a.citation')){
              if(!a.getClientRects().length)continue;
              if(!a.href.startsWith('blob:')){ links.push(a.href);continue;}
              const [url,anchor]=a.href.split('#');
              window.checkedPdfs??={};
              if(!window.checkedPdfs[url]){
                const bytes=await (await fetch(url)).arrayBuffer();
                const hash=await crypto.subtle.digest('SHA-256',bytes);
                const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
                window.checkedPdfs[url]=Object.keys(window.ArtemisCatalog.editions).find(s=>window.ArtemisCatalog.editions[s].sha256===hex);
              }
              if(!window.checkedPdfs[url]||!/^page=[1-9]\d*$/.test(anchor))throw Error('Unverified PDF');
              links.push(window.checkedPdfs[url]+anchor.slice(5));
            }
            const copy=p.cloneNode(true);
            copy.querySelectorAll('a').forEach(a=>a.remove());
            paragraphs.push({text:copy.textContent.trim(),links});
          }
          const quote=el.querySelector(':scope > .source > blockquote:not(.anchors)');
          const options=[...el.querySelectorAll('.choices button')].map(b=>b.textContent);
          return {status:el.dataset.status,mode:el.dataset.mode,paragraphs,
            scope:el.querySelector('.scope')?.textContent,overflow:document.documentElement.scrollWidth>innerWidth,
            choice:el.dataset.status==='clarify'?options[0]:undefined,
            showsExcerpt:Boolean(quote?.getClientRects().length && quote.innerText.trim())};
        });
        turns.push(observation);
        if(follow&&observation.status==='clarify')inputs.push(null);
      }
      await each(question,turns);
    }
    assert.deepEqual(network,[]);
  }finally{await browser.close();}
}
