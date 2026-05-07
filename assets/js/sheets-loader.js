const SHEET_SOURCES = {
  news: {
    url:      'https://script.google.com/macros/s/AKfycbwYkHxwW7x32QUdDFMPSf71nqnbq99F7hOwiWEU1Ur7VvZJkr8WrE7RfAreTV6zUtIP/exec',
    sheet:    'News',
    cacheKey: 'libraryNewsCache'
  },
  donors: {
    url:      'https://script.google.com/macros/s/AKfycbxkTuhlVbRfe7CKhCIgEWTIDWPdYDtGyX7ulYopnPrHVqMjVhB547tuUQ2nN_5YOx1-/exec',
    sheet:    'Donors',
    cacheKey: 'libraryDonorsCache'
  },
  arrivals: {
    url:      'https://script.google.com/macros/s/AKfycbzlaD98X92gKNmvnFfAQHuri9uR6dvKlZIFEFdLbhKuAm_jkdaI7NCDqv-Oq0CFo2rm/exec',
    sheet:    'nadhod',
    cacheKey: 'libraryArrivalsCache'
  },
  exhibitions: {
    url:      'https://script.google.com/macros/s/AKfycbxBxMLhgyCESd6jRuCh5H53cLOdEj9IvUoF8dS9eTuk_qrvft-hZUSYa_tsDtVDZ-OwEw/exec',
    sheet:    'virt',
    cacheKey: 'libraryExhibitionsCache'
  }
};

async function fetchFromSource(src) {
  const url = `${src.url}?sheet=${encodeURIComponent(src.sheet)}&t=${Date.now()}`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
}

function readCache(cacheKey) {
  try {
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function writeCache(cacheKey, data) {
  try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch (e) {}
}

async function loadSheet(opts) {
  const {
    source,
    containerId,
    renderer,
    limit        = null,
    pageSize     = null,
    reverse      = true,
    groupBy      = null,
    errorMessage = 'Не вдалося завантажити дані. Перевірте з\'єднання.'
  } = opts;

  const src = SHEET_SOURCES[source];
  if (!src) { console.error(`sheets-loader: невідоме джерело "${source}"`); return; }

  const container = document.getElementById(containerId);
  if (!container) return;

  let allData = [];
  let shown   = limit !== null ? limit
              : pageSize !== null ? pageSize
              : Infinity;

  const applyOrder = (d) => reverse ? [...d].reverse() : d;

  const cached = readCache(src.cacheKey);
  if (cached) {
    allData = cached;
    draw();
  }

  try {
    const rawFresh = await fetchFromSource(src);
    const fresh    = applyOrder(rawFresh);
    if (JSON.stringify(fresh) !== JSON.stringify(cached)) {
      writeCache(src.cacheKey, fresh);
      allData = fresh;
      draw();
    }
  } catch (err) {
    console.error(`sheets-loader (${source}):`, err);
    if (!cached) {
      container.innerHTML =
        `<div class="text-center text-red-500 py-6 font-semibold bg-white rounded-lg border border-gray-200">${errorMessage}</div>`;
    }
  }

  function draw() {
    let html;

    if (groupBy) {
      const groups = {};
      allData.forEach(item => {
        const key = item[groupBy];
        if (!groups[key]) groups[key] = { key, items: [] };
        groups[key].items.push(item);
      });
      const keys = Object.keys(groups).sort((a, b) => reverse ? (b > a ? 1 : -1) : (a > b ? 1 : -1));
      const sliced = (limit !== null || pageSize !== null) ? keys.slice(0, shown) : keys;
      html = sliced.map(k => renderer(groups[k])).join('');
    } else {
      const slice = allData.slice(0, shown);
      html = slice.map(renderer).join('');
    }

    let moreBtn = '';
    const totalCount = groupBy
      ? new Set(allData.map(x => x[groupBy])).size
      : allData.length;
    const hasMore     = shown < totalCount;
    const canPaginate = pageSize !== null;

    if (canPaginate && hasMore) {
      moreBtn = `
        <div class="mt-12 text-center">
          <button type="button" data-load-more
            class="inline-flex items-center justify-center bg-white border border-gray-300 text-[#2C3E50] px-6 py-2.5 rounded shadow-sm hover:bg-gray-50 transition-all font-bold text-[15px]">
            Показати більше
          </button>
        </div>`;
    }

    container.innerHTML = html + moreBtn;

    const btn = container.querySelector('[data-load-more]');
    if (btn) {
      btn.addEventListener('click', () => {
        shown += pageSize;
        draw();
      });
    }
  }
}

async function findInSheet(opts) {
  const { source, id, onFound, onNotFound, onError } = opts;

  const src = SHEET_SOURCES[source];
  if (!src) { console.error(`sheets-loader: невідоме джерело "${source}"`); return; }

  if (id === undefined || id === null || id === '') {
    if (onNotFound) onNotFound();
    return;
  }

  const sameId = (a) => String(a.id) === String(id);

  const cached = readCache(src.cacheKey);
  let currentItem = null;
  if (cached) {
    currentItem = cached.find(sameId) || null;
    if (currentItem && onFound) onFound(currentItem);
  }

  try {
    const rawFresh = await fetchFromSource(src);
    if (JSON.stringify(rawFresh) !== JSON.stringify(cached)) {
      writeCache(src.cacheKey, rawFresh);
    }
    const freshItem = rawFresh.find(sameId) || null;

    if (freshItem && JSON.stringify(freshItem) !== JSON.stringify(currentItem)) {
      if (onFound) onFound(freshItem);
    }
    if (!freshItem && !currentItem) {
      if (onNotFound) onNotFound();
    }
  } catch (err) {
    console.error(`sheets-loader findInSheet (${source}):`, err);
    if (!currentItem && onError) onError(err);
  }
}

window.loadSheet    = loadSheet;
window.findInSheet  = findInSheet;

const folderMap = {
  author:       'authors',
  event:        'events',
  exhibition:   'exhibitions',
  nauk:         'nauk',
  libnewspaper: 'libnewspaper'
};

const page = window.location.pathname.split('/').pop() || 'index.html';
document.querySelectorAll('.menu-dropdown a').forEach(a => {
  const href = (a.getAttribute('href') || '').split('/').pop();
  if (href && href === page) {
    a.classList.add('nav-item-active');
    const group = a.closest('.menu-group');
    if (group) group.classList.add('nav-group-active');
  }
});



