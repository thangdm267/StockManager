// ===== DASHBOARD CONTROLLER MODULE =====

async function saveDataToStorage() {
    // 1. Lưu dự phòng sang localStorage (chỉ nếu dung lượng cho phép)
    try {
        localStorage.setItem(`stockMasterData_${currentBookId}`, JSON.stringify(globalTradeData));
        localStorage.setItem('stockMasterBooks', JSON.stringify(booksList));
        localStorage.setItem('stockMasterActiveBook', currentBookId);
        localStorage.setItem('stockMasterCurrentPrices', JSON.stringify(currentPrices));
        localStorage.setItem(`stockMasterExcluded_${currentBookId}`, JSON.stringify(excludedTickers));
    } catch (e) {
        console.warn("LocalStorage đầy hoặc bị lỗi. Sẽ chỉ lưu dữ liệu vào cơ sở dữ liệu bền vững IndexedDB:", e);
    }

    // 2. Đồng bộ tức thời sang IndexedDB (Cơ sở dữ liệu chính, dung lượng lớn, cực kỳ bền vững)
    if (typeof StockDB !== 'undefined') {
        try {
            await StockDB.saveTrades(currentBookId, globalTradeData);
        } catch (e) {
            console.error("Lỗi đồng bộ sổ lệnh sang IndexedDB:", e);
        }
        
        try {
            // Đồng bộ danh sách các Sổ lệnh và cấu hình khác vào IndexedDB dưới dạng metadata đặc biệt
            await StockDB.saveTrades('__metadata__', {
                booksList: booksList,
                currentBookId: currentBookId,
                currentPrices: currentPrices,
                excludedTickers: excludedTickers,
                updatedAt: new Date().toISOString()
            });
        } catch (e) {
            console.error("Lỗi lưu cấu hình tổng thể sang IndexedDB:", e);
        }
        
        // Tự động sao lưu dự phòng sang IndexedDB backups store (chạy bất đồng bộ nền)
        triggerAutoBackup().catch(e => {
            console.error("Lỗi tự động sao lưu:", e);
        });
    }

    // Xóa cache chấm điểm khi sổ lệnh thay đổi
    if (typeof clearRatingsCache === 'function') {
        clearRatingsCache();
    }
}

async function triggerAutoBackup() {
    if (typeof StockDB === 'undefined' || typeof StockDB.saveAutoBackup !== 'function') return;

    try {
        const allBooksData = {};
        const allAggNotes = {};
        
        if (typeof booksList !== 'undefined') {
            for (const book of booksList) {
                // Thử lấy từ IndexedDB trước, nếu không có mới lấy từ localStorage
                let trades = await StockDB.getTrades(book.id);
                if (!trades) {
                    const stored = localStorage.getItem(`stockMasterData_${book.id}`);
                    trades = stored ? JSON.parse(stored) : [];
                }
                allBooksData[book.id] = trades;
                
                const storedAggNotes = localStorage.getItem(`stockMasterAggNotes_${book.id}`);
                allAggNotes[book.id] = storedAggNotes ? JSON.parse(storedAggNotes) : {};
            }
        }

        const backupData = {
            version: 3,
            books: typeof booksList !== 'undefined' ? booksList : [],
            activeBook: typeof currentBookId !== 'undefined' ? currentBookId : 'default',
            data: allBooksData,
            aggNotes: allAggNotes,
            currentPrices: typeof currentPrices !== 'undefined' ? currentPrices : {},
            theme: localStorage.getItem('stockMasterTheme') || 'dark',
            timestamp: new Date().toISOString()
        };

        await StockDB.saveAutoBackup(backupData);
    } catch (e) {
        console.error("Lỗi tự động sao lưu dự phòng:", e);
    }
}

function migrateOldData(oldData) {
    let normalizedData = [];
    oldData.forEach(row => {
        const keys = Object.keys(row);
        const getCol = (keyword) => keys.find(k => k.toLowerCase().includes(keyword));

        const ticker = getCol('mã') ? row[getCol('mã')] : "";
        let vol = getCol('khối lượng') ? parseExcelNum(row[getCol('khối lượng')]) : 100;
        if (!vol || vol === 0) vol = 100;

        const buyDate = getCol('ngày mua') ? formatExcelDateStr(row[getCol('ngày mua')]) : "";
        const sellDate = getCol('ngày bán') ? formatExcelDateStr(row[getCol('ngày bán')]) : "";

        if (buyDate) {
            normalizedData.push({
                "Tên lệnh": "Mua",
                "Mã": ticker,
                "Ngày": buyDate,
                "Khối lượng": vol,
                "Giá khớp": getCol('giá mua') ? parseExcelNum(row[getCol('giá mua')]) : 0
            });
        }
        if (sellDate) {
            normalizedData.push({
                "Tên lệnh": "Bán",
                "Mã": ticker,
                "Ngày": sellDate,
                "Khối lượng": vol,
                "Giá khớp": getCol('giá bán') ? parseExcelNum(row[getCol('giá bán')]) : 0
            });
        }
    });
    return normalizedData;
}

function renderBookSelect() {
    const select = document.getElementById('book-select');
    if (!select) return;
    select.innerHTML = '';
    booksList.forEach(book => {
        const option = document.createElement('option');
        option.value = book.id;
        option.textContent = book.name;
        if (book.id === currentBookId) {
            option.selected = true;
        }
        select.appendChild(option);
    });

    const deleteBtn = document.getElementById('delete-book-btn');
    if (deleteBtn) {
        if (booksList.length <= 1) {
            deleteBtn.disabled = true;
            deleteBtn.style.opacity = '0.4';
            deleteBtn.style.cursor = 'not-allowed';
        } else {
            deleteBtn.disabled = false;
            deleteBtn.style.opacity = '1';
            deleteBtn.style.cursor = 'pointer';
        }
    }
}

async function migrateLocalStorageToIndexedDB() {
    if (typeof StockDB === 'undefined') return;
    
    // 1. Luôn đồng bộ dữ liệu các sổ lệnh giao dịch (trades) từ localStorage sang IndexedDB để đảm bảo tính nhất quán
    const savedBooks = localStorage.getItem('stockMasterBooks');
    if (savedBooks) {
        try {
            const books = JSON.parse(savedBooks) || [];
            for (const book of books) {
                const bookKey = `stockMasterData_${book.id}`;
                const rawTrades = localStorage.getItem(bookKey);
                if (rawTrades) {
                    try {
                        const tradesArray = JSON.parse(rawTrades) || [];
                        await StockDB.saveTrades(book.id, tradesArray);
                    } catch (e) {
                        console.error(`Lỗi đồng bộ sổ lệnh ${book.id} sang IndexedDB:`, e);
                    }
                }
            }
        } catch (e) {
            console.error("Lỗi parse stockMasterBooks khi đồng bộ:", e);
        }
    }
    
    // 2. Chỉ chuyển đổi dữ liệu giá lịch sử một lần duy nhất (phục vụ legacy migration)
    const migrated = localStorage.getItem('stockMasterDBMigrated');
    if (migrated === 'true') return;
    
    console.log("Bắt đầu tự động chuyển đổi dữ liệu giá lịch sử từ localStorage sang IndexedDB...");
    
    const tickersToMigrate = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('stockMasterHistPrices_')) {
            const ticker = key.replace('stockMasterHistPrices_', '');
            tickersToMigrate.push(ticker);
        }
    }
    
    for (const ticker of tickersToMigrate) {
        const key = `stockMasterHistPrices_${ticker}`;
        const rawPrices = localStorage.getItem(key);
        if (rawPrices) {
            try {
                const pricesArray = JSON.parse(rawPrices) || [];
                await StockDB.savePrices(ticker, pricesArray);
                // Xóa khỏi localStorage để giải phóng bộ nhớ
                localStorage.removeItem(key);
                console.log(`Đã di chuyển dữ liệu giá của mã [${ticker}] sang IndexedDB.`);
            } catch (e) {
                console.error(`Lỗi chuyển dữ liệu giá cho ${ticker}:`, e);
            }
        }
    }
    
    // Đánh dấu đã hoàn thành migrate giá
    localStorage.setItem('stockMasterDBMigrated', 'true');
    console.log("Hoàn tất chuyển đổi dữ liệu giá sang IndexedDB!");
}

async function loadDataFromStorage() {
    let savedBooks = localStorage.getItem('stockMasterBooks');
    let savedActiveBook = localStorage.getItem('stockMasterActiveBook');
    let oldData = localStorage.getItem('stockMasterData');
    let savedPrices = localStorage.getItem('stockMasterCurrentPrices');
    let savedExcluded = null;
    let data = null;

    // 1. Thử thách tải từ IndexedDB trước (Lựa chọn bền vững hàng đầu)
    if (typeof StockDB !== 'undefined') {
        try {
            await StockDB.init();
            
            // Tải cấu hình tổng thể (__metadata__)
            const metadata = await StockDB.getTrades('__metadata__');
            if (metadata) {
                if (metadata.booksList && metadata.booksList.length > 0) {
                    booksList = metadata.booksList;
                    try { localStorage.setItem('stockMasterBooks', JSON.stringify(booksList)); } catch(e){}
                }
                if (metadata.currentBookId) {
                    currentBookId = metadata.currentBookId;
                    try { localStorage.setItem('stockMasterActiveBook', currentBookId); } catch(e){}
                }
                if (metadata.currentPrices) {
                    currentPrices = metadata.currentPrices;
                    try { localStorage.setItem('stockMasterCurrentPrices', JSON.stringify(currentPrices)); } catch(e){}
                }
                if (metadata.excludedTickers) {
                    excludedTickers = metadata.excludedTickers;
                    try { localStorage.setItem(`stockMasterExcluded_${currentBookId}`, JSON.stringify(excludedTickers)); } catch(e){}
                }
            }

            // Tải dữ liệu giao dịch của sổ lệnh hiện tại
            const dbTrades = await StockDB.getTrades(currentBookId);
            if (dbTrades) {
                data = dbTrades; // direct object array from IndexedDB
            }
        } catch (err) {
            console.error("Lỗi khi tải dữ liệu từ IndexedDB:", err);
        }
    }

    // 2. Dự phòng (Fallback) sang LocalStorage nếu IndexedDB chưa có hoặc rỗng
    if (!booksList || booksList.length === 0) {
        if (savedBooks) {
            try {
                booksList = JSON.parse(savedBooks);
            } catch (e) {
                booksList = [{ id: 'default', name: 'Sổ Mặc Định' }];
            }
        } else {
            if (oldData) {
                booksList = [{ id: 'default', name: 'Sổ Mặc Định' }];
                try { localStorage.setItem('stockMasterData_default', oldData); } catch(e){}
            } else {
                booksList = [{ id: 'default', name: 'Sổ Mặc Định' }];
            }
            try { localStorage.setItem('stockMasterBooks', JSON.stringify(booksList)); } catch(e){}
        }
    }

    if (!currentBookId) {
        if (savedActiveBook) {
            currentBookId = savedActiveBook;
        } else {
            currentBookId = 'default';
            try { localStorage.setItem('stockMasterActiveBook', currentBookId); } catch(e){}
        }
    }

    if (!booksList.some(b => b.id === currentBookId)) {
        currentBookId = booksList[0]?.id || 'default';
    }

    if (savedPrices && Object.keys(currentPrices).length === 0) {
        try {
            currentPrices = JSON.parse(savedPrices);
        } catch (e) {
            currentPrices = {};
        }
    }

    if (!excludedTickers || excludedTickers.length === 0) {
        savedExcluded = localStorage.getItem(`stockMasterExcluded_${currentBookId}`);
        if (savedExcluded) {
            try {
                excludedTickers = JSON.parse(savedExcluded);
            } catch (e) {
                excludedTickers = [];
            }
        } else {
            excludedTickers = [];
        }
    }

    renderBookSelect();

    // Nếu chưa lấy được data từ IndexedDB, lấy từ localStorage làm phương án phụ
    if (!data) {
        const localDataRaw = localStorage.getItem(`stockMasterData_${currentBookId}`);
        if (localDataRaw) {
            try {
                data = JSON.parse(localDataRaw);
            } catch (e) {
                console.error("Lỗi parse dữ liệu từ localStorage:", e);
            }
        }
    }

    if (data && data.length > 0) {
        try {
            let parsedData = data;
            if (parsedData.length > 0 && !parsedData[0]["Tên lệnh"]) {
                parsedData = migrateOldData(parsedData);
            }

            parsedData = parsedData.map(trade => {
                if (!trade["Khối lượng"] || trade["Khối lượng"] === 0) {
                    trade["Khối lượng"] = 100;
                }
                return trade;
            });

            globalTradeData = parsedData;

            const activeBookObj = booksList.find(b => b.id === currentBookId);
            const fileNameEl = document.getElementById('file-name');
            if (fileNameEl) {
                fileNameEl.textContent = `Đã tải: ${activeBookObj ? activeBookObj.name : 'Sổ Giao Dịch'}`;
            }
            processData(globalTradeData);
        } catch (e) {
            console.error("Lỗi xử lý dữ liệu giao dịch:", e);
            globalTradeData = [];
            processData(globalTradeData);
        }
    } else {
        globalTradeData = [];
        processData(globalTradeData);
        const activeBookObj = booksList.find(b => b.id === currentBookId);
        const fileNameEl = document.getElementById('file-name');
        if (fileNameEl) {
            fileNameEl.textContent = `Sổ trống: ${activeBookObj ? activeBookObj.name : 'Sổ Giao Dịch'}`;
        }
    }
}

