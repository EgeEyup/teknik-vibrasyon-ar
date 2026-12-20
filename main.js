// index.html içindeki modulepreload adresiyle aynı olmalı.
const MODEL_VIEWER_URL = 'https://ajax.googleapis.com/ajax/libs/model-viewer/4.4.0/model-viewer.min.js';

const root = document.documentElement;
const viewer = document.querySelector('model-viewer');
const arButton = document.querySelector('.ar-dugme');
const progress = viewer.querySelector('.yukleme');
const errorBox = viewer.querySelector('.hata');
const arStatus = document.querySelector('.ar-durum');
const modelUrl = viewer.getAttribute('src');

const ua = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(ua);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Metinler ----------
// Sayfadaki Türkçe metinler index.html'den okunur; burada yalnızca İngilizceleri
// ve duruma göre değişen metinler (iki dilde) bulunur.

const EN = {
  baslik: 'Teknik Vibrasyon AR: see the vibratory finishing machine in your workshop',
  aciklama: 'Teknik Vibrasyon: explore a running vibratory finishing machine in 3D and see it at 1:5 scale in your own workshop through your phone camera.',
  dilSecimi: 'Language',
  h1: 'See the vibratory finishing machine in your own workshop',
  sahne: '3D model',
  modelAlt: '3D model of a round vibratory finishing machine at work: a steel bowl vibrating on springs, abrasive media circulating inside it, and a fixed blue base.',
  modelA11y: JSON.stringify({
    front: 'View from the front', back: 'View from the back', left: 'View from the left', right: 'View from the right',
    'upper-front': 'View from the upper front', 'upper-back': 'View from the upper back',
    'upper-left': 'View from the upper left', 'upper-right': 'View from the upper right',
    'lower-front': 'View from the lower front', 'lower-back': 'View from the lower back',
    'lower-left': 'View from the lower left', 'lower-right': 'View from the lower right',
    'interaction-prompt': 'Use the mouse, touch or arrow keys to rotate the model',
  }),
  ipucuAra: 'Point your phone at the floor or a table and move it slowly.',
  ipucuYerlesti: 'Drag the machine to move it, twist with two fingers to rotate it.',
  arKapat: 'Close AR',
  yeniden: 'Try again',
  gorunum: 'View',
  genel: 'Whole machine',
  kazan: 'Inside the bowl',
  yaylar: 'Springs',
  genelMetin: 'Actual size: 1.64 × 1.65 m footprint, 1.21 m high.',
  kazanMetin: 'Parts circulate together with the abrasive media. This friction removes burrs and roughness.',
  yaylarMetin: 'The bowl vibrates on the springs while the base stays still. This vibration is what moves the media.',
  arDugme: 'View in AR',
  arAciklama: 'Point your phone at the floor or a table and move it slowly. The machine appears at 1:5 scale: 33 × 33 cm footprint, 24 cm high.',
  qrAlt: 'QR code that opens this page',
  hizmetler: 'Our contract surface finishing services',
  capak: 'Deburring',
  capakMetin: 'Removes burrs and roughness left by production on metal, zamak and brass parts.',
  parlatma: 'Polishing',
  parlatmaMetin: 'Applied to steel alloys to prevent stress corrosion cracking.',
  yag: 'Degreasing',
  yagMetin: 'Cleans off the excess oil left on parts during production.',
  kromx: 'Krom-X',
  kromxMetin: 'Deburring and polishing carried out to a very high standard.',
  iletisim: 'For sample runs and pricing',
  yolTarifi: 'Get directions',
  dipnot: '3D model shown for illustration.',
};

