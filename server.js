const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const cors = require('cors');
const initSqlJs = require('sql.js');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// File uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, 'public/uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || (file.mimetype.includes('image') ? '.jpg' : '.ogg');
    cb(null, `${Date.now()}-${Math.random().toString(36).substr(2, 8)}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

let db;

async function initDB() {
  const SQL = await initSqlJs();
  const dbPath = path.join(__dirname, 'data', 'hr.db');
  const dataDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  if (fs.existsSync(dbPath)) {
    const buf = fs.readFileSync(dbPath);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }

  db.run(`CREATE TABLE IF NOT EXISTS candidates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    candidate_id TEXT UNIQUE,
    created_at TEXT DEFAULT (datetime('now')),
    telegram_user_id TEXT,
    telegram_username TEXT,
    full_name TEXT,
    birth_year INTEGER,
    age INTEGER,
    phone TEXT,
    location TEXT,
    photo_url TEXT,
    voice_url TEXT,
    voice_duration INTEGER,
    russian_level TEXT,
    status TEXT DEFAULT 'new',
    hr_notes TEXT DEFAULT '',
    hr_assigned TEXT DEFAULT '',
    contacted_at TEXT,
    interview_date TEXT,
    rejection_reason TEXT,
    source TEXT DEFAULT 'telegram',
    submitted_at TEXT DEFAULT (datetime('now'))
  )`);

  saveDB();
  console.log('[HR DB] Initialized');
}

function saveDB() {
  try {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(path.join(__dirname, 'data', 'hr.db'), buffer);
  } catch (e) {
    console.error('[HR DB] Save error:', e.message);
  }
}

// ===== API ROUTES =====

// Submit candidate
app.post('/api/candidates', (req, res) => {
  try {
    const d = req.body;
    const candidateId = 'ZHR-' + Date.now().toString(36).toUpperCase();
    
    db.run(`INSERT INTO candidates (candidate_id, telegram_user_id, telegram_username, full_name, birth_year, age, phone, location, photo_url, voice_url, voice_duration, russian_level, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      candidateId,
      d.telegram_user_id || '',
      d.telegram_username || '',
      d.full_name || '',
      d.birth_year || null,
      d.age || null,
      d.phone || '',
      d.location || '',
      d.photo_url || '',
      d.voice_url || '',
      d.voice_duration || null,
      d.russian_level || '',
      d.source || 'telegram'
    ]);
    saveDB();

    // Notify admin via bot if configured
    notifyAdmin(candidateId, d);

    res.json({ success: true, candidate_id: candidateId });
  } catch (e) {
    console.error('[API] Submit error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// Upload file (photo or voice)
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' });
  const url = `/uploads/${req.file.filename}`;
  res.json({ success: true, url });
});