async function processData(data) {
    if (!data || data.length === 0) {
        if (equityChartInstance) {
            equityChartInstance.data.labels = [];
            equityChartInstance.data.datasets[0].data = [];
            equityChartInstance.data.datasets[1].data = [];
            equityChartInstance.update();
        }
        if (allocationChartInstance) {
            allocationChartInstance.data.labels = [];
            allocationChartInstance.data.datasets[0].data = [];
            allocationChartInstance.update();
        }

        // Reset Dashboard Cards
        if (document.getElementById('total-invested')) document.getElementById('total-invested').textContent = '0';
        document.getElementById('total-profit').textContent = '0';
        document.getElementById('total-profit').style.color = 'var(--text-primary)';
        document.getElementById('win-rate').textContent = '0%';
        document.getElementById('total-trades').textContent = '0';
        document.getElementById('max-drawdown').textContent = '0';
        if (document.getElementById('max-drawdown-date')) document.getElementById('max-drawdown-date').textContent = '---';
        if (document.getElementById('max-profit')) document.getElementById('max-profit').textContent = '0';
        if (document.getElementById('max-profit-date')) document.getElementById('max-profit-date').textContent = '---';
        if (document.getElementById('max-invested')) document.getElementById('max-invested').textContent = '0';
        if (document.getElementById('max-invested-date')) document.getElementById('max-invested-date').textContent = '---';

        // Reset Advanced Stats
        if (document.getElementById('avg-profit')) {
            document.getElementById('avg-profit').textContent = '0';
            document.getElementById('avg-profit').style.color = 'var(--text-primary)';
            document.getElementById('most-traded-ticker').textContent = '---';
            document.getElementById('most-traded-val').textContent = '0 lệnh';
            document.getElementById('best-ticker').textContent = '---';
            document.getElementById('best-ticker-val').textContent = '0';
            document.getElementById('worst-ticker').textContent = '---';
            document.getElementById('worst-ticker-val').textContent = '0';
        }

        // Reset Table
        const tableBody = document.getElementById('table-body');
        if (tableBody) {
            tableBody.innerHTML = `<tr><td colspan="7" class="empty-state">Vui lòng nạp file Excel hoặc click "Thêm lệnh" để bắt đầu.</td></tr>`;
        }
        return;
    }

    const sortedData = [...data].sort((a, b) => {
        const dateA = parseDate(a["Ngày"]);
        const dateB = parseDate(b["Ngày"]);
        return dateA - dateB;
    });

    let fromDate = null;
    let toDate = new Date();
    if (currentDateFilter === 'all') {
        toDate.setFullYear(toDate.getFullYear() + 10);
    }
    toDate.setHours(23, 59, 59, 999);
    if (currentDateFilter !== 'all') {
        if (currentDateFilter === 'custom') {
            const fromInput = document.getElementById('filter-date-from');
            const toInput = document.getElementById('filter-date-to');
            if (fromInput && fromInput.value) fromDate = new Date(fromInput.value);
            if (toInput && toInput.value) { toDate = new Date(toInput.value); toDate.setHours(23, 59, 59, 999); }
        } else {
            fromDate = new Date();
            fromDate.setHours(0, 0, 0, 0);
            if (currentDateFilter === '7d') fromDate.setDate(fromDate.getDate() - 7);
            else if (currentDateFilter === '1m') fromDate.setMonth(fromDate.getMonth() - 1);
            else if (currentDateFilter === '3m') fromDate.setMonth(fromDate.getMonth() - 3);
            else if (currentDateFilter === '6m') fromDate.setMonth(fromDate.getMonth() - 6);
            else if (currentDateFilter === '1y') fromDate.setFullYear(fromDate.getFullYear() - 1);
        }
    }

    let maxInvestedVal = 0;
    const tempStats = {};
    sortedData.forEach(row => {
        const type = String(row["Tên lệnh"] || "").trim().toLowerCase();
        if (type !== 'mua' && type !== 'bán') return;
        const ticker = String(row["Mã"] || "").trim().toUpperCase();
        if (excludedTickers.includes(ticker)) return;
        const volStr = String(row["Khối lượng"] || 0).replace(/,/g, '');
        const vol = parseFloat(volStr) || 0;
        const priceStr = String(row["Giá khớp"] || 0).replace(/,/g, '');
        const price = parseFloat(priceStr) || 0;

        if (!tempStats[ticker]) tempStats[ticker] = { buyLots: [] };

        if (type === 'mua') {
            tempStats[ticker].buyLots.push({ vol: vol, price: price });
        } else if (type === 'bán') {
            let remaining = vol;
            while (remaining > 0.001 && tempStats[ticker].buyLots.length > 0) {
                const lot = tempStats[ticker].buyLots[0];
                const consumed = Math.min(lot.vol, remaining);
                lot.vol -= consumed;
                remaining -= consumed;
                if (lot.vol <= 0.001) tempStats[ticker].buyLots.shift();
            }
        }
        let currentInvested = 0;
        for (const [t, s] of Object.entries(tempStats)) {
            currentInvested += s.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price * 1000, 0);
        }
        if (currentInvested > maxInvestedVal) maxInvestedVal = currentInvested;
    });
    const currentBookObj = typeof booksList !== 'undefined' ? booksList.find(b => b.id === currentBookId) : null;
    const baseline = (currentBookObj && currentBookObj.capital) ? currentBookObj.capital : (maxInvestedVal > 0 ? maxInvestedVal : 100000000);

    let totalProfit = 0;
    let winningTrades = 0;
    let totalSellTrades = 0;
    let maxDrawdownPct = 0;
    let maxDrawdownDate = "---";
    let maxProfit = 0;
    let maxProfitDate = "---";
    let maxSingleProfit = 0;
    let maxSingleProfitDate = "---";
    let maxSingleLoss = 0;
    let maxSingleLossDate = "---";
    let maxInvested = 0;
    let maxInvestedDate = "---";
    let peak = baseline;
    let totalWinHoldDays = 0;
    let totalWinVolMatched = 0;
    let totalLossHoldDays = 0;
    let totalLossVolMatched = 0;
    let totalGains = 0;
    let totalLosses = 0;

    const tickerStats = {};
    const equityCurve = [0];
    const investedCurve = [0];
    const labels = ['Bắt đầu'];
    const tradeDetails = ['Khởi tạo tài khoản'];
    const allocationSnapshots = [{}];

    let tradeCounter = 0;
    const positionTracker = {};

    sortedData.forEach(row => {
        const type = String(row["Tên lệnh"] || "").trim().toLowerCase();
        if (type !== 'mua' && type !== 'bán' && type !== 'thuế phí' && type !== 'cổ tức') {
            return;
        }

        const rowDate = parseDate(row["Ngày"]);
        if (rowDate > toDate) return;

        const isWithinFilterRange = (fromDate === null || rowDate >= fromDate);

        const ticker = String(row["Mã"] || "").trim().toUpperCase();
        const volStr = String(row["Khối lượng"] || 0).replace(/,/g, '');
        const vol = parseFloat(volStr) || 0;
        const priceStr = String(row["Giá khớp"] || 0).replace(/,/g, '');
        const price = parseFloat(priceStr) || 0;

        const isExcluded = ticker && excludedTickers.includes(ticker);

        let dateStr = "";
        const rawDateVal = row["Ngày"];
        let valFloat = parseFloat(rawDateVal);
        if (!isNaN(valFloat) && typeof rawDateVal === 'number') {
            const dateObj = XLSX.SSF.parse_date_code(valFloat);
            if (dateObj) dateStr = `${String(dateObj.d).padStart(2, '0')}/${String(dateObj.m).padStart(2, '0')}/${dateObj.y}`;
        } else if (typeof rawDateVal === 'string') {
            let s = rawDateVal.trim().split(' ')[0].split('T')[0];
            if (s.includes('-')) {
                const parts = s.split('-');
                if (parts.length === 3) dateStr = `${parts[2]}/${parts[1]}/${parts[0]}`;
            } else if (s.includes('/')) {
                dateStr = s;
            }
        }
        if (!dateStr) dateStr = String(rawDateVal || "");
        const chartDate = dateStr.includes('/') ? dateStr.split('/').slice(0, 2).join('/') : dateStr;

        if (type === 'thuế phí') {
            if (isWithinFilterRange && !isExcluded) {
                totalProfit -= price;

                if (totalProfit > maxProfit) {
                    maxProfit = totalProfit;
                    maxProfitDate = dateStr;
                }
                const portfolioValue = baseline + totalProfit;
                if (portfolioValue > peak) peak = portfolioValue;
                const drawdownPct = peak > 0 ? ((peak - portfolioValue) / peak * 100) : 0;
                if (drawdownPct > maxDrawdownPct) {
                    maxDrawdownPct = drawdownPct;
                    maxDrawdownDate = dateStr;
                }

                tradeCounter++;
                equityCurve.push(totalProfit);
                labels.push(chartDate);
                tradeDetails.push(`Lệnh ${tradeCounter} (${dateStr}) (Thuế phí ${ticker})`);

                let currentInvested = 0;
                for (const [t, s] of Object.entries(tickerStats)) {
                    if (excludedTickers.includes(t)) continue;
                    currentInvested += s.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price * 1000, 0);
                }
                investedCurve.push(currentInvested);

                const snapshot = {};
                for (const [t, s] of Object.entries(tickerStats)) {
                    if (excludedTickers.includes(t)) continue;
                    const val = s.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price * 1000, 0);
                    if (val > 0) snapshot[t] = val;
                }
                allocationSnapshots.push(snapshot);
            }
            return;
        }

        if (ticker) {
            if (!tickerStats[ticker]) {
                tickerStats[ticker] = {
                    buyLots: [],
                    totalBuyVol: 0,
                    totalBuyVal: 0,
                    totalSellVol: 0,
                    totalSellVal: 0,
                    totalSoldCost: 0,
                    realizedPNL: 0,
                    tradeCount: 0,
                    firstBuyDate: null,
                    lastSellDate: null,
                    notes: []
                };
            }
            const note = String(row["Ghi chú"] || "").trim();
            if (note && !tickerStats[ticker].notes.includes(note)) {
                tickerStats[ticker].notes.push(note);
            }
        }

        if (type === 'cổ tức') {
            if (ticker) {
                tickerStats[ticker].realizedPNL += price;
                tickerStats[ticker].tradeCount++;
            }

            if (isWithinFilterRange && !isExcluded) {
                totalProfit += price;

                if (totalProfit > maxProfit) {
                    maxProfit = totalProfit;
                    maxProfitDate = dateStr;
                }
                const portfolioValue = baseline + totalProfit;
                if (portfolioValue > peak) peak = portfolioValue;
                const drawdownPct = peak > 0 ? ((peak - portfolioValue) / peak * 100) : 0;
                if (drawdownPct > maxDrawdownPct) {
                    maxDrawdownPct = drawdownPct;
                    maxDrawdownDate = dateStr;
                }

                tradeCounter++;
                equityCurve.push(totalProfit);
                labels.push(chartDate);
                tradeDetails.push(`Lệnh ${tradeCounter} (${dateStr}) (Cổ tức ${ticker})`);

                let currentInvested = 0;
                for (const [t, s] of Object.entries(tickerStats)) {
                    if (excludedTickers.includes(t)) continue;
                    currentInvested += s.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price * 1000, 0);
                }
                investedCurve.push(currentInvested);

                const snapshot = {};
                for (const [t, s] of Object.entries(tickerStats)) {
                    if (excludedTickers.includes(t)) continue;
                    const val = s.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price * 1000, 0);
                    if (val > 0) snapshot[t] = val;
                }
                allocationSnapshots.push(snapshot);
            }
            return;
        }

        tickerStats[ticker].tradeCount++;

        const currentVol = tickerStats[ticker].buyLots.reduce((sum, lot) => sum + lot.vol, 0);

        if (type === 'mua') {
            if (currentVol <= 0.01 || !tickerStats[ticker].firstBuyDate) {
                tickerStats[ticker].firstBuyDate = rowDate;
            }
            tickerStats[ticker].buyLots.push({ vol: vol, price: price, date: rowDate, row: row });
            tickerStats[ticker].totalBuyVol += vol;
            tickerStats[ticker].totalBuyVal += (vol * price);

            if (!positionTracker[ticker]) {
                positionTracker[ticker] = { currentVol: 0, currentPNL: 0 };
            }
            positionTracker[ticker].currentVol += vol;

            if (isWithinFilterRange && !isExcluded) {
                tradeCounter++;
                equityCurve.push(totalProfit);
                labels.push(chartDate);
                tradeDetails.push(`Lệnh ${tradeCounter} (${dateStr}) (Mua ${ticker})`);
            }
        } else if (type === 'bán') {
            tickerStats[ticker].lastSellDate = rowDate;

            let remainingSellVol = vol;
            let pnl = 0;
            let soldCost = 0;
            while (remainingSellVol > 0.001 && tickerStats[ticker].buyLots.length > 0) {
                const lot = tickerStats[ticker].buyLots[0];
                const consumed = Math.min(lot.vol, remainingSellVol);
                const portionPnl = (price - lot.price) * consumed * 1000;

                if (lot.row) {
                    if (lot.row._realizedPnl === undefined) {
                        lot.row._realizedPnl = 0;
                        lot.row._consumedCost = 0;
                    }
                    lot.row._realizedPnl += portionPnl;
                    lot.row._consumedCost += lot.price * consumed * 1000;
                }

                const buyDate = lot.date;
                const holdTime = Math.max(0, Math.round(Math.abs(rowDate - buyDate) / (1000 * 60 * 60 * 24)));

                if (isWithinFilterRange && !isExcluded) {
                    if (portionPnl > 0) {
                        totalWinHoldDays += holdTime * consumed;
                        totalWinVolMatched += consumed;
                    } else if (portionPnl < 0) {
                        totalLossHoldDays += holdTime * consumed;
                        totalLossVolMatched += consumed;
                    }
                }

                pnl += portionPnl;
                soldCost += lot.price * consumed * 1000;
                lot.vol -= consumed;
                remainingSellVol -= consumed;
                if (lot.vol <= 0.001) {
                    tickerStats[ticker].buyLots.shift();
                }
            }

            tickerStats[ticker].totalSellVol += vol;
            tickerStats[ticker].totalSellVal += (vol * price);
            tickerStats[ticker].totalSoldCost += soldCost;
            tickerStats[ticker].realizedPNL += pnl;

            row._pnl = pnl;
            row._soldCost = soldCost;

            if (!positionTracker[ticker]) {
                positionTracker[ticker] = { currentVol: 0, currentPNL: 0 };
            }
            positionTracker[ticker].currentPNL += pnl;
            positionTracker[ticker].currentVol -= vol;

            if (positionTracker[ticker].currentVol <= 0.001) {
                if (isWithinFilterRange && !isExcluded) {
                    totalSellTrades++;
                    if (positionTracker[ticker].currentPNL > 0) {
                        winningTrades++;
                    }
                }
                positionTracker[ticker].currentPNL = 0;
                positionTracker[ticker].currentVol = 0;
            }

            if (isWithinFilterRange && !isExcluded) {
                totalProfit += pnl;

                if (pnl > maxSingleProfit) {
                    maxSingleProfit = pnl;
                    maxSingleProfitDate = dateStr;
                }
                if (pnl < maxSingleLoss) {
                    maxSingleLoss = pnl;
                    maxSingleLossDate = dateStr;
                }
                if (pnl > 0) {
                    totalGains += pnl;
                } else {
                    totalLosses += Math.abs(pnl);
                }

                if (totalProfit > maxProfit) {
                    maxProfit = totalProfit;
                    maxProfitDate = dateStr;
                }

                const portfolioValue = baseline + totalProfit;
                if (portfolioValue > peak) peak = portfolioValue;
                const drawdownPct = peak > 0 ? ((peak - portfolioValue) / peak * 100) : 0;
                if (drawdownPct > maxDrawdownPct) {
                    maxDrawdownPct = drawdownPct;
                    maxDrawdownDate = dateStr;
                }

                tradeCounter++;
                equityCurve.push(totalProfit);
                labels.push(chartDate);
                tradeDetails.push(`Lệnh ${tradeCounter} (${dateStr}) (Bán ${ticker})`);
            }
        }

        if (isWithinFilterRange && !isExcluded && (type === 'mua' || type === 'bán')) {
            let currentInvested = 0;
            for (const [t, s] of Object.entries(tickerStats)) {
                if (excludedTickers.includes(t)) continue;
                currentInvested += s.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price * 1000, 0);
            }
            investedCurve.push(currentInvested);

            if (currentInvested > maxInvested) {
                maxInvested = currentInvested;
                maxInvestedDate = dateStr;
            }

            const snapshot = {};
            for (const [t, s] of Object.entries(tickerStats)) {
                if (excludedTickers.includes(t)) continue;
                const val = s.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price * 1000, 0);
                if (val > 0) snapshot[t] = val;
            }
            allocationSnapshots.push(snapshot);
        }
    });

    const winRate = totalSellTrades > 0 ? ((winningTrades / totalSellTrades) * 100).toFixed(2) : 0;

    let bestTicker = "---";
    let bestTickerPnl = -Infinity;
    let worstTicker = "---";
    let worstTickerPnl = Infinity;
    let mostTradedTicker = "---";
    let maxTrades = 0;

    let totalInvested = 0;

    for (const [ticker, stats] of Object.entries(tickerStats)) {
        if (excludedTickers.includes(ticker)) continue;
        if (stats.realizedPNL > bestTickerPnl) {
            bestTickerPnl = stats.realizedPNL;
            bestTicker = ticker;
        }
        if (stats.realizedPNL < worstTickerPnl) {
            worstTickerPnl = stats.realizedPNL;
            worstTicker = ticker;
        }
        if (stats.tradeCount > maxTrades) {
            maxTrades = stats.tradeCount;
            mostTradedTicker = ticker;
        }

        totalInvested += stats.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price * 1000, 0);
    }

    if (bestTickerPnl === -Infinity) bestTickerPnl = 0;
    if (worstTickerPnl === Infinity) worstTickerPnl = 0;
    const avgProfit = totalSellTrades > 0 ? (totalProfit / totalSellTrades) : 0;
    const avgWinHoldDays = totalWinVolMatched > 0 ? Math.round(totalWinHoldDays / totalWinVolMatched) : 0;
    const avgLossHoldDays = totalLossVolMatched > 0 ? Math.round(totalLossHoldDays / totalLossVolMatched) : 0;
    const profitFactor = totalLosses > 0 ? (totalGains / totalLosses) : (totalGains > 0 ? 99.99 : 1.00);

    if (document.getElementById('total-invested')) {
        document.getElementById('total-invested').textContent = formatCurrency(totalInvested);
    }
    
    let totalUnrealizedPNL = 0;
    for (const [ticker, stats] of Object.entries(tickerStats)) {
        if (excludedTickers.includes(ticker)) continue;
        const remaining = stats.buyLots.reduce((sum, lot) => sum + lot.vol, 0);
        if (remaining > 0.001) {
            const remainingVal = stats.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price, 0);
            const avgMua = remainingVal / remaining;
            let curPrice = getCurrentPrice(ticker);
            const tempPnl = (curPrice - avgMua) * remaining * 1000;
            totalUnrealizedPNL += tempPnl;
        }
    }
    const combinedProfit = totalProfit + totalUnrealizedPNL;
    
    document.getElementById('total-profit').textContent = formatCurrency(combinedProfit);
    const roc = baseline > 0 ? (combinedProfit / baseline * 100) : 0;
    const sign = roc > 0 ? "+" : "";
    const profitRocEl = document.getElementById('profit-roc');
    if (profitRocEl) {
        profitRocEl.textContent = `(${sign}${roc.toFixed(2)}%)`;
        profitRocEl.style.color = combinedProfit >= 0 ? 'var(--profit-color)' : 'var(--loss-color)';
    }
    document.getElementById('total-profit').style.color = combinedProfit >= 0 ? 'var(--profit-color)' : 'var(--loss-color)';
    document.getElementById('win-rate').textContent = `${winRate}%`;
    document.getElementById('total-trades').textContent = totalSellTrades;
    document.getElementById('max-drawdown').textContent = maxSingleLoss < 0 ? formatCurrency(maxSingleLoss) : '0';
    if (document.getElementById('max-drawdown-date')) {
        document.getElementById('max-drawdown-date').textContent = maxSingleLossDate;
    }
    if (document.getElementById('max-profit')) {
        document.getElementById('max-profit').textContent = formatCurrency(maxSingleProfit);
    }
    if (document.getElementById('max-profit-date')) {
        document.getElementById('max-profit-date').textContent = maxSingleProfitDate;
    }
    const pfEl = document.getElementById('profit-factor');
    if (pfEl) {
        pfEl.textContent = profitFactor.toFixed(2);
        let pfStatus = "Yếu (Lỗ)";
        let pfColor = "var(--loss-color)";
        if (profitFactor >= 2.0) {
            pfStatus = "Xuất sắc";
            pfColor = "var(--profit-color)";
        } else if (profitFactor >= 1.5) {
            pfStatus = "Tốt";
            pfColor = "var(--profit-color)";
        } else if (profitFactor >= 1.0) {
            pfStatus = "Hợp lý";
            pfColor = "var(--warning-color)";
        }
        const pfStatusEl = document.getElementById('profit-factor-status');
        if (pfStatusEl) {
            pfStatusEl.textContent = pfStatus;
            pfStatusEl.style.color = pfColor;
        }
    }

    if (document.getElementById('avg-profit')) {
        const avgProfitEl = document.getElementById('avg-profit');
        avgProfitEl.textContent = formatCurrency(avgProfit);
        avgProfitEl.style.color = avgProfit >= 0 ? 'var(--profit-color)' : 'var(--loss-color)';

        if (document.getElementById('avg-hold-win')) {
            document.getElementById('avg-hold-win').textContent = `${avgWinHoldDays} ngày`;
        }
        if (document.getElementById('avg-hold-loss')) {
            document.getElementById('avg-hold-loss').textContent = `${avgLossHoldDays} ngày`;
        }

        document.getElementById('most-traded-ticker').textContent = mostTradedTicker;
        document.getElementById('most-traded-val').textContent = `${maxTrades} lệnh`;
        document.getElementById('best-ticker').textContent = bestTicker;
        document.getElementById('best-ticker-val').textContent = formatCurrency(bestTickerPnl);
        document.getElementById('worst-ticker').textContent = worstTicker;
        document.getElementById('worst-ticker-val').textContent = formatCurrency(worstTickerPnl);
    }

    equityChartInstance.tradeDetails = tradeDetails;
    equityChartInstance.allocationSnapshots = allocationSnapshots;
    equityChartInstance.data.labels = labels;
    equityChartInstance.data.datasets[0].data = equityCurve;
    equityChartInstance.data.datasets[1].data = investedCurve;
    equityChartInstance.update();

    if (allocationChartInstance) {
        const allocLabels = [];
        const allocData = [];
        for (const [ticker, stats] of Object.entries(tickerStats)) {
            if (excludedTickers.includes(ticker)) continue;
            const holdingValue = stats.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price * 1000, 0);
            if (holdingValue > 0) {
                allocLabels.push(ticker);
                allocData.push(holdingValue);
            }
        }
        allocationChartInstance.data.labels = allocLabels;
        allocationChartInstance.data.datasets[0].data = allocData;

        const allocTitle = document.querySelector('#allocationChart')?.closest('.glass')?.querySelector('h3');
        if (allocTitle) {
            allocTitle.innerHTML = `<i class="fa-solid fa-chart-pie"></i> Phân bổ danh mục hiện tại`;
        }
        allocationChartInstance.update();
    }

    const filteredSortedData = sortedData.filter(row => {
        const d = parseDate(row["Ngày"]);
        return (fromDate === null || d >= fromDate) && d <= toDate;
    });

    if (currentViewMode === 'details') {
        renderTable(filteredSortedData);
    } else if (currentViewMode === 'aggregated') {
        renderAggregatedTable(tickerStats);
    } else {
        renderCashTable(data, currentViewMode);
    }
    if (typeof renderPortfolioRisks === 'function') {
        await renderPortfolioRisks();
    }
    
    // Render Trading Discipline analytics
    if (typeof renderDisciplineAnalytics === 'function') {
        renderDisciplineAnalytics();
    }

    // Render Homepage Unified Advice Banner
    if (typeof renderHomepageAdviceBanner === 'function') {
        renderHomepageAdviceBanner();
    }

    // Update strategy recommendations for held tickers in Backtest tab
    if (typeof window.populateHoldingsBacktestRecommendations === 'function') {
        window.populateHoldingsBacktestRecommendations();
    }
}

