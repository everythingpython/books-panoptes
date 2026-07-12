import express from 'express';
import Redis from 'ioredis';
import { context, metrics, SpanStatusCode, trace } from '@opentelemetry/api';
import { loadBooks } from './books.js';

const app = express();
const port = Number(process.env.PORT || 3000);
const tracer = trace.getTracer('shelf-signal.catalog');
const meter = metrics.getMeter('shelf-signal.metrics');
const books = loadBooks();
const redis = process.env.REDIS_URL ? new Redis(process.env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false
}) : null;
const memoryCache = new Map();

redis?.on('error', () => {
  // The local app can run without Redis; Docker Compose provides Redis for the full lab.
});

const searchCounter = meter.createCounter('book_search_requests', {
  description: 'Book search requests grouped by genre and cache result'
});
const reservationCounter = meter.createCounter('book_reservations', {
  description: 'Book reservation attempts grouped by result'
});
const searchLatency = meter.createHistogram('book_search_latency_ms', {
  description: 'Observed book search latency in milliseconds'
});

app.use(express.json());
app.use(express.static('public'));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function log(event, fields = {}) {
  const span = trace.getSpan(context.active());
  console.log(JSON.stringify({
    time: new Date().toISOString(),
    event,
    trace_id: span?.spanContext().traceId,
    ...fields
  }));
}

async function getRedis() {
  if (!redis) return null;
  if (redis.status === 'ready') return redis;
  if (redis.status === 'connecting' || redis.status === 'connect') return redis;
  await redis.connect();
  return redis;
}

async function getCache(key) {
  try {
    const client = await getRedis();
    if (!client) throw new Error('Redis is not configured');
    return client.get(key);
  } catch (error) {
    const cached = memoryCache.get(key);
    if (!cached || cached.expiresAt < Date.now()) {
      memoryCache.delete(key);
      return null;
    }
    return cached.value;
  }
}

async function setCache(key, value, seconds) {
  try {
    const client = await getRedis();
    if (!client) throw new Error('Redis is not configured');
    await client.set(key, value, 'EX', seconds);
  } catch (error) {
    memoryCache.set(key, {
      value,
      expiresAt: Date.now() + seconds * 1000
    });
  }
}

function filterBooks({ q = '', genre = 'all' }) {
  const needle = q.trim().toLowerCase();
  return books.filter((book) => {
    const matchesGenre = genre === 'all' || book.genre === genre;
    const matchesText = !needle ||
      book.title.toLowerCase().includes(needle) ||
      book.author.toLowerCase().includes(needle) ||
      book.genre.toLowerCase().includes(needle);

    return matchesGenre && matchesText;
  }).slice(0, 20);
}

app.get('/api/books', (req, res) => {
  const genres = [...new Set(books.map((book) => book.genre))].sort();
  res.json({ books: books.slice(0, 24), genres });
});

app.get('/api/search', async (req, res) => {
  const started = Date.now();
  const query = String(req.query.q || '');
  const genre = String(req.query.genre || 'all').toLowerCase();
  const badCacheEnabled = process.env.FEATURE_BAD_CACHE !== '0';
  const cacheKey = badCacheEnabled && genre === 'fiction'
    ? `search:${query.toLowerCase()}:fiction:${Date.now()}`
    : `search:${query.toLowerCase()}:${genre}`;

  await tracer.startActiveSpan('catalog.search', async (span) => {
    span.setAttributes({
      'book.query': query || '<empty>',
      'book.genre': genre,
      'feature.bad_cache': badCacheEnabled
    });

    try {
      const cached = await getCache(cacheKey);

      if (cached) {
        const results = JSON.parse(cached);
        const duration = Date.now() - started;
        span.setAttributes({ 'cache.hit': true, 'book.results': results.length });
        searchCounter.add(1, { genre, cache: 'hit' });
        searchLatency.record(duration, { genre, cache: 'hit' });
        log('book.search.cache_hit', { genre, query, duration_ms: duration, results: results.length });
        res.json({ results, cache: 'hit', durationMs: duration });
        return;
      }

      const simulatedDelay = genre === 'fiction' ? 650 : 120;
      await sleep(simulatedDelay);
      const results = filterBooks({ q: query, genre });
      await setCache(cacheKey, JSON.stringify(results), 45);

      const duration = Date.now() - started;
      span.setAttributes({ 'cache.hit': false, 'book.results': results.length });
      searchCounter.add(1, { genre, cache: 'miss' });
      searchLatency.record(duration, { genre, cache: 'miss' });
      log('book.search.cache_miss', { genre, query, duration_ms: duration, results: results.length });
      res.json({ results, cache: 'miss', durationMs: duration });
    } catch (error) {
      span.recordException(error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
      log('book.search.error', { genre, query, error: error.message });
      res.status(500).json({ error: 'Search failed' });
    } finally {
      span.end();
    }
  });
});

app.post('/api/reserve', async (req, res) => {
  const book = books.find((item) => item.id === String(req.body.bookId));
  const result = book?.available ? 'reserved' : 'unavailable';

  reservationCounter.add(1, { result });
  log('book.reserve', { book_id: req.body.bookId, result });

  if (!book) {
    res.status(404).json({ error: 'Book not found' });
    return;
  }

  if (!book.available) {
    res.status(409).json({ error: 'Book is already reserved' });
    return;
  }

  book.available = false;
  res.json({ status: 'reserved', book });
});

app.listen(port, () => {
  console.log(`ShelfSignal listening on http://localhost:${port}`);
});