// Get all candidates
app.get('/api/candidates', (req, res) => {
  try {
    const rows = db.exec('SELECT * FROM candidates ORDER BY created_at DESC');
    if (!rows.length) return res.json([]);
    const cols = rows[0].columns;
    const data = rows[0].values.map(r => {
      const obj = {};
      cols.forEach((c, i) => obj[c] = r[i]);
      return obj;
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Get single candidate
app.get('/api/candidates/:id', (req, res) => {
  try {
    const rows = db.exec('SELECT * FROM candidates WHERE candidate_id = ?', [req.params.id]);
    if (!rows.length || !rows[0].values.length) return res.status(404).json({ error: 'Not found' });
    const cols = rows[0].columns;
    const obj = {};
    cols.forEach((c, i) => obj[c] = rows[0].values[0][i]);
    res.json(obj);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Update candidate status/notes
app.patch('/api/candidates/:id', (req, res) => {
  try {
    const d = req.body;
    if (d.status) {
      db.run('UPDATE candidates SET status = ? WHERE candidate_id = ?', [d.status, req.params.id]);
    }
    if (d.hr_notes !== undefined) {
      db.run('UPDATE candidates SET hr_notes = ? WHERE candidate_id = ?', [d.hr_notes, req.params.id]);
    }
    if (d.hr_assigned) {
      db.run('UPDATE candidates SET hr_assigned = ? WHERE candidate_id = ?', [d.hr_assigned, req.params.id]);
    }
    if (d.contacted_at) {
      db.run('UPDATE candidates SET contacted_at = ? WHERE candidate_id = ?', [d.contacted_at, req.params.id]);
    }
    if (d.interview_date) {
      db.run('UPDATE candidates SET interview_date = ? WHERE candidate_id = ?', [d.interview_date, req.params.id]);
    }
    if (d.rejection_reason) {
      db.run('UPDATE candidates SET rejection_reason = ? WHERE candidate_id = ?', [d.rejection_reason, req.params.id]);
    }
    if (d.mark_contacted) {
      db.run("UPDATE candidates SET contacted_at = datetime('now'), status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END WHERE candidate_id = ?", [req.params.id]);
    }
    saveDB();
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Delete candidate
app.delete('/api/candidates/:id', (req, res) => {
  try {
    db.run('DELETE FROM candidates WHERE candidate_id = ?', [req.params.id]);
    saveDB();
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Stats
app.get('/api/hr-stats', (req, res) => {
  try {
    const total = db.exec('SELECT COUNT(*) FROM candidates')[0]?.values[0][0] || 0;
    const today = db.exec("SELECT COUNT(*) FROM candidates WHERE date(created_at) = date('now')")[0]?.values[0][0] || 0;
    const newCount = db.exec("SELECT COUNT(*) FROM candidates WHERE status = 'new'")[0]?.values[0][0] || 0;
    const contacted = db.exec("SELECT COUNT(*) FROM candidates WHERE status = 'contacted'")[0]?.values[0][0] || 0;
    const interview = db.exec("SELECT COUNT(*) FROM candidates WHERE status = 'interview'")[0]?.values[0][0] || 0;
    const hired = db.exec("SELECT COUNT(*) FROM candidates WHERE status = 'hired'")[0]?.values[0][0] || 0;
    const rejected = db.exec("SELECT COUNT(*) FROM candidates WHERE status = 'rejected'")[0]?.values[0][0] || 0;

    const byRussian = db.exec("SELECT russian_level, COUNT(*) as cnt FROM candidates GROUP BY russian_level");
    const russianStats = {};
    if (byRussian.length) {
      byRussian[0].values.forEach(r => { russianStats[r[0] || 'unknown'] = r[1]; });
    }

    const byLocation = db.exec("SELECT location, COUNT(*) as cnt FROM candidates GROUP BY location ORDER BY cnt DESC LIMIT 10");
    const locationStats = [];
    if (byLocation.length) {
      byLocation[0].values.forEach(r => { locationStats.push({ location: r[0], count: r[1] }); });
    }

    res.json({ total, today, new: newCount, contacted, interview, hired, rejected, russianStats, locationStats });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// CSV Export
app.get('/api/hr-export/csv', (req, res) => {
  try {
    const rows = db.exec('SELECT * FROM candidates ORDER BY created_at DESC');
    if (!rows.length) return res.send('No data');
    const cols = rows[0].columns;
    let csv = cols.join(',') + '\n';
    rows[0].values.forEach(r => {
      csv += r.map(v => `"${(v || '').toString().replace(/"/g, '""')}"`).join(',') + '\n';
    });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=zelta-hr-candidates.csv');
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Admin panel
app.get('/hr-admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin', 'index.html'));
});

// Admin notification helper
function notifyAdmin(candidateId, data) {
  const adminChatId = process.env.HR_ADMIN_CHAT_ID;
  const botToken = process.env.HR_BOT_TOKEN;
  if (!adminChatId || !botToken) return;

  const msg = `🆕 Yangi nomzod!\n\n` +
    `📋 ID: ${candidateId}\n` +
    `👤 Ism: ${data.full_name || '—'}\n` +
    `📅 Tug'ilgan yil: ${data.birth_year || '—'}\n` +
    `📞 Telefon: ${data.phone || '—'}\n` +
    `📍 Joylashuv: ${data.location || '—'}\n` +
    `🇷🇺 Rus tili: ${data.russian_level || '—'}\n\n` +
    `HR panelda ko'ring: ${process.env.MINI_APP_URL || ''}/hr-admin`;

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: adminChatId, text: msg, parse_mode: 'HTML' })
  }).catch(e => console.error('[Notify] Error:', e.message));
}

// Start server
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`[HR Server] Running on port ${PORT}`);
  });
});
