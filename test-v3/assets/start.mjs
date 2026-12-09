import {appOptions} from './app.mjs';
Vue.createApp(appOptions).mount('#app');
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js');
