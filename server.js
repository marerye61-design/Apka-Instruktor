const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const PROGRESS_FILE = path.join(DATA_DIR, 'progress.json');
const PORT = parseInt(process.env.PORT || '3847', 10);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readProgress() {
  try {
    if (fs.existsSync(PROGRESS_FILE)) {
      return JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf8'));
    }
  } catch (err) {
    console.error('Failed to read progress.json:', err.message);
  }
  return { answered: {}, lastQuestionId: 1, examHistory: [] };
}

function writeProgress(data) {
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(err.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err.code === 'ENOENT' ? 'Not found' : 'Server error');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

function safeResolve(baseDir, relPath) {
  const resolved = path.resolve(baseDir, relPath.replace(/^\/+/, ''));
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    return null;
  }
  return resolved;
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/api/progress' && req.method === 'GET') {
    return sendJson(res, 200, readProgress());
  }

  if (pathname === '/api/progress' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) {
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        writeProgress(parsed);
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { error: 'Invalid JSON' });
      }
    });
    return;
  }

  if (pathname === '/api/questions' && req.method === 'GET') {
    return serveFile(res, path.join(DATA_DIR, 'questions.json'));
  }

  if (pathname.startsWith('/images/')) {
    const filePath = safeResolve(path.join(DATA_DIR, 'images'), pathname.slice('/images/'.length));
    if (!filePath) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    return serveFile(res, filePath);
  }

  const target = pathname === '/' ? 'index.html' : pathname;
  const publicPath = safeResolve(PUBLIC_DIR, target);
  if (!publicPath) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  return serveFile(res, publicPath);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Instruktor Kat. B PC running at http://127.0.0.1:${PORT}`);
});