function renderDisciplineAnalytics() {
    let totalEvaluated = 0;
    let disciplinedCount = 0;
    let pnlDisciplined = 0;
    let pnlUndisciplined = 0;

    const mistakesCount = {
        'FOMO': 0,
        'Trễ Stoploss': 0,
        'Chốt non': 0,
        'Sai quy mô': 0
    };

    (globalTradeData || []).forEach(row => {
        const note = row['Ghi chú'] || '';
        const scoreMatch = note.match(/Chấm điểm lệnh:\s*([\d.]+)\s*\/100/);
        if (!scoreMatch) return;

        const score = parseFloat(scoreMatch[1]);
        totalEvaluated++;
        
        const isDisciplined = score >= 70;
        if (isDisciplined) {
            disciplinedCount++;
        }

        if (row['Tên lệnh'] === 'Bán') {
            const pnl = row._pnl || 0;
            if (isDisciplined) {
                pnlDisciplined += pnl;
            } else {
                pnlUndisciplined += pnl;
            }
        }

        const lowerNote = note.toLowerCase();
        if (lowerNote.includes('fomo') || lowerNote.includes('hưng phấn') || lowerNote.includes('mua đuổi')) {
            mistakesCount['FOMO']++;
        }
        if (lowerNote.includes('cắt lỗ muộn') || lowerNote.includes('trễ stoploss') || lowerNote.includes('không tuân thủ cắt lỗ') || lowerNote.includes('gồng lỗ')) {
            mistakesCount['Trễ Stoploss']++;
        }
        if (lowerNote.includes('chốt non') || lowerNote.includes('bán quá sớm') || lowerNote.includes('tiếc nuối')) {
            mistakesCount['Chốt non']++;
        }
        if (lowerNote.includes('quá quy mô') || lowerNote.includes('margin quá cao') || lowerNote.includes('tỷ trọng lớn')) {
            mistakesCount['Sai quy mô']++;
        }
    });

    const dciVal = totalEvaluated > 0 ? (disciplinedCount / totalEvaluated * 100) : 100;

    // Update all sidebar DCI badges
    document.querySelectorAll('.sidebar-dci-badge').forEach(badge => {
        badge.textContent = `DCI: ${dciVal.toFixed(0)}%`;
        if (dciVal >= 80) {
            badge.style.background = 'rgba(16, 185, 129, 0.2)';
            badge.style.color = '#10b981';
            badge.style.borderColor = 'rgba(16, 185, 129, 0.4)';
        } else if (dciVal >= 50) {
            badge.style.background = 'rgba(245, 158, 11, 0.2)';
            badge.style.color = '#f59e0b';
            badge.style.borderColor = 'rgba(245, 158, 11, 0.4)';
        } else {
            badge.style.background = 'rgba(239, 68, 68, 0.2)';
            badge.style.color = '#ef4444';
            badge.style.borderColor = 'rgba(239, 68, 68, 0.4)';
        }
    });

    const complianceIndexEl = document.getElementById('discipline-compliance-index');
    const complianceDescEl = document.getElementById('discipline-compliance-desc');
    const pnlDisciplinedEl = document.getElementById('pnl-disciplined-trades');
    const pnlUndisciplinedEl = document.getElementById('pnl-undisciplined-trades');
    const warningsListEl = document.getElementById('discipline-warnings-list');

    if (!complianceIndexEl || !pnlDisciplinedEl || !pnlUndisciplinedEl || !warningsListEl) return;

    if (totalEvaluated === 0) {
        complianceIndexEl.textContent = '0%';
        complianceDescEl.textContent = 'Hãy đánh giá kỷ luật các lệnh giao dịch để bắt đầu theo dõi.';
        pnlDisciplinedEl.textContent = '0đ';
        pnlUndisciplinedEl.textContent = '0đ';
        warningsListEl.innerHTML = '<div style="color: var(--text-secondary); text-align: center; padding-top: 10px;">Chưa có đủ dữ liệu giao dịch đã đánh giá.</div>';
        return;
    }

    const dci = (disciplinedCount / totalEvaluated) * 100;
    complianceIndexEl.textContent = `${dci.toFixed(0)}%`;

    let desc = '';
    if (dci >= 80) {
        desc = 'Tuyệt vời! Bạn đang tuân thủ kỷ luật giao dịch ở mức chuyên nghiệp. Hãy tiếp tục duy trì.';
    } else if (dci >= 50) {
        desc = 'Khá tốt, nhưng vẫn có những lệnh bị tác động bởi cảm xúc. Hãy rà soát lại các quy tắc giao dịch.';
    } else {
        desc = 'Cảnh báo: Tỷ lệ tuân thủ kỷ luật quá thấp. Giao dịch cảm xúc đang ảnh hưởng nghiêm trọng đến hiệu suất.';
    }
    complianceDescEl.textContent = desc;

    pnlDisciplinedEl.textContent = new Intl.NumberFormat('vi-VN').format(Math.round(pnlDisciplined)) + 'đ';
    pnlUndisciplinedEl.textContent = new Intl.NumberFormat('vi-VN').format(Math.round(pnlUndisciplined)) + 'đ';

    pnlDisciplinedEl.style.color = pnlDisciplined >= 0 ? 'var(--profit-color)' : 'var(--loss-color)';
    pnlUndisciplinedEl.style.color = pnlUndisciplined >= 0 ? 'var(--profit-color)' : 'var(--loss-color)';

    const sortedMistakes = Object.entries(mistakesCount)
        .filter(([_, count]) => count > 0)
        .sort((a, b) => b[1] - a[1]);

    if (sortedMistakes.length === 0) {
        warningsListEl.innerHTML = '<div style="color: var(--profit-color); padding-top: 6px;"><i class="fa-solid fa-circle-check"></i> Rất tốt! Không phát hiện lỗi kỷ luật lặp lại.</div>';
    } else {
        warningsListEl.innerHTML = sortedMistakes.map(([mistake, count]) => {
            let icon = 'fa-triangle-exclamation';
            let color = '#f59e0b';
            if (mistake === 'FOMO') { icon = 'fa-bolt'; color = '#ef4444'; }
            else if (mistake === 'Trễ Stoploss') { icon = 'fa-ban'; color = '#ef4444'; }
            
            return `
                <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(255,255,255,0.01); padding: 4px 8px; border-radius: 4px; border-left: 3px solid ${color};">
                    <span><i class="fa-solid ${icon}" style="color: ${color}; margin-right: 6px;"></i> ${mistake}</span>
                    <strong style="color: var(--text-secondary);">${count} lần</strong>
                </div>
            `;
        }).join('');
    }
}

function stripScoreFromNote(text) {
    if (!text) return '';
    let cleaned = text.replace(/Chấm điểm lệnh:\s*[\d./đ]+\s*/i, '');
    cleaned = cleaned.replace(/^\[\s*-\s*/, '[');
    cleaned = cleaned.replace(/^-\s*/, '');
    return cleaned;
}

function makeNoteEditable(td, currentText, onSave, extraHTML = null, displayText = null) {
    if (displayText === null && currentText) {
        displayText = stripScoreFromNote(currentText);
    }
    td.style.cursor = 'pointer';
    td.title = 'Nhấn để sửa ghi chú';
    
    const renderContent = () => {
        td.innerHTML = '';
        const textSpan = document.createElement('span');
        textSpan.textContent = (displayText !== null ? displayText : currentText) || '';
        td.appendChild(textSpan);
        if (extraHTML) {
            const extraDiv = document.createElement('div');
            extraDiv.innerHTML = extraHTML;
            td.appendChild(extraDiv);
        }
    };
    
    renderContent();

    td.addEventListener('click', function handler(e) {
        if (td.querySelector('textarea')) return;
        const textarea = document.createElement('textarea');
        textarea.value = currentText || '';
        textarea.className = 'inline-note-editor';
        td.innerHTML = '';
        td.appendChild(textarea);
        textarea.focus();
        textarea.selectionStart = textarea.value.length;

        const save = () => {
            const newNote = textarea.value.trim();
            currentText = newNote;
            onSave(newNote);
            td.removeEventListener('click', handler);
            renderContent();
            td.title = 'Nhấn để sửa ghi chú';
            td.style.cursor = 'pointer';
            const nextDisplayText = newNote.replace(/Chấm điểm lệnh:\s*\d+\/100đ\s*(-\s*)?/, '');
            makeNoteEditable(td, newNote, onSave, extraHTML, nextDisplayText);
        };

        textarea.addEventListener('blur', save);
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                textarea.blur();
            }
            if (e.key === 'Escape') {
                textarea.removeEventListener('blur', save);
                td.removeEventListener('click', handler);
                renderContent();
                td.title = 'Nhấn để sửa ghi chú';
                td.style.cursor = 'pointer';
                makeNoteEditable(td, currentText, onSave, extraHTML, displayText);
            }
        });
    });
}