const DURUM = {
  tr: {
    yukleniyor: (yuzde) => `Model yükleniyor: %${yuzde}`,
    baglamHatasi: ['3D görüntü durdu.', 'Tarayıcı grafik belleğini boşalttı. Sayfayı yeniden yükleyin.'],
    modelHatasi: ['3D model yüklenemedi.', 'İnternet bağlantınızı kontrol edip yeniden deneyin.'],
    goruntuleyiciHatasi: ['3D görüntüleyici açılamadı.', 'İnternet bağlantınızı kontrol edip sayfayı yeniden yükleyin.'],
    bilgisayar: ['AR için telefonunuzla açın', 'Kodu telefonunuzun kamerasıyla okutun. Uygulama kurmanız gerekmez.'],
    ios: ['AR için Safari\'de açın', 'Bu tarayıcı AR\'ı desteklemiyor. Makineyi burada döndürüp yakınlaştırabilirsiniz.'],
    android: ['Bu telefonda AR açılmıyor', 'AR destekli bir telefonda güncel Chrome ile açın. Makineyi burada döndürüp yakınlaştırabilirsiniz.'],
    arTekrar: 'AR başlatılamadı. Kamera iznini kontrol edip yeniden deneyin.',
    arKapandi: 'AR başlatılamadı. Telefonunuz destekliyorsa Google uygulamasını güncelleyip sayfayı yenileyin.',
  },
  en: {
    yukleniyor: (yuzde) => `Loading model: ${yuzde}%`,
    baglamHatasi: ['The 3D view stopped.', 'The browser released its graphics memory. Reload the page.'],
    modelHatasi: ['The 3D model did not load.', 'Check your internet connection and try again.'],
    goruntuleyiciHatasi: ['The 3D viewer did not open.', 'Check your internet connection and reload the page.'],
    bilgisayar: ['Open on your phone for AR', 'Scan the code with your phone camera. No app needed.'],
    ios: ['Open in Safari for AR', 'This browser does not support AR. You can rotate and zoom the machine here.'],
    android: ['AR is not available on this phone', 'Open this page in up-to-date Chrome on a phone that supports AR. You can rotate and zoom the machine here.'],
    arTekrar: 'AR could not start. Check the camera permission and try again.',
    arKapandi: 'AR could not start. If your phone supports it, update the Google app and refresh the page.',
  },
};

// data-t="anahtar" metni, data-t-attr="öznitelik:anahtar;..." öznitelikleri çevirir.
const textNodes = [...document.querySelectorAll('[data-t]')];
const attrNodes = [...document.querySelectorAll('[data-t-attr]')].flatMap((el) => (
  el.dataset.tAttr.split(';').map((pair) => [el, ...pair.split(':')])
));
const TR = {};
for (const el of textNodes) TR[el.dataset.t] = el.textContent;
for (const [el, attr, key] of attrNodes) TR[key] = el.getAttribute(attr);

let lang = 'tr';
let percent = 0;
let errorKey = null;      // DURUM içindeki hata anahtarı
let arMessageKey = null;  // DURUM içindeki AR durum anahtarı
let retry = () => location.reload();

function render() {
  const t = lang === 'en' ? EN : TR;
  const d = DURUM[lang];
  for (const el of textNodes) el.textContent = t[el.dataset.t];
  for (const [el, attr, key] of attrNodes) el.setAttribute(attr, t[key]);

  progress.querySelector('p').textContent = d.yukleniyor(percent);
  if (errorKey) {
    [errorBox.querySelector('.hata-baslik').textContent, errorBox.querySelector('.hata-metni').textContent] = d[errorKey];
  }
  const device = isIOS ? 'ios' : isAndroid ? 'android' : 'bilgisayar';
  [document.querySelector('.ar-yok-baslik').textContent, document.querySelector('.ar-yok-metni').textContent] = d[device];
  arStatus.textContent = arMessageKey ? d[arMessageKey] : '';
}

// ---------- Dil ----------
// Öncelik: adresteki ?lang=en, sonra son seçim, sonra Türkçe.

const langButtons = [...document.querySelectorAll('[data-dil]')];

function setLang(next) {
  lang = next === 'en' ? 'en' : 'tr';
  root.lang = lang;
  for (const button of langButtons) button.setAttribute('aria-pressed', button.dataset.dil === lang);
  render();
}

function savedLang() {
  try { return localStorage.getItem('dil'); } catch { return null; }
}

for (const button of langButtons) {
  button.addEventListener('click', () => {
    setLang(button.dataset.dil);
    try { localStorage.setItem('dil', lang); } catch { /* gizli pencerede saklanamayabilir */ }
  });
}

// ---------- Model durumu ----------

