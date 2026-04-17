// ===== Zelta Premium HR Mini App =====

// Telegram WebApp
const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor('#0a0a0a');
  tg.setBackgroundColor('#0a0a0a');
}

// State
let currentScreen = 1;
let selectedYear = null;
let selectedLocation = null;
let selectedRussianLevel = null;
let photoUrl = null;
let voiceUrl = null;
let isRecording = false;
let mediaRecorder = null;
let recordedChunks = [];
let voiceTimer = null;
let voiceSeconds = 0;

const candidateData = {
  telegram_user_id: tg?.initDataUnsafe?.user?.id || '',
  telegram_username: tg?.initDataUnsafe?.user?.username || '',
  full_name: '',
  birth_year: null,
  age: null,
  phone: '',
  location: '',
  photo_url: '',
  voice_url: '',
  voice_duration: 0,
  russian_level: ''
};

// ===== NAVIGATION =====
function goToScreen(num) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = num === 'rejection' ? 'screenRejection' : `screen${num}`;
  document.getElementById(target).classList.add('active');
  currentScreen = num;

  // Back button
  if (tg && num > 1 && num !== 'rejection') {
    tg.BackButton.show();
    tg.BackButton.onClick(() => {
      if (currentScreen === 3) goToScreen(2);
      else if (currentScreen === 4) goToScreen(3);
      else if (currentScreen === 5) goToScreen(4);
    });
  } else if (tg) {
    tg.BackButton.hide();
  }

  window.scrollTo(0, 0);
}

// ===== STEP 2: Name + Year =====
function initYearGrid() {
  const grid = document.getElementById('yearGrid');
  const currentYear = new Date().getFullYear();
  // Years from 1996 to 2008
  for (let y = 2008; y >= 1996; y--) {
    const btn = document.createElement('button');
    btn.className = 'year-btn';
    btn.textContent = y;
    btn.onclick = () => selectYear(btn, y);
    grid.appendChild(btn);
  }
}

function selectYear(btn, year) {
  document.querySelectorAll('.year-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  selectedYear = year;
  document.getElementById('yearError').classList.remove('show');
}

function submitStep2() {
  const name = document.getElementById('fullName').value.trim();
  let valid = true;

  if (!name || name.length < 3) {
    document.getElementById('nameError').classList.add('show');
    valid = false;
  } else {
    document.getElementById('nameError').classList.remove('show');
  }

  if (!selectedYear) {
    document.getElementById('yearError').classList.add('show');
    valid = false;
  } else {
    document.getElementById('yearError').classList.remove('show');
  }

  if (!valid) return;

  const currentYear = new Date().getFullYear();
  const age = currentYear - selectedYear;

  if (age < 18 || age > 30) {
    goToScreen('rejection');
    return;
  }

  candidateData.full_name = name;
  candidateData.birth_year = selectedYear;
  candidateData.age = age;

  goToScreen(3);
}

// ===== STEP 3: Phone + Location =====
const locations = [
  'Toshkent shahri',
  'Chilonzor',
  'Yunusobod',
  'Mirzo Ulug\'bek',
  'Yakkasaroy',
  'Sergeli',
  'Olmazor',
  'Bektemir',
  'Mirobod',
  'Shayxontohur',
  'Uchtepa',
  'Toshkent viloyati',
  'Boshqa'
];

function initLocationGrid() {
  const grid = document.getElementById('locationGrid');
  locations.forEach(loc => {
    const btn = document.createElement('button');
    btn.className = 'location-btn';
    btn.textContent = loc;
    btn.onclick = () => selectLocation(btn, loc);
    grid.appendChild(btn);
  });
}

function selectLocation(btn, loc) {
  document.querySelectorAll('.location-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  selectedLocation = loc;
  document.getElementById('locationError').classList.remove('show');

  const otherInput = document.getElementById('locationOther');
  if (loc === 'Boshqa') {
    otherInput.style.display = 'block';
    otherInput.focus();
  } else {
    otherInput.style.display = 'none';
  }
}

function submitStep3() {
  const phone = document.getElementById('phoneNumber').value.replace(/\D/g, '');
  let valid = true;

  if (phone.length < 9) {
    document.getElementById('phoneError').classList.add('show');
    valid = false;
  } else {
    document.getElementById('phoneError').classList.remove('show');
  }

  if (!selectedLocation) {
    document.getElementById('locationError').classList.add('show');
    valid = false;
  } else {
    document.getElementById('locationError').classList.remove('show');
  }

  if (!valid) return;

  let location = selectedLocation;
  if (selectedLocation === 'Boshqa') {
    const other = document.getElementById('locationOther').value.trim();
    if (other) location = other;
  }

  candidateData.phone = '+998' + phone;
  candidateData.location = location;

  goToScreen(4);
}

// ===== STEP 4: Photo + Voice =====
async function handlePhotoUpload(input) {
  const file = input.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    document.getElementById('photoError').textContent = 'Faqat rasm formatini yuklang';
    document.getElementById('photoError').classList.add('show');
    return;
  }

  document.getElementById('photoError').classList.remove('show');

  // Show preview
  const area = document.getElementById('photoArea');
  const reader = new FileReader();
  reader.onload = (e) => {
    area.innerHTML = `<img src="${e.target.result}">`;
  };
  reader.readAsDataURL(file);

  // Upload
  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.success) {
      photoUrl = data.url;
      candidateData.photo_url = data.url;
    }
  } catch (e) {
    console.error('Photo upload error:', e);
  }
}

