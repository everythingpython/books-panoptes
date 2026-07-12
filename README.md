# Book Observability Lab

A fictional book app for writing about OpenTelemetry, Grafana, and investigation workflows without using private work systems.

The app models a small online library/bookstore:

- search books by title, author, or genre
- reserve a book
- emit OpenTelemetry traces and metrics
- simulate a cache-key bug for fiction searches
- run Grafana, Tempo, Prometheus, Redis, and the app with Docker Compose

## Add your books

Put your collection in `data/books.csv` with this shape:

```csv
title,author,genre,year,isbn
The Left Hand of Darkness,Ursula K. Le Guin,fiction,1969,9780441478125
```

If the file is missing or empty, the app uses the sample books already included.

## Run the lab

```bash
npm install
docker compose up --build
```

Open:

- Book app: http://localhost:3000
- Grafana: http://localhost:3001
- Prometheus: http://localhost:9090

Grafana login is `admin` / `admin`.

## Generate synthetic traffic

In another terminal:

```bash
npm run traffic
```

The intentional issue is controlled by `FEATURE_BAD_CACHE`. It is enabled by default; set `FEATURE_BAD_CACHE=0` to simulate the fix. When enabled, fiction searches bypass the cache and become slower. That creates a simple investigation story for a blog post:

1. readers report slow searches
2. Grafana shows search latency rising
3. Tempo traces show time spent in `catalog.search`
4. metrics show cache misses for one genre
5. the fix is to disable the bad cache behavior
