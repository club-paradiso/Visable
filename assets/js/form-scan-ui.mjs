// Isolated native modal. No form action, named fields or browser history.
export function askPassword(parent,tr,wrong,signal) {
  return new Promise(resolve => {
    const modal = document.createElement('dialog');
    modal.className = 'fh-unlock';
    modal.setAttribute('aria-labelledby','fhPasswordLabel');
    const label = document.createElement('label');
    label.id = 'fhPasswordLabel';
    label.htmlFor = 'fhDocPassword';
    label.textContent = tr('password');
    const input = document.createElement('input');
    Object.assign(input,{id:'fhDocPassword',type:'password',autocomplete:'off',autofocus:true,spellcheck:false});
    const hint = document.createElement('p');
    hint.id = 'fhPasswordHint';
    hint.textContent = tr('prompt');
    const error = document.createElement('p');
    error.id = 'fhPasswordError';
    error.role = 'alert';
    if (wrong) error.textContent = tr('wrong');
    input.setAttribute('aria-describedby',error.id+' '+hint.id);
    input.setAttribute('aria-invalid',String(wrong));
    const cancel = document.createElement('button');
    Object.assign(cancel,{type:'button',className:'fh-btn',textContent:tr('cancel')});
    const submit = document.createElement('button');
    Object.assign(submit,{id:'fhUnlock',type:'button',className:'fh-btn fh-btn-primary',textContent:tr('unlock'),disabled:true});
    const actions = document.createElement('div');
    actions.append(cancel,submit);
    modal.append(label,hint,input,error,actions);
    function finish(password) {
      signal.removeEventListener('abort',stop);
      input.value = '';
      modal.close();
      modal.remove();
      resolve(password);
    }
    function stop() { finish(null); }
    input.oninput = () => {
      submit.disabled = !input.value;
      input.setAttribute('aria-invalid','false');
      error.textContent = '';
    };
    input.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit.click(); }
    };
    cancel.onclick = stop;
    submit.onclick = () => finish(input.value);
    modal.oncancel = e => { e.preventDefault(); stop(); };
    if (signal.aborted) return stop();
    signal.addEventListener('abort',stop,{once:true});
    parent.append(modal);
    modal.showModal();
  });
}

const paths = {
  add:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 4 4 4-5 5 6M9 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  camera:'M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  pdf:'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6M9 16h4'
};
export function fileIcon(key) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS(ns,'path');
  path.setAttribute('d',paths[key]);
  svg.append(path);
  return svg;
}
