import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import 'roughness/dist/style.css';
import './style.css';
import { startOfflineSync } from './utils/offlineSync';

const app = createApp(App);
app.use(router);
app.mount('#app');
startOfflineSync();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((reg) => {
        console.log('SW registered:', reg);
        // Deploys ship new hashed assets: check for a new SW regularly and
        // reload once it takes control, instead of lazy-loading stale chunks (404).
        const update = () => reg.update().catch(() => {});
        update();
        setInterval(update, 60 * 60 * 1000);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') update();
        });
        let reloading = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (reloading) return;
          reloading = true;
          window.location.reload();
        });
      })
      .catch((err) => console.error('SW registration failed:', err));
  });
}