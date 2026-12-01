import http from 'node:http';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const collectionFile = new URL('./postman/InterviewTracker.postman_collection.json', import.meta.url);
const collection = JSON.parse(readFileSync(collectionFile, 'utf8'));
const examples = collection.item.flatMap(folder => folder.item.flatMap(item => item.response));
const port = Number(process.env.PORT ?? 3047);

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function matches(example, method, url, body) {
  const request = example.originalRequest;
  const expected = new URL(request.url.raw.replace('{{base_url}}', 'http://localhost'));
  expected.searchParams.sort();
  return request.method === method && expected.pathname === url.pathname
    && expected.search === url.search
    && isDeepStrictEqual(request.body ? JSON.parse(request.body.raw) : null, body);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  url.searchParams.sort();
  const chunks = [];
  let length = 0;
  try {
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 65536) return send(res, 413, '{"code":"BODY_TOO_LARGE"}');
      chunks.push(chunk);
    }
    const body = length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null;
    const example = examples.find(item => matches(item, req.method, url, body));
    if (!example) return send(res, 404, '{"code":"MOCK_EXAMPLE_NOT_FOUND"}');
    send(res, example.code, example.body);
  } catch (error) {
    if (error instanceof SyntaxError) return send(res, 400, '{"code":"INVALID_JSON"}');
    console.error(error);
    if (!res.headersSent) send(res, 500, '{"code":"MOCK_ERROR"}');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Трекер собеседований · локальный mock · http://127.0.0.1:${port}`);
});
