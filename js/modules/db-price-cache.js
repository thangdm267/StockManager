// ===== DATABASE & PRICE CACHE MODULE =====
let localPricesCache = {};
let historicalPricesCache = {};
let priceDBInstance = null;
let fileDBInstance = null;

const PRICE_DB_NAME = 'StockMasterHistPricesDB';
const PRICE_STORE_NAME = 'prices';

function getPriceDB() {
    if (priceDBInstance) return Promise.resolve(priceDBInstance);
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(PRICE_DB_NAME, 1);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(PRICE_STORE_NAME)) {
                db.createObjectStore(PRICE_STORE_NAME);
            }
        };
        request.onsuccess = (e) => {
            priceDBInstance = e.target.result;
            priceDBInstance.onversionchange = () => {
                priceDBInstance.close();
                priceDBInstance = null;
            };
            resolve(priceDBInstance);
        };
        request.onerror = (e) => reject(e.target.error);
    });
}

function getStoredPrices(ticker) {
    return new Promise(async (resolve) => {
        try {
            const db = await getPriceDB();
            const tx = db.transaction(PRICE_STORE_NAME, 'readonly');
            const store = tx.objectStore(PRICE_STORE_NAME);
            const req = store.get(ticker.toUpperCase().trim());
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => resolve([]);
        } catch (e) {
            console.error("IndexedDB read error:", e);
            resolve([]);
        }
    });
}

function saveStoredPrices(ticker, prices) {
    return new Promise(async (resolve, reject) => {
        try {
            const db = await getPriceDB();
            const tx = db.transaction(PRICE_STORE_NAME, 'readwrite');
            const store = tx.objectStore(PRICE_STORE_NAME);
            const req = store.put(prices, ticker.toUpperCase().trim());
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        } catch (e) {
            console.error("IndexedDB write error:", e);
            reject(e);
        }
    });
}

function deleteStoredPrices(ticker) {
    return new Promise(async (resolve, reject) => {
        try {
            const db = await getPriceDB();
            const tx = db.transaction(PRICE_STORE_NAME, 'readwrite');
            const store = tx.objectStore(PRICE_STORE_NAME);
            const req = store.delete(ticker.toUpperCase().trim());
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        } catch (e) {
            console.error("IndexedDB delete error:", e);
            reject(e);
        }
    });
}

function clearAllStoredPrices() {
    return new Promise(async (resolve, reject) => {
        try {
            const db = await getPriceDB();
            const tx = db.transaction(PRICE_STORE_NAME, 'readwrite');
            const store = tx.objectStore(PRICE_STORE_NAME);
            const req = store.clear();
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        } catch (e) {
            console.error("IndexedDB clear error:", e);
            reject(e);
        }
    });
}

async function initPriceDatabase() {
    // 1. Migrate from localStorage to IndexedDB if any exist
    let migrated = false;
    for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith('stockMasterHistPrices_')) {
            const ticker = key.replace('stockMasterHistPrices_', '');
            try {
                const raw = localStorage.getItem(key);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    await saveStoredPrices(ticker, parsed);
                    migrated = true;
                }
                localStorage.removeItem(key);
            } catch (err) {
                console.error("Failed to migrate price for ticker: " + ticker, err);
            }
        }
    }
    if (migrated) {
        console.log("Successfully migrated historical prices from localStorage to IndexedDB.");
    }

    // 2. Load all into localPricesCache
    try {
        const db = await getPriceDB();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(PRICE_STORE_NAME, 'readonly');
            const store = tx.objectStore(PRICE_STORE_NAME);
            const req = store.openCursor();
            req.onsuccess = (e) => {
                const cursor = e.target.result;
                if (cursor) {
                    localPricesCache[cursor.key] = cursor.value;
                    cursor.continue();
                } else {
                    resolve();
                }
            };
            req.onerror = () => reject(req.error);
        });
    } catch (e) {
        console.error("Failed to load historical prices from IndexedDB:", e);
    }
}

async function preloadHistoricalPricesCache() {
    if (typeof StockDB === 'undefined') return;
    try {
        const allTickers = await StockDB.getAllTickers();
        historicalPricesCache = {};
        // Helper: normalize any dateVal to a numeric timestamp for sorting
        const toTs = (d) => {
            if (typeof d.dateVal === 'number' && d.dateVal > 1e10) return d.dateVal;
            if (typeof d.dateVal === 'string' && d.dateVal) {
                const p = d.dateVal.split('-');
                if (p.length === 3) return new Date(parseInt(p[0]), parseInt(p[1])-1, parseInt(p[2])).getTime();
            }
            if (d.dateStr) {
                const p = d.dateStr.split('/');
                if (p.length === 3) return new Date(parseInt(p[2]), parseInt(p[1])-1, parseInt(p[0])).getTime();
            }
            return 0;
        };

        const loadPromises = allTickers.map(async (ticker) => {
            const prices = await StockDB.getPrices(ticker);
            if (prices && prices.length > 0) {
                // Always sort newest-first so RRG and other consumers get correct order
                prices.sort((a, b) => toTs(b) - toTs(a));
                historicalPricesCache[ticker] = prices;
            }
        });

        await Promise.all(loadPromises);
        console.log("Đã preload cache lịch sử giá thành công cho", Object.keys(historicalPricesCache).length, "mã.");
    } catch (e) {
        console.error("Lỗi preload cache lịch sử giá:", e);
    }
}

