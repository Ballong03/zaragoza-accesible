/** Abre/cierra un <dialog> nativo (con alternativa si el navegador o jsdom no tiene showModal). */
export function openDialog(d: HTMLDialogElement): void {
  if (typeof d.showModal === 'function') d.showModal();
  else d.setAttribute('open', '');
}

export function closeDialog(d: HTMLDialogElement): void {
  if (typeof d.close === 'function' && d.open) d.close();
  else d.removeAttribute('open');
}
