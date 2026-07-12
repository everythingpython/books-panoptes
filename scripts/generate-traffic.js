const baseUrl = process.env.APP_URL || 'http://localhost:3000';
const searches = [
  ['fiction', 'city'],
  ['fiction', 'left'],
  ['technology', 'data'],
  ['technology', 'programmer'],
  ['mystery', 'rose'],
  ['history', 'discoverers'],
  ['all', 'systems']
];

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

async function run() {
  for (let i = 0; i < 80; i += 1) {
    const [genre, q] = pick(searches);
    const url = `${baseUrl}/api/search?genre=${encodeURIComponent(genre)}&q=${encodeURIComponent(q)}`;
    const response = await fetch(url);
    const body = await response.json();
    console.log(`${response.status} ${genre}/${q} ${body.cache} ${body.durationMs}ms`);
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