async function preloadPriceCache() {
    if (typeof StockDB === 'undefined') return;
    if (typeof clearRatingsCache === 'function') {
        clearRatingsCache();
    }
    try {
        await preloadHistoricalPricesCache();
        const allTickers = await StockDB.getAllTickers();
        currentPrices = {};
        for (const ticker of allTickers) {
            const prices = historicalPricesCache[ticker];
            if (prices && prices.length > 0) {
                const latest = prices[0]; // Mảng sắp xếp giảm dần (newest first)
                const price = latest.adjusted || latest.close || 0;
                if (price > 0) {
                    currentPrices[ticker] = price;
                }
            }
        }
        localStorage.setItem('stockMasterCurrentPrices', JSON.stringify(currentPrices));
        console.log("Đã preload cache giá hiện tại thành công cho", Object.keys(currentPrices).length, "mã.");
    } catch (e) {
        console.error("Lỗi preloading cache giá:", e);
    }
}

function parseExcelNum(val) {
    if (val === undefined || val === null || val === '') return 0;
    if (typeof val === 'number') return val;
    
    let str = String(val).trim();
    str = str.replace(/[^0-9.,-]/g, '');
    
    if (str === '') return 0;
    
    const dotCount = (str.match(/\./g) || []).length;
    const commaCount = (str.match(/,/g) || []).length;
    
    if (dotCount > 0 && commaCount > 0) {
        const lastDot = str.lastIndexOf('.');
        const lastComma = str.lastIndexOf(',');
        if (lastDot > lastComma) {
            str = str.replace(/,/g, '');
        } else {
            str = str.replace(/\./g, '').replace(/,/g, '.');
        }
    } else if (dotCount > 1) {
        str = str.replace(/\./g, '');
    } else if (commaCount > 1) {
        str = str.replace(/,/g, '');
    } else if (dotCount === 1 && commaCount === 0) {
        const parts = str.split('.');
        const decimalPart = parts[1];
        if (decimalPart.length === 3) {
            const rawStr = String(val).trim();
            const dotIdx = rawStr.indexOf('.');
            const beforeDot = dotIdx !== -1 ? rawStr.substring(0, dotIdx) : '';
            const hasPrecedingSeparator = /[\s,]/.test(beforeDot) || (beforeDot.match(/\./g) || []).length > 0;
            if (hasPrecedingSeparator) {
                str = str.replace(/\./g, '');
            }
        }
    } else if (commaCount === 1 && dotCount === 0) {
        const parts = str.split(',');
        const decimalPart = parts[1];
        if (decimalPart.length === 3) {
            str = str.replace(/,/g, '');
        } else {
            str = str.replace(/,/g, '.');
        }
    }
    
    return parseFloat(str) || 0;
}