function renderAggregatedTable(tickerStats) {
    const tableHead = document.getElementById('table-head-row');
    const tableBody = document.getElementById('table-body');
    const paginationControls = document.getElementById('pagination-controls');
    if (paginationControls) paginationControls.innerHTML = '';

    tableHead.innerHTML = '';
    const aggColumns = ['Loại trừ', 'Mã', 'Vị Thế', 'Số Ngày', 'KL Còn Lại', 'Giá Mua TB', 'Giá Bán TB', 'Giá Hiện Tại', 'Giá Trị Hiện Tại', 'L/L Tạm Tính', '% Tạm Tính', 'Tổng Lãi/Lỗ', 'Tỷ lệ %', 'Ghi chú'];

    const tickersList = Object.keys(tickerStats);
    const allExcluded = tickersList.length > 0 && tickersList.every(t => excludedTickers.includes(t));

    aggColumns.forEach(col => {
        const th = document.createElement('th');
        th.style.cursor = 'pointer';

        if (["KL Còn Lại", "Số Ngày", "Giá Mua TB", "Giá Bán TB", "Giá Hiện Tại", "Giá Trị Hiện Tại", "L/L Tạm Tính", "% Tạm Tính", "Tổng Lãi/Lỗ", "Tỷ lệ %"].includes(col)) {
            th.style.textAlign = 'right';
        } else if (col === 'Loại trừ') {
            th.style.textAlign = 'center';
        } else {
            th.style.textAlign = 'left';
        }

        if (col !== "Ghi chú") {
            th.style.width = '1%';
            th.style.whiteSpace = 'nowrap';
        } else {
            th.style.width = 'auto';
            th.style.whiteSpace = 'normal';
        }

        if (col === 'Loại trừ') {
            th.style.cursor = 'default';
            const headerCheckbox = document.createElement('input');
            headerCheckbox.type = 'checkbox';
            headerCheckbox.checked = allExcluded;
            headerCheckbox.title = 'Loại trừ tất cả';
            headerCheckbox.className = 'exclude-ticker-checkbox';
            headerCheckbox.style.cursor = 'pointer';
            
            headerCheckbox.addEventListener('change', () => {
                if (headerCheckbox.checked) {
                    tickersList.forEach(t => {
                        if (!excludedTickers.includes(t)) {
                            excludedTickers.push(t);
                        }
                    });
                } else {
                    excludedTickers = [];
                }
                saveDataToStorage();
                processData(globalTradeData);
            });
            th.appendChild(headerCheckbox);
        } else {
            th.textContent = col;
            th.title = 'Click để sắp xếp';

            const icon = document.createElement('i');
            icon.style.marginLeft = '5px';
            icon.style.fontSize = '0.7rem';
            if (currentSort.col === col) {
                icon.className = currentSort.asc ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down';
                icon.style.color = 'var(--accent-color)';
                icon.style.opacity = '1';
            } else {
                icon.className = 'fa-solid fa-sort';
                icon.style.opacity = '0.3';
            }
            th.appendChild(icon);

            th.addEventListener('click', () => {
                if (currentSort.col === col) {
                    currentSort.asc = !currentSort.asc;
                } else {
                    currentSort.col = col;
                    currentSort.asc = true;
                }
                renderAggregatedTable(tickerStats);
            });
        }
        tableHead.appendChild(th);
    });

    let ratings = [];
    try {
        ratings = calculateStockRatings();
    } catch(e) {
        console.error("Error calculateStockRatings inside renderAggregatedTable", e);
    }
    const ratingMap = new Map();
    ratings.forEach(r => ratingMap.set(r.ticker, r));

    let tableData = Object.entries(tickerStats).map(([ticker, stats]) => {
        const volBan = stats.totalSellVol;
        const remaining = stats.buyLots.reduce((sum, lot) => sum + lot.vol, 0);
        const remainingVal = stats.buyLots.reduce((sum, lot) => sum + lot.vol * lot.price, 0);

        const avgMua = remaining > 0.001
            ? (remainingVal / remaining)
            : (stats.totalBuyVol > 0 ? (stats.totalBuyVal / stats.totalBuyVol) : 0);
        const avgBan = volBan > 0 ? (stats.totalSellVal / volBan) : 0;

        let percent = 0;
        if (stats.totalSoldCost > 0) percent = stats.realizedPNL / stats.totalSoldCost;

        let holdingDays = 0;
        if (stats.firstBuyDate) {
            let endDate = new Date();
            endDate.setHours(0, 0, 0, 0);
            if (remaining <= 0.01 && stats.lastSellDate) {
                endDate = stats.lastSellDate;
            }
            const diffTime = Math.abs(endDate - stats.firstBuyDate);
            holdingDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        }

        let note = "";
        const storedAggNotes = localStorage.getItem(`stockMasterAggNotes_${currentBookId}`);
        if (storedAggNotes) {
            try {
                const aggNotes = JSON.parse(storedAggNotes);
                note = aggNotes[ticker] || "";
            } catch (e) {
                console.error("Lỗi đọc aggNotes", e);
            }
        }

        let curPrice = getCurrentPrice(ticker);
        const curValue = remaining * curPrice * 1000;
        const tempPnl = remaining > 0 && curPrice > 0 ? (remaining * (curPrice - avgMua) * 1000) : 0;
        const tempPnlPct = (remaining > 0 && avgMua > 0 && curPrice > 0) ? ((curPrice - avgMua) / avgMua) : 0;

        const rating = ratingMap.get(ticker);
        const rsiVal = rating ? rating.rsiVal : null;
        const volRatio = rating ? rating.volRatio : null;
        const aboveMA50 = rating ? rating.aboveMA50 : null;
        const aboveMA200 = rating ? rating.aboveMA200 : null;

        return {
            "Loại trừ": excludedTickers.includes(ticker),
            "Mã": ticker,
            "Vị Thế": remaining > 0 ? "Đang mở" : "Đã đóng",
            "Số Ngày": holdingDays,
            "KL Còn Lại": remaining,
            "Giá Mua TB": avgMua,
            "Giá Bán TB": avgBan,
            "Giá Hiện Tại": curPrice,
            "Giá Trị Hiện Tại": curValue,
            "L/L Tạm Tính": tempPnl,
            "% Tạm Tính": tempPnlPct,
            "Tổng Lãi/Lỗ": stats.realizedPNL,
            "Tỷ lệ %": percent,
            "Ghi chú": note,
            "rrgQuadrant": remaining > 0 ? getRRGQuadrantLatest(ticker) : null,
            "rrgWarning": remaining > 0 ? getRRGWarning(ticker) : false,
            "rsiVal": rsiVal,
            "volRatio": volRatio,
            "aboveMA50": aboveMA50,
            "aboveMA200": aboveMA200
        };
    });

    if (currentSort.col) {
        tableData.sort((a, b) => {
            let valA = a[currentSort.col] !== undefined && a[currentSort.col] !== null ? a[currentSort.col] : '';
            let valB = b[currentSort.col] !== undefined && b[currentSort.col] !== null ? b[currentSort.col] : '';

            let numA = parseFloat(String(valA).replace(/%/g, '').replace(/,/g, ''));
            let numB = parseFloat(String(valB).replace(/%/g, '').replace(/,/g, ''));
            if (!isNaN(numA) && !isNaN(numB)) {
                return currentSort.asc ? numA - numB : numB - numA;
            }

            valA = String(valA).toLowerCase();
            valB = String(valB).toLowerCase();
            return currentSort.asc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        });
    } else {
        tableData.sort((a, b) => b["Tổng Lãi/Lỗ"] - a["Tổng Lãi/Lỗ"]);
    }

    tableBody.innerHTML = '';
    tableData.forEach(row => {
        const tr = document.createElement('tr');
        aggColumns.forEach(col => {
            const td = document.createElement('td');
            let cellValue = row[col];

            if (col !== "Ghi chú") {
                td.style.whiteSpace = 'nowrap';
            } else {
                td.style.whiteSpace = 'normal';
                td.style.wordBreak = 'break-word';
            }

            if (col === "Loại trừ") {
                td.style.textAlign = 'center';
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.checked = cellValue;
                checkbox.className = 'exclude-ticker-checkbox';
                checkbox.style.cursor = 'pointer';
                
                checkbox.addEventListener('change', () => {
                    const tickerName = row["Mã"];
                    if (checkbox.checked) {
                        if (!excludedTickers.includes(tickerName)) {
                            excludedTickers.push(tickerName);
                        }
                    } else {
                        excludedTickers = excludedTickers.filter(t => t !== tickerName);
                    }
                    saveDataToStorage();
                    processData(globalTradeData);
                });
                td.appendChild(checkbox);
            } else if (col === "Mã") {
                td.innerHTML = `<span class="clickable-ticker" style="color: var(--accent-color); cursor: pointer; font-weight: 500;">${cellValue}</span>`;
                td.querySelector('.clickable-ticker').addEventListener('click', () => showTickerHistory(cellValue));
            } else if (col === "Vị Thế") {
                td.textContent = cellValue;
                td.style.fontWeight = "500";
                td.style.color = cellValue === "Đang mở" ? "var(--profit-color)" : "var(--text-secondary)";
            } else if (col === "KL Còn Lại" || col === "Số Ngày") {
                td.textContent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(cellValue);
                td.style.textAlign = 'right';
            } else if (col === "Giá Mua TB" || col === "Giá Bán TB") {
                td.textContent = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cellValue);
                td.style.textAlign = 'right';
            } else if (col === "Giá Hiện Tại") {
                td.textContent = cellValue > 0 ? new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cellValue) : '-';
                td.style.textAlign = 'right';
                td.style.cursor = 'pointer';
                td.title = 'Nhấp đúp để sửa giá hiện tại';

                td.addEventListener('dblclick', () => {
                    const input = document.createElement('input');
                    input.type = 'text';
                    input.value = cellValue > 0 ? cellValue : '';
                    input.style.width = '80px';
                    input.style.textAlign = 'right';
                    input.style.background = 'rgba(0, 0, 0, 0.4)';
                    input.style.color = 'var(--text-primary)';
                    input.style.border = '1px solid var(--accent-color)';
                    input.style.borderRadius = '4px';
                    input.style.padding = '2px 4px';
                    input.style.outline = 'none';

                    td.textContent = '';
                    td.appendChild(input);
                    input.focus();

                    let saved = false;
                    const savePrice = () => {
                        if (saved) return;
                        saved = true;
                        let newPrice = parseExcelNum(input.value);
                        const ticker = row["Mã"];
                        if (newPrice > 0) {
                            if (newPrice >= 1000) {
                                newPrice = newPrice / 1000;
                            }
                            currentPrices[ticker] = newPrice;
                            const histKey = `stockMasterHistPrices_${ticker}`;
                            const rawHist = localStorage.getItem(histKey);
                            if (rawHist) {
                                try {
                                    const histData = JSON.parse(rawHist) || [];
                                    if (histData.length > 0) {
                                        histData[0].close = newPrice;
                                        histData[0].adjusted = newPrice;
                                        for (let i = 0; i < histData.length; i++) {
                                            const currentItem = histData[i];
                                            const prevItem = histData[i + 1];
                                            if (prevItem && prevItem.close > 0) {
                                                const diff = currentItem.close - prevItem.close;
                                                const pct = (diff / prevItem.close) * 100;
                                                const sign = diff > 0 ? "+" : "";
                                                const tkUpper = String(ticker).toUpperCase().trim();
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
                                        localStorage.setItem(histKey, JSON.stringify(histData));
                                    }
                                } catch (e) {
                                    console.error(e);
                                }
                            }
                        } else {
                            delete currentPrices[ticker];
                        }
                        saveDataToStorage();
                        processData(globalTradeData);
                    };

                    input.addEventListener('blur', savePrice);
                    input.addEventListener('keydown', (evt) => {
                        if (evt.key === 'Enter') {
                            evt.preventDefault();
                            input.blur();
                        } else if (evt.key === 'Escape') {
                            saved = true;
                            td.textContent = cellValue > 0 ? new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cellValue) : '-';
                        }
                    });
                });
            } else if (col === "Giá Trị Hiện Tại") {
                td.textContent = cellValue > 0 ? new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(cellValue) : '-';
                td.style.textAlign = 'right';
            } else if (col === "L/L Tạm Tính") {
                td.textContent = cellValue !== 0 ? new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(cellValue) : '-';
                td.style.textAlign = 'right';
                if (cellValue > 0) td.className = 'text-profit';
                else if (cellValue < 0) td.className = 'text-loss';
            } else if (col === "% Tạm Tính") {
                td.textContent = cellValue !== 0 ? (cellValue * 100).toFixed(2) + '%' : '-';
                td.style.textAlign = 'right';
                if (cellValue > 0) td.className = 'text-profit';
                else if (cellValue < 0) td.className = 'text-loss';
            } else if (col === "Tổng Lãi/Lỗ") {
                td.textContent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(cellValue);
                td.style.textAlign = 'right';
                if (cellValue > 0) td.className = 'text-profit';
                else if (cellValue < 0) td.className = 'text-loss';
            } else if (col === "Tỷ lệ %") {
                td.textContent = (cellValue * 100).toFixed(2) + '%';
                td.style.textAlign = 'right';
                if (cellValue > 0) td.className = 'text-profit';
                else if (cellValue < 0) td.className = 'text-loss';
            } else if (col === "Ghi chú") {
                const noteText = cellValue !== undefined ? cellValue : '';
                td.style.maxWidth = '180px';
                td.style.overflow = 'hidden';
                td.style.whiteSpace = 'normal';
                td.style.wordBreak = 'break-word';
                td.title = noteText || 'Nhấn để sửa ghi chú';

                const tickerName = row["Mã"];
                let extraHTML = "";

                if (row["KL Còn Lại"] > 0) {
                    const rrgQuad = row["rrgQuadrant"];
                    const pnlPct = row["% Tạm Tính"] * 100;
                    
                    let pnlText = pnlPct > 0 ? `Lãi +${pnlPct.toFixed(2)}%` : `Lỗ ${pnlPct.toFixed(2)}%`;
                    let pnlColor = pnlPct > 0 ? 'var(--profit-color)' : 'var(--loss-color)';
                    if (pnlPct === 0) {
                        pnlText = "Hòa vốn";
                        pnlColor = "var(--text-secondary)";
                    }

                    let rrgColor = '#94a3b8';
                    if (rrgQuad === 'Leading') rrgColor = '#10b981';
                    else if (rrgQuad === 'Improving') rrgColor = '#3b82f6';
                    else if (rrgQuad === 'Weakening') rrgColor = '#f59e0b';
                    else if (rrgQuad === 'Lagging') rrgColor = '#ef4444';

                    let rrgText = rrgQuad ? `<span style="color: ${rrgColor}; font-weight:600;">${rrgQuad}</span>` : 'N/A';

                    let trendText = "Yếu 📉";
                    let trendColor = "var(--loss-color)";
                    if (row["aboveMA50"] && row["aboveMA200"]) {
                        trendText = "Uptrend mạnh 📈";
                        trendColor = "var(--profit-color)";
                    } else if (row["aboveMA50"]) {
                        trendText = "Phục hồi ngắn hạn 📈";
                        trendColor = "#3b82f6";
                    }

                    let momentumDesc = "";
                    const rsi = row["rsiVal"];
                    const volR = row["volRatio"];
                    if (rsi !== null) {
                        if (rsi > 70) momentumDesc += "Quá mua ⚠️";
                        else if (rsi < 30) momentumDesc += "Quá bán 💎";
                        else momentumDesc += `RSI: ${rsi.toFixed(0)}`;
                    }
                    if (volR !== null && volR > 1.5) {
                        momentumDesc += ` \| Vol bùng nổ (${volR.toFixed(1)}x) 🔥`;
                    }

                    const advice = typeof analyzeTickerToday === 'function' ? analyzeTickerToday(tickerName) : null;
                    let recommendation = "Nắm giữ theo dõi";
                    let recColor = "var(--text-secondary)";
                    
                    if (advice) {
                        recommendation = advice.action;
                        recColor = advice.actionColor;
                    }

                    if (row["Số Ngày"] > 30 && Math.abs(pnlPct) < 3) {
                        recommendation = "Cơ cấu (Chôn vốn > 30 ngày)";
                        recColor = "#ef4444";
                    }

                    extraHTML = `
                        <div style="font-size: 0.70rem; margin-top: 4px; padding-top: 4px; border-top: 1px dashed rgba(255,255,255,0.05); text-align: left; line-height: 1.35;">
                            <span style="display:block;">Vị thế: <b style="color: ${pnlColor};">${pnlText}</b> (${row["Số Ngày"]} ngày)</span>
                            <span style="display:block;">RRG: ${rrgText} | Trend: <span style="color:${trendColor}">${trendText}</span></span>
                            <span style="display:block; color:var(--text-secondary);">${momentumDesc}</span>
                            <span style="display:block; color: ${recColor}; font-weight:600; margin-top:2px;">👉 ${recommendation}</span>
                        </div>
                    `;
                } else {
                    const realizedPnl = row["Tổng Lãi/Lỗ"];
                    const realizedPct = row["Tỷ lệ %"] * 100;
                    const days = row["Số Ngày"];

                    let pnlText = realizedPnl > 0 ? `Lãi +${realizedPct.toFixed(2)}%` : `Lỗ ${realizedPct.toFixed(2)}%`;
                    let pnlColor = realizedPnl > 0 ? 'var(--profit-color)' : 'var(--loss-color)';
                    if (realizedPnl === 0) {
                        pnlText = "Hòa vốn";
                        pnlColor = "var(--text-secondary)";
                    }

                    let performanceEval = "Hòa vốn";
                    let evalColor = "var(--text-secondary)";

                    if (realizedPnl > 0) {
                        if (realizedPct > 15) {
                            if (days < 10) {
                                performanceEval = "Lãi đậm siêu tốc 🚀";
                            } else {
                                performanceEval = "Hiệu suất xuất sắc 🏆";
                            }
                            evalColor = "#f59e0b";
                        } else {
                            if (days > 45 && realizedPct < 5) {
                                performanceEval = "Lãi mỏng (Hiệu suất vốn thấp) ⏳";
                                evalColor = "var(--text-secondary)";
                            } else {
                                performanceEval = "Giao dịch thành công 🟢";
                                evalColor = "var(--profit-color)";
                            }
                        }
                    } else if (realizedPnl < 0) {
                        if (realizedPct < -10) {
                            performanceEval = "Cắt lỗ muộn (Vi phạm quy tắc) ❌";
                            evalColor = "var(--loss-color)";
                        } else if (realizedPct >= -7) {
                            performanceEval = "Cắt lỗ tốt / Giữ vốn tốt ✅";
                            evalColor = "#3b82f6";
                        } else {
                            performanceEval = "Thua lỗ / Cần rút kinh nghiệm ⚠️";
                            evalColor = "var(--text-secondary)";
                        }
                    }

                    extraHTML = `
                        <div style="font-size: 0.70rem; margin-top: 4px; padding-top: 4px; border-top: 1px dashed rgba(255,255,255,0.05); text-align: left; opacity: 0.85; line-height: 1.35;">
                            <span style="display:block; color: var(--text-secondary); font-weight:600;">🔒 Vị thế đã đóng</span>
                            <span style="display:block;">Kết quả: <b style="color: ${pnlColor};">${pnlText}</b> (${days} ngày)</span>
                            <span style="display:block; color: ${evalColor}; font-weight:600; margin-top:2px;">👉 ${performanceEval}</span>
                        </div>
                    `;
                }

                if (row["rrgWarning"] && !extraHTML.includes("RS & RM giảm")) {
                    extraHTML += '<span style="color: var(--loss-color); font-size: 0.72rem; font-weight: 600; display: block; margin-top: 4px;"><i class="fa-solid fa-triangle-exclamation"></i> RRG: RS & RM giảm</span>';
                }

                makeNoteEditable(td, noteText, (newNote) => {
                    let aggNotes = {};
                    const storedAggNotes = localStorage.getItem(`stockMasterAggNotes_${currentBookId}`);
                    if (storedAggNotes) {
                        try {
                            aggNotes = JSON.parse(storedAggNotes);
                        } catch (e) {
                            aggNotes = {};
                        }
                    }
                    aggNotes[tickerName] = newNote;
                    localStorage.setItem(`stockMasterAggNotes_${currentBookId}`, JSON.stringify(aggNotes));
                }, extraHTML || null);
            } else {
                td.textContent = cellValue !== undefined ? cellValue : '';
            }
            tr.appendChild(td);
        });
        tableBody.appendChild(tr);
    });
}

