// Where your FastAPI server runs
const API = "https://mood-reel-cw0h.onrender.com";

const form = document.getElementById("form");
const genresBox = document.getElementById("genres");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");
const nextBtn = document.getElementById("next");

let lastParams = new URLSearchParams();   // the filters from the last "Find movies" click
let currentPage = 0;

// Shown when a movie has no poster or the image fails to load
const PLACEHOLDER = "data:image/svg+xml;utf8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513">' +
  '<rect width="100%" height="100%" fill="#272b3b"/>' +
  '<text x="50%" y="50%" fill="#98a1b6" font-family="sans-serif" font-size="22" ' +
  'text-anchor="middle">No poster</text></svg>'
);

// Small helper: make an element with a class and (safe) text
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function showStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.className = isError ? "error" : "";
}

// 1. Fill the genre checkboxes from GET /genres
async function loadGenres() {
  try {
    const res = await fetch(`${API}/genres`);
    const data = await res.json();
    genresBox.textContent = "";
    data.genres.forEach((g) => {
      const label = el("label");
      const input = el("input");
      input.type = "checkbox";
      input.name = "genre";
      input.value = g;
      label.append(input, el("span", "", g));
      genresBox.append(label);
    });
  } catch (err) {
    genresBox.textContent = "";
    showStatus("Can’t reach the server. Check that uvicorn is running.", true);
  }
}

// 2. Read the form and build the query string for GET /recommend
function buildParams() {
  const p = new URLSearchParams();
  p.set("mood", form.mood.value);
  p.set("industry", form.industry.value);
  p.set("years", form.years.value);
  if (form.gems.checked) p.set("gems_only", "true");
  document
    .querySelectorAll('input[name="genre"]:checked')
    .forEach((c) => p.append("genres", c.value));   // repeated: genres=A&genres=B
  return p;
}

// 3. Build one movie card from one item of the API response
function buildCard(m) {
  const card = el("article", "movie");

  const img = el("img");
  img.src = m.poster || PLACEHOLDER;
  img.alt = `${m.title} poster`;
  img.loading = "lazy";
  img.onerror = () => {
    img.onerror = null;          // avoid an endless loop
    img.src = PLACEHOLDER;
  };

  const body = el("div", "movie-body");
  const meta = el("p", "meta");
  meta.append(el("span", "", m.year), el("span", "rating", `★ ${m.rating}`), el("span", "", m.industry));

  body.append(
    el("h3", "", m.title),
    meta,
    el("p", "genres", m.genres.join(", ")),
    el("p", "overview", m.overview)
  );

  card.append(img, body);
  return card;
}

// 4. Ask the API for one page (5 movies) and draw it
async function loadMovies(page) {
  const params = new URLSearchParams(lastParams);
  params.set("page", page);

  showStatus("Finding movies…");
  resultsEl.textContent = "";
  nextBtn.hidden = true;

  try {
    const res = await fetch(`${API}/recommend?${params}`);
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    const data = await res.json();
    currentPage = data.page;

    if (data.count === 0) {
      showStatus("No movies found. Try fewer genres, a longer time range, or both industries.");
      return;
    }

    showStatus("");
    data.results.forEach((m) => resultsEl.append(buildCard(m)));
    nextBtn.hidden = !data.has_more;          // hide the button when there is nothing more
    resultsEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    showStatus("Something went wrong. Check that the server is running and try again.", true);
  }
}

// 5. Wire up the buttons
form.addEventListener("submit", (e) => {
  e.preventDefault();               // stop the page from reloading
  lastParams = buildParams();       // remember the filters for "Show next 5"
  loadMovies(0);
});

nextBtn.addEventListener("click", () => loadMovies(currentPage + 1));

loadGenres();