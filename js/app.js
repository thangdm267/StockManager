// ===== ENTRY POINT & MAIN EVENT HANDLERS =====

document.addEventListener('DOMContentLoaded', async () => {
    // Khởi tạo và tự động đồng bộ hóa toàn bộ dữ liệu từ File Database cục bộ đã liên kết (nếu có)
    if (typeof StockDB !== 'undefined' && typeof StockDB.initLinkedFile === 'function') {
        try {
            await StockDB.initLinkedFile();
        } catch (e) {
            console.warn("Lỗi khi tự động tải file database cục bộ đã liên kết:", e);
        }
    }

    // Khởi tạo IndexedDB và chạy Migration tự động từ localStorage nếu có
    try {
        if (typeof initPriceDatabase === 'function') {
            await initPriceDatabase();
        }
    } catch (e) {
        console.error("Lỗi khởi tạo database giá:", e);
    }

    if (typeof StockDB !== 'undefined') {
        try {
            await migrateLocalStorageToIndexedDB();
            
            // Check if we are on a page that actually needs price database loading and RRG (Dashboard does not need this)
            const isPricesOrIntelPage = window.location.pathname.includes('prices.html') || 
                                        window.location.pathname.includes('intelligence.html') ||
                                        !!document.getElementById('price-db-stored-tbody') ||
                                        !!document.getElementById('rrg-canvas');
            
            if (isPricesOrIntelPage) {
                await preloadPriceCache();

                // Khởi tạo các cấu phần hiển thị dữ liệu giá & RRG trên UI
                if (typeof updatePriceDbHoldingSelect === 'function') {
                    updatePriceDbHoldingSelect();
                }
                if (typeof renderPriceDbStoredList === 'function') {
                    await renderPriceDbStoredList();
                }
                if (typeof renderPriceDbDetailTable === 'function') {
                    await renderPriceDbDetailTable();
                }
                if (typeof initRRG === 'function') {
                    initRRG();
                }
                // Refresh recommendations and ratings once historical price cache is loaded
                if (typeof populateTodayBacktestRecommendations === 'function') {
                    populateTodayBacktestRecommendations();
                }
                if (typeof populateHoldingsBacktestRecommendations === 'function') {
                    populateHoldingsBacktestRecommendations();
                }
                if (typeof renderStockRatingsTable === 'function') {
                    renderStockRatingsTable();
                }
            }
        } catch (e) {
            console.error("Lỗi khởi tạo IndexedDB hoặc migration:", e);
        }
    }
    
    initChart();
    await loadDataFromStorage();
    initNumericInputsFormatting();
    initScoringWeightsPanel();

    // Setup Risk Tabs
    const riskTabs = document.querySelectorAll('.risk-tab');
    riskTabs.forEach(tab => {
        tab.addEventListener('click', async () => {
            riskTabs.forEach(t => {
                t.classList.remove('active');
                t.style.background = 'transparent';
                t.style.borderColor = 'var(--border-color)';
                t.style.color = 'var(--text-secondary)';
            });
            tab.classList.add('active');
            tab.style.background = 'rgba(59, 130, 246, 0.2)';
            tab.style.borderColor = '#3b82f6';
            tab.style.color = '#fff';

            const timeframe = tab.dataset.timeframe;
            if (typeof renderPortfolioRisks === 'function') {
                await renderPortfolioRisks(timeframe);
            }
        });
    });

    // Date filter buttons
    document.querySelectorAll('.date-filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const range = btn.dataset.range;
            document.querySelectorAll('.date-filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const fromInput = document.getElementById('filter-date-from');
            const toInput = document.getElementById('filter-date-to');
            if (range === 'custom') {
                fromInput.style.display = 'inline-block';
                toInput.style.display = 'inline-block';
            } else {
                fromInput.style.display = 'none';
                toInput.style.display = 'none';
            }
            currentDateFilter = range;
            processData(globalTradeData);
        });
    });

    // Sync UI with the initial currentDateFilter configuration to avoid cache/hardcode issues
    document.querySelectorAll('.date-filter-btn').forEach(btn => {
        if (btn.dataset.range) {
            if (btn.dataset.range === currentDateFilter) {
                btn.classList.add('active');
                const fromInput = document.getElementById('filter-date-from');
                const toInput = document.getElementById('filter-date-to');
                if (currentDateFilter === 'custom') {
                    if (fromInput) fromInput.style.display = 'inline-block';
                    if (toInput) toInput.style.display = 'inline-block';
                } else {
                    if (fromInput) fromInput.style.display = 'none';
                    if (toInput) toInput.style.display = 'none';
                }
            } else {
                btn.classList.remove('active');
            }
        }
    });

    document.getElementById('filter-date-from')?.addEventListener('change', () => {
        if (currentDateFilter === 'custom') processData(globalTradeData);
    });
    document.getElementById('filter-date-to')?.addEventListener('change', () => {
        if (currentDateFilter === 'custom') processData(globalTradeData);
    });

    // Event listeners cho Sổ Giao Dịch
    const bookSelect = document.getElementById('book-select');
    if (bookSelect) {
        bookSelect.addEventListener('change', async (e) => {
            currentBookId = e.target.value;
            localStorage.setItem('stockMasterActiveBook', currentBookId);
            localStorage.setItem('stockMasterCurrentBook', currentBookId);
            
            // Đồng bộ cấu hình sổ hoạt động mới sang __metadata__ IndexedDB và lưu xuống file cục bộ ngay lập tức
            if (typeof StockDB !== 'undefined') {
                try {
                    await StockDB.saveTrades('__metadata__', {
                        booksList: booksList,
                        currentBookId: currentBookId,
                        currentPrices: currentPrices,
                        excludedTickers: excludedTickers,
                        updatedAt: new Date().toISOString()
                    });
                    if (typeof StockDB.writeDataToLinkedFile === 'function') {
                        await StockDB.writeDataToLinkedFile();
                    }
                } catch (err) {
                    console.error("Lỗi đồng bộ cấu hình active book:", err);
                }
            }

            // Reload lại trang để mọi component, charts, tables, và diagnostics đồng bộ hoàn hảo
            window.location.reload();
        });
    }

    const bookModal = document.getElementById('book-modal');
    const addBookBtn = document.getElementById('add-book-btn');
    const closeBookModal = document.getElementById('close-book-modal');
    const cancelBookBtn = document.getElementById('cancel-book-btn');
    const bookForm = document.getElementById('book-form');
    const bookNameInput = document.getElementById('book-name-input');

    if (addBookBtn) {
        addBookBtn.addEventListener('click', () => {
            editingBookId = null;
            bookNameInput.value = '';
            const capInput = document.getElementById('book-capital-input');
            if (capInput) capInput.value = '';
            bookModal.querySelector('.modal-header h2').innerHTML = '<i class="fa-solid fa-folder-plus"></i> Tạo Sổ Giao Dịch Mới';
            bookForm.querySelector('button[type="submit"]').innerHTML = '<i class="fa-solid fa-check"></i> Tạo Sổ';
            bookModal.classList.remove('hidden');
            bookNameInput.focus();
        });
    }

    const editBookBtn = document.getElementById('edit-book-btn');
    if (editBookBtn) {
        editBookBtn.addEventListener('click', () => {
            const currentBookObj = booksList.find(b => b.id === currentBookId);
            if (!currentBookObj) return;

            editingBookId = currentBookId;
            bookNameInput.value = currentBookObj.name;
            const capInput = document.getElementById('book-capital-input');
            if (capInput) capInput.value = currentBookObj.capital || 100000000;
            bookModal.querySelector('.modal-header h2').innerHTML = '<i class="fa-solid fa-pen-to-square"></i> Chỉnh Sửa Tên Sổ';
            bookForm.querySelector('button[type="submit"]').innerHTML = '<i class="fa-solid fa-check"></i> Lưu Thay Đổi';
            bookModal.classList.remove('hidden');
            bookNameInput.focus();
        });
    }

    const hideBookModal = () => bookModal.classList.add('hidden');
    if (closeBookModal) closeBookModal.addEventListener('click', hideBookModal);
    if (cancelBookBtn) cancelBookBtn.addEventListener('click', hideBookModal);

    if (bookForm) {
        bookForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = bookNameInput.value.trim();
            if (!name) return;
            const capInput = document.getElementById('book-capital-input');
            const capitalVal = capInput ? (parseFloat(capInput.value) || 100000000) : 100000000;

            if (editingBookId === null) {
                // Tạo sổ mới
                const newId = 'book_' + Date.now();
                booksList.push({ id: newId, name: name, capital: capitalVal });
                currentBookId = newId;
                if (typeof globalTradeData !== 'undefined') {
                    globalTradeData = [];
                }
            } else {
                // Chỉnh sửa sổ cũ
                const idx = booksList.findIndex(b => b.id === editingBookId);
                if (idx > -1) {
                    booksList[idx].name = name;
                    booksList[idx].capital = capitalVal;
                }
            }

            await saveDataToStorage();
            if (typeof StockDB !== 'undefined' && typeof StockDB.writeDataToLinkedFile === 'function') {
                await StockDB.writeDataToLinkedFile();
            }
            window.location.reload();
        });
    }

    const deleteBookBtn = document.getElementById('delete-book-btn');
    if (deleteBookBtn) {
        deleteBookBtn.addEventListener('click', async () => {
            if (booksList.length <= 1) {
                alert("Không thể xóa sổ giao dịch duy nhất!");
                return;
            }
            const currentBookObj = booksList.find(b => b.id === currentBookId);
            const bookName = currentBookObj ? currentBookObj.name : '';
            if (confirm(`Bạn có chắc chắn muốn xóa sổ giao dịch "${bookName}"? Toàn bộ dữ liệu của sổ này sẽ bị xóa vĩnh viễn!`)) {
                localStorage.removeItem(`stockMasterData_${currentBookId}`);
                localStorage.removeItem(`stockMasterAggNotes_${currentBookId}`);
                localStorage.removeItem(`stockMasterExcluded_${currentBookId}`);
                
                // Cũng xóa khỏi IndexedDB
                if (typeof StockDB !== 'undefined') {
                    try {
                        await StockDB.deleteTrades(currentBookId);
                    } catch (e) {
                        console.error("Lỗi xóa sổ lệnh khỏi IndexedDB:", e);
                    }
                }

                booksList = booksList.filter(b => b.id !== currentBookId);
                const deletedId = currentBookId;
                currentBookId = booksList[0].id;

                // Chỉ lưu cấu hình hệ thống (metadata) và danh sách sổ lệnh, TUYỆT ĐỐI không lưu đè globalTradeData cũ lên sổ mới
                localStorage.setItem('stockMasterBooks', JSON.stringify(booksList));
                localStorage.setItem('stockMasterActiveBook', currentBookId);
                
                if (typeof StockDB !== 'undefined') {
                    try {
                        await StockDB.saveTrades('__metadata__', {
                            booksList: booksList,
                            currentBookId: currentBookId,
                            currentPrices: currentPrices,
                            excludedTickers: excludedTickers,
                            updatedAt: new Date().toISOString()
                        });
                    } catch (e) {
                        console.error("Lỗi đồng bộ cấu hình khi xóa sổ lệnh:", e);
                    }
                    if (typeof StockDB.writeDataToLinkedFile === 'function') {
                        await StockDB.writeDataToLinkedFile();
                    }
                }
                window.location.reload();
            }
        });
    }

    // Đánh giá hàng loạt toàn bộ lệnh cũ
    const btnEvaluateAllPast = document.getElementById('btn-evaluate-all-past');
    if (btnEvaluateAllPast) {
        btnEvaluateAllPast.addEventListener('click', async () => {
            if (confirm("Hệ thống sẽ quét toàn bộ danh sách giao dịch Mua/Bán và tự động Ghi Đè đánh giá kỹ thuật (RRG, RSI, đỉnh/đáy) mới vào phần Ghi chú. Bạn có chắc chắn muốn thực hiện?")) {
                
                // If price cache is not preloaded (because we are on Dashboard and optimized it), load it on-demand
                const isCacheEmpty = typeof historicalPricesCache === 'undefined' || Object.keys(historicalPricesCache).length === 0;
                if (isCacheEmpty && typeof preloadHistoricalPricesCache === 'function') {
                    const originalText = btnEvaluateAllPast.innerHTML;
                    btnEvaluateAllPast.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu giá...';
                    btnEvaluateAllPast.disabled = true;
                    try {
                        await preloadHistoricalPricesCache();
                    } catch (e) {
                        console.error("Lỗi tải giá lịch sử đệm:", e);
                    }
                    btnEvaluateAllPast.innerHTML = originalText;
                    btnEvaluateAllPast.disabled = false;
                }

                let updatedCount = 0;
                globalTradeData.forEach(trade => {
                    const type = trade["Tên lệnh"];
                    const isStock = (type === 'Mua' || type === 'Bán');
                    if (!isStock) return;
                    
                    const ticker = trade["Mã"];
                    const date = trade["Ngày"];
                    const price = trade["Giá khớp"];
                    
                    const evalNote = generateOrderEvaluationNote(trade, ticker, date, type, price);
                    if (evalNote) {
                        trade["Ghi chú"] = evalNote;
                        updatedCount++;
                    }
                });
                
                if (updatedCount > 0) {
                    saveDataToStorage();
                    processData(globalTradeData);
                    const swBody = document.getElementById('scoring-weights-body');
                    if (swBody && swBody.style.display !== 'none') renderScoringStats();
                    alert("Đã cập nhật và ghi đè đánh giá thành công cho " + updatedCount + " lệnh cũ!");
                } else {
                    alert("Không có lệnh cũ nào được cập nhật đánh giá (hoặc không đủ dữ liệu lịch sử giá).");
                }
            }
        });
    }

    const fileInput = document.getElementById('excel-upload');
    const fileNameDisplay = document.getElementById('file-name');

    // Chuyển đổi chế độ xem
    const tabDetails = document.getElementById('tab-details');
    const tabAggregated = document.getElementById('tab-aggregated');
    const tabTaxfee = document.getElementById('tab-taxfee');
    const tabDividend = document.getElementById('tab-dividend');

    const tabsList = [
        { btn: tabDetails, mode: 'details' },
        { btn: tabAggregated, mode: 'aggregated' },
        { btn: tabTaxfee, mode: 'Thuế phí' },
        { btn: tabDividend, mode: 'Cổ tức' }
    ];

    tabsList.forEach(item => {
        if (item.btn) {
            item.btn.addEventListener('click', () => {
                currentViewMode = item.mode;
                tabsList.forEach(t => t.btn && t.btn.classList.remove('active'));
                item.btn.classList.add('active');
                currentSort = { col: null, asc: true };
                currentPage = 1;
                processData(globalTradeData);
            });
        }
    });

    const tradeTypeSelect = document.getElementById('trade-type');
    if (tradeTypeSelect) {
        tradeTypeSelect.addEventListener('change', updateModalFormFields);
    }

    const modal = document.getElementById('trade-modal');
    document.getElementById('add-trade-btn')?.addEventListener('click', () => {
        editingIndex = -1;
        document.getElementById('trade-form')?.reset();
        const volInput = document.getElementById('trade-volume');
        if (volInput) volInput.value = '100';
        const headerTitle = document.querySelector('.modal-header h2');
        if (headerTitle) {
            headerTitle.innerHTML = '<i class="fa-solid fa-pen-to-square"></i> Thêm Giao Dịch Mới';
        }

        if (['Thuế phí', 'Cổ tức'].includes(currentViewMode)) {
            tradeTypeSelect.value = currentViewMode;
        } else {
            tradeTypeSelect.value = 'Mua';
        }

        updateModalFormFields();
        modal?.classList.remove('hidden');
    });
    document.getElementById('close-modal')?.addEventListener('click', () => modal?.classList.add('hidden'));

    // Tự động gợi ý ghi chú đánh giá giao dịch
    const btnAutoNote = document.getElementById('btn-auto-note');
    if (btnAutoNote) {
        btnAutoNote.addEventListener('click', () => {
            const ticker = document.getElementById('trade-ticker').value;
            const date = document.getElementById('trade-date').value;
            const type = document.getElementById('trade-type').value;
            const price = typeof parseExcelNum === 'function' ? parseExcelNum(document.getElementById('trade-price').value) : parseFloat(document.getElementById('trade-price').value);
            
            const noteInput = document.getElementById('trade-note');
            if (ticker && date && price) {
                const evalNote = generateOrderEvaluationNote(ticker, date, type, price);
                if (evalNote) {
                    noteInput.value = evalNote;
                } else {
                    alert("Không có đủ dữ liệu lịch sử giá tại thời điểm " + date + " để đánh giá.");
                }
            } else {
                alert("Vui lòng điền đầy đủ thông tin Mã CP, Ngày và Giá khớp trước khi lấy gợi ý.");
            }
        });
    }

    // Tự động điền giá đóng cửa ngày hôm trước
    const btnFillPrevClose = document.getElementById('btn-fill-prev-close');
    if (btnFillPrevClose) {
        btnFillPrevClose.addEventListener('click', async () => {
            const tickerEl = document.getElementById('trade-ticker');
            const ticker = tickerEl ? tickerEl.value.toUpperCase().trim() : '';
            const dateStr = document.getElementById('trade-date').value; // YYYY-MM-DD
            if (!ticker) {
                alert("Vui lòng nhập/chọn mã cổ phiếu trước.");
                return;
            }
            if (!dateStr) {
                alert("Vui lòng chọn ngày giao dịch trước.");
                return;
            }
            
            // Get prices for ticker from cache or DB
            let prices = [];
            if (typeof historicalPricesCache !== 'undefined' && historicalPricesCache[ticker]) {
                prices = historicalPricesCache[ticker];
            } else if (typeof StockDB !== 'undefined') {
                prices = await StockDB.getPrices(ticker) || [];
            }
            
            if (prices.length === 0) {
                alert(`Không tìm thấy dữ liệu giá cho mã ${ticker} trong cơ sở dữ liệu.`);
                return;
            }
            
            // Helper to get numeric timestamp
            const getTimestampFromDateStr = (s) => {
                const parts = s.split('-');
                if (parts.length === 3) return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])).getTime();
                return 0;
            };
            
            const tradeTs = getTimestampFromDateStr(dateStr);
            if (!tradeTs) {
                alert("Ngày giao dịch không hợp lệ.");
                return;
            }
            
            // Normalize price date to numeric timestamp
            const getPriceRecordTimestamp = (d) => {
                if (typeof d.dateVal === 'number' && d.dateVal > 0) return d.dateVal;
                if (d.dateStr) {
                    const p = d.dateStr.split('/');
                    if (p.length === 3) return new Date(parseInt(p[2]), parseInt(p[1])-1, parseInt(p[0])).getTime();
                    const p2 = d.dateStr.split('-');
                    if (p2.length === 3) return new Date(parseInt(p2[0]), parseInt(p2[1])-1, parseInt(p2[2])).getTime();
                }
                return 0;
            };
            
            // Sort prices chronologically ascending
            const sortedPrices = [...prices].sort((a, b) => getPriceRecordTimestamp(a) - getPriceRecordTimestamp(b));
            
            // Find the latest trading day strictly before tradeTs
            let prevCloseRecord = null;
            for (let i = sortedPrices.length - 1; i >= 0; i--) {
                const pt = getPriceRecordTimestamp(sortedPrices[i]);
                if (pt > 0 && pt < tradeTs) {
                    prevCloseRecord = sortedPrices[i];
                    break;
                }
            }
            
            if (!prevCloseRecord) {
                alert(`Không tìm thấy phiên giao dịch nào trước ngày ${dateStr} cho mã ${ticker}.`);
                return;
            }
            
            // Fill price field
            const priceInput = document.getElementById('trade-price');
            if (priceInput) {
                const prevCloseVal = parseFloat(prevCloseRecord.close) || 0;
                priceInput.value = prevCloseVal;
                
                // Trigger input event to let numeric formatting script run if bound
                priceInput.dispatchEvent(new Event('input'));
                
                // Success feedback
                const formattedDate = prevCloseRecord.dateStr || new Date(getPriceRecordTimestamp(prevCloseRecord)).toLocaleDateString('vi-VN');
                console.log(`Đã điền giá đóng cửa ngày ${formattedDate} của ${ticker}: ${prevCloseVal}`);
            }
        });
    }

    // Xử lý Submit Form
    document.getElementById('trade-form')?.addEventListener('submit', (e) => {
        e.preventDefault();

        const typeVal = document.getElementById('trade-type').value;
        const isStock = (typeVal === 'Mua' || typeVal === 'Bán');
        const isDividend = (typeVal === 'Cổ tức');
        const tickerVal = (isStock || isDividend) ? document.getElementById('trade-ticker').value.toUpperCase() : "";
        const dateVal = document.getElementById('trade-date').value;
        const volVal = isStock ? parseExcelNum(document.getElementById('trade-volume').value) : 1;
        let priceVal = parseExcelNum(document.getElementById('trade-price').value);
        if (priceVal >= 1000) {
            priceVal = priceVal / 1000;
        }
        const noteVal = document.getElementById('trade-note').value;

        if (editingIndex === -1) {
            const newTrade = {
                "Tên lệnh": typeVal,
                "Mã": tickerVal,
                "Ngày": dateVal,
                "Khối lượng": volVal,
                "Giá khớp": priceVal,
                "Ghi chú": noteVal
            };
            globalTradeData.push(newTrade);
        } else {
            const trade = globalTradeData[editingIndex];
            trade["Tên lệnh"] = typeVal;
            trade["Mã"] = tickerVal;
            trade["Ngày"] = dateVal;
            trade["Khối lượng"] = volVal;
            trade["Giá khớp"] = priceVal;
            trade["Ghi chú"] = noteVal;
        }

        saveDataToStorage();
        processData(globalTradeData);

        modal.classList.add('hidden');
        e.target.reset();
    });

    // Xuất ra file Excel
    document.getElementById('export-excel-btn')?.addEventListener('click', () => {
        if (globalTradeData.length === 0) {
            alert("Không có dữ liệu để xuất!");
            return;
        }
        const ws = XLSX.utils.json_to_sheet(globalTradeData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Trades");
        XLSX.writeFile(wb, "StockMaster_Export.xlsx");
    });

    // Backup JSON
    document.getElementById('backup-btn')?.addEventListener('click', async () => {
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
            try {
                const tickers = await StockDB.getAllTickers();
                for (const ticker of tickers) {
                    const prices = await StockDB.getPrices(ticker);
                    historicalPrices[ticker] = prices || [];
                }
            } catch (e) {
                console.error("Lỗi thu thập dữ liệu giá từ StockDB cho backup:", e);
            }
        }

        const hasAnyData = Object.values(allBooksData).some(arr => arr.length > 0) || Object.keys(historicalPrices).length > 0;
        if (!hasAnyData) {
            alert("Không có dữ liệu để sao lưu!");
            return;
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
            timestamp: new Date().toISOString()
        };
        const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const dateStr = new Date().toISOString().slice(0, 10);
        a.download = `StockMaster_Backup_${dateStr}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });

    // IndexedDB helpers for storing file handles
    const DB_NAME = 'StockMasterLinkedFileDB';
    const STORE_NAME = 'FileHandles';
    const KEY_NAME = 'dataExcelHandle';

    function getDB() {
        if (fileDBInstance) return Promise.resolve(fileDBInstance);
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                db.createObjectStore(STORE_NAME);
            };
            request.onsuccess = (e) => {
                fileDBInstance = e.target.result;
                fileDBInstance.onversionchange = () => {
                    fileDBInstance.close();
                    fileDBInstance = null;
                };
                resolve(fileDBInstance);
            };
            request.onerror = (e) => reject(e.target.error);
        });
    }

    async function getStoredHandle() {
        try {
            const db = await getDB();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readonly');
                const store = tx.objectStore(STORE_NAME);
                const req = store.get(KEY_NAME);
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
        } catch (err) {
            console.warn("IndexedDB error:", err);
            return null;
        }
    }

    async function saveStoredHandle(handle) {
        try {
            const db = await getDB();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                const req = store.put(handle, KEY_NAME);
                req.onsuccess = () => resolve();
                req.onerror = () => reject(req.error);
            });
        } catch (err) {
            console.warn("IndexedDB save error:", err);
        }
    }

    async function getSyncJsonHandle() {
        try {
            const db = await getDB();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readonly');
                const store = tx.objectStore(STORE_NAME);
                const req = store.get('syncJsonHandle');
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
        } catch (err) {
            console.warn("IndexedDB error:", err);
            return null;
        }
    }

    async function saveSyncJsonHandle(handle) {
        try {
            const db = await getDB();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                const req = store.put(handle, 'syncJsonHandle');
                req.onsuccess = () => resolve();
                req.onerror = () => reject(req.error);
            });
        } catch (err) {
            console.warn("IndexedDB save error:", err);
        }
    }

    async function verifyPermission(fileHandle, readWrite) {
        const options = {};
        if (readWrite) {
            options.mode = 'readwrite';
        }
        if ((await fileHandle.queryPermission(options)) === 'granted') {
            return true;
        }
        if ((await fileHandle.requestPermission(options)) === 'granted') {
            return true;
        }
        return false;
    }

    async function readAndSyncFromJson(handle) {
        if (!await verifyPermission(handle, false)) return false;
        const file = await handle.getFile();
        const text = await file.text();
        if (!text || text.trim() === '') return false;
        const parsed = JSON.parse(text);
        
        const currentTimestamp = localStorage.getItem('stockMasterLastSynced') || "";
        if (currentTimestamp && parsed.timestamp && parsed.timestamp <= currentTimestamp) {
            console.log("Dữ liệu trên máy tính hiện tại đã mới nhất.");
            return true;
        }
        
        console.log("Phát hiện dữ liệu mới trên Google Drive. Tiến hành đồng bộ hóa...");
        
        if (parsed.books) localStorage.setItem('stockMasterBooks', JSON.stringify(parsed.books));
        if (parsed.activeBook) localStorage.setItem('stockMasterActiveBook', parsed.activeBook);
        if (parsed.currentPrices) localStorage.setItem('stockMasterCurrentPrices', JSON.stringify(parsed.currentPrices));
        if (parsed.theme) localStorage.setItem('stockMasterTheme', parsed.theme);
        
        if (parsed.data) {
            for (const bookId of Object.keys(parsed.data)) {
                const trades = parsed.data[bookId] || [];
                localStorage.setItem(`stockMasterData_${bookId}`, JSON.stringify(trades));
                if (typeof StockDB !== 'undefined') {
                    await StockDB.saveTrades(bookId, trades);
                }
            }
        }
        if (parsed.aggNotes) {
            for (const bookId of Object.keys(parsed.aggNotes)) {
                localStorage.setItem(`stockMasterAggNotes_${bookId}`, JSON.stringify(parsed.aggNotes[bookId]));
            }
        }
        
        localStorage.setItem('stockMasterLastSynced', parsed.timestamp || new Date().toISOString());

        if (typeof loadDataFromStorage === 'function') loadDataFromStorage();
        if (typeof preloadPriceCache === 'function') await preloadPriceCache();
        if (typeof renderBookSelect === 'function') renderBookSelect();
        if (typeof processData === 'function') await processData(globalTradeData);
        if (typeof renderRRGChart === 'function') renderRRGChart();

        return true;
    }

    async function writeAndSyncToJson(handle, backupData) {
        if (!await verifyPermission(handle, true)) return false;
        const writable = await handle.createWritable();
        await writable.write(JSON.stringify(backupData, null, 2));
        await writable.close();
        localStorage.setItem('stockMasterLastSynced', backupData.timestamp);
        console.log("Đã tự động lưu đồng bộ lên Google Drive.");
        return true;
    }

        // Google Drive Sync functionality removed

    // Direct Update Linked Excel file button click listener
    const directUpdateBtn = document.getElementById('direct-update-excel-btn');
    if (directUpdateBtn) {
        directUpdateBtn.addEventListener('click', async () => {
            const hasFSA = typeof window.showOpenFilePicker === 'function';
            
            if (hasFSA) {
                try {
                    let handle = await getStoredHandle();
                    
                    if (handle) {
                        let permission = await handle.queryPermission({ mode: 'read' });
                        if (permission === 'prompt') {
                            permission = await handle.requestPermission({ mode: 'read' });
                        }
                        
                        if (permission === 'granted') {
                            const file = await handle.getFile();
                            const reader = new FileReader();
                            reader.onload = async (event) => {
                                try {
                                    const data = new Uint8Array(event.target.result);
                                    const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                                    if (await importWorkbookData(workbook)) {
                                        alert(`Cập nhật thành công từ file Excel đã liên kết: ${file.name}`);
                                    }
                                } catch (err) {
                                    alert("Lỗi đọc dữ liệu: " + err.message);
                                }
                            };
                            reader.readAsArrayBuffer(file);
                            return;
                        }
                    }
                    
                    if (confirm("Chưa có liên kết file hoặc cần xác nhận lại. Vui lòng chọn file 'data.xlsx' trong thư mục để liên kết. Lần sau nút này sẽ tự động cập nhật không cần chọn lại.")) {
                        const [newHandle] = await window.showOpenFilePicker({
                            types: [{
                                description: 'Excel Files',
                                accept: {
                                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
                                }
                            }],
                            excludeAcceptAllOption: true,
                            multiple: false
                        });
                        
                        if (newHandle) {
                            await saveStoredHandle(newHandle);
                            const file = await newHandle.getFile();
                            const reader = new FileReader();
                            reader.onload = async (event) => {
                                try {
                                    const data = new Uint8Array(event.target.result);
                                    const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                                    if (await importWorkbookData(workbook)) {
                                        alert(`Đã liên kết và cập nhật thành công từ: ${file.name}`);
                                    }
                                } catch (err) {
                                    alert("Lỗi đọc dữ liệu: " + err.message);
                                }
                            };
                            reader.readAsArrayBuffer(file);
                        }
                    }
                } catch (err) {
                    console.error("FSA error, trying fallback", err);
                    await runDirectUpdateFallback();
                }
            } else {
                await runDirectUpdateFallback();
            }
        });
    }

    async function runDirectUpdateFallback() {
        try {
            const res = await fetch('./data.xlsx?t=' + Date.now());
            if (res.ok) {
                const buffer = await res.arrayBuffer();
                const data = new Uint8Array(buffer);
                const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                if (await importWorkbookData(workbook)) {
                    alert("Cập nhật thành công trực tiếp từ file data.xlsx!");
                }
                return;
            }
        } catch (e) {
            console.warn("Direct fetch data.xlsx failed, falling back to manual upload");
        }
        
        const restoreInput = document.getElementById('restore-upload');
        if (restoreInput) {
            alert("Trình duyệt không hỗ trợ liên kết trực tiếp hoặc không tìm thấy file tự động. Vui lòng chọn file Excel thủ công.");
            restoreInput.click();
        }
    }

    const clearAllTradesBtn = document.getElementById('clear-all-trades-btn');
    if (clearAllTradesBtn) {
        clearAllTradesBtn.addEventListener('click', () => {
            const currentBookObj = booksList.find(b => b.id === currentBookId);
            const bookName = currentBookObj ? currentBookObj.name : 'Sổ Hiện Tại';
            if (confirm(`Bạn có chắc chắn muốn xóa TOÀN BỘ lệnh trong sổ "${bookName}"? Hành động này không thể hoàn tác!`)) {
                globalTradeData = [];
                saveDataToStorage();
                processData(globalTradeData);
                alert("Đã xóa toàn bộ lệnh thành công!");
            }
        });
    }

    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            if (fileNameDisplay) fileNameDisplay.textContent = `Đã chọn: ${file.name}`;

            const reader = new FileReader();
            reader.onload = function (e) {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array', cellDates: true });

                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];

                const aoa = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
                let headerRowIndex = 0;

                for (let i = 0; i < Math.min(20, aoa.length); i++) {
                    const rowStr = (aoa[i] || []).join(' ').toLowerCase();
                    if (rowStr.includes('tên lệnh') || rowStr.includes('ngày mua') || rowStr.includes('mã')) {
                        headerRowIndex = i;
                        break;
                    }
                }

                const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "", range: headerRowIndex });

                if (jsonData.length > 0) {
                    if (jsonData[0]["Tên lệnh"]) {
                        globalTradeData = jsonData.map(row => {
                            const newRow = {};
                            const typeKey = Object.keys(row).find(k => k.toLowerCase().includes("tên lệnh") || k.toLowerCase().includes("loại") || k.toLowerCase() === "type" || k.toLowerCase().includes("lenh"));
                            const tickerKey = Object.keys(row).find(k => k.toLowerCase() === "mã" || k.toLowerCase().includes("ticker") || k.toLowerCase().includes("symbol") || k.toLowerCase().includes("cổ phiếu"));
                            const dateKey = Object.keys(row).find(k => k.toLowerCase().includes("ngày") || k.toLowerCase() === "date" || k.toLowerCase() === "time");
                            const volKey = Object.keys(row).find(k => k.toLowerCase().includes("khối lượng") || k.toLowerCase() === "volume" || k.toLowerCase() === "qty" || k.toLowerCase() === "vol");
                            const priceKey = Object.keys(row).find(k => k.toLowerCase().includes("giá") || k.toLowerCase() === "price");
                            const noteKey = Object.keys(row).find(k => k.toLowerCase().includes("ghi chú") || k.toLowerCase() === "note" || k.toLowerCase() === "remarks");

                            newRow["Tên lệnh"] = String(row[typeKey || "Tên lệnh"] || "").trim();
                            newRow["Mã"] = String(row[tickerKey || "Mã"] || "").trim().toUpperCase();
                            newRow["Ngày"] = formatExcelDateStr(row[dateKey || "Ngày"]);
                            newRow["Khối lượng"] = parseExcelNum(row[volKey || "Khối lượng"]);
                            newRow["Giá khớp"] = parseExcelNum(row[priceKey || "Giá khớp"]);
                            newRow["Ghi chú"] = String(row[noteKey || "Ghi chú"] || "").trim();
                            return newRow;
                        });
                    } else {
                        globalTradeData = migrateOldData(jsonData);
                    }
                    saveDataToStorage();
                    processData(globalTradeData);
                } else {
                    alert("File Excel trống hoặc không đúng định dạng!");
                }
            };
            reader.readAsArrayBuffer(file);
        });
    }

    const historyModal = document.getElementById('ticker-history-modal');
    const closeHistoryBtn = document.getElementById('close-history-modal');
    if (closeHistoryBtn && historyModal) {
        closeHistoryBtn.addEventListener('click', () => historyModal.classList.add('hidden'));
    }

    // Modal Cài đặt
    const navSettings = document.getElementById('nav-settings');
    const settingsModal = document.getElementById('settings-modal');
    const closeSettingsModal = document.getElementById('close-settings-modal');
    const saveSettingsBtn = document.getElementById('save-settings-btn');

    if (navSettings && settingsModal) {
        navSettings.addEventListener('click', (e) => {
            e.preventDefault();
            const currentTheme = localStorage.getItem('stockMasterTheme') || 'dark';
            document.getElementById('setting-theme').value = currentTheme;

            let rrgTickersSaved = [];
            try {
                const saved = localStorage.getItem('rrgSelectedTickers');
                rrgTickersSaved = saved ? JSON.parse(saved) : ['HPG'];
            } catch(e) {
                rrgTickersSaved = ['HPG'];
            }
            const tickersInput = document.getElementById('setting-rrg-tickers');
            if (tickersInput) tickersInput.value = rrgTickersSaved.join(', ');

            const tailInput = document.getElementById('setting-rrg-tail');
            if (tailInput) tailInput.value = localStorage.getItem('rrgTailLength') || '30';

            const cycleTypeSelect = document.getElementById('setting-rrg-cycletype');
            if (cycleTypeSelect) cycleTypeSelect.value = localStorage.getItem('rrgCycleType') || 'weekly';

            const benchmarkInput = document.getElementById('setting-rrg-benchmark');
            if (benchmarkInput) benchmarkInput.value = localStorage.getItem('rrgBenchmark') || 'VNINDEX';

            settingsModal.classList.remove('hidden');
        });
    }

    if (closeSettingsModal && settingsModal) {
        closeSettingsModal.addEventListener('click', () => {
            settingsModal.classList.add('hidden');
        });
    }

    if (saveSettingsBtn && settingsModal) {
        saveSettingsBtn.addEventListener('click', () => {
            const themeVal = document.getElementById('setting-theme').value;
            localStorage.setItem('stockMasterTheme', themeVal);
            applyTheme(themeVal);

            const tickersInput = document.getElementById('setting-rrg-tickers');
            if (tickersInput) {
                const tickersVal = tickersInput.value;
                const tickersArr = tickersVal.split(',').map(t => t.trim().toUpperCase()).filter(t => t.length > 0);
                localStorage.setItem('rrgSelectedTickers', JSON.stringify(tickersArr));
                rrgSelectedTickers = tickersArr;
            }

            const tailInput = document.getElementById('setting-rrg-tail');
            if (tailInput) {
                const tailVal = tailInput.value;
                localStorage.setItem('rrgTailLength', tailVal || '30');
                
                const tailSlider = document.getElementById('rrg-tail-slider');
                const tailValEl = document.getElementById('rrg-tail-val');
                if (tailSlider) {
                    tailSlider.value = tailVal || '30';
                    if (tailValEl) tailValEl.textContent = tailVal || '30';
                }
            }

            const cycleTypeSelect = document.getElementById('setting-rrg-cycletype');
            if (cycleTypeSelect) {
                const cycleTypeVal = cycleTypeSelect.value;
                localStorage.setItem('rrgCycleType', cycleTypeVal || 'weekly');

                const pillDaily = document.getElementById('rrg-btn-daily');
                const pillWeekly = document.getElementById('rrg-btn-weekly');
                const resampleSelect = document.getElementById('rrg-resample-select');
                if (resampleSelect) {
                    resampleSelect.value = cycleTypeVal || 'weekly';
                    if (pillDaily && pillWeekly) {
                        if (cycleTypeVal === 'daily') {
                            pillDaily.classList.add('active');
                            pillWeekly.classList.remove('active');
                        } else {
                            pillWeekly.classList.add('active');
                            pillDaily.classList.remove('active');
                        }
                    }
                }
            }

            const benchmarkInput = document.getElementById('setting-rrg-benchmark');
            if (benchmarkInput) {
                const benchmarkVal = benchmarkInput.value.trim().toUpperCase();
                localStorage.setItem('rrgBenchmark', benchmarkVal || 'VNINDEX');

                const benchmarkSelect = document.getElementById('rrg-benchmark-select');
                if (benchmarkSelect) {
                    benchmarkSelect.value = benchmarkVal || 'VNINDEX';
                }
            }

            if (typeof renderRRGTags === 'function') renderRRGTags();
            if (typeof renderRRGChart === 'function') renderRRGChart();

            settingsModal.classList.add('hidden');
        });
    }

    const resetAllDataBtn = document.getElementById('reset-all-data-btn');
    if (resetAllDataBtn) {
        resetAllDataBtn.addEventListener('click', () => {
            if (confirm("CẢNH BÁO: Bạn có chắc chắn muốn XÓA TOÀN BỘ dữ liệu của phần mềm? Hành động này sẽ xóa sạch tất cả sổ giao dịch, lịch sử giao dịch, dữ liệu giá lịch sử lưu trữ và đưa phần mềm về trạng thái mặc định ban đầu. Bạn không thể hoàn tác hành động này!")) {
                localStorage.clear();
                
                if (typeof StockDB !== 'undefined') {
                    StockDB.close();
                }
                if (priceDBInstance) {
                    priceDBInstance.close();
                    priceDBInstance = null;
                }
                if (fileDBInstance) {
                    fileDBInstance.close();
                    fileDBInstance = null;
                }

                const req1 = indexedDB.deleteDatabase('StockMasterDB');
                const req2 = indexedDB.deleteDatabase('StockMasterLinkedFileDB');
                
                let completed = 0;
                const checkReload = () => {
                    completed++;
                    if (completed === 2) {
                        alert("Đã xóa toàn bộ dữ liệu thành công! Ứng dụng sẽ tự động tải lại.");
                        location.reload();
                    }
                };
                req1.onsuccess = checkReload;
                req1.onerror = checkReload;
                req2.onsuccess = checkReload;
                req2.onerror = checkReload;
            }
        });
    }

    // ==========================================
    // NAV NAVIGATION & VIEWS
    // ==========================================
    const navDashboard = document.getElementById('nav-dashboard');
    const navPricesDb = document.getElementById('nav-prices-db');
    const dashboardView = document.getElementById('dashboard-view');
    const pricesView = document.getElementById('prices-view');

    async function switchView(viewName) {
        if (viewName === 'dashboard') {
            dashboardView?.classList.remove('hidden');
            pricesView?.classList.add('hidden');
            navDashboard?.classList.add('active');
            navPricesDb?.classList.remove('active');
        } else if (viewName === 'prices') {
            dashboardView?.classList.add('hidden');
            pricesView?.classList.remove('hidden');
            navDashboard?.classList.remove('active');
            navPricesDb?.classList.add('active');
            renderPriceDbStoredList();
            updatePriceDbHoldingSelect();
            if (typeof initRRG === 'function') {
                initRRG();
            }
            if (typeof renderRRGChart === 'function') {
                setTimeout(renderRRGChart, 100);
            }
            if (typeof renderStockRatingsTable === 'function') {
                renderStockRatingsTable();
            }
            if (typeof renderPortfolioRisks === 'function') {
                await renderPortfolioRisks();
            }
        }
    }

    if (navDashboard) {
        navDashboard.addEventListener('click', (e) => {
            const href = navDashboard.getAttribute('href');
            if (href && href !== '#' && !href.startsWith('javascript:')) {
                return;
            }
            e.preventDefault();
            switchView('dashboard');
        });
    }

    if (navPricesDb) {
        navPricesDb.addEventListener('click', (e) => {
            const href = navPricesDb.getAttribute('href');
            if (href && href !== '#' && !href.startsWith('javascript:')) {
                return;
            }
            e.preventDefault();
            switchView('prices');
        });
    }

    const holdingSelect = document.getElementById('price-db-holding-select');
    if (holdingSelect) {
        holdingSelect.addEventListener('change', (e) => {
            const val = e.target.value;
            if (val) {
                selectPriceDbTicker(val);
            }
        });
    }

    const tickerInput = document.getElementById('price-db-ticker');
    if (tickerInput) {
        tickerInput.addEventListener('input', (e) => {
            selectedPriceDbTicker = e.target.value.toUpperCase().trim();
            const benchmarkSelect = document.getElementById('rrg-benchmark-select');
            if (benchmarkSelect) {
                benchmarkSelect.value = selectedPriceDbTicker;
            }
            renderPriceDbDetailTable();
            if (typeof renderRRGChart === 'function') {
                renderRRGChart();
            }
        });
    }

    const deleteTickerBtn = document.getElementById('price-db-delete-ticker-btn');
    const deletePricesModal = document.getElementById('delete-prices-modal');
    if (deleteTickerBtn && deletePricesModal) {
        deleteTickerBtn.addEventListener('click', () => {
            const selectedTickerText = document.getElementById('delete-modal-selected-ticker');
            const singleRadio = document.querySelector('input[name="delete-scope"][value="single"]');
            const allRadio = document.querySelector('input[name="delete-scope"][value="all"]');
            
            if (selectedPriceDbTicker) {
                if (selectedTickerText) selectedTickerText.textContent = selectedPriceDbTicker;
                if (singleRadio) {
                    singleRadio.disabled = false;
                    singleRadio.checked = true;
                }
            } else {
                if (selectedTickerText) selectedTickerText.textContent = 'Chưa chọn';
                if (singleRadio) {
                    singleRadio.disabled = true;
                    singleRadio.checked = false;
                }
                if (allRadio) allRadio.checked = true;
            }
            
            const deleteTimeAll = document.querySelector('input[name="delete-time"][value="all"]');
            if (deleteTimeAll) deleteTimeAll.checked = true;
            const rangeGroup = document.getElementById('delete-date-range-group');
            if (rangeGroup) rangeGroup.classList.add('hidden');
            
            const fromInput = document.getElementById('delete-from-date');
            const toInput = document.getElementById('delete-to-date');
            if (fromInput) fromInput.value = '';
            if (toInput) toInput.value = '';
            
            deletePricesModal.classList.remove('hidden');
        });
    }

    const deleteTimeRadios = document.querySelectorAll('input[name="delete-time"]');
    deleteTimeRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            const rangeGroup = document.getElementById('delete-date-range-group');
            if (rangeGroup) {
                if (e.target.value === 'range') {
                    rangeGroup.classList.remove('hidden');
                } else {
                    rangeGroup.classList.add('hidden');
                }
            }
        });
    });

    const closeDeletePricesModal = document.getElementById('close-delete-prices-modal');
    const cancelDeletePricesBtn = document.getElementById('cancel-delete-prices-btn');
    const hideDeletePricesModal = () => {
        if (deletePricesModal) deletePricesModal.classList.add('hidden');
    };
    if (closeDeletePricesModal) closeDeletePricesModal.addEventListener('click', hideDeletePricesModal);
    if (cancelDeletePricesBtn) cancelDeletePricesBtn.addEventListener('click', hideDeletePricesModal);

    const confirmDeletePricesBtn = document.getElementById('confirm-delete-prices-btn');
    if (confirmDeletePricesBtn) {
        confirmDeletePricesBtn.addEventListener('click', async () => {
            const scope = document.querySelector('input[name="delete-scope"]:checked')?.value;
            const timeType = document.querySelector('input[name="delete-time"]:checked')?.value;
            const fromVal = document.getElementById('delete-from-date')?.value;
            const toVal = document.getElementById('delete-to-date')?.value;
            
            let tickersToDelete = [];
            if (scope === 'single') {
                if (!selectedPriceDbTicker) {
                    alert('Vui lòng chọn mã chứng khoán cần xóa.');
                    return;
                }
                tickersToDelete.push(selectedPriceDbTicker);
            } else {
                if (typeof StockDB !== 'undefined') {
                    try {
                        tickersToDelete = await StockDB.getAllTickers();
                    } catch (e) {
                        console.error(e);
                    }
                }
                if (tickersToDelete.length === 0) {
                    alert('Không có dữ liệu giá nào để xóa.');
                    return;
                }
                if (!confirm(`CẢNH BÁO: Bạn có chắc chắn muốn xóa dữ liệu của TẤT CẢ ${tickersToDelete.length} mã chứng khoán?`)) {
                    return;
                }
            }
            
            let deletedCount = 0;
            if (typeof StockDB !== 'undefined') {
                for (const tk of tickersToDelete) {
                    if (timeType === 'all') {
                        await StockDB.deletePrices(tk);
                        deletedCount++;
                    } else {
                        const data = await StockDB.getPrices(tk);
                        if (data && data.length > 0) {
                            try {
                                const fromDate = fromVal ? new Date(fromVal) : null;
                                const toDate = toVal ? new Date(toVal) : null;
                                if (fromDate) fromDate.setHours(0, 0, 0, 0);
                                if (toDate) toDate.setHours(23, 59, 59, 999);
                                
                                const remainingData = data.filter(row => {
                                    const rowDate = new Date(row.dateVal || row.dateStr || row.date);
                                    if (fromDate && rowDate < fromDate) return true;
                                    if (toDate && rowDate > toDate) return true;
                                    return false;
                                });
                                
                                if (remainingData.length === 0) {
                                    await StockDB.deletePrices(tk);
                                } else {
                                    await StockDB.savePrices(tk, remainingData);
                                }
                                deletedCount++;
                            } catch (e) {
                                console.error(e);
                            }
                        }
                    }
                }
            }
            
            await preloadHistoricalPricesCache();
            
            alert(`Đã hoàn tất xử lý xóa dữ liệu cho ${deletedCount} mã.`);
            hideDeletePricesModal();
            
            if (scope === 'single' && timeType === 'all') {
                selectedPriceDbTicker = '';
                const tickerInput = document.getElementById('price-db-ticker');
                const holdingSelect = document.getElementById('price-db-holding-select');
                if (tickerInput) tickerInput.value = '';
                if (holdingSelect) holdingSelect.value = '';
            }
            
            await renderPriceDbStoredList();
            await renderPriceDbDetailTable();
            if (typeof renderStockRatingsTable === 'function') {
                renderStockRatingsTable();
            }
        });
    }

    // Modal Thêm Giá Thủ Công
    const addManualPriceBtn = document.getElementById('price-db-add-manual-btn');
    const addManualPriceModal = document.getElementById('add-manual-price-modal');
    const closeAddManualPriceModalBtn = document.getElementById('close-add-manual-price-modal');
    const cancelAddManualPriceBtn = document.getElementById('cancel-add-manual-price-btn');
    const addManualPriceForm = document.getElementById('add-manual-price-form');

    function showAddManualPriceModal() {
        if (addManualPriceModal) {
            addManualPriceModal.classList.remove('hidden');
            
            // Pre-fill values
            const tickerInput = document.getElementById('manual-price-ticker');
            const dateInput = document.getElementById('manual-price-date');
            
            if (tickerInput) {
                tickerInput.value = selectedPriceDbTicker || '';
            }
            if (dateInput) {
                dateInput.value = new Date().toISOString().split('T')[0];
            }
        }
    }

    function hideAddManualPriceModal() {
        if (addManualPriceModal) {
            addManualPriceModal.classList.add('hidden');
            if (addManualPriceForm) addManualPriceForm.reset();
        }
    }

    if (addManualPriceBtn) {
        addManualPriceBtn.addEventListener('click', showAddManualPriceModal);
    }
    if (closeAddManualPriceModalBtn) {
        closeAddManualPriceModalBtn.addEventListener('click', hideAddManualPriceModal);
    }
    if (cancelAddManualPriceBtn) {
        cancelAddManualPriceBtn.addEventListener('click', hideAddManualPriceModal);
    }

    if (addManualPriceForm) {
        addManualPriceForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const ticker = document.getElementById('manual-price-ticker').value.toUpperCase().trim();
            const san = document.getElementById('manual-price-san').value.trim().toUpperCase();
            const dateValStr = document.getElementById('manual-price-date').value;
            const open = parseFloat(document.getElementById('manual-price-open').value) || 0;
            const high = parseFloat(document.getElementById('manual-price-high').value) || 0;
            const low = parseFloat(document.getElementById('manual-price-low').value) || 0;
            const close = parseFloat(document.getElementById('manual-price-close').value) || 0;
            const volume = parseInt(document.getElementById('manual-price-volume').value) || 0;

            if (!ticker || !dateValStr) {
                alert("Vui lòng điền đầy đủ các trường bắt buộc!");
                return;
            }

            // Convert Date
            const parts = dateValStr.split('-'); // YYYY-MM-DD
            if (parts.length !== 3) {
                alert("Ngày không hợp lệ!");
                return;
            }
            const year = parseInt(parts[0]);
            const month = parseInt(parts[1]);
            const day = parseInt(parts[2]);
            const dateObj = new Date(year, month - 1, day);
            const dateVal = dateObj.getTime();
            const dateStr = `${day.toString().padStart(2, '0')}/${month.toString().padStart(2, '0')}/${year}`;

            try {
                let prices = [];
                if (typeof StockDB !== 'undefined') {
                    prices = await StockDB.getPrices(ticker) || [];
                } else if (historicalPricesCache[ticker]) {
                    prices = historicalPricesCache[ticker];
                }

                // Check if date already exists
                const existingIdx = prices.findIndex(p => p.dateStr === dateStr || p.dateVal === dateVal);
                const newRecord = {
                    ticker,
                    dateVal,
                    dateStr,
                    open,
                    high,
                    low,
                    close,
                    adjusted: close,
                    volume,
                    san
                };

                if (existingIdx !== -1) {
                    // Overwrite
                    prices[existingIdx] = newRecord;
                } else {
                    // Append
                    prices.push(newRecord);
                }

                // Sort descending by dateVal (newest first)
                prices.sort((a, b) => b.dateVal - a.dateVal);

                // Re-calculate change column
                for (let i = 0; i < prices.length; i++) {
                    const currentItem = prices[i];
                    const prevItem = prices[i + 1];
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

                // Save to DB and Cache
                if (typeof StockDB !== 'undefined') {
                    await StockDB.savePrices(ticker, prices);
                }
                historicalPricesCache[ticker] = prices;
                localPricesCache[ticker] = prices;

                // Update currentPrices for rating calculations if latest record
                if (prices.length > 0) {
                    const latest = prices[0];
                    currentPrices[ticker] = latest.adjusted || latest.close;
                }

                alert(`Đã lưu thành công dữ liệu giá cho mã [${ticker}] ngày ${dateStr}!`);
                hideAddManualPriceModal();

                // Select ticker to view immediately
                selectedPriceDbTicker = ticker;
                const priceDbTickerInput = document.getElementById('price-db-ticker');
                if (priceDbTickerInput) priceDbTickerInput.value = ticker;

                // Re-render
                await renderPriceDbStoredList();
                await renderPriceDbDetailTable();
                if (typeof updatePriceDbHoldingSelect === 'function') {
                    updatePriceDbHoldingSelect();
                }
                if (typeof renderStockRatingsTable === 'function') {
                    renderStockRatingsTable();
                }

            } catch (err) {
                console.error("Lỗi khi thêm giá thủ công:", err);
                alert("Lỗi khi lưu dữ liệu giá: " + err.message);
            }
        });
    }

    const priceDbFileUpload = document.getElementById('price-db-excel-upload');
    const priceDbUploadStatus = document.getElementById('price-db-upload-status');

    if (priceDbFileUpload) {
        priceDbFileUpload.addEventListener('change', (e) => {
            const tickerInput = document.getElementById('price-db-ticker');
            const files = Array.from(e.target.files);
            if (files.length === 0) return;

            priceDbUploadStatus.textContent = `Đang xử lý ${files.length} file...`;
            priceDbUploadStatus.style.color = "var(--text-secondary)";

            const readAndParseFile = (file) => {
                return new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = function (evt) {
                        try {
                            const data = new Uint8Array(evt.target.result);
                            const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                            let worksheet = workbook.Sheets["Prices"] || workbook.Sheets["Price"] || workbook.Sheets["StockHistoryUpdate"];
                            if (!worksheet) {
                                const firstSheetName = workbook.SheetNames[0];
                                worksheet = workbook.Sheets[firstSheetName];
                            }

                            const manualTicker = tickerInput ? tickerInput.value.toUpperCase().trim() : '';
                            let defaultTicker = manualTicker;

                            if (!manualTicker) {
                                const fileNameWithoutExt = file.name.split('.')[0].toUpperCase().trim();
                                if (fileNameWithoutExt) {
                                    defaultTicker = fileNameWithoutExt;
                                }
                            }

                            const parsedRecords = parsePricesWorksheet(worksheet, defaultTicker);
                            resolve(parsedRecords);
                        } catch (err) {
                            reject(err);
                        }
                    };
                    reader.onerror = () => reject(new Error(`Không thể đọc file ${file.name}`));
                    reader.readAsArrayBuffer(file);
                });
            };

            Promise.all(files.map(readAndParseFile))
                .then(async (results) => {
                    const groupedRecords = {};

                    results.forEach(records => {
                        records.forEach(rec => {
                            const { ticker, dateVal, dateStr, open, high, low, close, adjusted, volume, san } = rec;
                            if (!groupedRecords[ticker]) {
                                groupedRecords[ticker] = [];
                            }
                            groupedRecords[ticker].push({
                                dateVal,
                                dateStr,
                                open:  open  || 0,
                                high:  high  || 0,
                                low:   low   || 0,
                                close,
                                adjusted,
                                change: "",
                                volume,
                                san
                            });
                        });
                    });

                    const tickersToUpdate = Object.keys(groupedRecords);
                    if (tickersToUpdate.length === 0) {
                        alert("Không tìm thấy dữ liệu giá hợp lệ!");
                        priceDbUploadStatus.textContent = "Lỗi: Không tìm thấy dữ liệu giá hợp lệ";
                        priceDbUploadStatus.style.color = "var(--loss-color)";
                        e.target.value = '';
                        return;
                    }

                    for (const tk of tickersToUpdate) {
                        let existingData = [];
                        if (typeof StockDB !== 'undefined') {
                            existingData = await StockDB.getPrices(tk) || [];
                        }

                        const dataMap = new Map();
                        existingData.forEach(item => {
                            dataMap.set(item.dateStr, item);
                        });

                        groupedRecords[tk].forEach(item => {
                            dataMap.set(item.dateStr, item);
                        });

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
                    }

                    saveDataToStorage();
                    await processData(globalTradeData);

                    priceDbUploadStatus.textContent = `Đã nạp thành công ${files.length} file! Cập nhật ${tickersToUpdate.length} mã.`;
                    priceDbUploadStatus.style.color = "var(--profit-color)";

                    if (!selectedPriceDbTicker && tickersToUpdate.length > 0) {
                        selectedPriceDbTicker = tickersToUpdate[0];
                    }

                    renderPriceDbStoredList();
                    renderPriceDbDetailTable();
                })
                .catch(err => {
                    console.error(err);
                    priceDbUploadStatus.textContent = err.message || "Lỗi khi phân tích file Excel";
                    priceDbUploadStatus.style.color = "var(--loss-color)";
                });

            e.target.value = '';
        });
    }

    const sidebarPriceUpload = document.getElementById('sidebar-price-excel-upload');
    const sidebarUploadStatus = document.getElementById('sidebar-price-upload-status');

    if (sidebarPriceUpload && priceDbFileUpload) {
        sidebarPriceUpload.addEventListener('change', (e) => {
            if (e.target.files.length === 0) return;
            const dt = new DataTransfer();
            Array.from(e.target.files).forEach(f => dt.items.add(f));
            priceDbFileUpload.files = dt.files;
            priceDbFileUpload.dispatchEvent(new Event('change'));
            e.target.value = '';
        });
    }

    if (priceDbUploadStatus && sidebarUploadStatus) {
        const observer = new MutationObserver(() => {
            sidebarUploadStatus.textContent = priceDbUploadStatus.textContent;
            sidebarUploadStatus.style.color = priceDbUploadStatus.style.color;
        });
        observer.observe(priceDbUploadStatus, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    }

    const savedTheme = localStorage.getItem('stockMasterTheme') || 'dark';
    applyTheme(savedTheme);

    const btnRecalcRatings = document.getElementById('btn-recalculate-ratings');
    if (btnRecalcRatings) {
        btnRecalcRatings.addEventListener('click', () => {
            if (typeof clearRatingsCache === 'function') {
                clearRatingsCache();
            }
            if (typeof renderStockRatingsTable === 'function') {
                renderStockRatingsTable();
            }
            if (typeof populateTodayBacktestRecommendations === 'function') {
                populateTodayBacktestRecommendations();
            }
            if (typeof populateHoldingsBacktestRecommendations === 'function') {
                populateHoldingsBacktestRecommendations();
            }
        });
    }

    const ratingSortHeaders = document.querySelectorAll('#stock-rating-header-row th[data-sort]');
    ratingSortHeaders.forEach(th => {
        th.addEventListener('click', () => {
            const col = th.getAttribute('data-sort');
            if (stockRatingsSort.col === col) {
                stockRatingsSort.asc = !stockRatingsSort.asc;
            } else {
                stockRatingsSort.col = col;
                stockRatingsSort.asc = (col === 'ticker') ? true : false;
            }

            ratingSortHeaders.forEach(header => {
                const headerCol = header.getAttribute('data-sort');
                const icon = header.querySelector('i');
                if (icon) {
                    if (headerCol === stockRatingsSort.col) {
                        icon.className = stockRatingsSort.asc ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down';
                        icon.style.opacity = '1';
                    } else {
                        icon.className = 'fa-solid fa-sort';
                        icon.style.opacity = '0.5';
                    }
                }
            });

            if (typeof renderStockRatingsTable === 'function') {
                renderStockRatingsTable();
            }
        });
    });

    const groupFilterBtns = document.querySelectorAll('#price-db-group-filters .date-filter-btn');
    groupFilterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            groupFilterBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            currentPriceDbGroupFilter = e.target.dataset.group || 'all';
            priceDbStoredCurrentPage = 1;
            renderPriceDbStoredList();
        });
    });

    const dbSearchInput = document.getElementById('price-db-search-input');
    if (dbSearchInput) {
        dbSearchInput.addEventListener('input', () => {
            priceDbStoredCurrentPage = 1;
            renderPriceDbStoredList();
        });
    }

    const sortHeaders = document.querySelectorAll('.price-db-stored-table-header th[data-sort]');
    sortHeaders.forEach(th => {
        th.addEventListener('click', () => {
            const col = th.getAttribute('data-sort');
            if (priceDbStoredSort.col === col) {
                priceDbStoredSort.asc = !priceDbStoredSort.asc;
            } else {
                priceDbStoredSort.col = col;
                priceDbStoredSort.asc = true;
            }
            
            sortHeaders.forEach(header => {
                const headerCol = header.getAttribute('data-sort');
                const icon = header.querySelector('i');
                if (icon) {
                    if (headerCol === priceDbStoredSort.col) {
                        icon.className = priceDbStoredSort.asc ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down';
                        icon.style.opacity = '1';
                    } else {
                        icon.className = 'fa-solid fa-sort';
                        icon.style.opacity = '0.5';
                    }
                }
            });
            
            renderPriceDbStoredList();
        });
    });

    // ===== ANALYSIS HISTORY =====
    const ANALYSIS_HISTORY_KEY = 'stockMasterAnalysisHistory';
    let analysisHistory = [];

    function loadAnalysisHistory() {
        try {
            const saved = localStorage.getItem(ANALYSIS_HISTORY_KEY);
            if (saved) analysisHistory = JSON.parse(saved);
        } catch(e) { analysisHistory = []; }
    }

    function saveAnalysisHistory() {
        localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(analysisHistory));
    }

    function buildAnalysisCardHTML(a, timestampStr) {
        const acColor = a.actionColor || '#3b82f6';
        const rsiColor = a.rsiVal > 70 ? '#ef4444' : a.rsiVal < 30 ? '#10b981' : 'var(--text-primary)';
        const rrgColor = (a.rrgQuadrant === 'Leading' || a.rrgQuadrant === 'Improving') ? '#10b981' : (a.rrgQuadrant === 'Weakening' || a.rrgQuadrant === 'Lagging') ? '#ef4444' : '#f59e0b';

        return `
        <div class="analysis-history-card" style="padding: 14px 16px; background: rgba(255,255,255,0.02); border-radius: 10px; border: 1px solid var(--border-color); position: relative; animation: fadeInDown 0.3s ease;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 10px; margin-bottom: 10px;">
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <h4 style="margin: 0; font-size: 1.1rem; font-weight: 700; color: ${acColor};">${a.ticker}</h4>
                    <span style="font-size: 0.88rem; color: var(--text-primary); font-weight: 600;">${a.pCurr.toLocaleString('vi-VN')}đ</span>
                    <span style="font-size: 0.7rem; color: var(--text-secondary);">${a.valuation}</span>
                </div>
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <div style="background: ${acColor}; color: #0f172a; padding: 5px 12px; border-radius: 7px; font-weight: 700; font-size: 0.8rem; letter-spacing: 0.04em; box-shadow: 0 0 8px ${acColor}40;">
                        ${a.action}
                    </div>
                    <span style="font-size: 0.65rem; color: var(--text-muted, #6b7280); white-space: nowrap;">${timestampStr}</span>
                </div>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; margin-bottom: 10px;">
                <div style="background: rgba(255,255,255,0.015); border: 1px solid var(--border-color); padding: 7px 10px; border-radius: 7px;">
                    <span style="font-size: 0.68rem; color: var(--text-secondary); display: block;">RSI (14)</span>
                    <strong style="font-size: 0.88rem; color:${rsiColor};">${a.rsiVal.toFixed(1)}</strong>
                </div>
                <div style="background: rgba(255,255,255,0.015); border: 1px solid var(--border-color); padding: 7px 10px; border-radius: 7px;">
                    <span style="font-size: 0.68rem; color: var(--text-secondary); display: block;">RRG</span>
                    <strong style="font-size: 0.88rem; color:${rrgColor};">${a.rrgQuadrant || 'N/A'}</strong>
                </div>
                <div style="background: rgba(255,255,255,0.015); border: 1px solid var(--border-color); padding: 7px 10px; border-radius: 7px;">
                    <span style="font-size: 0.68rem; color: var(--text-secondary); display: block;">Xu hướng MA</span>
                    <strong style="font-size: 0.82rem; color: var(--text-primary);">${a.trendDesc}</strong>
                </div>
                <div style="background: rgba(255,255,255,0.015); border: 1px solid var(--border-color); padding: 7px 10px; border-radius: 7px;">
                    <span style="font-size: 0.68rem; color: var(--text-secondary); display: block;">Vol (vs 20 phiên)</span>
                    <strong style="font-size: 0.88rem; color: var(--text-primary);">x${a.volRatio.toFixed(1)}</strong>
                </div>
                <div style="background: rgba(255,255,255,0.015); border: 1px solid var(--border-color); padding: 7px 10px; border-radius: 7px;">
                    <span style="font-size: 0.68rem; color: var(--text-secondary); display: block;">MACD</span>
                    <strong style="font-size: 0.88rem; color: ${a.macdBullish === null ? 'var(--text-secondary)' : (a.macdBullish ? '#10b981' : '#ef4444')};">${a.macdBullish === null ? 'N/A' : (a.macdBullish ? 'Bullish' : 'Bearish')}</strong>
                </div>
                <div style="background: rgba(255,255,255,0.015); border: 1px solid var(--border-color); padding: 7px 10px; border-radius: 7px;">
                    <span style="font-size: 0.68rem; color: var(--text-secondary); display: block;">Bollinger Bands</span>
                    <strong style="font-size: 0.88rem; color: ${!a.bbAvailable ? 'var(--text-secondary)' : (a.bbPosRatio < 0.3 ? '#10b981' : a.bbPosRatio > 0.7 ? '#ef4444' : '#f59e0b')};">${!a.bbAvailable ? 'N/A' : (a.bbPosRatio * 100).toFixed(0) + '% dải'}</strong>
                </div>
                <div style="background: rgba(255,255,255,0.015); border: 1px solid var(--border-color); padding: 7px 10px; border-radius: 7px;">
                    <span style="font-size: 0.68rem; color: var(--text-secondary); display: block;">ADX (Sức mạnh)</span>
                    <strong style="font-size: 0.88rem; color: ${a.adxBullish === null ? 'var(--text-secondary)' : (a.adxStrong ? (a.adxBullish ? '#10b981' : '#ef4444') : '#94a3b8')};">${a.adxVal ? a.adxVal.toFixed(1) : 'N/A'}</strong>
                </div>
            </div>
            <div style="background: rgba(59,130,246,0.05); border-left: 3px solid ${acColor}; padding: 9px 12px; border-radius: 3px 7px 7px 3px; margin-bottom: 9px;">
                <strong style="font-size: 0.8rem; color: var(--text-primary); display: block; margin-bottom: 3px;"><i class="fa-solid fa-lightbulb" style="color:${acColor};"></i> Gợi ý hành động</strong>
                <p style="font-size: 0.82rem; color: var(--text-secondary); margin: 0; line-height: 1.45;">${a.strategyText}</p>
            </div>
            <div style="font-size: 0.78rem; color: var(--text-secondary); margin-bottom: 8px; line-height: 1.4;">
                <i class="fa-solid fa-circle-info" style="color:#60a5fa;"></i> <em>${a.reasonText}</em>
            </div>
            <div style="display: flex; gap: 20px; border-top: 1px solid var(--border-color); padding-top: 8px; flex-wrap: wrap;">
                <span style="font-size: 0.78rem; color: var(--text-secondary);">
                    Stoploss: <strong style="color: var(--loss-color);">${Math.round(a.stopLoss).toLocaleString('vi-VN')}đ</strong> <span style="color:var(--text-muted,#6b7280);">(-7%)</span>
                </span>
                <span style="font-size: 0.78rem; color: var(--text-secondary);">
                    Target: <strong style="color: var(--profit-color);">${Math.round(a.targetProfit).toLocaleString('vi-VN')}đ</strong> <span style="color:var(--text-muted,#6b7280);">(+15%)</span>
                </span>
            </div>
        </div>`;
    }

    function renderAnalysisHistory() {
        const histList = document.getElementById('analysis-history-list');
        const clearBtn = document.getElementById('btn-clear-analysis-history');
        if (!histList) return;

        if (analysisHistory.length === 0) {
            histList.innerHTML = '<p style="font-size:0.82rem; color:var(--text-secondary); text-align:center; padding: 16px 0; margin:0;">Nhập mã cổ phiếu và nhấn <strong>Phân tích nhanh</strong> để xem gợi ý chiến thuật hôm nay.</p>';
            if (clearBtn) clearBtn.style.display = 'none';
            return;
        }

        if (clearBtn) clearBtn.style.display = 'flex';
        histList.innerHTML = analysisHistory.map(entry => buildAnalysisCardHTML(entry.analysis, entry.timestamp)).join('');
    }

    loadAnalysisHistory();
    renderAnalysisHistory();

    const btnAnalyzeTicker = document.getElementById('btn-analyze-ticker');
    const inputAnalyzeTicker = document.getElementById('analysis-ticker');

    if (btnAnalyzeTicker && inputAnalyzeTicker) {
        const doAnalyze = async () => {
            const ticker = inputAnalyzeTicker.value.trim().toUpperCase();
            if (!ticker) {
                alert("Vui lòng nhập mã cổ phiếu cần phân tích!");
                return;
            }

            // Load price cache on-demand if it's empty (optimized out of index.html startup)
            const isCacheEmpty = typeof historicalPricesCache === 'undefined' || Object.keys(historicalPricesCache).length === 0;
            if (isCacheEmpty && typeof preloadHistoricalPricesCache === 'function') {
                const originalText = btnAnalyzeTicker.innerHTML;
                btnAnalyzeTicker.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang tải giá...';
                btnAnalyzeTicker.disabled = true;
                try {
                    await preloadHistoricalPricesCache();
                } catch (e) {
                    console.error("Lỗi tải cache giá lịch sử:", e);
                }
                btnAnalyzeTicker.innerHTML = originalText;
                btnAnalyzeTicker.disabled = false;
            }

            const analysis = analyzeTickerToday(ticker);
            const histList = document.getElementById('analysis-history-list');

            if (!analysis) {
                const errCard = document.createElement('div');
                errCard.innerHTML = `<div style="padding:12px 14px; background:rgba(239,68,68,0.06); border:1px solid rgba(239,68,68,0.25); border-radius:10px; color:#f87171; font-size:0.85rem; display:flex; align-items:center; gap:8px; animation:fadeInDown 0.3s ease;">
                    <i class="fa-solid fa-triangle-exclamation"></i>
                    Không tìm thấy dữ liệu giá cho mã "<strong>${ticker}</strong>". Hãy nhập dữ liệu lịch sử giá cho mã này trong tab <strong>Lưu trữ giá</strong>.
                </div>`;
                if (histList) histList.prepend(errCard);
                setTimeout(() => errCard.remove(), 5000);
                return;
            }

            if (analysis.error) {
                const errCard = document.createElement('div');
                errCard.innerHTML = `<div style="padding:12px 14px; background:rgba(245,158,11,0.06); border:1px solid rgba(245,158,11,0.25); border-radius:10px; color:#f59e0b; font-size:0.85rem; display:flex; align-items:center; gap:8px; animation:fadeInDown 0.3s ease;">
                    <i class="fa-solid fa-triangle-exclamation"></i> ${analysis.error}
                </div>`;
                if (histList) histList.prepend(errCard);
                setTimeout(() => errCard.remove(), 5000);
                return;
            }

            const now = new Date();
            const timestampStr = now.toLocaleDateString('vi-VN') + ' ' + now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

            analysisHistory.unshift({ ticker, timestamp: timestampStr, analysis });
            if (analysisHistory.length > 20) analysisHistory = analysisHistory.slice(0, 20);
            saveAnalysisHistory();
            renderAnalysisHistory();

            inputAnalyzeTicker.value = '';
            inputAnalyzeTicker.focus();
        };

        btnAnalyzeTicker.addEventListener('click', doAnalyze);

        inputAnalyzeTicker.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') doAnalyze();
        });

        const clearBtn = document.getElementById('btn-clear-analysis-history');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                if (confirm('Bạn có chắc muốn xóa toàn bộ lịch sử phân tích hôm nay?')) {
                    analysisHistory = [];
                    saveAnalysisHistory();
                    renderAnalysisHistory();
                }
            });
        }
    }

    // ===== PRICE ADJUSTMENT TOOL EVENTS =====
    const adjustBtn = document.getElementById('price-db-adjust-btn');
    const adjustModal = document.getElementById('price-adjust-modal');
    const adjustForm = document.getElementById('price-adjust-form');
    const closeAdjustModal = document.getElementById('close-price-adjust-modal');
    const cancelAdjustBtn = document.getElementById('cancel-price-adjust-btn');
    const adjustTypeSelect = document.getElementById('price-adjust-type');
    const adjustCashGroup = document.getElementById('price-adjust-cash-group');
    const adjustStockGroup = document.getElementById('price-adjust-stock-group');

    if (adjustBtn && adjustModal) {
        adjustBtn.addEventListener('click', () => {
            if (!selectedPriceDbTicker) {
                alert("Vui lòng chọn một mã cổ phiếu để thực hiện điều chỉnh giá!");
                return;
            }
            document.getElementById('price-adjust-ticker').value = selectedPriceDbTicker;
            document.getElementById('price-adjust-date').value = '';
            document.getElementById('price-adjust-cash-value').value = '';
            document.getElementById('price-adjust-stock-value').value = '';
            
            adjustTypeSelect.value = 'cash';
            adjustCashGroup.classList.remove('hidden');
            adjustStockGroup.classList.add('hidden');

            adjustModal.classList.remove('hidden');
        });

        const hideAdjustModal = () => adjustModal.classList.add('hidden');
        if (closeAdjustModal) closeAdjustModal.addEventListener('click', hideAdjustModal);
        if (cancelAdjustBtn) cancelAdjustBtn.addEventListener('click', hideAdjustModal);

        if (adjustTypeSelect) {
            adjustTypeSelect.addEventListener('change', (e) => {
                if (e.target.value === 'cash') {
                    adjustCashGroup.classList.remove('hidden');
                    adjustStockGroup.classList.add('hidden');
                } else {
                    adjustCashGroup.classList.add('hidden');
                    adjustStockGroup.classList.remove('hidden');
                }
            });
        }

        if (adjustForm) {
            adjustForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const ticker = document.getElementById('price-adjust-ticker').value;
                const exDate = document.getElementById('price-adjust-date').value;
                const type = adjustTypeSelect.value;
                
                let val = 0;
                if (type === 'cash') {
                    val = parseFloat(document.getElementById('price-adjust-cash-value').value) || 0;
                } else {
                    val = parseFloat(document.getElementById('price-adjust-stock-value').value) || 0;
                }

                if (val <= 0) {
                    alert("Giá trị điều chỉnh phải lớn hơn 0!");
                    return;
                }

                const typeText = type === 'cash' ? `Cổ tức tiền mặt: ${val.toLocaleString('vi-VN')}đ` : `Cổ tức cổ phiếu/Pha loãng: ${val}%`;
                const confMsg = `CẢNH BÁO:\nHành động này sẽ thực hiện sửa đổi trực tiếp dữ liệu gốc của mã "${ticker}" tại toàn bộ các phiên TRƯỚC NGÀY ${exDate} theo sự kiện:\n-> ${typeText}\n\nBạn có chắc chắn muốn thực hiện?`;
                
                if (confirm(confMsg)) {
                    try {
                        if (typeof adjustPriceDatabase === 'function') {
                            const count = await adjustPriceDatabase(ticker, exDate, type, val);
                            alert(`Thành công! Đã điều chỉnh giá của ${count} phiên giao dịch trước ngày ${exDate}.`);
                            hideAdjustModal();
                            
                            // Reload screen
                            if (typeof renderPriceDbStoredList === 'function') await renderPriceDbStoredList();
                            if (typeof renderPriceDbDetailTable === 'function') await renderPriceDbDetailTable();
                            if (typeof renderRRGChart === 'function') renderRRGChart();
                        } else {
                            alert("Lỗi: Không tìm thấy hàm adjustPriceDatabase.");
                        }
                    } catch (err) {
                        alert("Lỗi điều chỉnh: " + err.message);
                    }
                }
            });
        }
    }

    // ===== TRADE LOG ADJUSTMENT TOOL EVENTS =====
    const adjustTradesBtn = document.getElementById('btn-adjust-trades-log');
    const adjustTradesModal = document.getElementById('trades-adjust-modal');
    const adjustTradesForm = document.getElementById('trades-adjust-form');
    const closeAdjustTradesModal = document.getElementById('close-trades-adjust-modal');
    const cancelAdjustTradesBtn = document.getElementById('cancel-trades-adjust-btn');
    const adjustTradesTypeSelect = document.getElementById('trades-adjust-type');
    const adjustTradesCashGroup = document.getElementById('trades-adjust-cash-group');
    const adjustTradesStockGroup = document.getElementById('trades-adjust-stock-group');

    if (adjustTradesBtn && adjustTradesModal) {
        adjustTradesBtn.addEventListener('click', () => {
            document.getElementById('trades-adjust-ticker').value = '';
            document.getElementById('trades-adjust-date').value = '';
            document.getElementById('trades-adjust-cash-value').value = '';
            document.getElementById('trades-adjust-stock-value').value = '';
            
            if (adjustTradesTypeSelect) {
                adjustTradesTypeSelect.value = 'cash';
            }
            if (adjustTradesCashGroup) adjustTradesCashGroup.classList.remove('hidden');
            if (adjustTradesStockGroup) adjustTradesStockGroup.classList.add('hidden');

            adjustTradesModal.classList.remove('hidden');
        });

        const hideAdjustTradesModal = () => adjustTradesModal.classList.add('hidden');
        if (closeAdjustTradesModal) closeAdjustTradesModal.addEventListener('click', hideAdjustTradesModal);
        if (cancelAdjustTradesBtn) cancelAdjustTradesBtn.addEventListener('click', hideAdjustTradesModal);

        if (adjustTradesTypeSelect) {
            adjustTradesTypeSelect.addEventListener('change', (e) => {
                if (e.target.value === 'cash') {
                    adjustTradesCashGroup.classList.remove('hidden');
                    adjustTradesStockGroup.classList.add('hidden');
                } else {
                    adjustTradesCashGroup.classList.add('hidden');
                    adjustTradesStockGroup.classList.remove('hidden');
                }
            });
        }

        if (adjustTradesForm) {
            adjustTradesForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const ticker = document.getElementById('trades-adjust-ticker').value.trim().toUpperCase();
                const exDate = document.getElementById('trades-adjust-date').value;
                const type = adjustTradesTypeSelect.value;
                
                let val = 0;
                if (type === 'cash') {
                    val = parseFloat(document.getElementById('trades-adjust-cash-value').value) || 0;
                } else {
                    val = parseFloat(document.getElementById('trades-adjust-stock-value').value) || 0;
                }

                if (!ticker) {
                    alert("Vui lòng nhập mã cổ phiếu cần điều chỉnh!");
                    return;
                }
                if (val <= 0) {
                    alert("Giá trị điều chỉnh phải lớn hơn 0!");
                    return;
                }

                const typeText = type === 'cash' ? `Cổ tức tiền mặt: ${val.toLocaleString('vi-VN')}đ` : `Cổ tức cổ phiếu/Tách/Thưởng: ${val}%`;
                const confMsg = `CẢNH BÁO CỰC KỲ QUAN TRỌNG:\nHành động này sẽ thực hiện sửa đổi trực tiếp GIÁ KHỚP và KHỐI LƯỢNG của các giao dịch mua/bán thuộc mã "${ticker}" TRONG SỔ LỆNH trước ngày ${exDate} theo sự kiện:\n-> ${typeText}\n\nHành động này sẽ thay đổi vĩnh viễn dữ liệu giao dịch của bạn. Bạn có chắc chắn muốn thực hiện?`;
                
                if (confirm(confMsg)) {
                    try {
                        const count = await adjustTradesLog(ticker, exDate, type, val);
                        alert(`Thành công! Đã điều chỉnh ${count} giao dịch trước ngày ${exDate} trong Sổ lệnh.`);
                        hideAdjustTradesModal();
                    } catch (err) {
                        alert("Lỗi điều chỉnh sổ lệnh: " + err.message);
                    }
                }
            });
        }
    }
});

async function adjustTradesLog(ticker, exDividendDateStr, type, value) {
    if (!ticker) throw new Error("Mã cổ phiếu không hợp lệ.");
    if (!exDividendDateStr) throw new Error("Ngày GDKHQ không hợp lệ.");
    if (value <= 0 || isNaN(value)) throw new Error("Giá trị điều chỉnh phải lớn hơn 0.");

    const cleanTicker = String(ticker).toUpperCase().trim();
    
    // Parse ex-date
    const parts = exDividendDateStr.split('-');
    const exDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    const exTimestamp = exDate.getTime();

    let adjustedCount = 0;

    // Loop through globalTradeData
    globalTradeData.forEach(row => {
        const rowTicker = String(row["Mã"] || "").trim().toUpperCase();
        if (rowTicker !== cleanTicker) return;

        const rowDate = parseDate(row["Ngày"]);
        if (rowDate.getTime() > 0 && rowDate.getTime() < exTimestamp) {
            adjustedCount++;
            
            // Get original values
            let price = parseFloat(row["Giá khớp"]) || 0;
            let vol = parseFloat(row["Khối lượng"]) || 0;

            if (type === 'cash') {
                const factor = value / 1000;
                price = Math.max(0.01, +(price - factor).toFixed(4));
            } else if (type === 'stock') {
                const ratio = 1 + (value / 100);
                price = +(price / ratio).toFixed(4);
                vol = Math.round(vol * ratio);
            }

            row["Giá khớp"] = price;
            row["Khối lượng"] = vol;
            
            // Re-calculate total value
            if (row["Tổng tiền"] !== undefined) {
                row["Tổng tiền"] = Math.round(price * vol * 1000);
            }
        }
    });

    if (adjustedCount === 0) {
        throw new Error("Không tìm thấy giao dịch nào của mã " + cleanTicker + " trước ngày GDKHQ đã chọn để điều chỉnh.");
    }

    // Save changes
    if (typeof saveDataToStorage === 'function') saveDataToStorage();
    if (typeof processData === 'function') processData();
    
    return adjustedCount;
}
