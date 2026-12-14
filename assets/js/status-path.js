/* Local, optional status selection for the change-of-status search. The
   catalogue supplies names and lifecycle only. The existing resolver owns
   procedures, exclusions, evidence and the questions that still need answers. */
(function () {
  'use strict';
  const root = document.getElementById('pathwaySection');
  if (!root) return;
  const title = root.querySelector('#pPathwayTitle');
  const host = root.querySelector('#pathPicker');
  let opener, choices, pending;
  const picked = {from:'', to:'', fromSub:'', toSub:''};
  const copy = () => window.VisableJourneyText();
  const el = (parent,tag,label) => {
    const node = document.createElement(tag);
    if (label) node.textContent = label;
    parent.append(node);
    return node;
  };
  function localName(row) {
    const record = typeof VISA_DATA !== 'undefined' && VISA_DATA.find(v=>v.code===row.code);
    const language = document.documentElement.lang;
    // Use the same reviewed display names as the subtype browser. Subtypes
    // often have no separate top-level VISA_DATA record.
    const name = window.localizedVisaNameFromPack?.(row.code,language) ||
      (record && typeof getLocalizedVisaName === 'function' && getLocalizedVisaName(record));
    return name || (language === 'ko' ? row.ko : row.en) || row.ko || '';
  }
  function align() {
    if (!root.classList.contains('is-home-revealed') || !document.body.classList.contains('landing')) return;
    title.focus({preventScroll:true});
    window.scrollTo({top: Math.max(0, window.scrollY + root.getBoundingClientRect().top), behavior:'instant'});
  }
  function render(loading = false) {
    const focus = host.contains(document.activeElement) ? document.activeElement.id : '';
    host.replaceChildren();
    host.setAttribute('aria-busy',String(loading));
    const form = el(host,'form');
    form.autocomplete='off';
    const selectors = el(form,'div');
    selectors.className='path-selectors';
    const columns = {};
    for (const id of ['from','to']) {
      const column = el(selectors,'div');
      const family = el(column,'label',tx(id==='from'?'pathCurrent':'pathGoal'));
      const allowed = (choices || []).filter(r=>id==='from'||r.goal);
      columns[id] = {allowed, column};
      function select(parent,key,rows,label) {
        const control = el(parent,'span');
        control.className='path-control';
        const field = el(control,'select');
        field.id = 'path-'+key;
        field.disabled=loading;
        field.add(new Option(loading ? tx('dataLoading') : label, ''));
        for (const row of rows) {
          const option = new Option(row.code+' · '+localName(row),row.code);
          option.dir='auto';
          field.add(option);
        }
        if (rows.some(r=>r.code===picked[key])) field.value=picked[key];
        else picked[key]='';
        // The native control owns input, the accessible value and focus.
        // A non-interactive text layer can wrap the same value on small
        // screens without adding it to the accessible name a second time.
        const value = el(control,'span');
        value.className='path-value';
        value.setAttribute('aria-hidden','true');
        function showValue() {
          const option = field.selectedOptions[0];
          value.replaceChildren();
          const text = el(value,'span');
          if (!option?.value) {
            text.textContent=option?.text || '';
          } else {
            el(text,'bdi',option.value).dir='ltr';
            text.append(option.text.slice(option.value.length));
          }
        }
        showValue();
        field.addEventListener('change',()=>{
          showValue();
          picked[key]=field.value;
          if (key===id) {
            picked[id+'Sub']='';
            children();
          }
          clear();
        });
        return field;
      }
      columns[id].field = select(family,id,allowed.filter(r=>!r.parent),
        tx(id==='from'?'pathUnknown':'reminderTypePlaceholder'));
      function children() {
        column.querySelector('.path-child')?.remove();
        if (!picked[id]) return;
        const sub = allowed.filter(r=>r.parent===picked[id]);
        if (!sub.length) return;
        const label=el(column,'label',tx('pathSubtype'));
        label.className='path-child';
        select(label,id+'Sub',sub,tx('pathUnknown'));
      }
      children();
    }
    const message = el(form,'p');
    message.id='path-note';
    message.setAttribute('role','status');
    const check = el(form,'button',tx('pathCheck'));
    check.type='submit';
    check.disabled=loading;
    check.id='path-submit';
    const goal=columns.to.field;
    const related=el(form,'button');
    related.type='button';
    related.hidden=true;
    goal.setAttribute('aria-describedby',message.id);
    function clear() {
      goal.removeAttribute('aria-invalid');
      message.textContent='';
      related.hidden=true;
    }
    form.addEventListener('submit',event=>{
      event.preventDefault();
      clear();
      if (!goal.value) {
        goal.setAttribute('aria-invalid','true');
        message.textContent=tx('pathChoose');
        goal.focus();
        return;
      }
      const current=picked.fromSub || picked.from;
      const target=picked.toSub || picked.to;
      if (picked.from===picked.to) {
        message.textContent=tx('pathSame');
        related.hidden=false;
        related.textContent=target+' · '+copy().detail;
        related.onclick=()=>window.VisableCivicSearch.changePath(target,target);
        related.focus();
        return;
      }
      if (!window.VisableCivicSearch.changePath(current,target)) message.textContent=tx('visaDataLoadError');
    });
    if (focus) document.getElementById(focus)?.focus({preventScroll:true});
  }
  async function populate() {
    if (choices) return render();
    if (pending) return;
    pending=true;
    // Reserve the translated form's actual height so a late catalogue
    // response cannot move a shortcut between pointer-down and click.
    render(true);
    try {
      const data = await window.VisableStatusGuidance.pathChoices();
      choices = data.filter(x=>window.VisablePrep.code(x.code));
      render();
    } catch {
      choices=null;
      host.replaceChildren();
      host.setAttribute('aria-busy','false');
      el(host,'p',tx('visaDataLoadError')).setAttribute('role','alert');
      const retry=el(host,'button',tx('retryButton'));
      retry.type='button';
      retry.onclick=populate;
    } finally { pending=false; }
  }
  function toggle(open, trigger) {
    if (trigger) opener=trigger;
    root.classList.toggle('is-home-revealed',open);
    document.querySelectorAll('[data-target="pathwaySection"]').forEach(btn=>
      btn.setAttribute('aria-expanded',String(open)));
    if (!open) {
      const back = opener?.isConnected && !opener.closest('details:not([open])') && opener.getClientRects().length
        ? opener : document.querySelector('#civicSearchForm .cs-submit') || document.querySelector('#csTools summary');
      back?.focus();
      if (location.hash==='#eligibility-path') history.replaceState(history.state,'',location.pathname+location.search);
      return;
    }
    populate();
    align();
    requestAnimationFrame(align);
  }
  root.querySelector('[data-path-close]').addEventListener('click',()=>toggle(false));
  root.addEventListener('keydown', e=>{
    if (e.key==='Escape' && e.target.tagName!=='SELECT') {e.preventDefault();toggle(false);}
  });
  window.addEventListener('paradiso-language-applied',()=>{
    if (root.classList.contains('is-home-revealed')) populate();
  });
  document.addEventListener('paradiso:data-ready',()=>{
    if (choices && root.classList.contains('is-home-revealed')) render();
  });
  window.addEventListener('popstate',event=>{
    if (event.visablePanelOnly) return;
    if (!window.ParadisoUnifiedSearch?.currentQuery() && root.classList.contains('is-home-revealed'))
      requestAnimationFrame(align);
  });
  window.VisablePathway=Object.freeze({toggle});
})();
