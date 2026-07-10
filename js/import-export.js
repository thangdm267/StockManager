// ===== IMPORT/EXPORT CONTROLLER FOR STOCKMASTER =====
document.addEventListener('DOMContentLoaded', () => {
    const tradesStatus = document.getElementById('trades-io-status');
    const pricesStatus = document.getElementById('prices-io-status');
    const allStatus = document.getElementById('all-io-status');
    const utilityStatus = document.getElementById('utility-status');

    // Helper to format sheets safely even when array is empty
    function safeJsonToSheet(arr, headers) {
        if (typeof XLSX === 'undefined') {
            throw new Error("Thư viện Excel (SheetJS) chưa được tải. Vui lòng kiểm tra kết nối internet.");
        }
        return (arr && arr.length > 0) ? XLSX.utils.json_to_sheet(arr) : XLSX.utils.aoa_to_sheet([headers]);
    }

    // Helper to log status
    function setStatus(el, msg, type = 'normal') {
        if (!el) return;
        el.textContent = msg;
        if (type === 'error') {
            el.style.color = 'var(--loss-color)';
        } else if (type === 'success') {
            el.style.color = 'var(--profit-color)';
        } else {
            el.style.color = 'var(--text-secondary)';
        }
    }

    // Helper to detect if a workbook contains price data
    function isWorkbookPriceData(workbook) {
        if (!workbook) return false;
        const sheets = workbook.SheetNames;
        // If the file contains both Books and Trades, it is definitely a trades file, not a price cache database
        if (sheets.includes("Books") && sheets.includes("Trades")) {
            return false;
        }
        if (sheets.includes("Prices") || sheets.includes("Price") || sheets.includes("StockHistoryUpdate")) {
            return true;
        }
        // Also check first sheet columns
        try {
            const firstSheet = workbook.Sheets[sheets[0]];
            const aoa = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
            // Look through first 15 rows to find headers
            for (let i = 0; i < Math.min(15, aoa.length); i++) {
                const rowStr = (aoa[i] || []).join(' ').toLowerCase();
                const hasClose = rowStr.includes('đóng cửa') || rowStr.includes('close') || rowStr.includes('giá đóng') || rowStr.includes('lan cuoi') || rowStr.includes('giá khớp');
                const hasDate = rowStr.includes('ngày') || rowStr.includes('date');
                const hasTicker = rowStr.includes('mã') || rowStr.includes('ticker') || rowStr.includes('symbol');
                if (hasClose && hasDate && hasTicker) {
                    return true;
                }
            }
        } catch (e) {
            console.error("Lỗi kiểm tra workbook giá:", e);
        }
        return false;
    }

    // Helper to import a workbook as price database
    async function importWorkbookAsPrices(workbook, fileName, statusElement) {
        setStatus(statusElement, `Đang xử lý dữ liệu giá từ ${fileName}...`);
        try {
            let worksheet = workbook.Sheets["Prices"] || workbook.Sheets["Price"] || workbook.Sheets["StockHistoryUpdate"];
            if (!worksheet) {
                const firstSheetName = workbook.SheetNames[0];
                worksheet = workbook.Sheets[firstSheetName];
            }

            const defaultTicker = fileName.split('.')[0].toUpperCase().trim();
            const records = parsePricesWorksheet(worksheet, defaultTicker);

            if (records.length === 0) {
                throw new Error("Không tìm thấy bản ghi giá hợp lệ trong file!");
            }

            // Group by ticker
            const grouped = {};
            records.forEach(rec => {
                const { ticker, dateVal, dateStr, open, high, low, close, adjusted, volume, san } = rec;
                if (!grouped[ticker]) grouped[ticker] = [];
                grouped[ticker].push({ dateVal, dateStr, open: open || 0, high: high || 0, low: low || 0, close, adjusted, change: "", volume, san });
            });

            let totalUpdatedTickers = 0;
            const allDetectedAdjustments = [];

            // Merge into DB
            for (const [tk, items] of Object.entries(grouped)) {
                let existingData = [];
                if (typeof StockDB !== 'undefined') {
                    existingData = await StockDB.getPrices(tk) || [];
                }

                const dataMap = new Map();
                existingData.forEach(item => dataMap.set(item.dateStr, item));
                items.forEach(item => dataMap.set(item.dateStr, item));

                const mergedData = Array.from(dataMap.values()).sort((a, b) => b.dateVal - a.dateVal);

                for (let i = 0; i < mergedData.length; i++) {
                    const currentItem = mergedData[i];
                    const prevItem = mergedData[i + 1];
                    if (prevItem && prevItem.close > 0) {
                        const diff = currentItem.close - prevItem.close;
                        const pct = (diff / prevItem.close) * 100;
                        const sign = diff > 0 ? "+" : "";
                        const tkUpper = String(tk).toUpperCase().trim();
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

                if (typeof StockDB !== 'undefined') {
                    await StockDB.savePrices(tk, mergedData);
                }
                historicalPricesCache[tk] = mergedData;

                const latestRecord = mergedData[0];
                if (latestRecord && (latestRecord.adjusted > 0 || latestRecord.close > 0)) {
                    currentPrices[tk] = latestRecord.adjusted || latestRecord.close;
                }
                totalUpdatedTickers++;

                const adjs = detectPriceAdjustments(tk, items, existingData);
                if (adjs.length > 0) {
                    allDetectedAdjustments.push(...adjs);
                }
            }

            saveDataToStorage();
            if (typeof preloadPriceCache === 'function') {
                await preloadPriceCache();
            }
            if (typeof processData === 'function') {
                await processData(globalTradeData);
            }

            setStatus(statusElement, `Đã nạp thành công! Đã cập nhật ${totalUpdatedTickers} mã.`, "success");
            if (allDetectedAdjustments.length > 0) {
                showAdjustmentReport(allDetectedAdjustments);
            }
            alert(`Khôi phục thành công dữ liệu giá cho ${totalUpdatedTickers} mã từ file "${fileName}"!`);
        } catch (err) {
            console.error(err);
            setStatus(statusElement, "Lỗi nạp giá: " + err.message, "error");
            alert("Có lỗi xảy ra khi nạp dữ liệu giá: " + err.message);
        }
    }

    // ==========================================
    // 1. SỔ LỆNH & GIAO DỊCH (IMPORT/EXPORT)
    // ==========================================
    document.getElementById('export-trades-btn').addEventListener('click', async () => {
        try {
            setStatus(tradesStatus, "Đang chuẩn bị dữ liệu xuất...");
            const allTradesRows = [];
            const booksRows = [];

            // Fetch books and trades
            for (const book of booksList) {
                booksRows.push({
                    "Book ID": book.id,
                    "Book Name": book.name
                });

                let trades = [];
                if (typeof StockDB !== 'undefined') {
                    trades = await StockDB.getTrades(book.id) || [];
                } else {
                    const raw = localStorage.getItem(`stockMasterData_${book.id}`);
                    trades = raw ? JSON.parse(raw) : [];
                }

                trades.forEach(t => {
                    allTradesRows.push({
                        "Book ID": book.id,
                        "Tên lệnh": t["Tên lệnh"] || "",
                        "Mã": t["Mã"] || "",
                        "Ngày": t["Ngày"] || "",
                        "Khối lượng": t["Khối lượng"] || 0,
                        "Giá khớp": t["Giá khớp"] || 0,
                        "Ghi chú": t["Ghi chú"] || ""
                    });
                });
            }

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, safeJsonToSheet(booksRows, ["Book ID", "Book Name"]), "Books");
            XLSX.utils.book_append_sheet(wb, safeJsonToSheet(allTradesRows, ["Book ID", "Tên lệnh", "Mã", "Ngày", "Khối lượng", "Giá khớp", "Ghi chú"]), "Trades");

            XLSX.writeFile(wb, "StockMaster_Trades.xlsx");
            setStatus(tradesStatus, "Đã xuất sổ lệnh thành công!", "success");
        } catch (err) {
            console.error(err);
            setStatus(tradesStatus, "Lỗi xuất: " + err.message, "error");
        }
    });

    document.getElementById('import-trades-upload').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setStatus(tradesStatus, `Đang nạp file ${file.name}...`);
        const reader = new FileReader();

        reader.onload = async (evt) => {
            try {
                const data = new Uint8Array(evt.target.result);
                const workbook = XLSX.read(data, { type: 'array', cellDates: true });

                const sheets = workbook.SheetNames;
                
                // Smart check: If file contains price database instead of trade entries
                if (isWorkbookPriceData(workbook)) {
                    const confirmPrices = await window.confirmAsync(`Phát hiện file Excel này ("${file.name}") chứa dữ liệu giá (cơ sở dữ liệu giá) chứ không phải sổ lệnh giao dịch.\n\nBạn có muốn nhập dữ liệu này vào Cơ Sở Dữ Liệu Giá thay vì Sổ Lệnh không?`, "Phát hiện file dữ liệu giá");
                    if (confirmPrices) {
                        await importWorkbookAsPrices(workbook, file.name, tradesStatus);
                        e.target.value = '';
                        return;
                    }
                }

                if (!sheets.includes("Books") || !sheets.includes("Trades")) {
                    // FALLBACK: Import single sheet as trades to the currently active book!
                    const activeBookObj = booksList.find(b => b.id === currentBookId) || { name: 'Sổ Mặc Định' };
                    const currentBookName = activeBookObj.name;
                    const confirmOverwrite = await window.confirmAsync(`File Excel không chứa cấu trúc nhiều sổ lệnh (thiếu sheet 'Books' hoặc 'Trades'). Bạn có muốn nhập dữ liệu từ file này làm danh sách giao dịch cho Sổ Lệnh hiện tại: "${currentBookName}"? (Cảnh báo: Thao tác này sẽ ghi đè toàn bộ giao dịch hiện tại của sổ lệnh này)`, "Cảnh báo ghi đè");
                    if (!confirmOverwrite) {
                        setStatus(tradesStatus, "Đã hủy nhập.");
                        e.target.value = '';
                        return;
                    }

                    const firstSheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheetName];

                    const aoa = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
                    let headerRowIndex = 0;

                    for (let i = 0; i < Math.min(20, aoa.length); i++) {
                        const rowStr = (aoa[i] || []).join(' ').toLowerCase();
                        if (rowStr.includes('tên lệnh') || rowStr.includes('ngày mua') || rowStr.includes('mã') || rowStr.includes('ticker') || rowStr.includes('symbol') || rowStr.includes('lệnh') || rowStr.includes('ngày')) {
                            headerRowIndex = i;
                            break;
                        }
                    }

                    const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "", range: headerRowIndex });

                    if (jsonData.length === 0) {
                        throw new Error("File Excel trống hoặc không tìm thấy tiêu đề cột hợp lệ!");
                    }

                    let parsedTrades = [];
                    // Find keys
                    const firstRow = jsonData[0];
                    const typeKey = Object.keys(firstRow).find(k => k.toLowerCase().includes("tên lệnh") || k.toLowerCase().includes("loại") || k.toLowerCase() === "type" || k.toLowerCase().includes("lenh") || k.toLowerCase() === "lệnh");
                    const tickerKey = Object.keys(firstRow).find(k => k.toLowerCase() === "mã" || k.toLowerCase().includes("ticker") || k.toLowerCase().includes("symbol") || k.toLowerCase().includes("cổ phiếu") || k.toLowerCase() === "ma");
                    const dateKey = Object.keys(firstRow).find(k => k.toLowerCase().includes("ngày") || k.toLowerCase() === "date" || k.toLowerCase() === "time" || k.toLowerCase() === "ngay");
                    const volKey = Object.keys(firstRow).find(k => k.toLowerCase().includes("khối lượng") || k.toLowerCase() === "volume" || k.toLowerCase() === "qty" || k.toLowerCase() === "vol" || k.toLowerCase().includes("khoi luong") || k.toLowerCase() === "số lượng");
                    const priceKey = Object.keys(firstRow).find(k => k.toLowerCase().includes("giá") || k.toLowerCase() === "price" || k.toLowerCase() === "gia");
                    const noteKey = Object.keys(firstRow).find(k => k.toLowerCase().includes("ghi chú") || k.toLowerCase() === "note" || k.toLowerCase() === "remarks" || k.toLowerCase().includes("ghi chu"));

                    // Check if we can map at least one core column (ticker or type)
                    if (tickerKey || typeKey) {
                        parsedTrades = jsonData.map(row => {
                            let rawType = String(row[typeKey || "Tên lệnh"] || "").trim();
                            // Standardize command name: if empty but we have volume/price, maybe default to "Mua" or detect from volume sign
                            if (!rawType) {
                                rawType = "Mua";
                            }
                            return {
                                "Tên lệnh": rawType,
                                "Mã": String(row[tickerKey || "Mã"] || "").trim().toUpperCase(),
                                "Ngày": formatExcelDateStr(row[dateKey || "Ngày"]),
                                "Khối lượng": parseExcelNum(row[volKey || "Khối lượng"] || 100),
                                "Giá khớp": parseExcelNum(row[priceKey || "Giá khớp"] || 0),
                                "Ghi chú": String(row[noteKey || "Ghi chú"] || "").trim()
                            };
                        });
                    } else if (typeof migrateOldData === 'function') {
                        parsedTrades = migrateOldData(jsonData);
                    } else {
                        throw new Error("Không thể định dạng dữ liệu giao dịch trong file Excel. Vui lòng kiểm tra lại các cột.");
                    }

                    if (parsedTrades.length === 0) {
                        throw new Error("Không nhận diện được giao dịch nào.");
                    }

                    // Save trades to current book
                    try {
                        localStorage.setItem(`stockMasterData_${currentBookId}`, JSON.stringify(parsedTrades));
                    } catch (e) {
                        console.warn("Dung lượng LocalStorage đầy, lưu dự phòng không thành công. Nhưng dữ liệu vẫn được lưu vào Cấu trúc cơ sở dữ liệu IndexedDB của bạn.", e);
                    }
                    if (typeof StockDB !== 'undefined') {
                        await StockDB.saveTrades(currentBookId, parsedTrades);
                    }

                    setStatus(tradesStatus, `Đã nạp thành công ${parsedTrades.length} giao dịch vào sổ hiện tại!`, "success");
                    
                    if (typeof loadDataFromStorage === 'function') {
                        await loadDataFromStorage();
                    }
                    if (typeof renderBookSelect === 'function') {
                        renderBookSelect();
                    }
                    if (typeof processData === 'function') {
                        await processData(globalTradeData);
                    }

                    alert(`Đã nạp thành công ${parsedTrades.length} giao dịch vào sổ lệnh "${currentBookName}"!`);
                    e.target.value = '';
                    return;
                }

                const confirmOverwrites = await window.confirmAsync("Nhập Sổ Lệnh sẽ GHI ĐÈ toàn bộ các giao dịch và danh sách sổ lệnh hiện tại. Bạn có chắc chắn muốn tiếp tục?", "Cảnh báo ghi đè toàn bộ");
                if (!confirmOverwrites) {
                    setStatus(tradesStatus, "Đã hủy nhập.");
                    e.target.value = '';
                    return;
                }

                // Clean old trades from storage & db
                for (const book of booksList) {
                    localStorage.removeItem(`stockMasterData_${book.id}`);
                    localStorage.removeItem(`stockMasterAggNotes_${book.id}`);
                    if (typeof StockDB !== 'undefined') {
                        await StockDB.deleteTrades(book.id);
                    }
                }

                // Parse Books
                const booksSheet = workbook.Sheets["Books"];
                const booksRows = XLSX.utils.sheet_to_json(booksSheet);
                const newBooksList = booksRows.map(row => {
                    const idKey = Object.keys(row).find(k => k.toLowerCase().includes("book id") || k.toLowerCase().includes("ma so") || k.toLowerCase() === "id" || k.toLowerCase().includes("sổ"));
                    const nameKey = Object.keys(row).find(k => k.toLowerCase().includes("book name") || k.toLowerCase().includes("ten so") || k.toLowerCase() === "name" || k.toLowerCase().includes("tên"));
                    return {
                        id: String(row[idKey || "Book ID"] || "").trim(),
                        name: String(row[nameKey || "Book Name"] || "").trim()
                    };
                }).filter(b => b.id);

                if (newBooksList.length === 0) {
                    throw new Error("Không tìm thấy Sổ Lệnh hợp lệ.");
                }

                // Parse Trades
                const tradesSheet = workbook.Sheets["Trades"];
                const tradesRows = XLSX.utils.sheet_to_json(tradesSheet);
                const tradesByBook = {};
                newBooksList.forEach(b => { tradesByBook[b.id] = []; });

                tradesRows.forEach(row => {
                    const bookIdKey = Object.keys(row).find(k => k.toLowerCase().includes("book id") || k.toLowerCase().includes("ma so") || k.toLowerCase() === "id" || k.toLowerCase().includes("sổ"));
                    let bookId = String(row[bookIdKey || "Book ID"] || "").trim();
                    if (!bookId || !tradesByBook[bookId]) {
                        bookId = newBooksList[0].id;
                    }
                    if (tradesByBook[bookId]) {
                        const typeKey = Object.keys(row).find(k => k.toLowerCase().includes("tên lệnh") || k.toLowerCase().includes("loại") || k.toLowerCase() === "type" || k.toLowerCase().includes("lenh"));
                        const tickerKey = Object.keys(row).find(k => k.toLowerCase() === "mã" || k.toLowerCase().includes("ticker") || k.toLowerCase().includes("symbol") || k.toLowerCase().includes("cổ phiếu"));
                        const dateKey = Object.keys(row).find(k => k.toLowerCase().includes("ngày") || k.toLowerCase() === "date" || k.toLowerCase() === "time");
                        const volKey = Object.keys(row).find(k => k.toLowerCase().includes("khối lượng") || k.toLowerCase() === "volume" || k.toLowerCase() === "qty" || k.toLowerCase() === "vol");
                        const priceKey = Object.keys(row).find(k => k.toLowerCase().includes("giá") || k.toLowerCase() === "price");
                        const noteKey = Object.keys(row).find(k => k.toLowerCase().includes("ghi chú") || k.toLowerCase() === "note" || k.toLowerCase() === "remarks");

                        tradesByBook[bookId].push({
                            "Tên lệnh": String(row[typeKey || "Tên lệnh"] || "").trim(),
                            "Mã": String(row[tickerKey || "Mã"] || "").trim().toUpperCase(),
                            "Ngày": formatExcelDateStr(row[dateKey || "Ngày"]),
                            "Khối lượng": parseExcelNum(row[volKey || "Khối lượng"]),
                            "Giá khớp": parseExcelNum(row[priceKey || "Giá khớp"]),
                            "Ghi chú": String(row[noteKey || "Ghi chú"] || "").trim()
                        });
                    }
                });

                let activeBookVal = newBooksList[0].id;

                // Save
                booksList = newBooksList;
                currentBookId = activeBookVal;
                localStorage.setItem('stockMasterBooks', JSON.stringify(booksList));
                localStorage.setItem('stockMasterActiveBook', currentBookId);

                for (const [bookId, trades] of Object.entries(tradesByBook)) {
                    try {
                        localStorage.setItem(`stockMasterData_${bookId}`, JSON.stringify(trades));
                    } catch (e) {
                        console.warn("Dung lượng LocalStorage đầy khi lưu sổ " + bookId, e);
                    }
                    if (typeof StockDB !== 'undefined') {
                        await StockDB.saveTrades(bookId, trades);
                    }
                }

                if (typeof StockDB !== 'undefined') {
                    await StockDB.saveTrades('__metadata__', {
                        booksList: booksList,
                        currentBookId: currentBookId,
                        currentPrices: currentPrices,
                        excludedTickers: excludedTickers,
                        updatedAt: new Date().toISOString()
                    });
                }

                setStatus(tradesStatus, `Đã nạp thành công ${newBooksList.length} sổ lệnh!`, "success");
                
                // Sync globals and refresh sidebar selectors
                if (typeof loadDataFromStorage === 'function') {
                    await loadDataFromStorage();
                }
                if (typeof renderBookSelect === 'function') {
                    renderBookSelect();
                }
                if (typeof processData === 'function') {
                    await processData(globalTradeData);
                }

                alert(`Khôi phục thành công ${newBooksList.length} sổ lệnh từ file Excel!`);
            } catch (err) {
                console.error(err);
                setStatus(tradesStatus, "Lỗi nhập: " + err.message, "error");
                alert("Lỗi nhập dữ liệu: " + err.message);
            }
            e.target.value = '';
        };
        reader.readAsArrayBuffer(file);
    });


    // ==========================================
    // 2. LỊCH SỬ GIÁ (IMPORT/EXPORT)
    // ==========================================
    document.getElementById('export-prices-btn').addEventListener('click', async () => {
        try {
            setStatus(pricesStatus, "Đang truy vấn lịch sử giá...");
            if (typeof StockDB === 'undefined') {
                throw new Error("IndexedDB không khả dụng.");
            }

            const allPricesRows = [];
            const tickers = await StockDB.getAllTickers();

            for (const ticker of tickers) {
                const prices = await StockDB.getPrices(ticker) || [];
                prices.forEach(p => {
                    allPricesRows.push({
                        "Ticker": ticker,
                        "Ngày": p.dateStr || "",
                        "Mở cửa": p.open > 0 ? +(p.open * 1000).toFixed(1) : "",
                        "Cao": p.high > 0 ? +(p.high * 1000).toFixed(1) : "",
                        "Thấp": p.low > 0 ? +(p.low * 1000).toFixed(1) : "",
                        "Đóng cửa": +(p.close * 1000).toFixed(1) || 0,
                        "KL khớp": p.volume || 0,
                        "Sàn": p.san || ""
                    });
                });
            }

            if (allPricesRows.length === 0) {
                setStatus(pricesStatus, "Không có dữ liệu giá để xuất.");
                return;
            }

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, safeJsonToSheet(allPricesRows, ["Ticker", "Ngày", "Mở cửa", "Cao", "Thấp", "Đóng cửa", "KL khớp", "Sàn"]), "Prices");
            XLSX.writeFile(wb, "StockMaster_Prices.xlsx");
            setStatus(pricesStatus, `Đã xuất lịch sử giá (${allPricesRows.length} dòng) thành công!`, "success");
        } catch (err) {
            console.error(err);
            setStatus(pricesStatus, "Lỗi xuất: " + err.message, "error");
        }
    });

    document.getElementById('import-prices-upload').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;

        setStatus(pricesStatus, `Đang xử lý ${files.length} file giá...`);

        try {
            let totalUpdatedTickers = 0;
            const allDetectedAdjustments = [];

            for (const file of files) {
                const records = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = (evt) => {
                        try {
                            const data = new Uint8Array(evt.target.result);
                            const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                            let worksheet = workbook.Sheets["Prices"] || workbook.Sheets["Price"] || workbook.Sheets["StockHistoryUpdate"];
                            if (!worksheet) {
                                const firstSheetName = workbook.SheetNames[0];
                                worksheet = workbook.Sheets[firstSheetName];
                            }

                            const defaultTicker = file.name.split('.')[0].toUpperCase().trim();
                            const parsedRecords = parsePricesWorksheet(worksheet, defaultTicker);
                            resolve(parsedRecords);
                        } catch (err) {
                            reject(err);
                        }
                    };
                    reader.onerror = () => reject(new Error(`Không thể đọc file ${file.name}`));
                    reader.readAsArrayBuffer(file);
                });

                if (records.length === 0) continue;

                // Group by ticker
                const grouped = {};
                records.forEach(rec => {
                    const { ticker, dateVal, dateStr, open, high, low, close, adjusted, volume, san } = rec;
                    if (!grouped[ticker]) grouped[ticker] = [];
                    grouped[ticker].push({ dateVal, dateStr, open: open || 0, high: high || 0, low: low || 0, close, adjusted, change: "", volume, san });
                });

                // Merge into DB
                for (const [tk, items] of Object.entries(grouped)) {
                    let existingData = [];
                    if (typeof StockDB !== 'undefined') {
                        existingData = await StockDB.getPrices(tk) || [];
                    }

                    const dataMap = new Map();
                    existingData.forEach(item => dataMap.set(item.dateStr, item));
                    items.forEach(item => dataMap.set(item.dateStr, item));

                    const mergedData = Array.from(dataMap.values()).sort((a, b) => b.dateVal - a.dateVal);

                    for (let i = 0; i < mergedData.length; i++) {
                        const currentItem = mergedData[i];
                        const prevItem = mergedData[i + 1];
                        if (prevItem && prevItem.close > 0) {
                            const diff = currentItem.close - prevItem.close;
                            const pct = (diff / prevItem.close) * 100;
                            const sign = diff > 0 ? "+" : "";
                            const tkUpper = String(tk).toUpperCase().trim();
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

                    if (typeof StockDB !== 'undefined') {
                        await StockDB.savePrices(tk, mergedData);
                    }
                    historicalPricesCache[tk] = mergedData;

                    const latestRecord = mergedData[0];
                    if (latestRecord && (latestRecord.adjusted > 0 || latestRecord.close > 0)) {
                        currentPrices[tk] = latestRecord.adjusted || latestRecord.close;
                    }
                    totalUpdatedTickers++;

                    // Detect price adjustments
                    const adjs = detectPriceAdjustments(tk, items, existingData);
                    if (adjs.length > 0) {
                        allDetectedAdjustments.push(...adjs);
                    }
                }
            }

            saveDataToStorage();
            if (typeof preloadPriceCache === 'function') {
                await preloadPriceCache();
            }
            if (typeof processData === 'function') {
                await processData(globalTradeData);
            }

            setStatus(pricesStatus, `Đã nạp thành công! Đã cập nhật ${totalUpdatedTickers} mã.`, "success");
            
            if (allDetectedAdjustments.length > 0) {
                showAdjustmentReport(allDetectedAdjustments);
            } else {
                alert(`Nạp thành công dữ liệu giá lịch sử cho ${totalUpdatedTickers} mã! Không phát hiện thay đổi điều chỉnh giá nào.`);
            }
        } catch (err) {
            console.error(err);
            setStatus(pricesStatus, "Lỗi nạp giá: " + err.message, "error");
            alert("Lỗi nạp giá: " + err.message);
        }
        e.target.value = '';
    });

    function detectPriceAdjustments(ticker, importedItems, existingData) {
        const adjustments = [];
        
        const tkUpper = String(ticker).toUpperCase().trim();
        const isIndex = tkUpper.endsWith('INDEX') || ['VNINDEX', 'HNX', 'HN-INDEX', 'HNX-INDEX', 'VN30INDEX', 'VN30', 'HNX30', 'UPCOM'].includes(tkUpper);
        if (isIndex) return [];

        // Method 1: Compare with existing data in database to find retrospective back-adjustments
        if (existingData && existingData.length > 0) {
            const existingMap = new Map();
            existingData.forEach(item => {
                existingMap.set(item.dateStr, item.close);
            });
            
            const commonDates = [];
            importedItems.forEach(item => {
                const storedClose = existingMap.get(item.dateStr);
                if (storedClose && storedClose > 0 && item.close > 0) {
                    commonDates.push({
                        dateStr: item.dateStr,
                        dateVal: item.dateVal,
                        closeImported: item.close,
                        closeStored: storedClose,
                        ratio: item.close / storedClose
                    });
                }
            });
            
            // Sort oldest first to detect historical shifts
            commonDates.sort((a, b) => a.dateVal - b.dateVal);
            
            for (let i = 1; i < commonDates.length; i++) {
                const prev = commonDates[i - 1];
                const curr = commonDates[i];
                
                // Increase ratio shift threshold to 1% (0.01) to ignore minor rounding differences
                if (Math.abs(curr.ratio - prev.ratio) > 0.01) {
                    const F = prev.ratio / curr.ratio; // Adjustment multiplier
                    const adjustmentVal = prev.closeStored * (F - 1) * 1000;
                    adjustments.push({
                        ticker,
                        dateStr: curr.dateStr,
                        prevClose: prev.closeStored * 1000,
                        currClose: prev.closeStored * F * 1000,
                        factor: F,
                        value: adjustmentVal,
                        method: "Đối chiếu CSDL cũ"
                    });
                }
            }
        }
        
        // Method 2: If no retrospective shifts detected, detect anomalies/gaps within the imported series
        // Typical corporate actions cause a gap down exceeding 15% (Vietnamese stock floor limit is 15% UPCoM, 10% HNX, 7% HOSE)
        if (adjustments.length === 0 && importedItems.length > 1) {
            const sortedImported = [...importedItems].sort((a, b) => a.dateVal - b.dateVal);
            for (let i = 1; i < sortedImported.length; i++) {
                const prev = sortedImported[i - 1];
                const curr = sortedImported[i];
                if (prev.close <= 0 || curr.close <= 0) continue;
                
                const dropPct = ((prev.close - curr.close) / prev.close) * 100;
                if (dropPct > 15.01) {
                    const F = curr.close / prev.close;
                    const adjustmentVal = prev.close * (F - 1) * 1000;
                    adjustments.push({
                        ticker,
                        dateStr: curr.dateStr,
                        prevClose: prev.close * 1000,
                        currClose: curr.close * 1000 * F,
                        factor: F,
                        value: adjustmentVal,
                        method: "Phát hiện Gap lớn (>15%)"
                    });
                }
            }
        }
        
        return adjustments;
    }

    function showAdjustmentReport(adjustments) {
        if (adjustments.length === 0) return;
        
        const modal = document.createElement('div');
        modal.style.position = 'fixed';
        modal.style.top = '0';
        modal.style.left = '0';
        modal.style.width = '100vw';
        modal.style.height = '100vh';
        modal.style.backgroundColor = 'rgba(15, 23, 42, 0.8)';
        modal.style.backdropFilter = 'blur(8px)';
        modal.style.display = 'flex';
        modal.style.alignItems = 'center';
        modal.style.justifyContent = 'center';
        modal.style.zIndex = '999999';
        
        let rowsHtml = '';
        adjustments.forEach(adj => {
            const valFmt = new Intl.NumberFormat('vi-VN', { signDisplay: 'always', maximumFractionDigits: 0 }).format(adj.value);
            rowsHtml += `
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 0.75rem;">
                    <td style="padding: 8px; font-weight: 600; color: var(--accent-color);">${adj.ticker}</td>
                    <td style="padding: 8px;">${adj.dateStr}</td>
                    <td style="padding: 8px; text-align: right;">${new Intl.NumberFormat('vi-VN').format(adj.prevClose)}đ</td>
                    <td style="padding: 8px; text-align: right; font-weight: 600; color: ${adj.value < 0 ? '#ef4444' : '#10b981'};">${valFmt}đ</td>
                    <td style="padding: 8px; text-align: right; color: var(--text-secondary);">x${adj.factor.toFixed(4)} <br><span style="font-size:0.6rem; opacity:0.7;">(${adj.method})</span></td>
                </tr>
            `;
        });
        
        modal.innerHTML = `
            <div class="glass" style="width: 90%; max-width: 650px; padding: 24px; display: flex; flex-direction: column; gap: 16px; border: var(--glass-border); border-radius: 12px; background: rgba(30, 41, 59, 0.95);">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <h3 style="margin: 0; font-size: 1.0rem; color: #f59e0b;"><i class="fa-solid fa-calculator"></i> Báo Cáo Điều Chỉnh Giá Tự Động</h3>
                    <button id="close-adj-modal" style="background: none; border: none; color: var(--text-secondary); cursor: pointer; font-size: 1.1rem;"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <p style="font-size: 0.78rem; color: var(--text-secondary); margin: 0;">Thuật toán tự động quét và phát hiện các sự kiện điều chỉnh giá (Chia cổ tức, chia tách cổ phiếu, phát hành thêm):</p>
                <div style="max-height: 260px; overflow-y: auto; border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; background: rgba(0,0,0,0.2);">
                    <table style="width: 100%; border-collapse: collapse; text-align: left;">
                        <thead>
                            <tr style="background: rgba(255,255,255,0.03); font-size: 0.7rem; color: var(--text-secondary); border-bottom: 1px solid rgba(255,255,255,0.08);">
                                <th style="padding: 8px;">Mã</th>
                                <th style="padding: 8px;">Ngày chia</th>
                                <th style="padding: 8px; text-align: right;">Giá trước chia</th>
                                <th style="padding: 8px; text-align: right;">Lượng điều chỉnh</th>
                                <th style="padding: 8px; text-align: right;">Hệ số &amp; Phương pháp</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml}
                        </tbody>
                    </table>
                </div>
                <div style="display: flex; justify-content: flex-end; margin-top: 8px;">
                    <button id="ok-adj-modal" class="btn primary" style="padding: 8px 20px; font-size: 0.8rem; border-radius: 6px;">Đồng ý &amp; Đóng</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        const closeModal = () => {
            document.body.removeChild(modal);
        };
        
        modal.querySelector('#close-adj-modal').addEventListener('click', closeModal);
        modal.querySelector('#ok-adj-modal').addEventListener('click', closeModal);
    }


    // ==========================================
    // 3. TOÀN BỘ DỮ LIỆU (ALL-IN-ONE BACKUP & RESTORE)
    // ==========================================
    // Export to Excel (All worksheets)
    document.getElementById('export-all-excel-btn').addEventListener('click', async () => {
        try {
            setStatus(allStatus, "Đang gom toàn bộ dữ liệu...");
            
            const booksRows = [];
            const tradesRows = [];
            const pricesRows = [];
            const settingsRows = [
                { "Key": "activeBook", "Value": currentBookId },
                { "Key": "theme", "Value": localStorage.getItem('stockMasterTheme') || 'dark' },
                { "Key": "rrgBenchmark", "Value": localStorage.getItem('rrgBenchmark') || 'VNINDEX' },
                { "Key": "rrgSelectedTickers", "Value": localStorage.getItem('rrgSelectedTickers') || '["HPG"]' },
                { "Key": "rrgTailLength", "Value": localStorage.getItem('rrgTailLength') || '30' },
                { "Key": "rrgCycleType", "Value": localStorage.getItem('rrgCycleType') || 'weekly' }
            ];

            // 1. Trade logs
            for (const book of booksList) {
                booksRows.push({ "Book ID": book.id, "Book Name": book.name });
                let trades = [];
                if (typeof StockDB !== 'undefined') {
                    trades = await StockDB.getTrades(book.id) || [];
                } else {
                    const raw = localStorage.getItem(`stockMasterData_${book.id}`);
                    trades = raw ? JSON.parse(raw) : [];
                }
                trades.forEach(t => {
                    tradesRows.push({
                        "Book ID": book.id,
                        "Tên lệnh": t["Tên lệnh"] || "",
                        "Mã": t["Mã"] || "",
                        "Ngày": t["Ngày"] || "",
                        "Khối lượng": t["Khối lượng"] || 0,
                        "Giá khớp": t["Giá khớp"] || 0,
                        "Ghi chú": t["Ghi chú"] || ""
                    });
                });
            }

            // 2. Prices
            if (typeof StockDB !== 'undefined') {
                const tickers = await StockDB.getAllTickers();
                for (const ticker of tickers) {
                    const prices = await StockDB.getPrices(ticker) || [];
                    prices.forEach(p => {
                        pricesRows.push({
                            "Ticker":    ticker,
                            "Ngày":      p.dateStr || "",
                            "Mở cửa":    p.open   > 0 ? +(p.open   * 1000).toFixed(1) : "",
                            "Cao":       p.high   > 0 ? +(p.high   * 1000).toFixed(1) : "",
                            "Thấp":      p.low    > 0 ? +(p.low    * 1000).toFixed(1) : "",
                            "Đóng cửa": +(p.close * 1000).toFixed(1) || 0,
                            "KL khớp":   p.volume || 0,
                            "Sàn":       p.san || ""
                        });
                    });
                }
            }

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, safeJsonToSheet(booksRows, ["Book ID", "Book Name"]), "Books");
            XLSX.utils.book_append_sheet(wb, safeJsonToSheet(tradesRows, ["Book ID", "Tên lệnh", "Mã", "Ngày", "Khối lượng", "Giá khớp", "Ghi chú"]), "Trades");
            if (pricesRows.length > 0) {
                XLSX.utils.book_append_sheet(wb, safeJsonToSheet(pricesRows, ["Ticker", "Ngày", "Mở cửa", "Cao", "Thấp", "Đóng cửa", "KL khớp", "Sàn"]), "Prices");
            }
            XLSX.utils.book_append_sheet(wb, safeJsonToSheet(settingsRows, ["Key", "Value"]), "Settings");

            XLSX.writeFile(wb, "StockMaster_FullBackup.xlsx");
            setStatus(allStatus, "Đã xuất file Excel toàn bộ dữ liệu!", "success");
        } catch (err) {
            console.error(err);
            setStatus(allStatus, "Lỗi xuất: " + err.message, "error");
        }
    });

    // Export to JSON
    document.getElementById('export-all-json-btn').addEventListener('click', async () => {
        try {
            setStatus(allStatus, "Đang đóng gói file JSON...");
            const allBooksData = {};
            const allAggNotes = {};
            const historicalPrices = {};

            booksList.forEach(book => {
                const stored = localStorage.getItem(`stockMasterData_${book.id}`);
                allBooksData[book.id] = stored ? JSON.parse(stored) : [];
                const storedAggNotes = localStorage.getItem(`stockMasterAggNotes_${book.id}`);
                allAggNotes[book.id] = storedAggNotes ? JSON.parse(storedAggNotes) : {};
            });

            if (typeof StockDB !== 'undefined') {
                const tickers = await StockDB.getAllTickers();
                for (const ticker of tickers) {
                    const prices = await StockDB.getPrices(ticker);
                    historicalPrices[ticker] = prices || [];
                }
            }

            const backupData = {
                version: 3,
                books: booksList,
                activeBook: currentBookId,
                data: allBooksData,
                aggNotes: allAggNotes,
                historicalPrices: historicalPrices,
                currentPrices: currentPrices,
                theme: localStorage.getItem('stockMasterTheme') || 'dark',
                rrgBenchmark: localStorage.getItem('rrgBenchmark') || 'VNINDEX',
                rrgSelectedTickers: localStorage.getItem('rrgSelectedTickers') || '["HPG"]',
                rrgTailLength: localStorage.getItem('rrgTailLength') || '30',
                rrgCycleType: localStorage.getItem('rrgCycleType') || 'weekly',
                timestamp: new Date().toISOString()
            };

            const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const dateStr = new Date().toISOString().slice(0, 10);
            a.download = `StockMaster_FullBackup_${dateStr}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            setStatus(allStatus, "Đã xuất file JSON backup thành công!", "success");
        } catch (err) {
            console.error(err);
            setStatus(allStatus, "Lỗi xuất JSON: " + err.message, "error");
        }
    });

    // Import Excel/JSON
    document.getElementById('import-all-upload').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setStatus(allStatus, `Đang giải nén file khôi phục...`);
        const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
        const reader = new FileReader();

        reader.onload = async (evt) => {
            // Nếu là JSON, evt.target.result đã là string (readAsText);
            // Nếu là Excel, evt.target.result là ArrayBuffer (readAsArrayBuffer).
            try {
                if (isExcel) {
                    const data = new Uint8Array(evt.target.result);
                    const workbook = XLSX.read(data, { type: 'array', cellDates: true });

                    const confirmAllRestore = await window.confirmAsync("Khôi phục toàn bộ dữ liệu từ Excel sẽ GHI ĐÈ mọi thiết lập hiện có bao gồm giao dịch và lịch sử giá. Bạn có chắc chắn?", "Xác nhận khôi phục toàn bộ");
                    if (!confirmAllRestore) {
                        setStatus(allStatus, "Đã hủy khôi phục.");
                        e.target.value = '';
                        return;
                    }

                    // Parse sheets
                    const sheets = workbook.SheetNames;
                    if (!sheets.includes("Books") || !sheets.includes("Trades") || !sheets.includes("Settings")) {
                        // Smart check: If file contains price database instead of backup entries
                        if (isWorkbookPriceData(workbook)) {
                            const confirmRestorePrices = await window.confirmAsync(`Phát hiện file Excel này ("${file.name}") có vẻ chứa dữ liệu giá (cơ sở dữ liệu giá) chứ không phải file khôi phục toàn bộ.\n\nBạn có muốn nhập dữ liệu này vào Cơ Sở Dữ Liệu Giá không?`, "Phát hiện file dữ liệu giá");
                            if (confirmRestorePrices) {
                                await importWorkbookAsPrices(workbook, file.name, allStatus);
                                e.target.value = '';
                                return;
                            }
                        }
                        throw new Error("File Excel không đúng cấu trúc (thiếu tab Books, Trades hoặc Settings)!");
                    }

                    // Reset old database tables & keys
                    for (let i = localStorage.length - 1; i >= 0; i--) {
                        const key = localStorage.key(i);
                        if (key && (key.startsWith('stockMasterData_') || key.startsWith('stockMasterAggNotes_') || key.startsWith('stockMasterHistPrices_'))) {
                            localStorage.removeItem(key);
                        }
                    }
                    if (typeof StockDB !== 'undefined') {
                        const tickers = await StockDB.getAllTickers();
                        for (const tk of tickers) {
                            await StockDB.deletePrices(tk);
                        }
                        for (const b of booksList) {
                            await StockDB.deleteTrades(b.id);
                        }
                    }

                    // Parse Books
                    const booksSheet = workbook.Sheets["Books"];
                    const booksRows = XLSX.utils.sheet_to_json(booksSheet);
                    const newBooks = booksRows.map(row => {
                        const idKey = Object.keys(row).find(k => k.toLowerCase().includes("book id") || k.toLowerCase().includes("ma so") || k.toLowerCase() === "id" || k.toLowerCase().includes("sổ"));
                        const nameKey = Object.keys(row).find(k => k.toLowerCase().includes("book name") || k.toLowerCase().includes("ten so") || k.toLowerCase() === "name" || k.toLowerCase().includes("tên"));
                        return {
                            id: String(row[idKey || "Book ID"] || "").trim(),
                            name: String(row[nameKey || "Book Name"] || "").trim()
                        };
                    }).filter(b => b.id);

                    // Parse Trades
                    const tradesSheet = workbook.Sheets["Trades"];
                    const tradesRows = XLSX.utils.sheet_to_json(tradesSheet);
                    const tradesByBook = {};
                    newBooks.forEach(b => { tradesByBook[b.id] = []; });

                    tradesRows.forEach(row => {
                        const bookIdKey = Object.keys(row).find(k => k.toLowerCase().includes("book id") || k.toLowerCase().includes("ma so") || k.toLowerCase() === "id" || k.toLowerCase().includes("sổ"));
                        const bookId = String(row[bookIdKey || "Book ID"] || "").trim();
                        if (tradesByBook[bookId]) {
                            const typeKey = Object.keys(row).find(k => k.toLowerCase().includes("tên lệnh") || k.toLowerCase().includes("loại") || k.toLowerCase() === "type" || k.toLowerCase().includes("lenh"));
                            const tickerKey = Object.keys(row).find(k => k.toLowerCase() === "mã" || k.toLowerCase().includes("ticker") || k.toLowerCase().includes("symbol") || k.toLowerCase().includes("cổ phiếu"));
                            const dateKey = Object.keys(row).find(k => k.toLowerCase().includes("ngày") || k.toLowerCase() === "date" || k.toLowerCase() === "time");
                            const volKey = Object.keys(row).find(k => k.toLowerCase().includes("khối lượng") || k.toLowerCase() === "volume" || k.toLowerCase() === "qty" || k.toLowerCase() === "vol");
                            const priceKey = Object.keys(row).find(k => k.toLowerCase().includes("giá") || k.toLowerCase() === "price");
                            const noteKey = Object.keys(row).find(k => k.toLowerCase().includes("ghi chú") || k.toLowerCase() === "note" || k.toLowerCase() === "remarks");

                            tradesByBook[bookId].push({
                                "Tên lệnh": String(row[typeKey || "Tên lệnh"] || "").trim(),
                                "Mã": String(row[tickerKey || "Mã"] || "").trim().toUpperCase(),
                                "Ngày": formatExcelDateStr(row[dateKey || "Ngày"]),
                                "Khối lượng": parseExcelNum(row[volKey || "Khối lượng"]),
                                "Giá khớp": parseExcelNum(row[priceKey || "Giá khớp"]),
                                "Ghi chú": String(row[noteKey || "Ghi chú"] || "").trim()
                            });
                        }
                    });

                    // Parse Settings
                    let activeBookVal = newBooks[0]?.id || 'default';
                    let rrgBenchmarkVal = 'VNINDEX';
                    let rrgSelectedTickersVal = '["HPG"]';
                    let rrgTailLengthVal = '30';
                    let rrgCycleTypeVal = 'weekly';
                    const settingsSheet = workbook.Sheets["Settings"];
                    const settingsRows = XLSX.utils.sheet_to_json(settingsSheet);
                    settingsRows.forEach(row => {
                        const key = String(row["Key"] || "").trim();
                        const val = String(row["Value"] || "").trim();
                        if (key === 'activeBook') activeBookVal = val;
                        if (key === 'rrgBenchmark') rrgBenchmarkVal = val;
                        if (key === 'rrgSelectedTickers') rrgSelectedTickersVal = val;
                        if (key === 'rrgTailLength') rrgTailLengthVal = val;
                        if (key === 'rrgCycleType') rrgCycleTypeVal = val;
                    });

                    // Parse Prices sheet (if available)
                    let totalPricesLines = 0;
                    if (sheets.includes("Prices") && typeof StockDB !== 'undefined') {
                        const pricesSheet = workbook.Sheets["Prices"];
                        const pricesRows = XLSX.utils.sheet_to_json(pricesSheet);
                        const groupedPrices = {};

                        pricesRows.forEach(row => {
                             const keys = Object.keys(row);
                             const tickerKey = keys.find(k => k.toLowerCase() === "ticker" || k.toLowerCase() === "symbol" || k.toLowerCase().includes("mã") || k.toLowerCase().includes("ma"));
                             const dateKey = keys.find(k => k.toLowerCase().includes("ngày") || k.toLowerCase() === "date" || k.toLowerCase() === "time");
                             const closeKey = keys.find(k => k.toLowerCase().includes("đóng cửa") || k.toLowerCase().includes("close") || k.toLowerCase().includes("lan cuoi") || k.toLowerCase().includes("giá") || k.toLowerCase().includes("gia"));
                             const openKey  = keys.find(k => k.toLowerCase().includes("mở cửa") || k.toLowerCase() === "open" || k.toLowerCase().includes("mo cua"));
                             const highKey  = keys.find(k => k.toLowerCase() === "cao" || k.toLowerCase() === "high" || k.toLowerCase().includes("cao nhat"));
                             const lowKey   = keys.find(k => k.toLowerCase() === "thấp" || k.toLowerCase() === "low" || k.toLowerCase().includes("thap nhat"));
                             const volKey = keys.find(k => k.toLowerCase().includes("kl khớp") || k.toLowerCase().includes("kl khóp") || k.toLowerCase().includes("kl khop") || k.toLowerCase().includes("khối lượng") || k.toLowerCase() === "volume" || k.toLowerCase() === "kl" || k.toLowerCase().includes("giao dịch"));
                             const sanKey = keys.find(k => k.toLowerCase() === "sàn" || k.toLowerCase() === "san" || k.toLowerCase() === "exchange" || k.toLowerCase() === "market");

                             const ticker = String(row[tickerKey] || "").toUpperCase().trim();
                             if (!ticker) return;

                             let rawDate = row[dateKey];
                             if (rawDate === undefined || rawDate === null || rawDate === "") return;
                             if (typeof rawDate === 'string') {
                                 rawDate = rawDate.split(' ')[0].split('T')[0];
                             }

                             const dateIso = formatExcelDateStr(rawDate);
                             if (!dateIso) return;
                             const parts = dateIso.split('-');
                             const dateVal = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
                             const dateStr = `${parts[2]}/${parts[1]}/${parts[0]}`;

                             let close = parseExcelNum(row[closeKey]);
                             if (close <= 0) return;
                             let adjusted = close;
                             
                             const isIndex = ticker.endsWith('INDEX') || ticker === 'VNINDEX' || ticker === 'HN-INDEX' || ticker === 'HNX-INDEX' || ticker === 'VN30INDEX' || ticker === 'HNX';
                             if (close >= 1000 || isIndex) close /= 1000;
                             if (adjusted >= 1000 || isIndex) adjusted /= 1000;

                             let open = 0, high = 0, low = 0;
                             if (openKey) { open = parseExcelNum(row[openKey]); if (open >= 1000 || isIndex) open /= 1000; }
                             if (highKey) { high = parseExcelNum(row[highKey]); if (high >= 1000 || isIndex) high /= 1000; }
                             if (lowKey)  { low  = parseExcelNum(row[lowKey]);  if (low  >= 1000 || isIndex) low  /= 1000; }

                             const volume = parseExcelNum(row[volKey]);
                             let san = sanKey ? String(row[sanKey] || "").trim().toUpperCase() : "";
                             if (!san) {
                                 if (ticker === 'VNINDEX') san = 'HOSE';
                                 else if (ticker === 'HN-INDEX' || ticker === 'HNX-INDEX') san = 'HNX';
                             }

                             if (!groupedPrices[ticker]) groupedPrices[ticker] = [];
                             groupedPrices[ticker].push({
                                 dateVal: dateVal.getTime(),
                                 dateStr,
                                 open,
                                 high,
                                 low,
                                 close,
                                 adjusted,
                                 change: "",
                                 volume,
                                  san
                             });
                         });

                        for (const [tk, prices] of Object.entries(groupedPrices)) {
                            // Sort descending
                            prices.sort((a, b) => b.dateVal - a.dateVal);
                             for (let i = 0; i < prices.length; i++) {
                                 const currentItem = prices[i];
                                 const prevItem = prices[i + 1];
                                 if (prevItem && prevItem.close > 0) {
                                     const diff = currentItem.close - prevItem.close;
                                     const pct = (diff / prevItem.close) * 100;
                                     const sign = diff > 0 ? "+" : "";
                                     const tkUpper = String(tk).toUpperCase().trim();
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
                            await StockDB.savePrices(tk, prices);
                            totalPricesLines += prices.length;
                        }
                    }

                    // Save structures
                    booksList = newBooks;
                    currentBookId = activeBookVal;
                    localStorage.setItem('stockMasterBooks', JSON.stringify(booksList));
                    localStorage.setItem('stockMasterActiveBook', currentBookId);
                    localStorage.setItem('rrgBenchmark', rrgBenchmarkVal);
                    localStorage.setItem('rrgSelectedTickers', rrgSelectedTickersVal);
                    localStorage.setItem('rrgTailLength', rrgTailLengthVal);
                    localStorage.setItem('rrgCycleType', rrgCycleTypeVal);

                    for (const [bookId, trades] of Object.entries(tradesByBook)) {
                        localStorage.setItem(`stockMasterData_${bookId}`, JSON.stringify(trades));
                        if (typeof StockDB !== 'undefined') {
                            await StockDB.saveTrades(bookId, trades);
                        }
                    }

                    if (typeof StockDB !== 'undefined') {
                        await StockDB.saveTrades('__metadata__', {
                            booksList: booksList,
                            currentBookId: currentBookId,
                            currentPrices: currentPrices,
                            excludedTickers: excludedTickers,
                            updatedAt: new Date().toISOString()
                        });
                    }

                    setStatus(allStatus, "Khôi phục dữ liệu Excel thành công!", "success");
                    alert("Khôi phục toàn bộ dữ liệu thành công!");
                } else {
                    // JSON restore logic
                    const parsed = JSON.parse(evt.target.result);
                    if ((parsed.version === 2 || parsed.version === 3) && parsed.books && parsed.data) {
                        const confirmJsonRestore = await window.confirmAsync(`Khôi phục từ file JSON chứa ${parsed.books.length} sổ lệnh. Đồng ý ghi đè toàn bộ dữ liệu?`, "Xác nhận khôi phục JSON");
                        if (!confirmJsonRestore) {
                            setStatus(allStatus, "Đã hủy khôi phục.");
                            e.target.value = '';
                            return;
                        }

                        // Wipe
                        for (let i = localStorage.length - 1; i >= 0; i--) {
                            const key = localStorage.key(i);
                            if (key && (key.startsWith('stockMasterData_') || key.startsWith('stockMasterAggNotes_') || key.startsWith('stockMasterHistPrices_'))) {
                                localStorage.removeItem(key);
                            }
                        }
                        if (typeof StockDB !== 'undefined') {
                            const tickers = await StockDB.getAllTickers();
                            for (const tk of tickers) {
                                await StockDB.deletePrices(tk);
                            }
                        }

                        // Restore trades
                        booksList = parsed.books;
                        currentBookId = parsed.activeBook || parsed.books[0]?.id || 'default';
                        localStorage.setItem('stockMasterBooks', JSON.stringify(booksList));
                        localStorage.setItem('stockMasterActiveBook', currentBookId);
                        
                        for (const [bookId, trades] of Object.entries(parsed.data)) {
                            try {
                                localStorage.setItem(`stockMasterData_${bookId}`, JSON.stringify(trades));
                            } catch (e) {
                                console.warn("Dung lượng LocalStorage đầy khi khôi phục sổ " + bookId, e);
                            }
                            if (typeof StockDB !== 'undefined') {
                                await StockDB.saveTrades(bookId, trades);
                            }
                        }

                        if (typeof StockDB !== 'undefined') {
                            await StockDB.saveTrades('__metadata__', {
                                booksList: booksList,
                                currentBookId: currentBookId,
                                currentPrices: currentPrices,
                                excludedTickers: excludedTickers,
                                updatedAt: new Date().toISOString()
                            });
                        }

                        // Restore historical prices
                        if (parsed.version === 3 && parsed.historicalPrices && typeof StockDB !== 'undefined') {
                            for (const [tk, prices] of Object.entries(parsed.historicalPrices)) {
                                await StockDB.savePrices(tk, prices);
                            }
                        }

                        // Restore RRG settings if present in JSON backup
                        if (parsed.rrgBenchmark) localStorage.setItem('rrgBenchmark', parsed.rrgBenchmark);
                        if (parsed.rrgSelectedTickers) {
                            localStorage.setItem('rrgSelectedTickers', typeof parsed.rrgSelectedTickers === 'string' ? parsed.rrgSelectedTickers : JSON.stringify(parsed.rrgSelectedTickers));
                        }
                        if (parsed.rrgTailLength) localStorage.setItem('rrgTailLength', parsed.rrgTailLength);
                        if (parsed.rrgCycleType) localStorage.setItem('rrgCycleType', parsed.rrgCycleType);

                        setStatus(allStatus, "Khôi phục dữ liệu JSON thành công!", "success");
                        alert("Khôi phục toàn bộ dữ liệu JSON thành công!");
                    } else {
                        throw new Error("File backup JSON không đúng cấu trúc!");
                    }
                }

                // Global updates
                if (typeof loadDataFromStorage === 'function') {
                    await loadDataFromStorage();
                }
                if (typeof preloadPriceCache === 'function') {
                    await preloadPriceCache();
                }
                if (typeof renderBookSelect === 'function') {
                    renderBookSelect();
                }
                if (typeof processData === 'function') {
                    await processData(globalTradeData);
                }
            } catch (err) {
                console.error(err);
                setStatus(allStatus, "Lỗi khôi phục: " + err.message, "error");
                alert("Lỗi khôi phục: " + err.message);
            }
            e.target.value = '';
        };
        // Dùng đúng mode đọc theo loại file:
        // - Excel cần ArrayBuffer để XLSX.read() xử lý binary
        // - JSON cần Text để JSON.parse() nhận string hợp lệ
        if (isExcel) {
            reader.readAsArrayBuffer(file);
        } else {
            reader.readAsText(file, 'utf-8');
        }
    });

    // 1. Xóa Sổ Lệnh & Giao Dịch
    document.getElementById('clear-trades-btn')?.addEventListener('click', async () => {
        const confirmClearTrades = await window.confirmAsync("CẢNH BÁO: Bạn có chắc chắn muốn xóa TOÀN BỘ lệnh giao dịch trong TẤT CẢ các sổ lệnh? Hành động này không thể hoàn tác!", "Cảnh báo xóa sổ lệnh");
        if (confirmClearTrades) {
            setStatus(tradesStatus, "Đang xóa dữ liệu sổ lệnh...");
            try {
                for (const book of booksList) {
                    localStorage.removeItem(`stockMasterData_${book.id}`);
                    localStorage.removeItem(`stockMasterAggNotes_${book.id}`);
                    if (typeof StockDB !== 'undefined') {
                        await StockDB.deleteTrades(book.id);
                    }
                }
                globalTradeData = [];
                saveDataToStorage();
                if (typeof processData === 'function') {
                    await processData(globalTradeData);
                }
                setStatus(tradesStatus, "Đã xóa toàn bộ sổ lệnh & giao dịch thành công!", "success");
                alert("Đã xóa toàn bộ sổ lệnh & giao dịch thành công!");
            } catch (err) {
                console.error(err);
                setStatus(tradesStatus, "Lỗi khi xóa: " + err.message, "error");
            }
        }
    });

    // 2. Xóa Lịch Sử Giá
    document.getElementById('clear-prices-btn')?.addEventListener('click', async () => {
        const confirmClearPrices = await window.confirmAsync("CẢNH BÁO: Bạn có chắc muốn XÓA SẠCH toàn bộ lịch sử giá lưu trữ trong cơ sở dữ liệu?", "Cảnh báo xóa giá");
        if (confirmClearPrices) {
            setStatus(pricesStatus, "Đang xóa dữ liệu lịch sử giá...");
            try {
                if (typeof StockDB !== 'undefined') {
                    const tickers = await StockDB.getAllTickers();
                    for (const tk of tickers) {
                        await StockDB.deletePrices(tk);
                    }
                }
                historicalPricesCache = {};
                currentPrices = {};
                localStorage.setItem('stockMasterCurrentPrices', '{}');
                
                if (typeof processData === 'function') {
                    await processData(globalTradeData);
                }
                setStatus(pricesStatus, "Đã xóa toàn bộ lịch sử giá thành công!", "success");
                alert("Đã xóa toàn bộ dữ liệu lịch sử giá thành công!");
            } catch (err) {
                console.error(err);
                setStatus(pricesStatus, "Lỗi khi xóa giá: " + err.message, "error");
            }
        }
    });

    // 3. Xóa Toàn Bộ Dữ Liệu Ứng Dụng (Reset hệ thống)
    document.getElementById('clear-all-data-btn')?.addEventListener('click', async () => {
        const confirmClearAll = await window.confirmAsync("CẢNH BÁO NGUY HIỂM: Hành động này sẽ xóa sạch TOÀN BỘ dữ liệu bao gồm mọi sổ lệnh, tất cả lịch sử giao dịch và toàn bộ dữ liệu giá lịch sử trong IndexedDB của phần mềm. Ứng dụng sẽ tự động tải lại về trạng thái mặc định ban đầu. Bạn có muốn tiếp tục?", "Cảnh báo Reset Hệ Thống");
        if (confirmClearAll) {
            setStatus(allStatus, "Đang reset toàn bộ dữ liệu hệ thống...");
            localStorage.clear();
            
            if (typeof StockDB !== 'undefined') {
                StockDB.close();
            }
            if (typeof priceDBInstance !== 'undefined' && priceDBInstance) {
                priceDBInstance.close();
            }
            if (typeof fileDBInstance !== 'undefined' && fileDBInstance) {
                fileDBInstance.close();
            }

            const req1 = indexedDB.deleteDatabase('StockMasterDB');
            const req2 = indexedDB.deleteDatabase('StockMasterLinkedFileDB');
            const req3 = indexedDB.deleteDatabase('StockMasterHistPricesDB');

            let completed = 0;
            const checkReload = () => {
                completed++;
                if (completed === 3) {
                    alert("Đã reset toàn bộ dữ liệu hệ thống! Trình duyệt sẽ tự động tải lại.");
                    location.reload();
                }
            };
            req1.onsuccess = checkReload; req1.onerror = checkReload;
            req2.onsuccess = checkReload; req2.onerror = checkReload;
            req3.onsuccess = checkReload; req3.onerror = checkReload;
        }
    });

    // 4. Khôi phục từ sao lưu tự động IndexedDB
    document.getElementById('restore-auto-backup-btn')?.addEventListener('click', async () => {
        if (typeof StockDB === 'undefined' || typeof StockDB.getLatestAutoBackup !== 'function') {
            alert("Hệ thống không hỗ trợ sao lưu tự động trên trình duyệt hiện tại.");
            return;
        }

        try {
            setStatus(allStatus, "Đang kiểm tra bản sao lưu tự động...");
            const latest = await StockDB.getLatestAutoBackup();
            if (!latest) {
                setStatus(allStatus, "Không tìm thấy bản sao lưu tự động nào.", "error");
                alert("Không tìm thấy dữ liệu sao lưu tự động nào trong IndexedDB.");
                return;
            }

            const backupTime = new Date(latest.timestamp).toLocaleString('vi-VN');
            const conf = await window.confirmAsync(`Phát hiện bản sao lưu tự động lưu ngày: ${backupTime}.\nKhôi phục dữ liệu này sẽ GHI ĐÈ toàn bộ sổ giao dịch và cấu hình hiện tại của bạn.\n\nBạn có muốn tiếp tục?`, "Khôi phục sao lưu tự động");
            if (!conf) {
                setStatus(allStatus, "Đã hủy khôi phục.");
                return;
            }

            setStatus(allStatus, "Đang giải nén và khôi phục dữ liệu...");
            
            // Restore books list and active status
            if (latest.books) {
                localStorage.setItem('stockMasterBooks', JSON.stringify(latest.books));
            }
            if (latest.activeBook) {
                localStorage.setItem('stockMasterActiveBook', latest.activeBook);
            }
            if (latest.currentPrices) {
                localStorage.setItem('stockMasterCurrentPrices', JSON.stringify(latest.currentPrices));
            }
            if (latest.theme) {
                localStorage.setItem('stockMasterTheme', latest.theme);
            }

            // Restore book trades and notes
            if (latest.data) {
                for (const bookId of Object.keys(latest.data)) {
                    const trades = latest.data[bookId] || [];
                    try {
                        localStorage.setItem(`stockMasterData_${bookId}`, JSON.stringify(trades));
                    } catch (e) {
                        console.warn("Dung lượng LocalStorage đầy khi khôi phục tự động " + bookId, e);
                    }
                    if (typeof StockDB !== 'undefined') {
                        await StockDB.saveTrades(bookId, trades);
                    }
                }
            }
            if (latest.aggNotes) {
                for (const bookId of Object.keys(latest.aggNotes)) {
                    const notes = latest.aggNotes[bookId] || {};
                    localStorage.setItem(`stockMasterAggNotes_${bookId}`, JSON.stringify(notes));
                }
            }

            // Invalidate ratings cache
            if (typeof clearRatingsCache === 'function') {
                clearRatingsCache();
            }

            // Invalidate interface
            if (typeof loadDataFromStorage === 'function') {
                await loadDataFromStorage();
            }
            if (typeof preloadPriceCache === 'function') {
                await preloadPriceCache();
            }
            if (typeof renderBookSelect === 'function') {
                renderBookSelect();
            }
            if (typeof processData === 'function') {
                await processData(globalTradeData);
            }

            setStatus(allStatus, "Khôi phục dữ liệu tự động thành công!", "success");
            alert("Khôi phục toàn bộ dữ liệu từ bản sao lưu tự động thành công!");
        } catch (err) {
            console.error(err);
            setStatus(allStatus, "Lỗi khôi phục: " + err.message, "error");
            alert("Lỗi khôi phục: " + err.message);
        }
    });

    // --- Local Database File Sync Setup ---
    if (typeof StockDB !== 'undefined' && typeof StockDB.initLinkedFile === 'function') {
        StockDB.initLinkedFile();

        const btnLink = document.getElementById('link-db-file-btn');
        const btnUnlink = document.getElementById('unlink-db-file-btn');
        const btnSync = document.getElementById('sync-now-db-btn');

        if (btnLink) {
            btnLink.addEventListener('click', async () => {
                await StockDB.handleLinkFile();
            });
        }

        if (btnUnlink) {
            btnUnlink.addEventListener('click', async () => {
                await StockDB.handleUnlinkFile();
            });
        }

        if (btnSync) {
            btnSync.addEventListener('click', async () => {
                await StockDB.handleSyncNow();
            });
        }
    }

});
