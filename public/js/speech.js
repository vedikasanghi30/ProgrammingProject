// Voice input using the browser's built-in speech recognition (Chrome, Edge, Safari).
// Returns null where it isn't supported, so callers can simply skip the button.
import { h, toast } from './ui.js';

export function speechSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

// A mic button that appends what you say to the given text field.
export function micButton(getField) {
  if (!speechSupported()) return null;
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;

  const icon = h('i', { class: 'bi bi-mic' });
  const btn = h('button', { type: 'button', class: 'btn btn-outline-secondary mic-btn', title: 'Speak instead of typing', 'aria-label': 'Speak', 'data-mic': true }, icon);

  const setListening = (on) => {
    btn.classList.toggle('listening', on);
    icon.className = `bi ${on ? 'bi-mic-fill' : 'bi-mic'}`;
    btn.setAttribute('aria-pressed', String(on));
  };

  btn.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    rec = new Recognition();
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const text = Array.from(e.results).map((r) => r[0].transcript).join(' ').trim();
      const field = getField();
      if (text && field) {
        field.value = field.value.trim() ? `${field.value.trim()} ${text}` : text;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Microphone access was blocked. Allow it in your browser to speak.', 'warning');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') toast(`Voice input failed (${e.error}).`, 'warning');
    };
    rec.onend = () => { rec = null; setListening(false); };
    setListening(true);
    try { rec.start(); } catch { rec = null; setListening(false); }
  });
  return btn;
}
