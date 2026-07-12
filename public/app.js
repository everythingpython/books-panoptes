const form = document.querySelector('#searchForm');
const query = document.querySelector('#query');
const genre = document.querySelector('#genre');
const results = document.querySelector('#results');
const cacheState = document.querySelector('#cacheState');
const latency = document.querySelector('#latency');
const resultCount = document.querySelector('#resultCount');
const fictionButton = document.querySelector('#fictionButton');

function renderBooks(books) {
  results.innerHTML = books.map((book) => `
    <article class="book">
      <small>${book.genre}</small>
      <h3>${book.title}</h3>
      <p>${book.author}${book.year ? `, ${book.year}` : ''}</p>
      <button data-book-id="${book.id}" ${book.available ? '' : 'disabled'}>
        ${book.available ? 'Reserve' : 'Reserved'}
      </button>
    </article>
  `).join('');
}

async function searchBooks() {
  const params = new URLSearchParams({
    q: query.value,
    genre: genre.value
  });
  const response = await fetch(`/api/search?${params}`);
  const body = await response.json();

  cacheState.textContent = body.cache || 'error';
  latency.textContent = `${body.durationMs || 0} ms`;
  resultCount.textContent = String(body.results?.length || 0);
  renderBooks(body.results || []);
}

async function loadBooks() {
  const response = await fetch('/api/books');
  const body = await response.json();

  for (const item of body.genres) {
    const option = document.createElement('option');
    option.value = item;
    option.textContent = item[0].toUpperCase() + item.slice(1);
    genre.append(option);
  }

  renderBooks(body.books);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  searchBooks();
});

fictionButton.addEventListener('click', () => {
  genre.value = 'fiction';
  query.value = 'city';
  searchBooks();
});

results.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-book-id]');
  if (!button) return;

  const response = await fetch('/api/reserve', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ bookId: button.dataset.bookId })
  });

  if (response.ok) {
    button.textContent = 'Reserved';
    button.disabled = true;
  }
});

loadBooks();