const MONTH_COLORS = [
    '#60a5fa', '#a78bfa', '#34d399', '#fb923c', '#f472b6', '#facc15',
    '#38bdf8', '#4ade80', '#f87171', '#818cf8', '#2dd4bf', '#e879f9',
];

function getMonthColor(dateVal) {
    if (!dateVal) return null;
    let month = null;
    if (typeof dateVal === 'number') {
        const d = XLSX.SSF.parse_date_code(dateVal);
        if (d) month = d.m;
    } else {
        const str = String(dateVal);
        const slashMatch = str.match(/^\d{2}\/(\d{2})\/(\d{4})$/);
        if (slashMatch) month = parseInt(slashMatch[1], 10);
        const dashMatch = str.match(/^\d{4}-(\d{2})-\d{2}$/);
        if (dashMatch) month = parseInt(dashMatch[1], 10);
    }
    if (!month || month < 1 || month > 12) return null;
    return MONTH_COLORS[month - 1];
}

function renderTable(data) {
    const tableHead = document.getElementById('table-head-row');
    const tableBody = document.getElementById('table-body');

    tableHead.innerHTML = '';
    const columns = ['Loại lệnh', 'Mã', 'Ngày', 'Khối lượng', 'Giá khớp', 'Giá tiền', 'Hiệu suất', 'Điểm', 'Ghi chú'];

    columns.forEach(col => {
        const th = document.createElement('th');
        th.style.cursor = 'pointer';

        if (col === "Ngày" || col === "Điểm") th.style.textAlign = 'center';
        else if (col === "Khối lượng" || col === "Giá khớp" || col === "Giá tiền" || col === "Hiệu suất") th.style.textAlign = 'right';
        else th.style.textAlign = 'left';

        if (col !== "Ghi chú") {
            th.style.width = '1%';
            th.style.whiteSpace = 'nowrap';
        } else {
            th.style.width = 'auto';
            th.style.whiteSpace = 'normal';
        }

        th.textContent = col;
        th.title = 'Click để sắp xếp';

        const icon = document.createElement('i');
        icon.style.marginLeft = '5px';
        icon.style.fontSize = '0.7rem';
        if (currentSort.col === col) {
            icon.className = currentSort.asc ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down';
            icon.style.color = 'var(--accent-color)';
            icon.style.opacity = '1';
        } else {
            icon.className = 'fa-solid fa-sort';
            icon.style.opacity = '0.3';
        }
        th.appendChild(icon);

        th.addEventListener('click', () => {
            if (currentSort.col === col) {
                currentSort.asc = !currentSort.asc;
            } else {
                currentSort.col = col;
                currentSort.asc = true;
            }
            renderTable(data);
        });
        tableHead.appendChild(th);
    });

    const actionTh = document.createElement('th');
    actionTh.textContent = 'Điều chỉnh';
    actionTh.style.textAlign = 'center';
    actionTh.style.width = '1%';
    actionTh.style.whiteSpace = 'nowrap';
    tableHead.appendChild(actionTh);

    let tableData = data.filter(row => {
        const type = String(row["Tên lệnh"] || "").trim().toLowerCase();
        return type === 'mua' || type === 'bán';
    });
    if (currentSort.col) {
        tableData.sort((a, b) => {
            let sortCol = currentSort.col;
            if (sortCol === 'Loại lệnh') sortCol = 'Tên lệnh';

            let valA = a[sortCol];
            let valB = b[sortCol];
            if (currentSort.col === 'Giá tiền') {
                const volA = parseFloat(String(a["Khối lượng"] || 0).replace(/,/g, '')) || 0;
                const priceA = parseFloat(String(a["Giá khớp"] || 0).replace(/,/g, '')) || 0;
                valA = volA * priceA * 1000;

                const volB = parseFloat(String(b["Khối lượng"] || 0).replace(/,/g, '')) || 0;
                const priceB = parseFloat(String(b["Giá khớp"] || 0).replace(/,/g, '')) || 0;
                valB = volB * priceB * 1000;
            } else if (currentSort.col === 'Hiệu suất') {
                const costA = a._soldCost || 0;
                valA = costA > 0 ? ((a._pnl || 0) / costA) : 0;
                const costB = b._soldCost || 0;
                valB = costB > 0 ? ((b._pnl || 0) / costB) : 0;
            } else if (currentSort.col === 'Điểm') {
                const noteA = String(a["Ghi chú"] || "");
                const noteB = String(b["Ghi chú"] || "");
                const matchA = noteA.match(/\[Chấm điểm lệnh:\s*([\d.]+)\/100đ/);
                const matchB = noteB.match(/\[Chấm điểm lệnh:\s*([\d.]+)\/100đ/);
                valA = matchA ? parseFloat(matchA[1]) : -1;
                valB = matchB ? parseFloat(matchB[1]) : -1;
            } else if (currentSort.col === 'Ngày') {
                valA = parseDate(valA).getTime();
                valB = parseDate(valB).getTime();
            } else {
                const strA = String(valA || '').trim();
                const strB = String(valB || '').trim();
                const isNumA = /^-?[\d,]+(\.\d+)?$/.test(strA);
                const isNumB = /^-?[\d,]+(\.\d+)?$/.test(strB);

                if (isNumA && isNumB) {
                    valA = parseFloat(strA.replace(/,/g, '')) || 0;
                    valB = parseFloat(strB.replace(/,/g, '')) || 0;
                } else {
                    valA = strA.toLowerCase();
                    valB = strB.toLowerCase();
                }
            }
            if (valA < valB) return currentSort.asc ? -1 : 1;
            if (valA > valB) return currentSort.asc ? 1 : -1;
            return 0;
        });
    } else {
        tableData = tableData.reverse();
    }

    const totalPages = Math.ceil(tableData.length / itemsPerPage) || 1;
    if (currentPage > totalPages) {
        currentPage = totalPages;
    }

    tableBody.innerHTML = '';
    const startIndex = (currentPage - 1) * itemsPerPage;
    const displayData = tableData.slice(startIndex, startIndex + itemsPerPage);

    displayData.forEach(row => {
        const tr = document.createElement('tr');
        const monthColor = getMonthColor(row["Ngày"]);
        if (monthColor) tr.style.color = monthColor;
        columns.forEach(col => {
            const td = document.createElement('td');
            let cellValue = row[col === 'Loại lệnh' ? 'Tên lệnh' : col];

            if (col !== "Ghi chú") {
                td.style.whiteSpace = 'nowrap';
            } else {
                td.style.whiteSpace = 'normal';
                td.style.wordBreak = 'break-word';
            }

            if (col === "Loại lệnh") {
                td.textContent = cellValue;
                td.style.fontWeight = "500";
                td.style.color = String(cellValue).toLowerCase() === 'mua' ? 'var(--profit-color)' : 'var(--loss-color)';
            } else if (col === "Mã") {
                td.innerHTML = `<span class="clickable-ticker" style="color: var(--accent-color); cursor: pointer; font-weight: 500;">${cellValue}</span>`;
                td.querySelector('.clickable-ticker').addEventListener('click', () => showTickerHistory(cellValue));
            } else if (col === "Khối lượng") {
                td.textContent = new Intl.NumberFormat('vi-VN').format(cellValue);
                td.style.textAlign = 'right';
            } else if (col === "Giá khớp") {
                td.textContent = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cellValue);
                td.style.textAlign = 'right';
            } else if (col === "Giá tiền") {
                const vol = parseFloat(String(row["Khối lượng"] || 0).replace(/,/g, '')) || 0;
                const price = parseFloat(String(row["Giá khớp"] || 0).replace(/,/g, '')) || 0;
                const amount = vol * price * 1000;
                td.textContent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(amount);
                td.style.textAlign = 'right';
            } else if (col === "Ngày") {
                let val = parseFloat(cellValue);
                if (!isNaN(val) && typeof cellValue === 'number') {
                    const dateObj = XLSX.SSF.parse_date_code(val);
                    if (dateObj) {
                        cellValue = `${String(dateObj.d).padStart(2, '0')}/${String(dateObj.m).padStart(2, '0')}/${dateObj.y}`;
                    }
                } else if (typeof cellValue === 'string') {
                    let s = cellValue.trim().split(' ')[0].split('T')[0];
                    if (s.includes('-')) {
                        const parts = s.split('-');
                        if (parts.length === 3) {
                            cellValue = `${parts[2]}/${parts[1]}/${parts[0]}`;
                        }
                    }
                }
                td.textContent = cellValue;
                td.style.textAlign = 'center';
            } else if (col === "Hiệu suất") {
                if (row["Tên lệnh"] === "Bán" && row._pnl !== undefined) {
                    const pnlVal = row._pnl;
                    const soldCost = row._soldCost || 0;
                    const pct = soldCost > 0 ? (pnlVal / soldCost * 100) : 0;
                    const pctSign = pnlVal >= 0 ? '+' : '';
                    td.textContent = `${formatCurrency(pnlVal)} (${pctSign}${pct.toFixed(1)}%)`;
                    td.className = pnlVal >= 0 ? 'text-profit' : 'text-loss';
                    td.style.fontWeight = '500';
                } else {
                    td.textContent = '-';
                    td.style.textAlign = 'center';
                    td.style.opacity = '0.5';
                }
                td.style.textAlign = 'right';
            } else if (col === "Điểm") {
                const noteText = String(row["Ghi chú"] || "");
                const match = noteText.match(/\[Chấm điểm lệnh:\s*([\d.]+)\/100đ/);
                if (match) {
                    const score = parseFloat(match[1]);
                    td.textContent = (score % 1 === 0) ? `${score.toFixed(0)}đ` : `${score.toFixed(1)}đ`;
                    td.style.fontWeight = "bold";
                    td.style.textAlign = "center";
                    if (score >= 80) td.style.color = "var(--profit-color)";
                    else if (score >= 50) td.style.color = "#f59e0b";
                    else td.style.color = "var(--loss-color)";
                } else {
                    td.textContent = "-";
                    td.style.textAlign = "center";
                    td.style.opacity = "0.5";
                }
            } else if (col === "Ghi chú") {
                const noteText = cellValue !== undefined ? cellValue : '';
                const tk = String(row["Mã"] || "").trim().toUpperCase();
                const dStr = String(row["Ngày"] || "").trim();
                let extraHTML = null;

                if (tk && dStr) {
                    const status = getRRGStatusAtDate(tk, dStr);
                    const rsiVal = getRSIAtDate(tk, dStr);
                    
                    let rrgText = '';
                    if (status) {
                        let trendText = `RS ${status.rsTrend}, RM ${status.momTrend}`;
                        let fromColor = '#94a3b8';
                        if (status.quadYest === 'Leading') fromColor = 'var(--profit-color)';
                        else if (status.quadYest === 'Weakening') fromColor = '#f59e0b';
                        else if (status.quadYest === 'Lagging') fromColor = 'var(--loss-color)';
                        else if (status.quadYest === 'Improving') fromColor = 'var(--accent-color)';

                        let toColor = '#94a3b8';
                        if (status.quadToday === 'Leading') toColor = 'var(--profit-color)';
                        else if (status.quadToday === 'Weakening') toColor = '#f59e0b';
                        else if (status.quadToday === 'Lagging') toColor = 'var(--loss-color)';
                        else if (status.quadToday === 'Improving') toColor = 'var(--accent-color)';

                        let transitionText = '';
                        if (status.quadToday !== status.quadYest) {
                            transitionText = `<span style="color:${fromColor};font-weight:600;">${status.quadYest}</span>➔<span style="color:${toColor};font-weight:600;">${status.quadToday}</span>`;
                        } else {
                            transitionText = `vùng <span style="color:${toColor};font-weight:600;">${status.quadToday}</span>`;
                        }
                        rrgText = `RRG: ${transitionText} (${trendText})`;
                    }

                    let rsiText = '';
                    if (rsiVal !== null) {
                        let rsiColor = 'var(--text-secondary)';
                        if (rsiVal >= 70) rsiColor = 'var(--loss-color)';
                        else if (rsiVal <= 30) rsiColor = 'var(--profit-color)';
                        rsiText = `RSI(14): <span style="color:${rsiColor};font-weight:600;">${rsiVal}</span>`;
                    }

                    if (rrgText || rsiText) {
                        const separator = (rrgText && rsiText) ? ' | ' : '';
                        extraHTML = `<span style="color: var(--text-secondary); font-size: 0.68rem; display: block; margin-top: 4px; border-top: 1px dashed rgba(255,255,255,0.08); padding-top: 4px;">
                            <i class="fa-solid fa-compass" style="opacity:0.7;"></i> ${rrgText}${separator}${rsiText}
                        </span>`;
                    }
                }

                td.style.maxWidth = '150px';
                td.style.overflow = 'hidden';
                td.style.whiteSpace = 'normal';
                td.style.wordBreak = 'break-word';
                td.title = noteText || 'Nhấn để sửa ghi chú';

                const cleanText = stripScoreFromNote(noteText);

                makeNoteEditable(td, noteText, (newNote) => {
                    row["Ghi chú"] = newNote;
                    saveDataToStorage();
                }, extraHTML, cleanText);
            } else {
                td.textContent = cellValue !== undefined ? cellValue : '';
            }
            tr.appendChild(td);
        });

        const actionTd = document.createElement('td');
        actionTd.style.textAlign = 'center';
        actionTd.style.whiteSpace = 'nowrap';
        actionTd.style.width = '1%';

        const editBtn = document.createElement('button');
        editBtn.innerHTML = '<i class="fa-solid fa-pen"></i>';
        editBtn.className = 'icon-action-btn edit-btn';
        editBtn.onclick = () => openEditModal(row);

        const deleteBtn = document.createElement('button');
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
        deleteBtn.className = 'icon-action-btn delete-btn';
        deleteBtn.onclick = () => {
            if (confirm('Xóa lệnh này?')) {
                const idx = globalTradeData.indexOf(row);
                if (idx > -1) {
                    globalTradeData.splice(idx, 1);
                    saveDataToStorage();
                    processData(globalTradeData);
                }
            }
        };

        actionTd.appendChild(editBtn);
        actionTd.appendChild(deleteBtn);
        tr.appendChild(actionTd);

        tableBody.appendChild(tr);
    });

    renderPagination(tableData.length, () => renderTable(data));
}

function openEditModal(row) {
    editingIndex = globalTradeData.indexOf(row);
    if (editingIndex === -1) return;

    document.querySelector('.modal-header h2').innerHTML = '<i class="fa-solid fa-pen-to-square"></i> Điều Chỉnh Lệnh';

    const formatDateForInput = (val) => {
        if (!val) return "";
        let valFloat = parseFloat(val);
        if (!isNaN(valFloat) && typeof val === 'number') {
            const dateObj = XLSX.SSF.parse_date_code(valFloat);
            if (dateObj) return `${dateObj.y}-${String(dateObj.m).padStart(2, '0')}-${String(dateObj.d).padStart(2, '0')}`;
        }
        if (typeof val === 'string') {
            if (val.includes('-')) return val;
            if (val.includes('/')) {
                const parts = val.split('/');
                return `20${parts[2].slice(-2)}-${parts[1]}-${parts[0]}`;
            }
        }
        return val;
    };

    document.getElementById('trade-type').value = row["Tên lệnh"] || "Mua";
    document.getElementById('trade-ticker').value = row["Mã"] || "";
    document.getElementById('trade-date').value = formatDateForInput(row["Ngày"]);
    document.getElementById('trade-volume').value = formatNumberString(row["Khối lượng"]);
    document.getElementById('trade-price').value = formatNumberString(row["Giá khớp"]);
    document.getElementById('trade-note').value = row["Ghi chú"] || "";

    updateModalFormFields();
    document.getElementById('trade-modal').classList.remove('hidden');
}

function renderCashTable(data, type) {
    const tableHead = document.getElementById('table-head-row');
    const tableBody = document.getElementById('table-body');

    tableHead.innerHTML = '';
    let columns = ['Ngày', 'Loại', 'Số tiền', 'Ghi chú'];
    if (type === 'Cổ tức') {
        columns = ['Ngày', 'Mã', 'Loại', 'Số tiền', 'Ghi chú'];
    }

    columns.forEach(col => {
        const th = document.createElement('th');
        th.style.cursor = 'pointer';

        if (col === "Ngày") th.style.textAlign = 'center';
        else if (col === "Số tiền") th.style.textAlign = 'right';
        else th.style.textAlign = 'left';

        if (col !== "Ghi chú") {
            th.style.width = '1%';
            th.style.whiteSpace = 'nowrap';
        } else {
            th.style.width = 'auto';
            th.style.whiteSpace = 'normal';
        }

        th.textContent = col;
        th.title = 'Click để sắp xếp';

        const icon = document.createElement('i');
        icon.style.marginLeft = '5px';
        icon.style.fontSize = '0.7rem';
        if (currentSort.col === col) {
            icon.className = currentSort.asc ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down';
            icon.style.color = 'var(--accent-color)';
            icon.style.opacity = '1';
        } else {
            icon.className = 'fa-solid fa-sort';
            icon.style.opacity = '0.3';
        }
        th.appendChild(icon);

        th.addEventListener('click', () => {
            if (currentSort.col === col) {
                currentSort.asc = !currentSort.asc;
            } else {
                currentSort.col = col;
                currentSort.asc = true;
            }
            renderCashTable(data, type);
        });
        tableHead.appendChild(th);
    });

    const actionTh = document.createElement('th');
    actionTh.textContent = 'Điều chỉnh';
    actionTh.style.textAlign = 'center';
    actionTh.style.width = '1%';
    actionTh.style.whiteSpace = 'nowrap';
    tableHead.appendChild(actionTh);

    let filteredData = data.filter(row => String(row["Tên lệnh"]).trim() === type);

    if (currentSort.col) {
        filteredData.sort((a, b) => {
            let valA = a[currentSort.col === 'Số tiền' ? 'Giá khớp' : currentSort.col];
            let valB = b[currentSort.col === 'Số tiền' ? 'Giá khớp' : currentSort.col];
            if (currentSort.col === 'Ngày') {
                valA = parseDate(valA).getTime();
                valB = parseDate(valB).getTime();
            } else {
                let numA = parseFloat(String(valA).replace(/,/g, ''));
                let numB = parseFloat(String(valB).replace(/,/g, ''));
                if (!isNaN(numA) && !isNaN(numB)) {
                    valA = numA;
                    valB = numB;
                } else {
                    valA = String(valA || "").toLowerCase();
                    valB = String(valB || "").toLowerCase();
                }
            }
            if (valA < valB) return currentSort.asc ? -1 : 1;
            if (valA > valB) return currentSort.asc ? 1 : -1;
            return 0;
        });
    } else {
        filteredData = [...filteredData].reverse();
    }

    const totalPages = Math.ceil(filteredData.length / itemsPerPage) || 1;
    if (currentPage > totalPages) {
        currentPage = totalPages;
    }

    tableBody.innerHTML = '';

    if (filteredData.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="${columns.length + 1}" class="empty-state">Chưa có giao dịch ${type.toLowerCase()} nào. Nhấn "Thêm lệnh" để thêm.</td></tr>`;
        const paginationControls = document.getElementById('pagination-controls');
        if (paginationControls) paginationControls.innerHTML = '';
        return;
    }

    const startIndex = (currentPage - 1) * itemsPerPage;
    const displayData = filteredData.slice(startIndex, startIndex + itemsPerPage);

    displayData.forEach(row => {
        const tr = document.createElement('tr');
        columns.forEach(col => {
            const td = document.createElement('td');
            let cellValue = row[col === 'Loại' ? 'Tên lệnh' : (col === 'Số tiền' ? 'Giá khớp' : col)];

            if (col !== "Ghi chú") {
                td.style.whiteSpace = 'nowrap';
            } else {
                td.style.whiteSpace = 'normal';
                td.style.wordBreak = 'break-word';
            }

            if (col === "Mã") {
                td.innerHTML = `<span class="clickable-ticker" style="color: var(--accent-color); cursor: pointer; font-weight: 500;">${cellValue}</span>`;
                td.querySelector('.clickable-ticker').addEventListener('click', () => showTickerHistory(cellValue));
            } else if (col === "Loại") {
                td.textContent = cellValue;
                td.style.fontWeight = "500";
                if (type === 'Cổ tức') {
                    td.style.color = 'var(--profit-color)';
                } else {
                    td.style.color = 'var(--loss-color)';
                }
            } else if (col === "Số tiền") {
                td.textContent = new Intl.NumberFormat('vi-VN').format(cellValue);
                td.style.textAlign = 'right';
            } else if (col === "Ngày") {
                let val = parseFloat(cellValue);
                if (!isNaN(val) && typeof cellValue === 'number') {
                    const dateObj = XLSX.SSF.parse_date_code(val);
                    if (dateObj) {
                        cellValue = `${String(dateObj.d).padStart(2, '0')}/${String(dateObj.m).padStart(2, '0')}/${dateObj.y}`;
                    }
                } else if (typeof cellValue === 'string') {
                    let s = cellValue.trim().split(' ')[0].split('T')[0];
                    if (s.includes('-')) {
                        const parts = s.split('-');
                        if (parts.length === 3) {
                            cellValue = `${parts[2]}/${parts[1]}/${parts[0]}`;
                        }
                    }
                }
                td.textContent = cellValue;
                td.style.textAlign = 'center';
            } else if (col === "Ghi chú") {
                const noteText = cellValue !== undefined ? cellValue : '';
                td.textContent = noteText;
                td.style.maxWidth = '120px';
                td.style.overflow = 'hidden';
                td.style.textOverflow = 'ellipsis';
                td.style.whiteSpace = 'nowrap';
                td.title = noteText || 'Nhấn để sửa ghi chú';

                makeNoteEditable(td, noteText, (newNote) => {
                    row["Ghi chú"] = newNote;
                    saveDataToStorage();
                });
            } else {
                td.textContent = cellValue !== undefined ? cellValue : '';
            }
            tr.appendChild(td);
        });

        const actionTd = document.createElement('td');
        actionTd.style.textAlign = 'center';
        actionTd.style.whiteSpace = 'nowrap';
        actionTd.style.width = '1%';

        const editBtn = document.createElement('button');
        editBtn.innerHTML = '<i class="fa-solid fa-pen"></i>';
        editBtn.className = 'icon-action-btn edit-btn';
        editBtn.onclick = () => openEditModal(row);

        const deleteBtn = document.createElement('button');
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
        deleteBtn.className = 'icon-action-btn delete-btn';
        deleteBtn.onclick = () => {
            if (confirm('Xóa giao dịch này?')) {
                const idx = globalTradeData.indexOf(row);
                if (idx > -1) {
                    globalTradeData.splice(idx, 1);
                    saveDataToStorage();
                    processData(globalTradeData);
                }
            }
        };

        actionTd.appendChild(editBtn);
        actionTd.appendChild(deleteBtn);
        tr.appendChild(actionTd);

        tableBody.appendChild(tr);
    });

    renderPagination(filteredData.length, () => renderCashTable(data, type));
}

function updateModalFormFields() {
    const tradeTypeSelect = document.getElementById('trade-type');
    const tradeTickerGroup = document.getElementById('trade-ticker-group');
    const tradeVolumeGroup = document.getElementById('trade-volume-group');
    const tradePriceLabel = document.getElementById('trade-price-label');
    const tradeTickerInput = document.getElementById('trade-ticker');
    const tradeVolumeInput = document.getElementById('trade-volume');
    const tradePriceInput = document.getElementById('trade-price');

    if (!tradeTypeSelect) return;

    const type = tradeTypeSelect.value;
    const isStock = (type === 'Mua' || type === 'Bán');
    const isDividend = (type === 'Cổ tức');

    if (isStock || isDividend) {
        if (tradeTickerGroup) tradeTickerGroup.style.display = 'block';
        if (tradeTickerInput) tradeTickerInput.required = true;
    } else {
        if (tradeTickerGroup) tradeTickerGroup.style.display = 'none';
        if (tradeTickerInput) tradeTickerInput.required = false;
    }

    if (isStock) {
        if (tradeVolumeGroup) tradeVolumeGroup.style.display = 'block';
        if (tradeVolumeInput) tradeVolumeInput.required = true;
        if (tradePriceLabel) tradePriceLabel.textContent = 'Giá khớp';
        if (tradePriceInput) tradePriceInput.placeholder = 'VD: 25.5';
    } else {
        if (tradeVolumeGroup) tradeVolumeGroup.style.display = 'none';
        if (tradeVolumeInput) tradeVolumeInput.required = false;
        if (tradePriceLabel) tradePriceLabel.textContent = 'Số tiền (VND)';
        if (tradePriceInput) tradePriceInput.placeholder = 'VD: 10000000';
    }
}

function renderPagination(totalItems, onPageChange) {
    const container = document.getElementById('pagination-controls');
    if (!container) return;
    container.innerHTML = '';

    const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;

    if (totalPages <= 1) {
        return;
    }

    const prevBtn = document.createElement('button');
    prevBtn.innerHTML = '<i class="fa-solid fa-angle-left"></i>';
    prevBtn.className = 'tab-btn';
    prevBtn.disabled = currentPage === 1;
    if (currentPage === 1) prevBtn.style.opacity = '0.5';
    prevBtn.onclick = () => {
        if (currentPage > 1) {
            currentPage--;
            onPageChange();
        }
    };
    container.appendChild(prevBtn);

    let startPage = Math.max(1, currentPage - 2);
    let endPage = Math.min(totalPages, currentPage + 2);

    if (startPage > 1) {
        const firstBtn = document.createElement('button');
        firstBtn.textContent = '1';
        firstBtn.className = 'tab-btn';
        firstBtn.onclick = () => {
            currentPage = 1;
            onPageChange();
        };
        container.appendChild(firstBtn);

        if (startPage > 2) {
            const dots = document.createElement('span');
            dots.textContent = '...';
            dots.style.color = 'var(--text-secondary)';
            dots.style.padding = '0 4px';
            container.appendChild(dots);
        }
    }

    for (let i = startPage; i <= endPage; i++) {
        const btn = document.createElement('button');
        btn.textContent = i;
        btn.className = `tab-btn ${i === currentPage ? 'active' : ''}`;
        btn.onclick = () => {
            currentPage = i;
            onPageChange();
        };
        container.appendChild(btn);
    }

    if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
            const dots = document.createElement('span');
            dots.textContent = '...';
            dots.style.color = 'var(--text-secondary)';
            dots.style.padding = '0 4px';
            container.appendChild(dots);
        }

        const lastBtn = document.createElement('button');
        lastBtn.textContent = totalPages;
        lastBtn.className = 'tab-btn';
        lastBtn.onclick = () => {
            currentPage = totalPages;
            onPageChange();
        };
        container.appendChild(lastBtn);
    }

    const nextBtn = document.createElement('button');
    nextBtn.innerHTML = '<i class="fa-solid fa-angle-right"></i>';
    nextBtn.className = 'tab-btn';
    nextBtn.disabled = currentPage === totalPages;
    if (currentPage === totalPages) nextBtn.style.opacity = '0.5';
    nextBtn.onclick = () => {
        if (currentPage < totalPages) {
            currentPage++;
            onPageChange();
        }
    };
    container.appendChild(nextBtn);
}

function showTickerHistory(ticker) {
    if (!ticker) return;

    const modal = document.getElementById('ticker-history-modal');
    if (!modal) return;

    document.getElementById('history-modal-ticker').textContent = ticker;

    const matchedTrades = globalTradeData.filter(row => {
        const rowTicker = String(row["Mã"] || "").trim().toUpperCase();
        const type = String(row["Tên lệnh"] || "").trim().toLowerCase();
        return rowTicker === ticker && (type === 'mua' || type === 'bán' || type === 'cổ tức');
    }).sort((a, b) => parseDate(a["Ngày"]) - parseDate(b["Ngày"]));

    let totalBuyVol = 0;
    let totalSellVol = 0;
    let totalBuyVal = 0;
    let realizedPNL = 0;
    const buyLots = [];

    const tbody = document.getElementById('history-modal-tbody');
    tbody.innerHTML = '';

    matchedTrades.forEach(row => {
        const type = String(row["Tên lệnh"] || "").trim().toLowerCase();
        const vol = parseFloat(String(row["Khối lượng"] || 0).replace(/,/g, '')) || 0;
        const price = parseFloat(String(row["Giá khớp"] || 0).replace(/,/g, '')) || 0;
        let amount = 0;

        if (type === 'mua') {
            totalBuyVol += vol;
            totalBuyVal += (vol * price);
            buyLots.push({ vol: vol, price: price });
            amount = vol * price * 1000;
        } else if (type === 'bán') {
            totalSellVol += vol;
            let remainingSellVol = vol;
            while (remainingSellVol > 0.001 && buyLots.length > 0) {
                const lot = buyLots[0];
                const consumed = Math.min(lot.vol, remainingSellVol);
                realizedPNL += (price - lot.price) * consumed * 1000;
                lot.vol -= consumed;
                remainingSellVol -= consumed;
                if (lot.vol <= 0.001) {
                    buyLots.shift();
                }
            }
            amount = vol * price * 1000;
        } else if (type === 'cổ tức') {
            realizedPNL += price;
            amount = price;
        }

        const tr = document.createElement('tr');

        let dateStr = row["Ngày"];
        let val = parseFloat(dateStr);
        if (!isNaN(val) && typeof dateStr === 'number') {
            const dateObj = XLSX.SSF.parse_date_code(val);
            if (dateObj) dateStr = `${String(dateObj.d).padStart(2, '0')}/${String(dateObj.m).padStart(2, '0')}/${dateObj.y}`;
        } else if (typeof dateStr === 'string') {
            let s = dateStr.trim().split(' ')[0].split('T')[0];
            if (s.includes('-')) {
                const parts = s.split('-');
                if (parts.length === 3) dateStr = `${parts[2]}/${parts[1]}/${parts[0]}`;
            }
        }

        tr.innerHTML = `
            <td style="font-size: 0.75rem; padding: 6px; text-align: center; white-space: nowrap;">${dateStr}</td>
            <td style="font-size: 0.75rem; padding: 6px; font-weight: bold; color: ${type === 'mua' ? 'var(--profit-color)' : (type === 'bán' ? 'var(--loss-color)' : '#f59e0b')}; white-space: nowrap;">${row["Tên lệnh"]}</td>
            <td style="font-size: 0.75rem; padding: 6px; text-align: right; white-space: nowrap;">${type === 'cổ tức' ? '-' : new Intl.NumberFormat('vi-VN').format(vol)}</td>
            <td style="font-size: 0.75rem; padding: 6px; text-align: right; white-space: nowrap;">${type === 'cổ tức' ? '-' : new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(price)}</td>
            <td style="font-size: 0.75rem; padding: 6px; text-align: right; white-space: nowrap;">${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(amount)}</td>
        `;
        tbody.appendChild(tr);
    });

    const remainingVol = buyLots.reduce((sum, lot) => sum + lot.vol, 0);
    const remainingVal = buyLots.reduce((sum, lot) => sum + lot.vol * lot.price, 0);
    const avgBuyPrice = remainingVol > 0.001
        ? (remainingVal / remainingVol)
        : (totalBuyVol > 0 ? (totalBuyVal / totalBuyVol) : 0);

    document.getElementById('history-modal-vol').textContent = `${new Intl.NumberFormat('vi-VN').format(totalBuyVol)} / ${new Intl.NumberFormat('vi-VN').format(totalSellVol)}`;
    document.getElementById('history-modal-avg-buy').textContent = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(avgBuyPrice);

    const pnlEl = document.getElementById('history-modal-pnl');
    pnlEl.textContent = new Intl.NumberFormat('vi-VN').format(realizedPNL);
    pnlEl.style.color = realizedPNL >= 0 ? 'var(--profit-color)' : 'var(--loss-color)';

    modal.classList.remove('hidden');
}

function renderStockRatingsTable() {
    const tbody = document.getElementById('stock-rating-tbody');
    if (!tbody) return;

    const ratings = calculateStockRatings();
    if (ratings.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state" style="text-align: center; padding: 20px; color: var(--text-secondary);">Chưa có đủ dữ liệu lịch sử giá để xếp hạng.</td></tr>`;
        return;
    }

    // Attach filter event listener if present
    const filterSelect = document.getElementById('rating-filter-select');
    if (filterSelect && !filterSelect.dataset.listenerBound) {
        filterSelect.dataset.listenerBound = 'true';
        filterSelect.addEventListener('change', renderStockRatingsTable);
    }

    // Filter ratings based on selected value
    let displayRatings = ratings;
    if (filterSelect && filterSelect.value === 'convergence') {
        displayRatings = ratings.filter(r => {
            const rsi = r.rsiVal || 0;
            return r.aboveMA50 && rsi >= 40 && rsi <= 60 && r.totalScore >= 55;
        });
    }

    if (displayRatings.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 20px; color: var(--text-secondary);">Không phát hiện mã nào đang có hội tụ kỹ thuật kéo ngược tích lũy.</td></tr>`;
        return;
    }

    displayRatings.sort((a, b) => {
        let valA = a[stockRatingsSort.col];
        let valB = b[stockRatingsSort.col];
        if (typeof valA === 'string') {
            return stockRatingsSort.asc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        return stockRatingsSort.asc ? (valA - valB) : (valB - valA);
    });

    tbody.innerHTML = displayRatings.map(r => {
        let rrgColor = '#94a3b8';
        if (r.rrgQuadrant === 'Leading') rrgColor = '#10b981';
        else if (r.rrgQuadrant === 'Improving') rrgColor = '#3b82f6';
        else if (r.rrgQuadrant === 'Weakening') rrgColor = '#f59e0b';
        else if (r.rrgQuadrant === 'Lagging') rrgColor = '#ef4444';

        let rsiColor = '#94a3b8';
        if (r.rsiVal >= 40 && r.rsiVal <= 60) rsiColor = '#10b981';
        else if (r.rsiVal < 30 || r.rsiVal > 70) rsiColor = '#ef4444';
        else rsiColor = '#f59e0b';

        let trendDesc = [];
        if (r.aboveMA50) trendDesc.push('MA50');
        if (r.aboveMA200) trendDesc.push('MA200');
        let trendDescStr = trendDesc.length > 0 ? trendDesc.join('+') : 'Dưới MA';
        let adxDescStr = r.adxVal > 25 ? `ADX:${r.adxVal.toFixed(0)}🔥` : `ADX:${r.adxVal.toFixed(0)}`;
        let trendText = `${trendDescStr} | ${adxDescStr}`;
        let trendColor = r.trendScore >= 20 ? '#10b981' : (r.trendScore >= 10 ? '#f59e0b' : '#ef4444');

        let macdDesc = r.macdVal > r.macdSignal ? 'MACD Up' : 'MACD Down';
        let stochDesc = `Stoch:${r.stochK.toFixed(0)}`;
        let momText = `${macdDesc} | ${stochDesc}`;
        let momColor = r.momentumScore >= 18 ? '#10b981' : (r.momentumScore >= 10 ? '#f59e0b' : '#ef4444');

        let volDesc = `x${r.volRatio.toFixed(1)} Vol`;
        let bbDesc = r.bbScore === 10 ? 'BB Bounce' : (r.bbScore === 5 ? 'Trên BB Mid' : 'Dưới BB Mid');
        let volBBText = `${volDesc} | ${bbDesc}`;
        let volBBColor = r.volBBScore >= 12 ? '#10b981' : (r.volBBScore >= 6 ? '#f59e0b' : '#94a3b8');

        let backtestColor = r.backtestProfit >= 0 ? '#10b981' : '#ef4444';

        return `
            <tr style="border-bottom: 1px solid rgba(255,255,255,0.05); font-size: 0.74rem;">
                <td style="padding: 6px 4px; font-weight: bold; color: var(--accent-color); text-align: center;">${r.ticker}</td>
                <td style="padding: 6px 4px; text-align: center; line-height: 1.2;">
                    <span style="color: ${rrgColor}; font-weight: bold;">${r.rrgQuadrant}</span>
                    <div style="font-size: 0.65rem; color: var(--text-secondary);">${r.rrgScore}đ</div>
                </td>
                <td style="padding: 6px 4px; text-align: center; line-height: 1.2;">
                    <span style="color: ${rsiColor}; font-weight: bold;">${r.rsiVal.toFixed(1)}</span>
                    <div style="font-size: 0.65rem; color: var(--text-secondary);">${r.rsiScore}đ</div>
                </td>
                <td style="padding: 6px 4px; text-align: center; line-height: 1.2;">
                    <span style="color: ${trendColor}; font-weight: bold;">${trendDescStr}</span>
                    <div style="font-size: 0.65rem; color: var(--text-secondary);">${adxDescStr} | ${r.trendScore}đ</div>
                </td>
                <td style="padding: 6px 4px; text-align: center; line-height: 1.2;">
                    <span style="color: ${momColor}; font-weight: bold;">${macdDesc}</span>
                    <div style="font-size: 0.65rem; color: var(--text-secondary);">${stochDesc} | ${r.momentumScore}đ</div>
                </td>
                <td style="padding: 6px 4px; text-align: center; line-height: 1.2;">
                    <span style="color: ${volBBColor}; font-weight: bold;">${volDesc}</span>
                    <div style="font-size: 0.65rem; color: var(--text-secondary);">${bbDesc} | ${r.volBBScore}đ</div>
                </td>
                <td style="padding: 6px 4px; text-align: center; line-height: 1.2;">
                    <span style="color: var(--text-primary); font-weight: bold;">${r.backtestName}</span>
                    <div style="font-size: 0.65rem; color: ${backtestColor};">${r.backtestProfit >= 0 ? '+' : ''}${r.backtestProfit.toFixed(1)}% (${r.backtestOrders || 0}L)</div>
                    <div style="font-size: 0.65rem; color: var(--text-secondary);">${r.backtestScore}đ</div>
                </td>
                <td style="padding: 6px 4px; text-align: center; font-weight: bold; color: #10b981; font-size: 0.8rem;">
                    ${r.totalScore}
                </td>
                <td style="padding: 6px 4px; text-align: center;">
                    <button class="date-filter-btn rating-view-btn" data-ticker="${r.ticker}" style="padding: 2px 6px; font-size: 0.68rem; height: auto; min-height: auto; border-radius: 4px;">RRG</button>
                </td>
            </tr>
        `;
    }).join('');

    tbody.querySelectorAll('.rating-view-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const ticker = btn.dataset.ticker;
            const exch = (typeof getTickerExchange === 'function') ? getTickerExchange(ticker) : 'HOSE';
            if (exch === 'HNX') {
                localStorage.setItem('rrgBenchmark', 'HNX-INDEX');
            } else {
                localStorage.setItem('rrgBenchmark', 'VNINDEX');
            }
            localStorage.setItem('rrgSelectedTickers', JSON.stringify([ticker]));
            window.location.href = 'prices.html';
        });
    });
}

