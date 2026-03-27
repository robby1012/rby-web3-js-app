// ─── Config ───────────────────────────────────────────────
const API_BASE = 'https://api.coingecko.com/api/v3';
const PER_PAGE = 20;

const SYMBOLS = {
  usd: '$', eur: '€', gbp: '£', jpy: '¥', btc: '₿',
};

const searchInput       = document.getElementById('search-input');
const currencySelect    = document.getElementById('currency-select');
const sortSelect        = document.getElementById('sort-select');
const refreshBtn        = document.getElementById('refresh-btn');
const autoRefreshToggle = document.getElementById('auto-refresh-toggle');
const lastUpdatedEl     = document.getElementById('last-updated');
const loadingEl         = document.getElementById('loading');
const errorMsg          = document.getElementById('error-msg');
const tableWrapper      = document.getElementById('table-wrapper');
const ratesBody         = document.getElementById('rates-body');
const paginationEl      = document.getElementById('pagination');
const prevBtn           = document.getElementById('prev-btn');
const nextBtn           = document.getElementById('next-btn');
const pageInfoEl        = document.getElementById('page-info');

let currentPage   = 1;
let allCoins      = [];
let filteredCoins = [];
let autoRefreshId = null;

function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }

function formatNumber(num, currency) {
  if (num == null) return '—';
  const sym = SYMBOLS[currency] || '';
  if (currency === 'btc') {
    return `${sym}${num.toFixed(8)}`;
  }
  if (num >= 1e9)  return `${sym}${(num / 1e9).toFixed(2)}B`;
  if (num >= 1e6)  return `${sym}${(num / 1e6).toFixed(2)}M`;
  if (num >= 1)    return `${sym}${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `${sym}${num.toPrecision(4)}`;
}

function formatPrice(num, currency) {
  if (num == null) return '—';
  const sym = SYMBOLS[currency] || '';
  if (currency === 'btc') return `${sym}${num.toFixed(8)}`;
  if (num >= 1) return `${sym}${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
  return `${sym}${num.toPrecision(4)}`;
}

function drawSparkline(canvas, data, isPositive) {
  if (!data || data.length === 0) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  ctx.beginPath();
  ctx.strokeStyle = isPositive ? '#34d399' : '#f87171';
  ctx.lineWidth = 1.5;

  data.forEach((val, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((val - min) / range) * (h - 4) - 2;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  ctx.stroke();
}

async function fetchRates() {
  const currency = currencySelect.value;

  show(loadingEl);
  hide(errorMsg);
  hide(tableWrapper);
  hide(paginationEl);

  try {
    const url = `${API_BASE}/coins/markets?vs_currency=${encodeURIComponent(currency)}&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h`;
    const res = await fetch(url);

    if (!res.ok) {
      throw new Error(`API error: ${res.status}`);
    }

    allCoins = await res.json();
    applyFilterAndSort();

    lastUpdatedEl.textContent = `Last updated: ${new Date().toLocaleTimeString()}`;
    hide(loadingEl);
    show(tableWrapper);
    show(paginationEl);
  } catch (err) {
    hide(loadingEl);
    errorMsg.textContent = `Failed to load rates. ${err.message}`;
    show(errorMsg);
  }
}

function applyFilterAndSort() {
  const query = searchInput.value.trim().toLowerCase();
  const sortBy = sortSelect.value;

  filteredCoins = allCoins.filter((c) =>
    c.name.toLowerCase().includes(query) ||
    c.symbol.toLowerCase().includes(query)
  );

  filteredCoins.sort((a, b) => {
    switch (sortBy) {
      case 'market_cap_asc':  return (a.market_cap || 0) - (b.market_cap || 0);
      case 'market_cap_desc': return (b.market_cap || 0) - (a.market_cap || 0);
      case 'price_asc':       return (a.current_price || 0) - (b.current_price || 0);
      case 'price_desc':      return (b.current_price || 0) - (a.current_price || 0);
      case 'change_asc':      return (a.price_change_percentage_24h || 0) - (b.price_change_percentage_24h || 0);
      case 'change_desc':     return (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0);
      default: return 0;
    }
  });

  currentPage = 1;
  renderTable();
}

function renderTable() {
  const currency = currencySelect.value;
  const totalPages = Math.max(1, Math.ceil(filteredCoins.length / PER_PAGE));
  currentPage = Math.min(currentPage, totalPages);

  const start = (currentPage - 1) * PER_PAGE;
  const pageCoins = filteredCoins.slice(start, start + PER_PAGE);

  ratesBody.innerHTML = '';

  if (pageCoins.length === 0) {
    ratesBody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:2rem;">No coins found.</td></tr>`;
    return;
  }

  pageCoins.forEach((coin, idx) => {
    const change = coin.price_change_percentage_24h;
    const changeClass = change >= 0 ? 'change-up' : 'change-down';
    const changeText = change != null ? `${change >= 0 ? '+' : ''}${change.toFixed(2)}%` : '—';

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="col-rank">${start + idx + 1}</td>
      <td class="col-name">
        <div class="coin-info">
          <img class="coin-icon" src="${coin.image}" alt="${coin.symbol}" loading="lazy" />
          <span class="coin-name">${coin.name}</span>
          <span class="coin-symbol">${coin.symbol}</span>
        </div>
      </td>
      <td class="col-price">${formatPrice(coin.current_price, currency)}</td>
      <td class="col-change ${changeClass}">${changeText}</td>
      <td class="col-high">${formatPrice(coin.high_24h, currency)}</td>
      <td class="col-low">${formatPrice(coin.low_24h, currency)}</td>
      <td class="col-mcap">${formatNumber(coin.market_cap, currency)}</td>
      <td class="col-sparkline"><canvas class="sparkline-canvas" width="90" height="32"></canvas></td>
    `;

    ratesBody.appendChild(tr);

    const canvas = tr.querySelector('.sparkline-canvas');
    const sparkdata = coin.sparkline_in_7d?.price;
    if (canvas && sparkdata) {
      drawSparkline(canvas, sparkdata, change >= 0);
    }
  });

  pageInfoEl.textContent = `Page ${currentPage} of ${totalPages}`;
  prevBtn.disabled = currentPage <= 1;
  nextBtn.disabled = currentPage >= totalPages;
}

function startAutoRefresh() {
  stopAutoRefresh();
  if (autoRefreshToggle.checked) {
    autoRefreshId = setInterval(fetchRates, 30_000);
  }
}

function stopAutoRefresh() {
  if (autoRefreshId) {
    clearInterval(autoRefreshId);
    autoRefreshId = null;
  }
}

refreshBtn.addEventListener('click', fetchRates);

currencySelect.addEventListener('change', fetchRates);

sortSelect.addEventListener('change', applyFilterAndSort);

searchInput.addEventListener('input', applyFilterAndSort);

autoRefreshToggle.addEventListener('change', startAutoRefresh);

prevBtn.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    renderTable();
  }
});

nextBtn.addEventListener('click', () => {
  const totalPages = Math.ceil(filteredCoins.length / PER_PAGE);
  if (currentPage < totalPages) {
    currentPage++;
    renderTable();
  }
});

fetchRates();
startAutoRefresh();
