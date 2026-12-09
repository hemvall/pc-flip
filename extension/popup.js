/* global chrome */
const status = document.querySelector('#status');
const buttons = [...document.querySelectorAll('button')];

function allowedPage(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.replace(/^www\./, '');
  return ['leboncoin.fr', 'facebook.com', 'm.facebook.com', 'web.facebook.com', 'ebay.fr'].includes(host);
}

async function capture(reply) {
  buttons.forEach(button => { button.disabled = true; });
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || !allowedPage(tab.url)) throw new Error('Ouvrez une annonce ou une conversation sur un site pris en charge.');
    const [selected] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => String(window.getSelection()).trim() });
    if (!selected?.result) throw new Error('Sélectionnez d’abord le texte utile sur la page.');
    const link = new URL(tab.url);
    link.hash = '';
    link.search = '';
    if (!reply && !/^\/(?:ad\/[^/]+\/\d+|marketplace\/item\/\d+|itm\/(?:[^/]+\/)?\d+)\/?$/.test(link.pathname)) {
      throw new Error('Ouvrez la fiche de l’annonce avant de la copier.');
    }
    await navigator.clipboard.writeText(reply ? selected.result.slice(0, 4000) : selected.result.slice(0, 7800) + '\n' + link.href);
    status.textContent = reply ? 'Copié. Collez le texte dans la conversation PC Flip.' : 'Copié. Collez le texte dans Import rapide.';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Capture indisponible.';
  } finally { buttons.forEach(button => { button.disabled = false; }); }
}

document.querySelector('#listing').addEventListener('click', () => capture(false));
document.querySelector('#reply').addEventListener('click', () => capture(true));