async function renderPortfolioRisks(timeframe = null) {
    const betaValEl = document.getElementById('risk-beta-val');
    if (!betaValEl) return;

    if (!timeframe) {
        const activeTab = document.querySelector('.risk-tab.active');
        timeframe = activeTab ? activeTab.dataset.timeframe : '3m';
    }

    const benchmark = localStorage.getItem('rrgBenchmark') || 'VNINDEX';
    
    const sharpeLabel = document.getElementById('risk-sharpe-bench-label');
    const sortinoLabel = document.getElementById('risk-sortino-bench-label');
    if (sharpeLabel) sharpeLabel.textContent = benchmark;
    if (sortinoLabel) sortinoLabel.textContent = benchmark;

    let benchData = [];
    if (typeof StockDB !== 'undefined') {
        benchData = await StockDB.getPrices(benchmark);
    }
    if (!benchData || benchData.length === 0) {
        setRisksLoadingOrError("Cần dữ liệu giá " + benchmark);
        return;
    }

    let endDate = new Date();
    const parsedBenchData = benchData.map(p => ({
        date: parseDate(p.dateStr || p.date),
        dateStr: p.dateStr,
        close: parseFloat(p.close) || 0
    })).filter(p => p.date.getTime() > 0);

    if (parsedBenchData.length > 0) {
        const dates = parsedBenchData.map(p => p.date.getTime());
        const maxTime = Math.max(...dates);
        if (maxTime > 0) {
            endDate = new Date(maxTime);
        }
    }

    let startDate = new Date(endDate.getTime());
    if (timeframe === '1m') {
        startDate.setMonth(endDate.getMonth() - 1);
    } else if (timeframe === '3m') {
        startDate.setMonth(endDate.getMonth() - 3);
    } else if (timeframe === '6m') {
        startDate.setMonth(endDate.getMonth() - 6);
    } else if (timeframe === '1y') {
        startDate.setFullYear(endDate.getFullYear() - 1);
    } else if (timeframe === 'all') {
        startDate = new Date(0);
    }

    const benchDays = parsedBenchData
        .filter(p => p.date >= startDate && p.date <= endDate)
        .sort((a, b) => a.date - b.date);

    if (benchDays.length < 5) {
        setRisksLoadingOrError("Không đủ dữ liệu giá " + benchmark);
        return;
    }

    const trades = globalTradeData || [];
    
    const historicalTrades = trades
        .filter(t => parseDate(t["Ngày"]) <= endDate)
        .sort((a, b) => parseDate(a["Ngày"]) - parseDate(b["Ngày"]));

    const uniqueTickers = [...new Set(historicalTrades
        .map(t => String(t["Mã"] || "").trim().toUpperCase())
        .filter(t => t && !excludedTickers.includes(t))
    )];

    const tickerPriceMap = {};
    if (typeof StockDB !== 'undefined') {
        for (const ticker of uniqueTickers) {
            const arr = await StockDB.getPrices(ticker);
            if (arr && arr.length > 0) {
                const map = {};
                arr.forEach(p => {
                    if (p.dateStr) map[p.dateStr] = parseFloat(p.close) || 0;
                });
                tickerPriceMap[ticker] = {
                    list: arr.map(p => ({ date: parseDate(p.dateStr), close: parseFloat(p.close) || 0 })).sort((a,b)=>a.date - b.date),
                    map: map
                };
            }
        }
    }

    function getTickerPrice(ticker, targetDate, targetDateStr) {
        const data = tickerPriceMap[ticker];
        if (!data) return 0;
        if (data.map[targetDateStr] !== undefined) {
            return data.map[targetDateStr];
        }
        let lastPrice = 0;
        for (let i = 0; i < data.list.length; i++) {
            if (data.list[i].date <= targetDate) {
                lastPrice = data.list[i].close;
            } else {
                break;
            }
        }
        return lastPrice;
    }

    const pReturns = [];
    const bReturns = [];
    let holdings = {};
    let txIdx = 0;

    for (let d = 0; d < benchDays.length; d++) {
        const day = benchDays[d];
        const dayDate = day.date;
        const dayDateStr = day.dateStr;

        if (d > 0) {
            const prevDay = benchDays[d - 1];
            const prevDayDate = prevDay.date;
            const prevDayDateStr = prevDay.dateStr;

            let totalPrevVal = 0;
            const prevTickerVals = {};
            for (const [ticker, qty] of Object.entries(holdings)) {
                if (qty > 0) {
                    const price = getTickerPrice(ticker, prevDayDate, prevDayDateStr);
                    const val = qty * price * 1000;
                    if (val > 0) {
                        prevTickerVals[ticker] = val;
                        totalPrevVal += val;
                    }
                }
            }

            let dayPortfolioReturn = 0;
            if (totalPrevVal > 0) {
                for (const [ticker, val] of Object.entries(prevTickerVals)) {
                    const weight = val / totalPrevVal;
                    
                    const pricePrev = getTickerPrice(ticker, prevDayDate, prevDayDateStr);
                    const priceCurr = getTickerPrice(ticker, dayDate, dayDateStr);
                    
                    const stockRet = pricePrev > 0 ? (priceCurr - pricePrev) / pricePrev : 0;
                    dayPortfolioReturn += weight * stockRet;
                }
            }

            const benchRet = prevDay.close > 0 ? (day.close - prevDay.close) / prevDay.close : 0;

            pReturns.push(dayPortfolioReturn);
            bReturns.push(benchRet);
        }

        while (txIdx < historicalTrades.length && parseDate(historicalTrades[txIdx]["Ngày"]) <= dayDate) {
            const tx = historicalTrades[txIdx];
            const type = String(tx["Tên lệnh"] || "").trim().toLowerCase();
            const ticker = String(tx["Mã"] || "").trim().toUpperCase();
            const vol = parseFloat(String(tx["Khối lượng"] || 0).replace(/,/g, '')) || 0;

            if (!excludedTickers.includes(ticker)) {
                if (type === 'mua') {
                    holdings[ticker] = (holdings[ticker] || 0) + vol;
                } else if (type === 'bán') {
                    holdings[ticker] = (holdings[ticker] || 0) - vol;
                }
            }
            txIdx++;
        }
    }

    if (pReturns.length < 3) {
        setRisksLoadingOrError("Không đủ dữ liệu giao dịch");
        return;
    }

    const pMean = pReturns.reduce((sum, v) => sum + v, 0) / pReturns.length;
    const bMean = bReturns.reduce((sum, v) => sum + v, 0) / bReturns.length;

    function calcStd(arr, meanVal) {
        if (arr.length <= 1) return 0;
        const sumSq = arr.reduce((sum, v) => sum + Math.pow(v - meanVal, 2), 0);
        return Math.sqrt(sumSq / (arr.length - 1));
    }

    function calcDownsideStd(arr, rf) {
        if (arr.length <= 1) return 0;
        const sumSq = arr.map(v => Math.min(v - rf, 0)).reduce((sum, v) => sum + Math.pow(v, 2), 0);
        return Math.sqrt(sumSq / (arr.length - 1));
    }

    const pStd = calcStd(pReturns, pMean);
    const bStd = calcStd(bReturns, bMean);

    const rfDaily = 0.04 / 250;

    const pSharpe = pStd > 0 ? (pMean - rfDaily) / pStd * Math.sqrt(250) : 0;
    const bSharpe = bStd > 0 ? (bMean - rfDaily) / bStd * Math.sqrt(250) : 0;

    const pDownsideStd = calcDownsideStd(pReturns, rfDaily);
    const bDownsideStd = calcDownsideStd(bReturns, rfDaily);

    const pSortino = pDownsideStd > 0 ? (pMean - rfDaily) / pDownsideStd * Math.sqrt(250) : 0;
    const bSortino = bDownsideStd > 0 ? (bMean - rfDaily) / bDownsideStd * Math.sqrt(250) : 0;

    let covSum = 0;
    for (let i = 0; i < pReturns.length; i++) {
        covSum += (pReturns[i] - pMean) * (bReturns[i] - bMean);
    }
    const cov = covSum / (pReturns.length - 1);
    const bVar = bReturns.reduce((sum, v) => sum + Math.pow(v - bMean, 2), 0) / (bReturns.length - 1);
    const beta = bVar > 0 ? cov / bVar : 1.0;

    updateRiskMeterUI('beta', beta, null, 0, 2);
    updateRiskMeterUI('sharpe', pSharpe, bSharpe, -1, 3);
    updateRiskMeterUI('sortino', pSortino, bSortino, -1, 5);
}

