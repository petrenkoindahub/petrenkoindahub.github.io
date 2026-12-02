/** Open the build-time notice templates without evaluating editorial HTML strings. */
export function installNoticeboardViewer(root = globalThis.document) {
  const dialog = root?.getElementById('notice-dialog');
  const content = dialog?.querySelector('[data-notice-dialog-content]');
  const closeButton = dialog?.querySelector('[data-notice-close]');
  if (!dialog || !content || !closeButton || typeof dialog.showModal !== 'function') return () => {};
  let opener = null;

  function openNotice(event) {
    const trigger = event.target?.closest?.('button[data-notice-open]');
    if (!trigger || !root.contains(trigger)) return;
    const template = root.getElementById(`notice-full-${trigger.dataset.noticeOpen}`);
    if (!template?.content || typeof template.content.cloneNode !== 'function') return;
    const copy = template.content.cloneNode(true);
    const title = copy.querySelector('[data-notice-dialog-title]');
    if (!title) return;
    title.id = 'notice-dialog-title';
    content.replaceChildren(copy);
    opener = trigger;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    content.scrollTop = 0;
    closeButton.focus({preventScroll: true});
  }

  function closeNotice() { dialog.close(); }
  function afterClose() {
    content.replaceChildren();
    if (opener?.isConnected) opener.focus({preventScroll: true});
    opener = null;
  }
  function backdropClick(event) {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeNotice();
  }

  root.addEventListener('click', openNotice);
  closeButton.addEventListener('click', closeNotice);
  dialog.addEventListener('click', backdropClick);
  // Native dialog supplies the modal focus boundary and Escape cancellation.
  dialog.addEventListener('close', afterClose);
  return () => {
    if (dialog.open) dialog.close();
    root.removeEventListener('click', openNotice);
    closeButton.removeEventListener('click', closeNotice);
    dialog.removeEventListener('click', backdropClick);
    dialog.removeEventListener('close', afterClose);
  };
}

if (typeof document !== 'undefined') installNoticeboardViewer(document);
