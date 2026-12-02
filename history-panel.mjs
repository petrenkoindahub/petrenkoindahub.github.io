export function createHistoryPanel(onSelect) {
  if (typeof onSelect !== 'function') throw new TypeError('History panel requires an onSelect callback');
  const trigger = document.querySelector('#history-open');
  const dialog = document.querySelector('#history-dialog');
  if (!trigger || !dialog) throw new Error('History panel requires #history-open and #history-dialog');
  const grid = dialog.querySelector('#history-panel-grid');
  const feedback = dialog.querySelector('#history-panel-feedback');
  const selectedCode = dialog.querySelector('#history-panel-code');
  const selectedText = dialog.querySelector('#history-panel-summary');
  const amountLamp = dialog.querySelector('#history-panel-amount');
  const placesLamp = dialog.querySelector('#history-panel-places');
  const mobile = matchMedia('(max-width:760px)');
  const asset = file => globalThis.LAB_ASSETS?.[file] || file;
  let snapshot = { power: false, history: [], selected: -1, closed: false };
  const enabled = () => snapshot.power && snapshot.history.length > 0 && !snapshot.closed;

  const buttons = Array.from({ length: 8 }, (_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'history-panel-choice';
    button.style.gridColumn = String(Math.floor(index / 4) + 1);
    button.style.gridRow = String(index % 4 + 1);
    const number = document.createElement('span');
    number.className = 'history-panel-number';
    number.textContent = String(index + 1).padStart(2, '0');
    const code = document.createElement('span');
    code.className = 'history-panel-choice-code';
    button.append(number, code);
    button.addEventListener('click', () => {
      if (enabled() && snapshot.history[index]) onSelect(index);
    });
    grid.append(button);
    return button;
  });

  function close() {
    if (dialog.open) dialog.close();
  }

  function render(state) {
    snapshot = {
      power: !!state.power,
      history: state.history.slice(0, 8).map(entry => ({ ...entry })),
      selected: state.selected,
      closed: !!state.closed,
    };
    const active = enabled();
    trigger.disabled = !active;
    buttons.forEach((button, index) => {
      const entry = snapshot.history[index];
      const selected = !!entry && index === snapshot.selected;
      button.disabled = !active || !entry;
      button.hidden = !entry;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-label', entry ? `Проверка ${index + 1}: ${entry.code}` : `Проверка ${index + 1} пока пуста`);
      button.querySelector('.history-panel-choice-code').textContent = entry?.code || '';
    });
    const selected = active ? snapshot.history[snapshot.selected] : null;
    feedback.hidden = !selected;
    selectedCode.textContent = selected?.code || '';
    selectedText.textContent = selected ? `Совпавших цифр: ${selected.amount} из 4. На своих местах: ${selected.places} из 4.` : '';
    for (const [image, key, label] of [[amountLamp, 'amount', 'Совпавших цифр'], [placesLamp, 'places', 'Цифр на своих местах']]) {
      const count = selected?.[key] || 0;
      image.src = asset(`assets/decoder/ui_dec_light_${count}.png`);
      image.alt = `${label}: ${count}`;
    }
    if (!active || !mobile.matches) close();
  }

  trigger.addEventListener('click', () => {
    if (!enabled() || !mobile.matches || dialog.open) return;
    dialog.showModal();
    const index = snapshot.history[snapshot.selected] ? snapshot.selected : 0;
    buttons[index].focus();
  });
  dialog.addEventListener('close', () => {
    if (!trigger.disabled && trigger.getClientRects().length) trigger.focus();
  });
  dialog.addEventListener('keydown', event => {
    // Keep Enter/Space native to the focused button; the app's keypad handler
    // must never turn a history selection into a fresh analysis or submission.
    event.stopPropagation();
    if (!['ArrowUp', 'ArrowDown'].includes(event.key) || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (!enabled()) return;
    const current = snapshot.history[snapshot.selected] ? snapshot.selected : 0;
    const next = Math.max(0, Math.min(snapshot.history.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)));
    if (next !== current) onSelect(next);
    buttons[next].focus();
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
  });
  mobile.addEventListener('change', () => { if (!mobile.matches) close(); });
  render(snapshot);
  return { render, close };
}
