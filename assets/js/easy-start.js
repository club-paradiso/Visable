/* Local navigation, never an eligibility decision. Only reviewed choices and
 * validated code labels enter tab history. The search draft stays in memory. */
(function () {
  'use strict';
  const branches = {
    stay: ['same', 'change', 'unsure'],
    work: ['here', 'abroad', 'unsure'],
    job: ['switch', 'add', 'unsure'],
    move: [],
    papers: ['form', 'list', 'unsure'],
    unsure: []
  };
  const goals = Object.keys(branches);
  const needsCode = branch => ['same', 'change', 'here', 'switch', 'add'].includes(branch);
  const blank = () => ({ goal:'', branch:'', status:'unset', current:'', target:'', forOther:false });
  const valid = code => Boolean(code && window.VisablePrep && window.VisablePrep.code(code));
  function normalize(input) {
    return input.trim().toUpperCase().replace(/[‐‑‒–—―−﹣－]/g,'-')
      .replace(/\s*-\s*/g,'-').replace(/^([A-Z])\s*(\d)/,'$1-$2');
  }
  function stateFor(code) { return code.split('-').length > 2 ? 'exact' : 'parent'; }
  function safe(raw) {
    if (!raw || !goals.includes(raw.goal)) return blank();
    const result = { ...blank(), goal:raw.goal, forOther:raw.forOther === true };
    if (!branches[raw.goal].includes(raw.branch)) return result;
    result.branch = raw.branch;
    if (!needsCode(raw.branch)) return result;
    if (raw.status === 'unknown') result.status = 'unknown';
    else if (valid(raw.current)) {
      result.current = raw.current;
      result.status = stateFor(raw.current);
    }
    if (raw.branch === 'change' && valid(raw.target)) result.target = raw.target;
    return result;
  }
  function stepFor(answer) {
    if (!answer.goal) return 'goal';
    if (branches[answer.goal].length && !answer.branch) return 'branch';
    if (needsCode(answer.branch) && answer.status === 'unset') return 'code';
    return 'result';
  }
  // Match everyday requests for navigation only. Explicit administrative
  // procedure names continue to use the existing grounded search directly.
  function intent(input, router) {
    const q = input.trim().replace(/[.!?。！？]+$/, '');
    if (router?.isJobSwitch?.(q) || /^(?:i )?(?:changed|changing|switching) (?:my )?workplace$/i.test(q)) return 'job';
    if (/^(?:한국에?서?\s*)?(?:좀\s*)?더\s*(?:오래\s*)?(?:머물|살|있)고\s*싶(?:어|어요|습니다)?$|^(?:i (?:want to |need to )?)?stay longer(?: in korea)?$|^想在韩国多待一段时间$|^muốn ở lại (?:hàn quốc )?lâu hơn$|^أريد البقاء لفترة أطول$/i.test(q)) return 'stay';
    if (/^(?:한국에서\s*)?(?:일|취업)하고\s*싶(?:어|어요|습니다)?$|^(?:i want to )?work in korea$|^想在韩国工作$|^muốn làm việc ở hàn quốc$|^أريد العمل في كوريا$/i.test(q)) return 'work';
    if (/^(?:무엇|뭐)부터\s*(?:해야|할)|^(?:비자\s*종류|체류자격)(?:를|을)?\s*모르겠어요$|^잘\s*모르겠어요$|^신청\s*가능한\s*비자가\s*뭐(?:에|예)요$|^(?:i (?:don.t|do not) know (?:my visa|my status|which visa i have)|where (?:do i|to) start)$/i.test(q)) return 'unsure';
    return '';
  }
  window.VisableEasyStart = function ({root, lang, t, esc, icon, handoff}) {
    let state = null, draft = '', opener = null, input = '', target = '', candidate = false;
    let step = '', depth = 0, offers = null, origin = '', previousLang = '';
    const text = key => window.VisableEasyText(lang(), key);
    const copy = key => esc(text(key));
    const page = () => root.querySelector('#easyStart');
    const action = (key, cmd, css='') => '<button type="button" class="'+css+'" data-easy="'+cmd+'">'+copy(key)+'</button>';
    const link = (label, href, css='') => '<a class="'+css+'" href="'+esc(href)+'">'+esc(label)+icon('chevron-right')+'</a>';
    function choices(keys, selected) {
      return '<div class="es-choices">'+keys.map(key => '<button type="button" data-choice="'+key+'" aria-pressed="'+(selected===key)+'"><span>'+copy(key)+'</span>'+icon('chevron-right')+'</button>').join('')+'</div>';
    }
    function summary() {
      const lines = [];
      if (state.forOther) lines.push(copy('other'));
      if (state.goal) lines.push(copy(state.goal));
      if (state.branch) lines.push(copy(state.branch));
      if (state.status==='unknown') lines.push(copy('unknown'));
      if (state.current) lines.push(copy('current')+' <bdi>'+esc(state.current)+'</bdi>'+(state.status==='parent'?' · '+copy('parent'):''));
      if (state.target) lines.push(copy('target')+' <bdi>'+esc(state.target)+'</bdi>');
      return lines.join('<br>');
    }
    function codeForm() {
      function field(name, val) {
        return '<label for="es-'+name+'">'+copy(name)+(name==='target'?' · '+copy('optional'):'')+'</label><input id="es-'+name+'" name="'+name+'" value="'+esc(val)+'" dir="ltr" maxlength="18" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="esHint esError">';
      }
      return '<form id="esForm" novalidate><p id="esHint">'+copy(candidate?'codeReview':'codeHint')+'</p>'+
        field('current',input)+(state.branch==='change' ? field('target',target) : '')+
        '<p id="esError" role="alert"></p><button class="es-primary" type="submit">'+copy('next')+'</button>'+
        action('unsure','unknown','es-alt')+'</form>';
    }
    function outcome() {
      const {goal, branch, current, status, target} = state;
      const info = {same:'extendInfo', change:'changeInfo', here:'workInfo', abroad:'visaInfo', form:'formInfo', list:'listInfo'};
      const hint = info[branch] || ({move:'moveInfo',job:'jobInfo',papers:'listInfo'}[goal] || 'unsureInfo');
      const procedure = goal==='move' ? 'address' : branch==='same' ? 'extension' : '';
      const manualTask = goal==='job'?'workplace_change':branch==='change'?'status_change':procedure;
      const visa = branch==='abroad';
      const language = '?lang='+encodeURIComponent(lang());
      const manual = window.VisableManualReaderRoute?.href(branch==='change'?target:current,manualTask,{base:'manual.html'+language,domain:'stay'}) || 'manual.html'+language;
      let href = '', label = '';
      if (procedure) {
        const params = new URLSearchParams({procedure, from:'search', lang:lang()});
        if (current) params.set('current',current);
        if (status==='unknown') params.set('status','unknown');
        href = 'prepare.html?'+params;
        label = t('prepAction');
      } else if (branch==='form') {
        href = 'form-helper.html'+language;
        label = t('paperwork');
      } else if (goal==='papers') {
        href = 'immigration-checklists.html'+language;
        label = t('checklists');
      } else if (branch==='change' && target) {
        href = 'immigration-checklists.html'+language+'&procedure=change&code='+encodeURIComponent(target);
        label = t('checklists');
      } else if (visa || current) {
        href = manual;
        label = t('reader');
      }
      const limited = status==='parent' || status==='unknown';
      const example = goal==='job'?'askJob':goal==='move'?'askMove':limited?'askCode':goal==='stay'?'askStay':'ask';
      const help = link(text('office'),'tel:1345',href?'es-inline':'es-primary');
      return '<div class="es-given"><strong>'+copy('given')+'</strong><p>'+summary()+'</p>'+action('edit','edit')+'</div>'+
        '<h2>'+copy('now')+'</h2><p>'+copy(hint)+'</p>'+
        (href?link(label,href,'es-primary'):'')+
        '<h2>'+copy('check')+'</h2><p>'+copy(limited?'limits':'scope')+'</p><blockquote>'+copy(example)+'</blockquote>'+help+
        '<div class="es-handoff">'+action('waymaker','ai')+'<small>'+copy('transfer')+'</small><div role="alert"></div></div>'+
        '<details><summary>'+copy('sources')+'</summary>'+
        (href!==manual?link(t('reader'),manual):'')+
        link(t('stay')+' · 2026.11.02','docs/source-manuals/2026-11-02/stay_manual_261102.pdf')+
        link(t('visa')+' · 2026.10.19','docs/source-manuals/2026-10-19/visa_manual_261019.pdf')+
        link('1345 · '+t('original'),'https://immigration.go.kr/immigration/1530/subview.do')+'</details>';
    }
    function render(focus=true) {
      previousLang = lang();
      document.body.classList.add('cs-guiding');
      let view = page();
      if (!view) {
        view = document.createElement('main');
        view.id='easyStart';
        view.setAttribute('aria-labelledby','esTitle');
        root.querySelector('.cs-home').before(view);
        view.addEventListener('click', click);
        view.addEventListener('input', edit);
        view.addEventListener('submit', submit);
      }
      const title = step==='goal'?'goal':step==='branch'?state.goal+'Q':step==='code'?'statusQ':'start';
      view.dataset.step=step;
      view.innerHTML = '<div class="es-bar">'+action(step==='goal'?'close':'back','back')+
        (step!=='goal'?action('reset','reset'):'')+'</div><h1 id="esTitle" tabindex="-1">'+copy(title)+'</h1>'+
        (step==='goal'?'<label class="es-other"><input id="esOther" type="checkbox" '+(state.forOther?'checked':'')+'>'+copy('other')+'</label>'+choices(goals,state.goal)+'<small>'+copy('history')+'</small>':
          (state.forOther?'<p class="es-person">'+copy('person')+'</p>':'')+
          (step==='branch'?choices(branches[state.goal],state.branch):step==='code'?codeForm():outcome()));
      if (focus) {
        view.querySelector('h1').focus({preventScroll:true});
        window.scrollTo(0,0);
      }
    }
    function save(replace) {
      // Keep the existing opaque search token for returning to a result.
      // Never serialize the draft, an unvalidated field or a derived document list.
      const entry = { easyStart: { state, step, depth, origin, carry: Boolean(draft) } };
      if (history.state?.searchKey) entry.searchKey=history.state.searchKey;
      try { history[replace?'replaceState':'pushState'](entry,''); } catch (_) { /* in-page Back still works */ }
    }
    function next(nextState) {
      const source = origin==='search' && offers?.query===draft ? offers : null;
      // The change-of-status picker asks about the destination. Its "unsure"
      // is not an answer to the question about current status.
      const procedure = source?.modelProcedure || source?.procedure;
      const asksTarget = procedure==='status_change';
      if (stepFor(nextState)==='code' && source?.statusUnknown && !asksTarget &&
          nextState.branch!=='change') nextState.status='unknown';
      const updated = safe(nextState);
      // Browser Back revisits the choice just made, including the validated
      // code after a trip to another page. Do not retain later derived results.
      if (depth || history.state?.easyStart) { state=updated; save(true); }
      state = updated;
      step = stepFor(state);
      depth++;
      if (step==='code') {
        input = state.current;
        target = state.target;
        candidate = false;
        const roles = window.VisableSearchRouter?.statusRoles(draft,new Set(window.VisablePrep?.codes || []));
        if (roles && !roles.needsRoleConfirmation) {
          input = roles.currentStatus || '';
          if (state.branch==='change') target = roles.targetStatus || '';
          if (roles.statusCodes.length===1) {
            const code = roles.statusCodes[0];
            const mention = draft.replace(/[‐‑‒–—―−﹣－]/g,'-').toUpperCase();
            // A single mention need not be the current status. Pre-fill only
            // explicit direction, a standalone code or a named extension.
            if (/^(현재|지금|CURRENT|FROM)\s*/.test(mention) ||
                normalize(draft)===code || /연장|EXTENSION/.test(mention)) input=code;
            else if (state.branch==='change' && /목표|[0-9A-Z](?:으로|로)|\bTO\b|→/.test(mention)) target=code;
          }
        }
        // Carry an explicit picker correction for review, never a guessed
        // subtype. A selection to look up a code is not a verified status.
        if (valid(source?.selectedCode)) {
          if (asksTarget) {
            if (state.branch==='change') target=source.selectedCode;
          } else if (procedure==='extension') input=source.selectedCode;
        }
        candidate = Boolean(input || target);
      }
      save(false);
      render();
    }
    function viewClear() {
      page().querySelectorAll('[aria-pressed=true]').forEach(el=>el.setAttribute('aria-pressed','false'));
    }
    function edit(event) {
      const el=event.target;
      if (el.id==='esOther') { state={...blank(),forOther:el.checked}; input=target=''; save(true); viewClear(); }
      if (el.name==='current') input=el.value;
      if (el.name==='target') target=el.value;
      if (el.form) { el.removeAttribute('aria-invalid'); page().querySelector('#esError').textContent=''; }
    }
    function submit(event) {
      event.preventDefault();
      const current = normalize(input), desired = normalize(target);
      const invalid = !valid(current)?'current':desired && !valid(desired)?'target':'';
      if (invalid) {
        const field=page().querySelector('#es-'+invalid);
        field.setAttribute('aria-invalid','true');
        page().querySelector('#esError').textContent=text('tryCode');
        field.focus();
        return;
      }
      next({...state,current,status:stateFor(current),target:desired});
    }
    function leave() {
      state=null; draft=input=target=''; candidate=false;
      page()?.remove();
      document.body.classList.remove('cs-guiding');
      const fallback = document.body.classList.contains('searched')?'#statusGuidance [data-guide-start]':'#civicLanding [data-guide-start]';
      const button = opener?.isConnected ? opener : document.querySelector(fallback);
      if (button && button.tagName!=='INPUT') button.focus();
    }
    function back() {
      if (depth>0 && history.state?.easyStart) {
        history.go(step==='goal' ? -depth : -1);
        return;
      }
      if (step==='goal') {
        const url = new URL(location.href);
        if (url.hash==='#easy-start') url.hash='';
        history.replaceState(null,'',url);
        leave();
      } else {
        step = step==='result' && needsCode(state.branch)?'code':step!=='branch' && state.branch?'branch':'goal';
        save(true);
        render();
      }
    }
    function click(event) {
      const btn = event.target.closest('button');
      if (!btn || !state) return;
      const choice=btn.dataset.choice;
      if (choice && step==='goal' && state.goal===choice && state.branch) {
        step='branch'; depth++; save(false); render();
      } else if (choice && step==='branch' && state.branch===choice && needsCode(choice) && state.status!=='unset') {
        step='code'; input=state.current; target=state.target; candidate=false; depth++; save(false); render();
      } else if (choice && step==='goal') {
        if (state.goal && choice!==state.goal) draft=input=target='';
        next({...blank(),forOther:state.forOther,goal:choice});
      } else if (choice && step==='branch') {
        if (state.branch && choice!==state.branch) draft=input=target='';
        next({...blank(),forOther:state.forOther,goal:state.goal,branch:choice});
      } else switch (btn.dataset.easy) {
        case 'unknown': input=''; next({...state,current:'',status:'unknown',target:valid(normalize(target))?normalize(target):''}); break;
        case 'back': back(); break;
        case 'reset':
        case 'edit':
          if (btn.dataset.easy==='reset') {
            state=blank(); draft=input=target=''; candidate=false;
            if (origin==='home') root.querySelector('#civicQuery').value='';
          }
          step='goal'; save(true); render(); break;
        case 'ai':
          if (!handoff(draft,'guide',state)) {
            page().querySelector('[role="alert"]').innerHTML=copy('failed')+link('Waymaker','ai.html?lang='+encodeURIComponent(lang()));
          }
          break;
      }
    }
    function restore() {
      const entry=history.state?.easyStart;
      if (!entry && location.hash!=='#easy-start') {
        if (page()) leave();
        return false;
      }
      state = safe(entry?.state);
      origin = entry?.origin==='search'?'search':'home';
      depth = Number.isSafeInteger(entry?.depth) && entry.depth>=0 ? entry.depth : 0;
      step = stepFor(state);
      if ((entry?.step==='code' && needsCode(state.branch)) || entry?.step==='goal' || (entry?.step==='branch' && branches[state.goal]?.length)) step=entry.step;
      if (step==='code' && (state.current || state.status==='unknown' || !input)) { input=state.current; target=state.target; candidate=false; }
      if (!entry?.carry) draft='';
      else if (!draft && origin==='search') draft=window.ParadisoUnifiedSearch?.currentQuery() || '';
      render();
      return true;
    }
    function offer(detail) {
      offers=detail;
      const host=document.getElementById('statusGuidance');
      if (!host) return;
      host.querySelector('[data-guide-start]')?.remove();
      const btn=document.createElement('button');
      btn.type='button';
      btn.dataset.guideStart='';
      btn.className='es-search-link';
      btn.textContent=text('start');
      btn.lang=lang();
      btn.dir=lang()==='ar'?'rtl':'ltr';
      const intro=host.querySelector('.sg-interp');
      if (intro && host.querySelector('.sb')) intro.append(btn);
      else if (intro && !['resolved','procedure'].includes(detail.kind)) intro.after(btn);
      else host.append(btn);
    }
    return {
      intent, restore, offer,
      start(goal, query) {
        opener = document.activeElement;
        draft=String(query || '').trim().slice(0,300);
        input=target=''; candidate=false;
        origin=document.body.classList.contains('searched')?'search':'home';
        depth=0;
        next({...blank(),goal});
      },
      refresh() {
        if (state && (!page() || previousLang!==lang())) render();
        if (offers && document.body.classList.contains('searched')) offer(offers);
      }
    };
  };
})();