function formatExcelDateStr(dateVal) {
    if (dateVal === undefined || dateVal === null || dateVal === '') return '';
    if (dateVal instanceof Date) {
        const adjustedDate = new Date(dateVal.getTime() + 12 * 60 * 60 * 1000);
        const y = adjustedDate.getUTCFullYear();
        const m = String(adjustedDate.getUTCMonth() + 1).padStart(2, '0');
        const d = String(adjustedDate.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    if (typeof dateVal === 'number') {
        const dateObj = XLSX.SSF.parse_date_code(dateVal);
        if (dateObj) {
            return `${dateObj.y}-${String(dateObj.m).padStart(2, '0')}-${String(dateObj.d).padStart(2, '0')}`;
        }
    }
    let str = String(dateVal).trim().split(' ')[0].split('T')[0];
    if (str.includes('/')) {
        const parts = str.split('/');
        if (parts.length === 3) {
            const yearStr = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
            return `${yearStr}-${String(parts[1]).padStart(2, '0')}-${String(parts[0]).padStart(2, '0')}`;
        }
    }
    if (str.includes('-')) {
        const parts = str.split('-');
        if (parts.length === 3 && parts[0].length !== 4) {
            const yearStr = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
            return `${yearStr}-${String(parts[1]).padStart(2, '0')}-${String(parts[0]).padStart(2, '0')}`;
        }
    }
    return str;
}

function parsePricesWorksheet(worksheet, defaultTicker = '') {
    const aoa = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    if (aoa.length === 0) return [];

    let headerRowIndex = -1;
    let colTypes = [];

    for (let i = 0; i < Math.min(20, aoa.length); i++) {
        const row = aoa[i] || [];
        let foundDate = false;
        let foundClose = false;
        
        const tempColTypes = [];
        for (let c = 0; c < row.length; c++) {
            const val = String(row[c] || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
            if (val === 'ma' || val === 'ticker' || val === 'symbol' || val === 'ck') {
                tempColTypes[c] = 'ticker';
            } else if (val === 'ngay' || val === 'date' || val === 'time') {
                tempColTypes[c] = 'date';
                foundDate = true;
            } else if (val === 'gia dong cua' || val === 'dong cua' || val === 'close' || val === 'lan cuoi') {
                tempColTypes[c] = 'close';
                foundClose = true;
            } else if (val === 'gia dieu chinh' || val === 'dieu chinh' || val === 'adjusted' || val === 'adjusted close' || val === 'dong cua dieu chinh' || val === 'gia dong cua dieu chinh') {
                tempColTypes[c] = 'adjusted';
            } else if (val === 'gia mo cua' || val === 'mo cua' || val === 'open') {
                tempColTypes[c] = 'open';
            } else if (val === 'gia cao nhat' || val === 'cao nhat' || val === 'high' || val === 'cao') {
                tempColTypes[c] = 'high';
            } else if (val === 'gia thap nhat' || val === 'thap nhat' || val === 'low' || val === 'thap') {
                tempColTypes[c] = 'low';
            } else if (val === 'khoi luong khop lenh' || val === 'khoi luong khop' || val === 'khoi luong' || val === 'kl' || val === 'volume' || val === 'kl khop' || val === 'kl khop lenh' || val === 'klgd' || val === 'kl gd' || val === 'kl giao dich' || val === 'khoi luong giao dich') {
                tempColTypes[c] = 'volume';
            } else if (val === 'san' || val === 'exchange' || val === 'market') {
                tempColTypes[c] = 'san';
            }
        }
        if (foundDate && foundClose) {
            headerRowIndex = i;
            colTypes = tempColTypes;
            break;
        }
    }

    const blocks = [];
    if (headerRowIndex !== -1) {
        for (let c = 0; c < colTypes.length; c++) {
            if (colTypes[c] === 'ticker') {
                let dateIdx = -1;
                let closeIdx = -1;
                let adjustedIdx = -1;
                let openIdx  = -1;
                let highIdx  = -1;
                let lowIdx   = -1;
                let volumeIdx = -1;
                let sanIdx = -1;
                for (let j = c + 1; j < colTypes.length; j++) {
                    if (colTypes[j] === 'ticker') break;
                    if (colTypes[j] === 'date'     && dateIdx     === -1) dateIdx     = j;
                    if (colTypes[j] === 'close'    && closeIdx    === -1) closeIdx    = j;
                    if (colTypes[j] === 'adjusted' && adjustedIdx === -1) adjustedIdx = j;
                    if (colTypes[j] === 'open'     && openIdx     === -1) openIdx     = j;
                    if (colTypes[j] === 'high'     && highIdx     === -1) highIdx     = j;
                    if (colTypes[j] === 'low'      && lowIdx      === -1) lowIdx      = j;
                    if (colTypes[j] === 'volume'   && volumeIdx   === -1) volumeIdx   = j;
                    if (colTypes[j] === 'san'      && sanIdx      === -1) sanIdx      = j;
                }
                if (dateIdx !== -1 && closeIdx !== -1) {
                    blocks.push({
                        tickerIdx: c,
                        dateIdx,
                        closeIdx,
                        adjustedIdx,
                        openIdx,
                        highIdx,
                        lowIdx,
                        volumeIdx,
                        sanIdx
                    });
                }
            }
        }

        if (blocks.length === 0) {
            let dateIdx     = colTypes.indexOf('date');
            let closeIdx    = colTypes.indexOf('close');
            let adjustedIdx = colTypes.indexOf('adjusted');
            let openIdx     = colTypes.indexOf('open');
            let highIdx     = colTypes.indexOf('high');
            let lowIdx      = colTypes.indexOf('low');
            let volumeIdx   = colTypes.indexOf('volume');
            let sanIdx      = colTypes.indexOf('san');
            if (dateIdx !== -1 && closeIdx !== -1) {
                blocks.push({
                    tickerIdx: -1,
                    dateIdx,
                    closeIdx,
                    adjustedIdx,
                    openIdx,
                    highIdx,
                    lowIdx,
                    volumeIdx,
                    sanIdx
                });
            }
        }
    }

    if (blocks.length === 0) {
        headerRowIndex = 0;
        blocks.push({
            tickerIdx: -1,
            dateIdx:     0,
            closeIdx:    1,
            adjustedIdx: -1,
            openIdx:     -1,
            highIdx:     -1,
            lowIdx:      -1,
            volumeIdx:   2,
            sanIdx:      -1
        });
    }

    const parsedRecords = [];
    for (let i = headerRowIndex + 1; i < aoa.length; i++) {
        const row = aoa[i] || [];
        if (row.length === 0) continue;

        blocks.forEach(block => {
            const { tickerIdx, dateIdx, closeIdx, adjustedIdx, openIdx, highIdx, lowIdx, volumeIdx, sanIdx } = block;

            let rowTicker = "";
            if (tickerIdx !== -1 && row[tickerIdx] !== undefined && row[tickerIdx] !== null && row[tickerIdx] !== "") {
                rowTicker = String(row[tickerIdx]).toUpperCase().trim();
            } else {
                rowTicker = defaultTicker;
            }

            if (!rowTicker) return;

            let rawDate = row[dateIdx];
            if (rawDate === undefined || rawDate === null || rawDate === "") return;
            if (typeof rawDate === 'string') {
                rawDate = rawDate.split(' ')[0].split('T')[0];
            }

            let dateStr = "";
            let dateVal = null;
            const dateIso = formatExcelDateStr(rawDate);
            if (dateIso) {
                const parts = dateIso.split('-');
                if (parts.length === 3) {
                    dateVal = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
                    dateStr = `${parts[2]}/${parts[1]}/${parts[0]}`;
                }
            }

            if (!dateVal || isNaN(dateVal.getTime())) {
                return;
            }

            let close = parseExcelNum(row[closeIdx]);
            if (close <= 0) return;

            let adjusted = close;
            if (adjustedIdx !== -1 && adjustedIdx !== undefined && row[adjustedIdx] !== undefined && row[adjustedIdx] !== null && row[adjustedIdx] !== "") {
                adjusted = parseExcelNum(row[adjustedIdx]);
            }

            const isIndex = rowTicker.endsWith('INDEX') || rowTicker === 'VNINDEX' || rowTicker === 'HN-INDEX' || rowTicker === 'HNX-INDEX' || rowTicker === 'VN30INDEX' || rowTicker === 'HNX';

            if (close >= 1000 || isIndex) close /= 1000;
            if (adjusted >= 1000 || isIndex) adjusted /= 1000;

            let open = 0, high = 0, low = 0;
            if (openIdx !== -1 && row[openIdx] !== undefined) {
                open = parseExcelNum(row[openIdx]);
                if (open >= 1000 || isIndex) open /= 1000;
            }
            if (highIdx !== -1 && row[highIdx] !== undefined) {
                high = parseExcelNum(row[highIdx]);
                if (high >= 1000 || isIndex) high /= 1000;
            }
            if (lowIdx !== -1 && row[lowIdx] !== undefined) {
                low = parseExcelNum(row[lowIdx]);
                if (low >= 1000 || isIndex) low /= 1000;
            }

            let volume = 0;
            if (volumeIdx !== -1 && row[volumeIdx] !== undefined) {
                volume = parseExcelNum(row[volumeIdx]);
            }

            let san = "";
            if (sanIdx !== -1 && row[sanIdx] !== undefined && row[sanIdx] !== null) {
                san = String(row[sanIdx]).trim().toUpperCase();
            }
            if (!san) {
                if (rowTicker === 'VNINDEX') san = 'HOSE';
                else if (rowTicker === 'HN-INDEX' || rowTicker === 'HNX-INDEX') san = 'HNX';
            }

            parsedRecords.push({
                ticker: rowTicker,
                dateVal: dateVal.getTime(),
                dateStr,
                open,
                high,
                low,
                close,
                adjusted,
                volume,
                san
            });

            if (rowTicker === 'IDX') {
                parsedRecords.push({
                    ticker: 'VNINDEX',
                    dateVal: dateVal.getTime(),
                    dateStr,
                    open,
                    high,
                    low,
                    close,
                    adjusted,
                    volume,
                    san
                });
            }
        });
    }

    return parsedRecords;
}

// Global utility helper functions
function getTickerExchange(ticker) {
    if (!ticker) return 'HOSE';
    ticker = ticker.toUpperCase().trim();
    if (ticker === 'VNINDEX' || ticker === 'VN30INDEX') return 'HOSE';
    if (ticker === 'HN-INDEX' || ticker === 'HNX-INDEX' || ticker === 'HNX') return 'HNX';
    
    const hist = historicalPricesCache[ticker];
    if (hist && hist.length > 0) {
        for (let i = 0; i < hist.length; i++) {
            if (hist[i].san) return hist[i].san.toUpperCase().trim();
        }
    }
    return 'HOSE';
}

const VN30_LIST = ['ACB', 'BCM', 'BID', 'BVH', 'CTG', 'FPT', 'GAS', 'GVR', 'HDB', 'HPG', 'MBB', 'MSN', 'MWG', 'PLX', 'POW', 'SAB', 'SHB', 'SSB', 'SSI', 'STB', 'TCB', 'TPB', 'VCB', 'VHM', 'VIB', 'VIC', 'VJC', 'VNM', 'VPB', 'VRE'];
const HNX30_LIST = ['CEO', 'DTD', 'DXP', 'GKM', 'IDC', 'KFS', 'L14', 'LAS', 'MBS', 'NBC', 'NTP', 'PVS', 'S99', 'SHS', 'TNG', 'TUT', 'VC2', 'VCS'];

function matchesGroup(ticker, group) {
    const cleanTicker = ticker.toUpperCase().trim();
    if (group === 'all') return true;
    if (group === 'hose') return getTickerExchange(cleanTicker) === 'HOSE';
    if (group === 'hnx') return getTickerExchange(cleanTicker) === 'HNX';
    if (group === 'vn30') return VN30_LIST.includes(cleanTicker);
    if (group === 'hnx30') return HNX30_LIST.includes(cleanTicker);
    if (group === 'index') {
        return cleanTicker.endsWith('INDEX') || ['VNINDEX', 'HN-INDEX', 'HNX-INDEX', 'VN30INDEX', 'HNX', 'HNX30', 'VN30', 'UPCOM'].includes(cleanTicker);
    }
    return true;
}

function updatePriceDbHoldingSelect() {
    const select = document.getElementById('price-db-holding-select');
    if (!select) return;
    
    const tickers = [...new Set(globalTradeData
        .filter(t => ['mua', 'bán'].includes(String(t["Tên lệnh"]).toLowerCase()))
        .map(t => String(t["Mã"] || "").trim().toUpperCase())
        .filter(Boolean)
    )].sort();

    select.innerHTML = '<option value="">-- Chọn mã --</option>';
    tickers.forEach(t => {
        const option = document.createElement('option');
        option.value = t;
        option.textContent = t;
        select.appendChild(option);
    });
}

async function renderPriceDbStoredList() {
    const tbodyLeft = document.getElementById('price-db-stored-table-body-left');
    const tbodyRight = document.getElementById('price-db-stored-table-body-right');
    const countEl = document.getElementById('price-db-ticker-count');
    
    if (tbodyLeft) tbodyLeft.innerHTML = '';
    if (tbodyRight) tbodyRight.innerHTML = '';
    
    let metadataList = [];
    if (typeof StockDB !== 'undefined') {
        metadataList = await StockDB.getAllPricesMetadata() || [];
    }

    if (countEl) countEl.textContent = metadataList.length > 0 ? `${metadataList.length} mã` : '';

    // Populate search suggestion list (datalist)
    const datalist = document.getElementById('price-db-search-datalist');
    if (datalist) {
        datalist.innerHTML = metadataList.map(item => {
            const san = getTickerExchange(item.ticker);
            return `<option value="${item.ticker}">${item.ticker} - Sàn ${san}</option>`;
        }).join('');
    }

    const searchInput = document.getElementById('price-db-search-input');
    const searchQuery = searchInput ? searchInput.value.trim().toUpperCase() : '';

    const filteredTickers = metadataList.filter(item => {
        const matchesGrp = matchesGroup(item.ticker, currentPriceDbGroupFilter);
        const matchesSearch = !searchQuery || item.ticker.includes(searchQuery);
        return matchesGrp && matchesSearch;
    });

    if (filteredTickers.length === 0) {
        const emptyRow = `<tr><td colspan="7" class="empty-state" style="text-align: center; padding: 20px; color: var(--text-secondary);">Không có mã nào phù hợp với điều kiện lọc.</td></tr>`;
        if (tbodyLeft) tbodyLeft.innerHTML = emptyRow;
        return;
    }

    // Pre-calculate metadata for sorting
    const processedTickers = filteredTickers.map(item => {
        const lastPrice = currentPrices[item.ticker] || 0;
        const firstDateVal = item.startDateStr !== '---' ? parseDate(item.startDateStr) : new Date(0);
        const lastDateVal = item.endDateStr !== '---' ? parseDate(item.endDateStr) : new Date(0);
        const san = getTickerExchange(item.ticker);

        return {
            ticker: item.ticker,
            count: item.count,
            firstDate: item.startDateStr,
            lastDate: item.endDateStr,
            lastPrice,
            firstDateVal,
            lastDateVal,
            san
        };
    });

    // Apply sorting based on priceDbStoredSort
    processedTickers.sort((a, b) => {
        let comparison = 0;
        const col = priceDbStoredSort.col;
        if (col === 'ticker') {
            comparison = a.ticker.localeCompare(b.ticker);
        } else if (col === 'san') {
            comparison = a.san.localeCompare(b.san);
        } else if (col === 'count') {
            comparison = a.count - b.count;
        } else if (col === 'firstDate') {
            comparison = a.firstDateVal - b.firstDateVal;
        } else if (col === 'lastDate') {
            comparison = a.lastDateVal - b.lastDateVal;
        } else if (col === 'lastPrice') {
            comparison = a.lastPrice - b.lastPrice;
        }
        return priceDbStoredSort.asc ? comparison : -comparison;
    });

    const totalItems = processedTickers.length;
    const totalPages = Math.ceil(totalItems / priceDbStoredItemsPerPage);
    if (priceDbStoredCurrentPage > totalPages) priceDbStoredCurrentPage = totalPages;
    if (priceDbStoredCurrentPage < 1) priceDbStoredCurrentPage = 1;

    const startIndex = (priceDbStoredCurrentPage - 1) * priceDbStoredItemsPerPage;
    const pageData = processedTickers.slice(startIndex, startIndex + priceDbStoredItemsPerPage);

    // Divide elements between Left and Right tables (up to 10 each)
    const rowsPerCol = Math.ceil(priceDbStoredItemsPerPage / 2);
    const leftData = pageData.slice(0, rowsPerCol);
    const rightData = pageData.slice(rowsPerCol);

    const renderItem = (item) => {
        const formattedPrice = formatPriceDbPrice(item.lastPrice * 1000);

        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
        tr.style.cursor = 'pointer';
        if (selectedPriceDbTicker === item.ticker) {
            tr.style.background = 'rgba(59, 130, 246, 0.1)';
        }

        tr.innerHTML = `
            <td class="ticker-click-target" style="padding: 4px 5px; font-weight: 600; color: var(--accent-color);">${item.ticker}</td>
            <td style="padding: 4px 5px; text-align: center; font-weight: 500; color: var(--text-secondary);">${item.san}</td>
            <td style="padding: 4px 5px; text-align: center; color: var(--text-primary);">${item.count}</td>
            <td style="padding: 4px 5px; text-align: center; color: var(--text-secondary);">${item.firstDate}</td>
            <td style="padding: 4px 5px; text-align: center; color: var(--text-secondary);">${item.lastDate}</td>
            <td style="padding: 4px 5px; text-align: right; font-weight: 600;">${formattedPrice}</td>
            <td style="padding: 4px 5px; text-align: center; white-space: nowrap;">
                <button class="icon-action-btn edit-btn" style="padding: 2px 6px; font-size: 0.72rem; background: rgba(59, 130, 246, 0.1); color: #3b82f6; border: 1px solid rgba(59, 130, 246, 0.2); margin-right: 4px;" title="Sửa tên mã hoặc sàn">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button class="icon-action-btn delete-btn" style="padding: 2px 6px; font-size: 0.72rem; background: rgba(239, 68, 68, 0.1); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.2);" title="Xóa mã này khỏi database giá">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;

        tr.querySelector('.ticker-click-target').addEventListener('click', () => {
            selectPriceDbTicker(item.ticker);
        });

        tr.querySelector('.edit-btn').addEventListener('click', async (e) => {
            e.stopPropagation();
            const newTicker = prompt(`Nhập mã mới cho cổ phiếu ${item.ticker} (để trống nếu không đổi tên):`, item.ticker);
            if (newTicker === null) return;
            const cleanNew = newTicker.trim().toUpperCase();
            
            const newSan = prompt(`Nhập sàn giao dịch mới cho ${cleanNew || item.ticker} (VD: HOSE, HNX, UPCOM):`, item.san);
            if (newSan === null) return;
            const cleanSan = newSan.trim().toUpperCase();

            if (cleanNew && cleanNew !== item.ticker) {
                // Rename Ticker
                if (typeof StockDB !== 'undefined') {
                    const prices = await StockDB.getPrices(item.ticker) || [];
                    prices.forEach(p => {
                        p.ticker = cleanNew;
                        if (cleanSan) p.san = cleanSan;
                    });
                    await StockDB.savePrices(cleanNew, prices);
                    await StockDB.deletePrices(item.ticker);
                }
                
                localPricesCache[cleanNew] = localPricesCache[item.ticker];
                delete localPricesCache[item.ticker];
                
                historicalPricesCache[cleanNew] = historicalPricesCache[item.ticker];
                delete historicalPricesCache[item.ticker];

                currentPrices[cleanNew] = currentPrices[item.ticker];
                delete currentPrices[item.ticker];

                if (selectedPriceDbTicker === item.ticker) {
                    selectedPriceDbTicker = cleanNew;
                }
                alert(`Đã đổi tên mã thành công từ [${item.ticker}] sang [${cleanNew}]!`);
            } else if (cleanSan && cleanSan !== item.san) {
                // Change Exchange only
                if (typeof StockDB !== 'undefined') {
                    const prices = await StockDB.getPrices(item.ticker) || [];
                    prices.forEach(p => {
                        p.san = cleanSan;
                    });
                    await StockDB.savePrices(item.ticker, prices);
                }
                alert(`Đã cập nhật sàn giao dịch thành công cho [${item.ticker}] sang [${cleanSan}]!`);
            }

            await renderPriceDbStoredList();
            if (typeof updatePriceDbHoldingSelect === 'function') updatePriceDbHoldingSelect();
        });

        tr.querySelector('.delete-btn').addEventListener('click', async (e) => {
            e.stopPropagation();
            if (confirm(`Bạn có chắc chắn muốn xóa toàn bộ lịch sử giá của mã [${item.ticker}]?`)) {
                if (typeof StockDB !== 'undefined') {
                    await StockDB.deletePrices(item.ticker);
                }
                delete localPricesCache[item.ticker];
                delete historicalPricesCache[item.ticker];
                delete currentPrices[item.ticker];
                if (selectedPriceDbTicker === item.ticker) {
                    selectedPriceDbTicker = '';
                }
                await renderPriceDbStoredList();
                await renderPriceDbDetailTable();
            }
        });

        return tr;
    };

    leftData.forEach(item => {
        if (tbodyLeft) tbodyLeft.appendChild(renderItem(item));
    });

    rightData.forEach(item => {
        if (tbodyRight) tbodyRight.appendChild(renderItem(item));
    });

    // Render pagination controls
    const paginationControls = document.getElementById('price-db-stored-pagination-controls');
    if (paginationControls) {
        paginationControls.innerHTML = '';
        if (totalPages > 1) {
            const prevBtn = document.createElement('button');
            prevBtn.className = 'date-filter-btn';
            prevBtn.innerHTML = '<i class="fa-solid fa-chevron-left"></i>';
            prevBtn.disabled = priceDbStoredCurrentPage === 1;
            prevBtn.style.opacity = priceDbStoredCurrentPage === 1 ? '0.4' : '1';
            prevBtn.addEventListener('click', () => {
                priceDbStoredCurrentPage--;
                renderPriceDbStoredList();
            });
            paginationControls.appendChild(prevBtn);

            const infoSpan = document.createElement('span');
            infoSpan.style.fontSize = '0.75rem';
            infoSpan.style.color = 'var(--text-secondary)';
            infoSpan.style.alignSelf = 'center';
            infoSpan.textContent = `Trang ${priceDbStoredCurrentPage} / ${totalPages} (${totalItems} mã)`;
            paginationControls.appendChild(infoSpan);

            const nextBtn = document.createElement('button');
            nextBtn.className = 'date-filter-btn';
            nextBtn.innerHTML = '<i class="fa-solid fa-chevron-right"></i>';
            nextBtn.disabled = priceDbStoredCurrentPage === totalPages;
            nextBtn.style.opacity = priceDbStoredCurrentPage === totalPages ? '0.4' : '1';
            nextBtn.addEventListener('click', () => {
                priceDbStoredCurrentPage++;
                renderPriceDbStoredList();
            });
            paginationControls.appendChild(nextBtn);
        }
    }
}

async function renderPriceDbDetailTable() {
    const titleEl = document.getElementById('price-db-detail-title');
    const deleteBtn = document.getElementById('price-db-delete-ticker-btn');
    const adjustBtn = document.getElementById('price-db-adjust-btn');
    const tableBodyLeft = document.getElementById('price-db-table-body-left');
    const tableBodyRight = document.getElementById('price-db-table-body-right');
    const tableBodyLegacy = document.getElementById('price-db-table-body');
    const paginationControls = document.getElementById('price-db-pagination-controls');

    const rowsPerCol = priceDbItemsPerPage; // 15 rows per column
    const totalPerPage = rowsPerCol * 2;    // 30 rows per page

    if (!selectedPriceDbTicker) {
        if (titleEl) titleEl.innerHTML = `Chi tiết dữ liệu giá lịch sử: <span style="color: var(--text-secondary); font-weight: 400;">(Vui lòng chọn mã để xem)</span>`;
        if (deleteBtn) deleteBtn.style.display = 'none';
        if (adjustBtn) adjustBtn.style.display = 'none';
        const emptyHtml = `<tr><td colspan="7" class="empty-state" style="text-align: center; padding: 30px; color: var(--text-secondary);">Chưa chọn mã cổ phiếu để xem chi tiết.</td></tr>`;
        if (tableBodyLeft) tableBodyLeft.innerHTML = emptyHtml;
        if (tableBodyRight) tableBodyRight.innerHTML = '<tr><td colspan="7" style="padding:30px;"></td></tr>';
        if (tableBodyLegacy) tableBodyLegacy.innerHTML = emptyHtml;
        if (paginationControls) paginationControls.innerHTML = '';
        return;
    }

    if (titleEl) titleEl.innerHTML = `Chi tiết dữ liệu giá lịch sử mã: <span style="color: var(--accent-color); font-weight: 600;">${selectedPriceDbTicker}</span>`;
    if (deleteBtn) deleteBtn.style.display = 'inline-block';
    if (adjustBtn) adjustBtn.style.display = 'inline-block';

    let data = [];
    if (typeof StockDB !== 'undefined') {
        data = await StockDB.getPrices(selectedPriceDbTicker) || [];
    }

    if (data.length === 0) {
        const emptyMsg = `<tr><td colspan="7" class="empty-state" style="text-align: center; padding: 30px; color: var(--text-secondary);">Mã ${selectedPriceDbTicker} chưa có dữ liệu lưu trữ.</td></tr>`;
        if (tableBodyLeft) tableBodyLeft.innerHTML = emptyMsg;
        if (tableBodyRight) tableBodyRight.innerHTML = '<tr><td colspan="7" style="padding:30px;"></td></tr>';
        if (tableBodyLegacy) tableBodyLegacy.innerHTML = emptyMsg;
        if (paginationControls) paginationControls.innerHTML = '';
        return;
    }

    const totalItems = data.length;
    const totalPages = Math.ceil(totalItems / totalPerPage);
    if (priceDbCurrentPage > totalPages) priceDbCurrentPage = totalPages;
    if (priceDbCurrentPage < 1) priceDbCurrentPage = 1;

    const startIndex = (priceDbCurrentPage - 1) * totalPerPage;
    const pageData = data.slice(startIndex, startIndex + totalPerPage);
    const leftData = pageData.slice(0, rowsPerCol);
    const rightData = pageData.slice(rowsPerCol, totalPerPage);

    function buildRows(rows) {
        if (rows.length === 0) return '<tr><td colspan="7" style="padding:10px;"></td></tr>';
        return rows.map(row => {
            const changeStr = String(row.change || "0 (0.00%)").trim();
            let pctClass = '';
            if (changeStr.startsWith('+')) pctClass = 'text-profit';
            else if (changeStr.startsWith('-')) pctClass = 'text-loss';
            
            const openFmt  = row.open  > 0 ? formatPriceDbPrice(row.open  * 1000) : '-';
            const highFmt  = row.high  > 0 ? formatPriceDbPrice(row.high  * 1000) : '-';
            const lowFmt   = row.low   > 0 ? formatPriceDbPrice(row.low   * 1000) : '-';
            const closeFmt = row.close > 0 ? formatPriceDbPrice(row.close * 1000) : '-';
            const volFmt   = row.volume > 0 ? new Intl.NumberFormat('vi-VN').format(row.volume) : '-';

            return `<tr>
                <td style="text-align: center;">${row.dateStr}</td>
                <td style="text-align: right; color: var(--text-secondary);">${openFmt}</td>
                <td style="text-align: right; font-weight: 600; color: var(--profit-color);">${highFmt}</td>
                <td style="text-align: right; font-weight: 600; color: var(--loss-color);">${lowFmt}</td>
                <td style="text-align: right; font-weight: 700; color: var(--accent-color);">${closeFmt}</td>
                <td style="text-align: right; font-weight: 500;" class="${pctClass}">${changeStr}</td>
                <td style="text-align: right; color: var(--text-secondary);">${volFmt}</td>
            </tr>`;
        }).join('');
    }

    if (tableBodyLeft) tableBodyLeft.innerHTML = buildRows(leftData);
    if (tableBodyRight) tableBodyRight.innerHTML = buildRows(rightData);
    if (tableBodyLegacy) tableBodyLegacy.innerHTML = buildRows(pageData);

    // Detail pagination
    if (paginationControls) {
        paginationControls.innerHTML = '';
        if (totalPages > 1) {
            const prevBtn = document.createElement('button');
            prevBtn.className = 'date-filter-btn';
            prevBtn.innerHTML = '<i class="fa-solid fa-chevron-left"></i>';
            prevBtn.disabled = priceDbCurrentPage === 1;
            prevBtn.style.opacity = priceDbCurrentPage === 1 ? '0.4' : '1';
            prevBtn.addEventListener('click', () => {
                priceDbCurrentPage--;
                renderPriceDbDetailTable();
            });
            paginationControls.appendChild(prevBtn);

            const infoSpan = document.createElement('span');
            infoSpan.style.fontSize = '0.75rem';
            infoSpan.style.color = 'var(--text-secondary)';
            infoSpan.textContent = `Trang ${priceDbCurrentPage} / ${totalPages} (${totalItems} phiên)`;
            paginationControls.appendChild(infoSpan);

            const nextBtn = document.createElement('button');
            nextBtn.className = 'date-filter-btn';
            nextBtn.innerHTML = '<i class="fa-solid fa-chevron-right"></i>';
            nextBtn.disabled = priceDbCurrentPage === totalPages;
            nextBtn.style.opacity = priceDbCurrentPage === totalPages ? '0.4' : '1';
            nextBtn.addEventListener('click', () => {
                priceDbCurrentPage++;
                renderPriceDbDetailTable();
            });
            paginationControls.appendChild(nextBtn);
        }
    }

    if (typeof makeTableHeadersSortable === 'function') {
        const leftTable = document.querySelector('#price-db-two-col-grid table:first-child');
        const rightTable = document.querySelector('#price-db-two-col-grid table:last-child');
        const legacyTable = document.getElementById('price-db-detail-table');
        if (leftTable) makeTableHeadersSortable(leftTable);
        if (rightTable) makeTableHeadersSortable(rightTable);
        if (legacyTable) makeTableHeadersSortable(legacyTable);
    }
}

async function adjustPriceDatabase(ticker, exDividendDateStr, type, value) {
    if (!ticker) throw new Error("Mã cổ phiếu không hợp lệ.");
    if (!exDividendDateStr) throw new Error("Ngày GDKHQ không hợp lệ.");
    if (value <= 0 || isNaN(value)) throw new Error("Giá trị điều chỉnh phải lớn hơn 0.");

    const cleanTicker = String(ticker).toUpperCase().trim();
    let prices = [];
    if (typeof StockDB !== 'undefined') {
        prices = await StockDB.getPrices(cleanTicker) || [];
    }

    if (prices.length === 0) {
        throw new Error(`Không tìm thấy dữ liệu giá cho mã ${cleanTicker}.`);
    }

    const parts = exDividendDateStr.split('-');
    const exDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    const exTimestamp = exDate.getTime();

    let adjustedCount = 0;

    // Apply adjustments to prices before exDividendDate
    prices.forEach(record => {
        // Find comparison date
        let recordTs = 0;
        if (record.dateVal) {
            recordTs = record.dateVal;
        } else if (record.dateStr) {
            const pParts = record.dateStr.split('/');
            if (pParts.length === 3) {
                recordTs = new Date(parseInt(pParts[2]), parseInt(pParts[1]) - 1, parseInt(pParts[0])).getTime();
            }
        }

        if (recordTs > 0 && recordTs < exTimestamp) {
            adjustedCount++;
            if (type === 'cash') {
                const factor = value / 1000;
                record.open = record.open > 0 ? Math.max(0.01, +(record.open - factor).toFixed(4)) : 0;
                record.high = record.high > 0 ? Math.max(0.01, +(record.high - factor).toFixed(4)) : 0;
                record.low = record.low > 0 ? Math.max(0.01, +(record.low - factor).toFixed(4)) : 0;
                record.close = record.close > 0 ? Math.max(0.01, +(record.close - factor).toFixed(4)) : 0;
                record.adjusted = record.adjusted > 0 ? Math.max(0.01, +(record.adjusted - factor).toFixed(4)) : 0;
            } else if (type === 'stock') {
                const ratio = 1 + (value / 100);
                record.open = record.open > 0 ? +(record.open / ratio).toFixed(4) : 0;
                record.high = record.high > 0 ? +(record.high / ratio).toFixed(4) : 0;
                record.low = record.low > 0 ? +(record.low / ratio).toFixed(4) : 0;
                record.close = record.close > 0 ? +(record.close / ratio).toFixed(4) : 0;
                record.adjusted = record.adjusted > 0 ? +(record.adjusted / ratio).toFixed(4) : 0;
            }
        }
    });

    if (adjustedCount === 0) {
        throw new Error("Không tìm thấy phiên giao dịch nào trước ngày GDKHQ đã chọn để điều chỉnh.");
    }

    // Sort descending
    prices.sort((a, b) => b.dateVal - a.dateVal);

    // Re-calculate change column
    for (let i = 0; i < prices.length; i++) {
        const currentItem = prices[i];
        const prevItem = prices[i + 1];
        if (prevItem && prevItem.close > 0) {
            const diff = currentItem.close - prevItem.close;
            const pct = (diff / prevItem.close) * 100;
            const sign = diff > 0 ? "+" : "";
            const tkUpper = String(cleanTicker).toUpperCase().trim();
            const isIndex = tkUpper.endsWith('INDEX') || ['VNINDEX', 'HNX', 'HN-INDEX', 'HNX-INDEX', 'VN30INDEX', 'VN30', 'HNX30', 'UPCOM'].includes(tkUpper);
            const changeVal = diff * 1000;
            const changeFmt = isIndex 
                ? new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(changeVal)
                : new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(changeVal);
            currentItem.change = `${sign}${changeFmt} (${sign}${pct.toFixed(2)}%)`;
        } else {
            currentItem.change = "0 (0.00%)";
        }
    }

    // Save to IndexedDB and cache
    if (typeof StockDB !== 'undefined') {
        await StockDB.savePrices(cleanTicker, prices);
    }
    historicalPricesCache[cleanTicker] = prices;

    // Update currentPrices if necessary
    const latestRecord = prices[0];
    if (latestRecord && (latestRecord.adjusted > 0 || latestRecord.close > 0)) {
        currentPrices[cleanTicker] = latestRecord.adjusted || latestRecord.close;
    }

    // Adjust purchase prices (MUA orders) in all books
    if (typeof booksList !== 'undefined') {
        for (const book of booksList) {
            let trades = [];
            if (typeof StockDB !== 'undefined') {
                trades = await StockDB.getTrades(book.id) || [];
            } else {
                const raw = localStorage.getItem(`stockMasterData_${book.id}`);
                trades = raw ? JSON.parse(raw) : [];
            }

            let tradeAdjusted = false;

            trades.forEach(t => {
                const tTicker = String(t["Mã"] || "").toUpperCase().trim();
                const tType = String(t["Tên lệnh"] || "").toUpperCase().trim();
                if (tTicker === cleanTicker && tType === 'MUA') {
                    // Parse trade date
                    let tDateStr = t["Ngày"] || "";
                    let tTimestamp = 0;
                    if (tDateStr.includes('/')) {
                        const pParts = tDateStr.split('/');
                        if (pParts.length === 3) {
                            tTimestamp = new Date(parseInt(pParts[2]), parseInt(pParts[1]) - 1, parseInt(pParts[0])).getTime();
                        }
                    } else if (tDateStr.includes('-')) {
                        const pParts = tDateStr.split('-');
                        if (pParts.length === 3) {
                            tTimestamp = new Date(parseInt(pParts[0]), parseInt(pParts[1]) - 1, parseInt(pParts[2])).getTime();
                        }
                    }

                    if (tTimestamp > 0 && tTimestamp < exTimestamp) {
                        tradeAdjusted = true;
                        let oldPrice = parseFloat(t["Giá khớp"]) || 0;
                        if (oldPrice > 0) {
                            if (type === 'cash') {
                                const factor = value / 1000;
                                t["Giá khớp"] = Math.max(0.01, +(oldPrice - factor).toFixed(4));
                            } else if (type === 'stock') {
                                const ratio = 1 + (value / 100);
                                t["Giá khớp"] = +(oldPrice / ratio).toFixed(4);
                            }
                        }
                    }
                }
            });

            if (tradeAdjusted) {
                if (typeof StockDB !== 'undefined') {
                    await StockDB.saveTrades(book.id, trades);
                }
                try {
                    localStorage.setItem(`stockMasterData_${book.id}`, JSON.stringify(trades));
                } catch (e) {
                    console.warn("LocalStorage đầy khi đồng bộ điều chỉnh giá của sổ " + book.id, e);
                }

                if (book.id === currentBookId) {
                    globalTradeData = trades;
                }
            }
        }
    }

    saveDataToStorage();

    return adjustedCount;
}