function setRisksLoadingOrError(msg) {
    const ids = ['risk-beta-subtitle', 'risk-sharpe-subtitle', 'risk-sortino-subtitle'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = msg;
    });
}

function updateRiskMeterUI(type, value, benchValue, minVal, maxVal) {
    const valText = document.getElementById(`risk-${type}-val`);
    const subtitle = document.getElementById(`risk-${type}-subtitle`);
    const badge = document.getElementById(`risk-${type}-badge`);
    const thumb = document.getElementById(`risk-${type}-thumb`);
    const fill = document.getElementById(`risk-${type}-fill`);
    const benchMarker = document.getElementById(`risk-${type}-bench-marker`);

    if (valText) valText.textContent = value.toFixed(3);

    const percentage = Math.min(Math.max(((value - minVal) / (maxVal - minVal)) * 100, 0), 100);

    if (badge) badge.style.left = `${percentage}%`;
    if (thumb) thumb.style.left = `${percentage}%`;
    if (fill) fill.style.width = `${percentage}%`;

    if (benchMarker && benchValue !== null) {
        const benchPercentage = Math.min(Math.max(((benchValue - minVal) / (maxVal - minVal)) * 100, 0), 100);
        benchMarker.style.left = `${benchPercentage}%`;
        benchMarker.style.display = 'flex';
    } else if (benchMarker) {
        benchMarker.style.display = 'none';
    }

    if (type === 'beta') {
        if (value < 0.8) {
            subtitle.textContent = "Biến động ít hơn thị trường (Lợi nhuận & rủi ro thấp hơn)";
        } else if (value >= 0.8 && value <= 1.2) {
            subtitle.textContent = "Biến động tương đương thị trường";
        } else {
            subtitle.textContent = "Biến động mạnh hơn thị trường (Lợi nhuận & rủi ro cao hơn)";
        }
    } else if (type === 'sharpe' || type === 'sortino') {
        const typeName = type === 'sharpe' ? "rủi ro" : "bảo vệ vốn";
        if (value < 0) {
            subtitle.textContent = "Hiệu quả kém (Lợi nhuận trung bình âm)";
        } else if (value >= 0 && value < 1.0) {
            subtitle.textContent = `Hiệu quả điều chỉnh ${typeName} ở mức trung bình`;
        } else if (value >= 1.0 && value < 2.0) {
            subtitle.textContent = `Hiệu quả điều chỉnh ${typeName} tốt`;
        } else {
            subtitle.textContent = `Hiệu quả điều chỉnh ${typeName} xuất sắc`;
        }
    }
}

