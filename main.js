// index.html içindeki modulepreload adresiyle aynı olmalı.
const MODEL_VIEWER_URL = 'https://ajax.googleapis.com/ajax/libs/model-viewer/4.4.0/model-viewer.min.js';

const root = document.documentElement;
const viewer = document.querySelector('model-viewer');
const arButton = viewer.querySelector('.ar-dugme');
const progress = viewer.querySelector('.yukleme');
const errorBox = viewer.querySelector('.hata');
const arStatus = document.querySelector('.ar-durum');
const noArText = document.querySelector('#ar-yok-metni');
const modelUrl = viewer.getAttribute('src');

const ua = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(ua);

let retries = 0;
let retry = () => location.reload();

// ---------- Model durumu ----------

function setModelState(state) {
  root.dataset.model = state;
  // iPhone kendi usdz dosyasını açar, glb'nin inmesini beklemesi gerekmez.
  arButton.disabled = state !== 'hazir' && !isIOS;
}

function showProgress(fraction) {
  const percent = Math.round(Math.min(Math.max(fraction, 0), 1) * 100);
  progress.querySelector('p').textContent = `Model yükleniyor: %${percent}`;
  progress.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', percent);
  progress.querySelector('.cubuk span').style.transform = `scaleX(${percent / 100})`;
}

function showError(title, text, onRetry) {
  errorBox.querySelector('.hata-baslik').textContent = title;
  errorBox.querySelector('.hata-metni').textContent = text;
  retry = onRetry;
  setModelState('hata');
}

function reloadModel() {
  retries += 1;
  showProgress(0);
  setModelState('yukleniyor');
  // model-viewer başarısız isteği adresiyle birlikte önbellekte tutar; yeni adres yeniden indirtir.
  viewer.src = `${modelUrl}?deneme=${retries}`;
}

errorBox.querySelector('.yeniden').addEventListener('click', () => retry());

viewer.addEventListener('progress', (event) => {
  if (event.detail.reason === undefined || event.detail.reason === 'model-load') showProgress(event.detail.totalProgress);
});

viewer.addEventListener('load', () => setModelState('hazir'));

viewer.addEventListener('error', (event) => {
  if (event.detail?.type === 'webglcontextlost') {
    showError('3D görüntü durdu.', 'Tarayıcı grafik belleğini boşalttı. Sayfayı yeniden yükleyin.', () => location.reload());
  } else {
    showError('3D model yüklenemedi.', 'İnternet bağlantınızı kontrol edip yeniden deneyin.', reloadModel);
  }
});

// ---------- AR durumu ----------

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function updateArState() {
  await viewer.updateComplete;
  // model-viewer kararını bu sorgunun yanıtından sonra verir.
  await navigator.xr?.isSessionSupported?.('immersive-ar').catch(() => false);
  await wait(50);

  const available = viewer.canActivateAR;
  root.dataset.ar = available ? 'var' : 'yok';
  if (available) return;

  if (isIOS) {
    noArText.textContent = 'Makineyi burada döndürüp yakınlaştırabilirsiniz. Odanızda görmek için bu sayfayı Safari\'de açın.';
  } else if (isAndroid) {
    noArText.textContent = 'Makineyi burada döndürüp yakınlaştırabilirsiniz. Odanızda görmek için bu sayfayı AR destekli bir telefonda, güncel Chrome ile açın.';
  } else {
    showQr();
  }
}

function showQr() {
  const figure = document.querySelector('.qr');
  const image = figure.querySelector('img');
  if (image.hasAttribute('src')) return;
  image.addEventListener('load', () => { figure.hidden = false; });
  image.src = 'qr.svg';   // dosya yoksa blok gizli kalır
}

viewer.addEventListener('ar-status', async ({ detail: { status } }) => {
  if (status !== 'failed') {
    if (status !== 'not-presenting') arStatus.textContent = '';
    return;
  }
  await updateArState();
  // 'yok' durumunda model-viewer AR'ı sayfa yenilenene kadar kapatır.
  arStatus.textContent = root.dataset.ar === 'var'
    ? 'AR başlatılamadı. Kamera iznini kontrol edip yeniden deneyin.'
    : 'AR başlatılamadı. Telefonunuz destekliyorsa Google uygulamasını güncelleyip sayfayı yenileyin.';
});

// ---------- Klavye odağı ----------
// Tuşla gezinirken görüntüleyicinin çevresinde belirgin bir halka gösterilir.
addEventListener('keydown', (event) => { if (event.key === 'Tab') root.dataset.girdi = 'klavye'; });
addEventListener('pointerdown', () => { delete root.dataset.girdi; });

// ---------- Başlat ----------

if (matchMedia('(prefers-reduced-motion: reduce)').matches) viewer.setAttribute('interaction-prompt', 'none');
setModelState('yukleniyor');

try {
  await import(MODEL_VIEWER_URL);
  await updateArState();
} catch {
  showError('3D görüntüleyici açılamadı.', 'İnternet bağlantınızı kontrol edip sayfayı yeniden yükleyin.', () => location.reload());
}