function setModelState(state) {
  root.dataset.model = state;
  // iPhone kendi usdz dosyasını açar, glb'nin inmesini beklemesi gerekmez.
  arButton.disabled = state !== 'hazir' && !isIOS;
}

function showProgress(fraction) {
  percent = Math.round(Math.min(Math.max(fraction, 0), 1) * 100);
  progress.querySelector('p').textContent = DURUM[lang].yukleniyor(percent);
  progress.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', percent);
  progress.querySelector('.cubuk span').style.transform = `scaleX(${percent / 100})`;
}

function showError(key, onRetry) {
  errorKey = key;
  retry = onRetry;
  render();
  setModelState('hata');
}

let retries = 0;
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
  if (event.detail?.type === 'webglcontextlost') showError('baglamHatasi', () => location.reload());
  else showError('modelHatasi', reloadModel);
});

// ---------- Görünümler: kamera ilgili parçaya gider, altındaki metin değişir ----------

const viewButtons = [...document.querySelectorAll('[data-gorunum]')];

async function showView(button) {
  for (const other of viewButtons) other.setAttribute('aria-pressed', other === button);
  for (const text of document.querySelectorAll('[data-anlatim]')) text.toggleAttribute('data-acik', text.dataset.anlatim === button.dataset.gorunum);
  if (!viewer.loaded) return;

  // Kullanıcı modeli elle döndürmüş olabilir: önce bulunduğu açı yazılır, yoksa aynı değer yeniden uygulanmaz.
  viewer.cameraOrbit = viewer.getCameraOrbit().toString();
  viewer.cameraTarget = viewer.getCameraTarget().toString();
  viewer.fieldOfView = `${viewer.getFieldOfView()}deg`;
  await viewer.updateComplete;
  viewer.cameraOrbit = button.dataset.orbit;
  viewer.cameraTarget = button.dataset.target;
  viewer.fieldOfView = button.dataset.fov;
  if (reducedMotion.matches) {
    await viewer.updateComplete;
    viewer.jumpCameraToGoal();
  }
}

for (const button of viewButtons) button.addEventListener('click', () => showView(button));

// ---------- AR ----------

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function updateArState() {
  await viewer.updateComplete;
  // model-viewer kararını bu sorgunun yanıtından sonra verir.
  await navigator.xr?.isSessionSupported?.('immersive-ar').catch(() => false);
  await wait(50);

  root.dataset.ar = viewer.canActivateAR ? 'var' : 'yok';
  if (!viewer.canActivateAR && !isIOS && !isAndroid) showQr();
}

function showQr() {
  const figure = document.querySelector('.qr');
  const image = figure.querySelector('img');
  if (image.hasAttribute('src')) return;
  image.addEventListener('load', () => { figure.hidden = false; });
  image.src = 'qr.svg';   // dosya yoksa blok gizli kalır
}

arButton.addEventListener('click', () => {
  arMessageKey = null;
  arStatus.textContent = '';
  viewer.activateAR();
});

viewer.addEventListener('ar-status', async ({ detail: { status } }) => {
  if (status === 'not-presenting') return;
  if (status === 'failed') {
    await updateArState();
    // 'yok' durumunda model-viewer AR'ı sayfa yenilenene kadar kapatır.
    arMessageKey = root.dataset.ar === 'var' ? 'arTekrar' : 'arKapandi';
  } else {
    arMessageKey = null;
  }
  render();
});

// ---------- Klavye odağı ----------
// Tuşla gezinirken görüntüleyicinin çevresinde belirgin bir halka gösterilir.
addEventListener('keydown', (event) => { if (event.key === 'Tab') root.dataset.girdi = 'klavye'; });
addEventListener('pointerdown', () => { delete root.dataset.girdi; });

// ---------- Başlat ----------

if (reducedMotion.matches) viewer.setAttribute('interaction-prompt', 'none');
setLang(new URLSearchParams(location.search).get('lang') ?? savedLang());
setModelState('yukleniyor');

try {
  await import(MODEL_VIEWER_URL);
  await updateArState();
} catch {
  showError('goruntuleyiciHatasi', () => location.reload());
}