async function toggleVoiceRecord() {
  if (isRecording) {
    stopRecording();
  } else {
    startRecording();
  }
}

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
    recordedChunks = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(recordedChunks, { type: 'audio/webm' });
      await uploadVoice(blob);
    };

    mediaRecorder.start();
    isRecording = true;
    voiceSeconds = 0;

    const btn = document.getElementById('voiceBtn');
    btn.classList.add('recording');
    btn.innerHTML = '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="#fff"/></svg>';

    document.getElementById('voiceStatus').textContent = 'Yozib olinmoqda...';
    document.getElementById('voiceTimer').style.display = 'block';

    voiceTimer = setInterval(() => {
      voiceSeconds++;
      const m = Math.floor(voiceSeconds / 60).toString().padStart(2, '0');
      const s = (voiceSeconds % 60).toString().padStart(2, '0');
      document.getElementById('voiceTimer').textContent = `${m}:${s}`;

      // Auto stop at 60 seconds
      if (voiceSeconds >= 60) {
        stopRecording();
      }
    }, 1000);

  } catch (e) {
    console.error('Mic error:', e);
    document.getElementById('voiceStatus').textContent = 'Mikrofonga ruxsat bering';
  }
}

function stopRecording() {
  if (mediaRecorder && isRecording) {
    mediaRecorder.stop();
    isRecording = false;
    clearInterval(voiceTimer);

    const btn = document.getElementById('voiceBtn');
    btn.classList.remove('recording');
    btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5z"/><path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/></svg>';

    document.getElementById('voiceStatus').textContent = 'Yuklanmoqda...';
  }
}

async function uploadVoice(blob) {
  const formData = new FormData();
  formData.append('file', blob, 'voice.webm');

  try {
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.success) {
      voiceUrl = data.url;
      candidateData.voice_url = data.url;
      candidateData.voice_duration = voiceSeconds;

      document.getElementById('voiceStatus').textContent = '';
      document.getElementById('voiceTimer').style.display = 'none';
      document.getElementById('voiceUploaded').style.display = 'flex';
      document.getElementById('voiceError').classList.remove('show');
    }
  } catch (e) {
    console.error('Voice upload error:', e);
    document.getElementById('voiceStatus').textContent = 'Xatolik, qayta urinib ko\'ring';
  }
}

function submitStep4() {
  let valid = true;

  if (!photoUrl) {
    document.getElementById('photoError').classList.add('show');
    valid = false;
  }

  if (!voiceUrl) {
    document.getElementById('voiceError').classList.add('show');
    valid = false;
  }

  if (!valid) return;

  goToScreen(5);
}

// ===== STEP 5: Russian Level =====
function selectRussianLevel(btn, level) {
  document.querySelectorAll('.level-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  selectedRussianLevel = level;
  document.getElementById('russianError').classList.remove('show');
}

async function submitStep5() {
  if (!selectedRussianLevel) {
    document.getElementById('russianError').classList.add('show');
    return;
  }

  candidateData.russian_level = selectedRussianLevel;

  // Submit to server
  try {
    const res = await fetch('/api/candidates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(candidateData)
    });
    const data = await res.json();

    if (data.success) {
      goToScreen(6);
      // Haptic feedback
      if (tg?.HapticFeedback) {
        tg.HapticFeedback.notificationOccurred('success');
      }
    } else {
      alert('Xatolik yuz berdi. Qayta urinib ko\'ring.');
    }
  } catch (e) {
    console.error('Submit error:', e);
    alert('Internet aloqasini tekshiring va qayta urinib ko\'ring.');
  }
}

// ===== Phone formatting =====
function formatPhone() {
  const input = document.getElementById('phoneNumber');
  let val = input.value.replace(/\D/g, '');
  if (val.length > 9) val = val.substr(0, 9);

  if (val.length >= 7) {
    input.value = val.substr(0, 2) + ' ' + val.substr(2, 3) + ' ' + val.substr(5, 2) + ' ' + val.substr(7);
  } else if (val.length >= 5) {
    input.value = val.substr(0, 2) + ' ' + val.substr(2, 3) + ' ' + val.substr(5);
  } else if (val.length >= 2) {
    input.value = val.substr(0, 2) + ' ' + val.substr(2);
  } else {
    input.value = val;
  }
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', function() {
  initYearGrid();
  initLocationGrid();

  const phoneInput = document.getElementById('phoneNumber');
  if (phoneInput) {
    phoneInput.addEventListener('input', formatPhone);
  }

  goToScreen(1);
});
