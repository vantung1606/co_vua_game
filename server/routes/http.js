import { EconomyError } from '../modules/economy.js';

const MAX_BODY_BYTES = 8192;

export function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

export function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  const invalid = () => new EconomyError('VALIDATION_ERROR', 'Dữ liệu yêu cầu không hợp lệ.', 400);
  return new Promise((resolve, reject) => {
    // Only JSON is accepted, so a cross-site HTML form can never reach a state-changing route.
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) {
      req.resume();
      reject(new EconomyError('UNSUPPORTED_MEDIA_TYPE', 'Yêu cầu phải ở dạng JSON.', 415));
      return;
    }
    const chunks = [];
    let size = 0;
    let settled = false;
    const stop = (err) => {
      settled = true;
      req.resume();
      reject(err);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > maxBytes) stop(new EconomyError('PAYLOAD_TOO_LARGE', 'Dữ liệu gửi lên quá lớn.', 413));
      else chunks.push(chunk);
    });
    req.on('error', (err) => !settled && stop(err));
    req.on('end', () => {
      if (settled) return;
      try {
        const data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw invalid();
        resolve(data);
      } catch {
        reject(invalid());
      }
    });
  });
}
