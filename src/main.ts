import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App';

registerSW({ immediate: true });

const app = new App();
app.init().catch((error: unknown) => {
  console.error(error);
  const status = document.getElementById('status');
  if (status) {
    status.className = 'status tone-error';
    status.textContent = 'EarRiff could not start. Try reloading the page.';
  }
  const startCards = document.getElementById('start-cards');
  if (startCards) {
    startCards.innerHTML =
      '<p class="boot-error">EarRiff could not start. Check the browser console, then reload the page.</p>';
  }
});
