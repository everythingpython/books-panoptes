import fs from 'node:fs';
import path from 'node:path';

const fallbackBooks = [
  ['The Left Hand of Darkness', 'Ursula K. Le Guin', 'fiction', '1969', '9780441478125'],
  ['Invisible Cities', 'Italo Calvino', 'fiction', '1972', '9780156453806'],
  ['Designing Data-Intensive Applications', 'Martin Kleppmann', 'technology', '2017', '9781449373320'],
  ['The Pragmatic Programmer', 'Andrew Hunt and David Thomas', 'technology', '1999', '9780201616224'],
  ['Thinking in Systems', 'Donella Meadows', 'systems', '2008', '9781603580557'],
  ['The Name of the Rose', 'Umberto Eco', 'mystery', '1980', '9780156001311']
];

function parseCsvLine(line) {
  const values = [];
  let current = '';
  let quoted = false;

  for (const char of line) {
    if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  values.push(current.trim());
  return values;
}

function normalizeBook(row, index) {
  const [title, author, genre, year, isbn] = row;
  return {
    id: String(index + 1),
    title,
    author,
    genre: genre?.toLowerCase() || 'uncategorized',
    year: Number(year) || null,
    isbn: isbn || null,
    available: index % 5 !== 0
  };
}

export function loadBooks() {
  const filePath = path.resolve(process.cwd(), 'data/books.csv');

  if (!fs.existsSync(filePath)) {
    return fallbackBooks.map(normalizeBook);
  }

  const lines = fs.readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const rows = lines.slice(1).map(parseCsvLine).filter((row) => row[0]);
  return (rows.length ? rows : fallbackBooks).map(normalizeBook);
}
