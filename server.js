// server.js
// Simple, self-hosted yt-dlp wrapper API
// - POST /download -> returns direct downloadable URLs using `yt-dlp -g`
// - POST /info -> returns yt-dlp JSON metadata (yt-dlp -j)
// - Optional API_KEY protection via env var
// - Basic rate-limiting and input validation

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { execFile } = require('child_process');
const path = require('path');

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10kb' }));

// Basic rate limiter
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // limit each IP to 30 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Simple API key middleware (optional)
const API_KEY = process.env.API_KEY || '';
function requireApiKey(req, res, next) {
  if (!API_KEY) return next(); // not enabled
  const key = req.header('x-api-key') || req.query.api_key || req.body.api_key;
  if (!key || key !== API_KEY) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

// Path to yt-dlp executable. If installed via pip, ensure `yt-dlp` is in PATH.
const YT_DLP = process.env.YT_DLP_PATH || 'yt-dlp';

// Helper to run yt-dlp commands safely
function runYtDlp(args, callback) {
  execFile(YT_DLP, args, { timeout: 30000, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
    if (err) return callback(err, { stdout, stderr });
    callback(null, { stdout, stderr });
  });
}

// POST /download
// body: { url: string }
// returns: { directLinks: ["https://..."], best: "https://..." }
app.post('/download', requireApiKey, (req, res) => {
  const url = (req.body && req.body.url) || '';
  if (!url || typeof url !== 'string' || url.length > 2000) {
    return res.status(400).json({ error: 'Invalid URL' });
  }

  // yt-dlp -g returns one or more direct URLs (newline separated)
  runYtDlp(['-g', url], (err, result) => {
    if (err) {
      console.error(stderr || err);
      return res.status(500).json({ error: 'Failed to fetch direct links', details: (result && result.stderr) || err.message });
    }
    const out = result.stdout.trim();
    if (!out) return res.status(404).json({ error: 'No downloadable link found' });
    const lines = out.split(/\\r?\\n/).filter(Boolean);
    return res.json({ directLinks: lines, best: lines[0] });
  });
});

// POST /info
// body: { url: string }
// returns yt-dlp JSON metadata (safe for clients that want title, formats, thumbnail etc.)
app.post('/info', requireApiKey, (req, res) => {
  const url = (req.body && req.body.url) || '';
  if (!url || typeof url !== 'string' || url.length > 2000) {
    return res.status(400).json({ error: 'Invalid URL' });
  }

  // yt-dlp -j returns JSON metadata
  runYtDlp(['-j', url], (err, result) => {
    if (err) {
      console.error(result && result.stderr || err);
      return res.status(500).json({ error: 'Failed to fetch metadata', details: (result && result.stderr) || err.message });
    }
    const out = result.stdout.trim();
    if (!out) return res.status(404).json({ error: 'No metadata found' });
    try {
      const meta = JSON.parse(out);
      // send only safe subset
      const safe = {
        id: meta.id,
        title: meta.title,
        uploader: meta.uploader,
        duration: meta.duration,
        thumbnail: meta.thumbnail,
        formats: (meta.formats || []).map(f => ({ format_id: f.format_id, ext: f.ext, filesize: f.filesize, height: f.height, width: f.width, tbr: f.tbr }))
      };
      res.json({ meta: safe });
    } catch (parseErr) {
      console.error('JSON parse error', parseErr);
      res.status(500).json({ error: 'Failed to parse metadata' });
    }
  });
});

// Optional: stream endpoint (streams bytes through server)
// WARNING: streaming large files through your server will consume bandwidth and may get costly.
app.post('/stream', requireApiKey, (req, res) => {
  const url = (req.body && req.body.url) || '';
  if (!url || typeof url !== 'string' || url.length > 2000) {
    return res.status(400).json({ error: 'Invalid URL' });
  }

  // spawn yt-dlp to write best video to stdout
  const spawn = require('child_process').spawn;
  const args = ['-o', '-', '-f', 'bestvideo+bestaudio/best', url];
  const ytd = spawn(YT_DLP, args, { stdio: ['ignore', 'pipe', 'pipe'] });

  ytd.stdout.pipe(res);
  ytd.stderr.on('data', d => console.error('yt-dlp stderr:', d.toString()));
  ytd.on('error', e => {
    console.error('yt-dlp spawn error', e);
    if (!res.headersSent) res.status(500).json({ error: 'Streaming error' });
  });
  ytd.on('close', code => {
    if (code !== 0) console.error('yt-dlp exited with', code);
    if (!res.writableEnded) res.end();
  });
});

// Health
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Start
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`yt-dlp wrapper API listening on port ${PORT}`));