function initScoringWeightsPanel() {
    const toggle = document.getElementById('scoring-weights-toggle');
    const body = document.getElementById('scoring-weights-body');
    const chevron = document.getElementById('scoring-weights-chevron');
    const grid = document.getElementById('scoring-criteria-grid');
    const dispGrid = document.getElementById('discipline-criteria-grid');
    const totalBadge = document.getElementById('scoring-weights-total-badge');
    const applyBtn = document.getElementById('btn-apply-scoring-weights');
    const resetBtn = document.getElementById('btn-reset-scoring-weights');
    const statusEl = document.getElementById('scoring-weights-status');
    if (!toggle || !grid) return;

    function renderSliders() {
        grid.innerHTML = '';
        for (const [key, cfg] of Object.entries(SCORING_WEIGHTS)) {
            const def = SCORING_WEIGHTS_DEFAULT[key];
            const card = document.createElement('div');
            card.style.cssText = `background: rgba(15,23,42,0.5); border: 1px solid rgba(99,102,241,0.18); border-radius: 8px; padding: 10px 12px;`;
            card.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
                    <label style="font-size:0.72rem; color:var(--text-primary); display:flex; align-items:center; gap:6px; font-weight:600;">
                        <i class="fa-solid ${cfg.icon}" style="color:${cfg.color};"></i>
                        ${cfg.label}
                    </label>
                    <span id="sw-val-${key}" style="font-size:0.78rem; font-weight:700; color:${cfg.color}; min-width:36px; text-align:right;">${cfg.max}đ</span>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <input type="range" id="sw-slider-${key}" min="0" max="100" step="1" value="${cfg.max}"
                        style="flex:1; accent-color:${cfg.color}; cursor:pointer; height:4px;">
                    <input type="number" id="sw-input-${key}" min="0" max="100" value="${cfg.max}"
                        style="width:44px; background:rgba(15,23,42,0.8); border:1px solid rgba(99,102,241,0.3); border-radius:5px; color:var(--text-primary); font-size:0.75rem; padding:2px 4px; text-align:center; outline:none;">
                </div>
                <div style="margin-top:4px; display:flex; justify-content:space-between; font-size:0.65rem; color:var(--text-muted, #6b7280);">
                    <span>Mặc định: ${def.max}đ</span>
                </div>`;
            grid.appendChild(card);

            const slider = card.querySelector(`#sw-slider-${key}`);
            const numInput = card.querySelector(`#sw-input-${key}`);
            const valLabel = card.querySelector(`#sw-val-${key}`);

            const sync = (val) => {
                const v = Math.max(0, Math.min(100, Math.round(val)));
                SCORING_WEIGHTS[key].max = v;
                slider.value = v;
                numInput.value = v;
                valLabel.textContent = v + 'đ';
                updateTotal();
            };
            slider.addEventListener('input', () => sync(parseInt(slider.value)));
            numInput.addEventListener('input', () => sync(parseInt(numInput.value) || 0));
        }
        
        renderDisciplineSliders();
        updateTotal();
    }

    function renderDisciplineSliders() {
        if (!dispGrid) return;
        dispGrid.innerHTML = '';
        for (const [key, cfg] of Object.entries(DISCIPLINE_WEIGHTS)) {
            const def = DISCIPLINE_WEIGHTS_DEFAULT[key];
            const card = document.createElement('div');
            card.style.cssText = `background: rgba(15,23,42,0.5); border: 1px solid rgba(96,165,250,0.18); border-radius: 8px; padding: 10px 12px;`;
            card.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
                    <label style="font-size:0.72rem; color:var(--text-primary); display:flex; align-items:center; gap:6px; font-weight:600;">
                        <i class="fa-solid ${cfg.icon}" style="color:${cfg.color};"></i>
                        ${cfg.label}
                    </label>
                    <span id="dw-val-${key}" style="font-size:0.78rem; font-weight:700; color:${cfg.color}; min-width:36px; text-align:right;">${cfg.val > 0 ? '+' : ''}${cfg.val}đ</span>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <input type="range" id="dw-slider-${key}" min="-50" max="50" step="1" value="${cfg.val}"
                        style="flex:1; accent-color:${cfg.color}; cursor:pointer; height:4px;">
                    <input type="number" id="dw-input-${key}" min="-50" max="50" value="${cfg.val}"
                        style="width:44px; background:rgba(15,23,42,0.8); border:1px solid rgba(96,165,250,0.3); border-radius:5px; color:var(--text-primary); font-size:0.75rem; padding:2px 4px; text-align:center; outline:none;">
                </div>
                <div style="margin-top:4px; display:flex; justify-content:space-between; font-size:0.65rem; color:var(--text-muted, #6b7280);">
                    <span>Mặc định: ${def.val > 0 ? '+' : ''}${def.val}đ</span>
                </div>`;
            dispGrid.appendChild(card);

            const slider = card.querySelector(`#dw-slider-${key}`);
            const numInput = card.querySelector(`#dw-input-${key}`);
            const valLabel = card.querySelector(`#dw-val-${key}`);

            const sync = (val) => {
                const v = Math.max(-50, Math.min(50, Math.round(val)));
                DISCIPLINE_WEIGHTS[key].val = v;
                slider.value = v;
                numInput.value = v;
                valLabel.textContent = (v > 0 ? '+' : '') + v + 'đ';
            };
            slider.addEventListener('input', () => sync(parseInt(slider.value)));
            numInput.addEventListener('input', () => sync(parseInt(numInput.value) || 0));
        }
    }

    function updateTotal() {
        let total = 0;
        for (const key in SCORING_WEIGHTS) total += SCORING_WEIGHTS[key].max;
        const ok = total === 100;
        totalBadge.textContent = `Tổng: ${total}đ`;
        totalBadge.style.background = ok ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)';
        totalBadge.style.color = ok ? '#6ee7b7' : '#f87171';
        applyBtn.disabled = !ok;
        applyBtn.style.opacity = ok ? '1' : '0.5';
        applyBtn.style.cursor = ok ? 'pointer' : 'not-allowed';
    }

    toggle.addEventListener('click', () => {
        const open = body.style.display !== 'none';
        body.style.display = open ? 'none' : 'block';
        chevron.style.transform = open ? '' : 'rotate(180deg)';
        if (!open) {
            renderSliders();
            renderScoringStats();
        }
    });

    applyBtn.addEventListener('click', () => {
        let total = 0;
        for (const key in SCORING_WEIGHTS) total += SCORING_WEIGHTS[key].max;
        if (total !== 100) {
            statusEl.textContent = `⚠ Tổng điểm phải bằng 100 (hiện tại: ${total}đ)`;
            statusEl.style.color = '#f87171';
            return;
        }
        saveScoringWeights();
        statusEl.textContent = '✓ Đã lưu! Nhấn "Đánh giá tất cả lệnh cũ" để áp dụng.';
        statusEl.style.color = '#6ee7b7';
        setTimeout(() => { statusEl.textContent = ''; }, 4000);
    });

    resetBtn.addEventListener('click', () => {
        for (const key in SCORING_WEIGHTS_DEFAULT) {
            SCORING_WEIGHTS[key] = Object.assign({}, SCORING_WEIGHTS_DEFAULT[key]);
        }
        for (const key in DISCIPLINE_WEIGHTS_DEFAULT) {
            DISCIPLINE_WEIGHTS[key] = Object.assign({}, DISCIPLINE_WEIGHTS_DEFAULT[key]);
        }
        renderSliders();
        saveScoringWeights();
        statusEl.textContent = '↺ Đã đặt lại mặc định.';
        statusEl.style.color = '#a5b4fc';
        setTimeout(() => { statusEl.textContent = ''; }, 3000);
    });

    renderSliders();
}

function renderScoringStats() {
    const statsSummary = document.getElementById('scoring-stats-summary');
    const statsBars = document.getElementById('scoring-stats-bars');
    if (!statsSummary || !statsBars) return;

    const criteriaKeys = Object.keys(SCORING_WEIGHTS);
    const totals = {};
    criteriaKeys.forEach(k => { totals[k] = { sum: 0, count: 0 }; });

    let evaluatedCount = 0;
    let scoreSum = 0;

    (globalTradeData || []).forEach(row => {
        const note = row['Ghi chú'] || '';
        const scoreMatch = note.match(/Chấm điểm lệnh:\s*([\d.]+)\s*\/100/);
        if (!scoreMatch) return;
        evaluatedCount++;
        scoreSum += parseFloat(scoreMatch[1]);
    });

    if (evaluatedCount === 0) {
        statsSummary.style.display = 'none';
        return;
    }

    statsSummary.style.display = 'block';
    const avgScore = scoreSum / evaluatedCount;

    statsBars.innerHTML = '';

    const overallDiv = document.createElement('div');
    overallDiv.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px; font-size:0.72rem;">
            <span style="color:var(--text-secondary); min-width:120px;">Điểm TB tổng thể</span>
            <div style="flex:1; background:rgba(99,102,241,0.1); border-radius:4px; height:8px; overflow:hidden;">
                <div style="width:${Math.min(100,avgScore)}%; height:100%; background:linear-gradient(90deg,#6366f1,#818cf8); border-radius:4px; transition:width 0.4s;"></div>
            </div>
            <span style="font-weight:700; color:#a5b4fc; min-width:55px; text-align:right;">${avgScore.toFixed(1)}/100đ</span>
            <span style="color:var(--text-secondary); font-size:0.65rem;">(${evaluatedCount} lệnh)</span>
        </div>`;
    statsBars.appendChild(overallDiv);

    for (const [key, cfg] of Object.entries(SCORING_WEIGHTS)) {
        const bar = document.createElement('div');
        bar.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; font-size:0.72rem;">
                <span style="color:var(--text-secondary); min-width:120px; display:flex; align-items:center; gap:4px;">
                    <i class="fa-solid ${cfg.icon}" style="color:${cfg.color}; font-size:0.65rem;"></i>
                    ${SCORING_WEIGHTS_DEFAULT[key].label.split('(')[0].trim()}
                </span>
                <div style="flex:1; background:rgba(99,102,241,0.1); border-radius:4px; height:6px; overflow:hidden;">
                    <div style="width:${cfg.max}%; height:100%; background:${cfg.color}; border-radius:4px; opacity:0.8;"></div>
                </div>
                <span style="font-weight:700; color:${cfg.color}; min-width:40px; text-align:right;">${cfg.max}đ</span>
            </div>`;
        statsBars.appendChild(bar);
    }
}

async function renderHomepageAdviceBanner() {
    return;

    let ratings = [];
    if (typeof calculateStockRatings === 'function') {
        try {
            ratings = calculateStockRatings() || [];
        } catch(e) {
            console.error(e);
        }
    }

    let holdings = [];
    const activeBookId = localStorage.getItem('stockMasterActiveBook') || 'default';
    let trades = globalTradeData || [];
    if (trades.length === 0 && typeof StockDB !== 'undefined') {
        trades = await StockDB.getTrades(activeBookId) || [];
    }

    const volumes = {};
    trades.forEach(row => {
        const t = String(row["Mã"] || "").trim().toUpperCase();
        const type = String(row["Tên lệnh"] || "").trim().toLowerCase();
        const vol = parseFloat(row["Khối lượng"] || 0);
        if (t && (type === 'mua' || type === 'bán')) {
            if (!volumes[t]) volumes[t] = 0;
            if (type === 'mua') volumes[t] += vol;
            else if (type === 'bán') volumes[t] -= vol;
        }
    });

    for (const [t, vol] of Object.entries(volumes)) {
        if (vol > 0.01) {
            holdings.push(t);
        }
    }

    const rrgBreakouts = ratings.filter(r => r.rrgQuadrant === 'Leading' || r.rrgQuadrant === 'Improving').map(r => r.ticker);
    const pullbacks = ratings.filter(r => r.rsiVal >= 40 && r.rsiVal <= 55 && r.aboveMA50).map(r => r.ticker);
    const volBreakouts = ratings.filter(r => r.volRatio >= 1.3).map(r => r.ticker);
    const overbought = ratings.filter(r => r.rsiVal >= 70).map(r => r.ticker);
    const oversold = ratings.filter(r => r.rsiVal <= 30).map(r => r.ticker);
    
    const pivotAlerts = [];
    for (const ticker of holdings) {
        const tickerRating = ratings.find(r => r.ticker === ticker);
        if (tickerRating && tickerRating.totalScore >= 70) {
            pivotAlerts.push(ticker);
        }
    }

    // Identify specific buy candidates (Attack)
    let attackItems = [];
    ratings.forEach(r => {
        if (r.ticker !== 'VNINDEX' && r.ticker !== 'HNX-INDEX') {
            if (r.volRatio >= 1.3 && (r.rrgQuadrant === 'Leading' || r.rrgQuadrant === 'Improving')) {
                attackItems.push(`<b>${r.ticker}</b> (Đột phá Vol & RRG Leading)`);
            } else if (r.rsiVal >= 40 && r.rsiVal <= 55 && r.aboveMA50) {
                attackItems.push(`<b>${r.ticker}</b> (Kéo ngược MA50 hỗ trợ)`);
            } else if (r.rsiVal <= 30) {
                attackItems.push(`<b>${r.ticker}</b> (Bắt đáy RSI Quá bán sâu)`);
            }
        }
    });

    // Identify portfolio alerts (Defense)
    let defenseItems = [];
    holdings.forEach(ticker => {
        const r = ratings.find(x => x.ticker === ticker);
        if (r) {
            if (r.rsiVal >= 70) {
                defenseItems.push(`🚨 <b>${ticker}</b>: RSI=${r.rsiVal.toFixed(1)} (Quá mua) - Khuyến nghị <b>BÁN CHỐT LỜI</b> từng phần.`);
            } else if (r.rsiVal <= 30) {
                defenseItems.push(`🛡️ <b>${ticker}</b>: RSI=${r.rsiVal.toFixed(1)} (Quá bán) - Khuyến nghị <b>GIỮ/MUA BẮT ĐÁY</b>, ngừng bán tháo.`);
            } else if (pivotAlerts.includes(ticker)) {
                defenseItems.push(`⚠️ <b>${ticker}</b>: Gần cản Pivot R1/R2 - Khuyến nghị chặn dừng lỗ chặt chẽ.`);
            }
        }
    });

    // Formulate HTML output
    banner.style.display = 'block';
    banner.style.background = 'rgba(15, 23, 42, 0.45)';
    banner.style.borderColor = 'rgba(99, 102, 241, 0.3)';
    
    const attackHtml = attackItems.length > 0
        ? `<ul style="margin: 6px 0 0 16px; padding: 0; line-height: 1.4; color: var(--text-primary); font-size: 0.72rem;">${attackItems.slice(0, 3).map(item => `<li style="margin-bottom:4px;">${item}</li>`).join('')}</ul>`
        : `<p style="font-size: 0.72rem; color: var(--text-secondary); margin: 6px 0 0;">Không có mã đạt chuẩn mua an toàn hôm nay (Thiếu bùng nổ Vol hoặc đang lơ lửng). Ưu tiên giữ tiền mặt.</p>`;

    const defenseHtml = defenseItems.length > 0
        ? `<ul style="margin: 6px 0 0 16px; padding: 0; line-height: 1.4; color: var(--text-primary); font-size: 0.72rem;">${defenseItems.slice(0, 3).map(item => `<li style="margin-bottom:4px;">${item}</li>`).join('')}</ul>`
        : `<p style="font-size: 0.72rem; color: var(--text-secondary); margin: 6px 0 0;">Tất cả mã đang nắm giữ đều dao động trong vùng kỹ thuật an toàn, chưa vi phạm dừng lỗ ATR.</p>`;

    banner.innerHTML = `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px;">
            <!-- Cánh Tấn công (Attack / Buy) -->
            <div style="background: rgba(16, 185, 129, 0.04); border: 1px solid rgba(16, 185, 129, 0.15); padding: 12px 16px; border-radius: 12px;">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
                    <i class="fa-solid fa-bullseye" style="color: #10b981; font-size: 1.1rem;"></i>
                    <strong style="font-size: 0.85rem; color: #10b981; text-transform: uppercase; letter-spacing: 0.05em;">CÁNH TẤN CÔNG (Mã Mua &amp; Chiến thuật)</strong>
                </div>
                ${attackHtml}
            </div>

            <!-- Cánh Phòng thủ (Defense / Portfolio Guards) -->
            <div style="background: rgba(239, 68, 68, 0.04); border: 1px solid rgba(239, 68, 68, 0.15); padding: 12px 16px; border-radius: 12px;">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
                    <i class="fa-solid fa-shield-halved" style="color: #ef4444; font-size: 1.1rem;"></i>
                    <strong style="font-size: 0.85rem; color: #ef4444; text-transform: uppercase; letter-spacing: 0.05em;">CÁNH PHÒNG THỦ (Quản trị danh mục đang giữ)</strong>
                </div>
                ${defenseHtml}
            </div>
        </div>
    `;
}
