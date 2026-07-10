// ===== INDEXEDDB WRAPPER FOR STOCKMASTERAPP =====
const StockDB = (() => {
    const DB_NAME = 'StockMasterDB';
    const DB_VERSION = 4;
    let current_version = DB_VERSION;
    let dbInstance = null;

    // --- Local File Database Sync Variables ---
    let localFileHandle = null;
    let autoSaveTimeout = null;

    // Initialize DB
    const init = () => {
        return new Promise((resolve, reject) => {
            if (dbInstance) {
                const required = ['historical_prices', 'trades', 'backups'];
                const missing = required.filter(store => !dbInstance.objectStoreNames.contains(store));
                if (missing.length === 0) {
                    return resolve(dbInstance);
                }
                console.warn("Existing dbInstance is missing stores. Re-initializing...");
                dbInstance.close();
                dbInstance = null;
            }

            const required = ['historical_prices', 'trades', 'backups'];

            try {
                // Mở không truyền version để tránh lỗi "VersionError"
                const request = indexedDB.open(DB_NAME);

                request.onupgradeneeded = (event) => {
                    const db = event.target.result;
                    if (!db.objectStoreNames.contains('historical_prices')) {
                        db.createObjectStore('historical_prices', { keyPath: 'ticker' });
                    }
                    if (!db.objectStoreNames.contains('trades')) {
                        db.createObjectStore('trades', { keyPath: 'bookId' });
                    }
                    if (!db.objectStoreNames.contains('backups')) {
                        db.createObjectStore('backups', { keyPath: 'timestamp' });
                    }
                };

                request.onsuccess = (event) => {
                    const db = event.target.result;
                    const missing = required.filter(store => !db.objectStoreNames.contains(store));

                    if (missing.length > 0) {
                        console.warn(`Database opened successfully but missing object stores: ${missing.join(', ')}. Forcing version upgrade.`);
                        const nextVersion = db.version + 1;
                        db.close();

                        const upgradeRequest = indexedDB.open(DB_NAME, nextVersion);
                        upgradeRequest.onupgradeneeded = (ev) => {
                            const upDb = ev.target.result;
                            if (!upDb.objectStoreNames.contains('historical_prices')) {
                                upDb.createObjectStore('historical_prices', { keyPath: 'ticker' });
                            }
                            if (!upDb.objectStoreNames.contains('trades')) {
                                upDb.createObjectStore('trades', { keyPath: 'bookId' });
                            }
                            if (!upDb.objectStoreNames.contains('backups')) {
                                upDb.createObjectStore('backups', { keyPath: 'timestamp' });
                            }
                        };
                        upgradeRequest.onsuccess = (ev) => {
                            dbInstance = ev.target.result;
                            resolve(dbInstance);
                        };
                        upgradeRequest.onerror = (ev) => {
                            console.error("IndexedDB upgrade error:", ev.target.error);
                            reject(ev.target.error);
                        };
                    } else {
                        dbInstance = db;
                        resolve(dbInstance);
                    }
                };

                request.onerror = (event) => {
                    const error = event.target.error;
                    console.error("IndexedDB open error:", error);
                    
                    if (error && error.name === 'VersionError') {
                        console.warn("Attempting to open database with a high version to bypass VersionError...");
                        try {
                            const forceRequest = indexedDB.open(DB_NAME, 99);
                            forceRequest.onupgradeneeded = (ev) => {
                                const upDb = ev.target.result;
                                if (!upDb.objectStoreNames.contains('historical_prices')) {
                                    upDb.createObjectStore('historical_prices', { keyPath: 'ticker' });
                                }
                                if (!upDb.objectStoreNames.contains('trades')) {
                                    upDb.createObjectStore('trades', { keyPath: 'bookId' });
                                }
                                if (!upDb.objectStoreNames.contains('backups')) {
                                    upDb.createObjectStore('backups', { keyPath: 'timestamp' });
                                }
                            };
                            forceRequest.onsuccess = (ev) => {
                                dbInstance = ev.target.result;
                                resolve(dbInstance);
                            };
                            forceRequest.onerror = (ev) => {
                                reject(ev.target.error);
                            };
                        } catch (err) {
                            reject(err);
                        }
                    } else {
                        reject(error);
                    }
                };
            } catch (err) {
                console.error("Error in indexedDB.open call:", err);
                reject(err);
            }
        });
    };

    // Helper for transaction
    const getStore = (storeName, mode = 'readonly') => {
        return init().then(db => {
            if (!db.objectStoreNames.contains(storeName)) {
                throw new Error(`Object store ${storeName} not found`);
            }
            const tx = db.transaction(storeName, mode);
            return tx.objectStore(tx.objectStoreNames[0] || storeName);
        });
    };

    // Robust put helper to handle different keyPath configurations
    const robustPut = (store, item, keyFallback) => {
        const fallback = String(keyFallback || "").trim() || "default";
        
        const setNestedKey = (obj, pathStr, value) => {
            const parts = pathStr.split('.');
            let current = obj;
            for (let i = 0; i < parts.length - 1; i++) {
                const part = parts[i];
                if (!current[part] || typeof current[part] !== 'object') {
                    current[part] = {};
                }
                current = current[part];
            }
            const lastPart = parts[parts.length - 1];
            current[lastPart] = current[lastPart] || value;
        };

        if (store.keyPath) {
            if (typeof store.keyPath === 'string') {
                if (store.keyPath.includes('.')) {
                    setNestedKey(item, store.keyPath, fallback);
                } else {
                    item[store.keyPath] = item[store.keyPath] || fallback;
                }
            } else if (Array.isArray(store.keyPath) || (typeof store.keyPath === 'object' && store.keyPath.length !== undefined)) {
                for (let i = 0; i < store.keyPath.length; i++) {
                    const path = store.keyPath[i];
                    if (typeof path === 'string') {
                        if (path.includes('.')) {
                            setNestedKey(item, path, fallback);
                        } else {
                            item[path] = item[path] || fallback;
                        }
                    }
                }
            }
        }
        
        if (store.keyPath === null || store.keyPath === undefined) {
            return store.put(item, fallback);
        } else {
            return store.put(item);
        }
    };

    // --- Raw database operations (without triggers) ---
    const rawSavePrices = (ticker, dataArray) => {
        return new Promise((resolve, reject) => {
            const cleanTicker = String(ticker).trim().toUpperCase();
            init().then(db => {
                const tx = db.transaction('historical_prices', 'readwrite');
                const store = tx.objectStore('historical_prices');
                const item = { ticker: cleanTicker, data: dataArray, updatedAt: new Date().toISOString() };
                robustPut(store, item, cleanTicker);

                tx.oncomplete = () => resolve(true);
                tx.onerror = () => reject(tx.error);
            }).catch(reject);
        });
    };

    const rawDeletePrices = (ticker) => {
        return new Promise((resolve, reject) => {
            const cleanTicker = String(ticker).trim().toUpperCase();
            init().then(db => {
                const tx = db.transaction('historical_prices', 'readwrite');
                const store = tx.objectStore('historical_prices');
                store.delete(cleanTicker);

                tx.oncomplete = () => resolve(true);
                tx.onerror = () => reject(tx.error);
            }).catch(reject);
        });
    };

    const rawSaveTrades = (bookId, dataArray) => {
        return new Promise((resolve, reject) => {
            const cleanId = String(bookId).trim();
            init().then(db => {
                const tx = db.transaction('trades', 'readwrite');
                const store = tx.objectStore('trades');
                const item = { bookId: cleanId, data: dataArray, updatedAt: new Date().toISOString() };
                robustPut(store, item, cleanId);

                tx.oncomplete = () => resolve(true);
                tx.onerror = () => reject(tx.error);
            }).catch(reject);
        });
    };

    const rawDeleteTrades = (bookId) => {
        return new Promise((resolve, reject) => {
            const cleanId = String(bookId).trim();
            init().then(db => {
                const tx = db.transaction('trades', 'readwrite');
                const store = tx.objectStore('trades');
                store.delete(cleanId);

                tx.oncomplete = () => resolve(true);
                tx.onerror = () => reject(tx.error);
            }).catch(reject);
        });
    };


    // --- Historical Prices Operations ---
    const getPrices = (ticker) => {
        return new Promise((resolve) => {
            const cleanTicker = String(ticker).trim().toUpperCase();
            init().then(db => {
                const tx = db.transaction('historical_prices', 'readonly');
                const store = tx.objectStore('historical_prices');
                const request = store.get(cleanTicker);

                request.onsuccess = () => {
                    resolve(request.result ? request.result.data : []);
                };
                request.onerror = () => {
                    resolve([]);
                };
            }).catch(() => resolve([]));
        });
    };

    const savePrices = (ticker, dataArray) => {
        return rawSavePrices(ticker, dataArray).then(res => {
            triggerAutoSave();
            return res;
        });
    };

    const deletePrices = (ticker) => {
        return rawDeletePrices(ticker).then(res => {
            triggerAutoSave();
            return res;
        });
    };

    const getAllTickers = () => {
        return new Promise((resolve) => {
            init().then(db => {
                const tx = db.transaction('historical_prices', 'readonly');
                const store = tx.objectStore('historical_prices');
                const request = store.getAllKeys();

                request.onsuccess = () => resolve(request.result || []);
                request.onerror = () => resolve([]);
            }).catch(() => resolve([]));
        });
    };

    const getAllPricesMetadata = () => {
        return new Promise((resolve) => {
            init().then(db => {
                const tx = db.transaction('historical_prices', 'readonly');
                const store = tx.objectStore('historical_prices');
                const request = store.getAll();

                request.onsuccess = () => {
                    const metadata = (request.result || []).map(item => {
                        const data = item.data || [];
                        let startDateStr = '---';
                        let endDateStr = '---';
                        if (data.length > 0) {
                            const validData = data.filter(d => d.dateVal || d.dateStr);
                            if (validData.length > 0) {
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
                                validData.sort((a, b) => toTs(a) - toTs(b));
                                startDateStr = validData[0].dateStr || validData[0].dateVal || '---';
                                endDateStr = validData[validData.length - 1].dateStr || validData[validData.length - 1].dateVal || '---';
                            }
                        }
                        return {
                            ticker: item.ticker,
                            count: data.length,
                            startDateStr,
                            endDateStr,
                            updatedAt: item.updatedAt || '---'
                        };
                    });
                    resolve(metadata);
                };
                request.onerror = () => resolve([]);
            }).catch(() => resolve([]));
        });
    };

    // --- Trades/Books Operations ---
    const getTrades = (bookId) => {
        return new Promise((resolve) => {
            const cleanId = String(bookId).trim();
            init().then(db => {
                const tx = db.transaction('trades', 'readonly');
                const store = tx.objectStore('trades');
                const request = store.get(cleanId);

                request.onsuccess = () => {
                    resolve(request.result ? request.result.data : null);
                };
                request.onerror = () => {
                    resolve(null);
                };
            }).catch(() => resolve(null));
        });
    };

    const saveTrades = (bookId, dataArray) => {
        return rawSaveTrades(bookId, dataArray).then(res => {
            triggerAutoSave();
            return res;
        });
    };

    const deleteTrades = (bookId) => {
        return rawDeleteTrades(bookId).then(res => {
            triggerAutoSave();
            return res;
        });
    };

    // --- Database statistics ---
    const getStats = () => {
        return new Promise((resolve) => {
            init().then(db => {
                if (navigator.storage && navigator.storage.estimate) {
                    navigator.storage.estimate().then(estimate => {
                        resolve({
                            usage: estimate.usage || 0,
                            quota: estimate.quota || 0
                        });
                    }).catch(() => resolve({ usage: 0, quota: 0 }));
                } else {
                    resolve({ usage: 0, quota: 0 });
                }
            }).catch(() => resolve({ usage: 0, quota: 0 }));
        });
    };

    const saveAutoBackup = (backupData) => {
        return new Promise((resolve, reject) => {
            init().then(db => {
                const tx = db.transaction('backups', 'readwrite');
                const store = tx.objectStore('backups');
                const fallbackKey = backupData.timestamp || new Date().toISOString();
                robustPut(store, backupData, fallbackKey);
                
                tx.oncomplete = () => {
                    // Limit backups to last 5 entries to prevent database bloat
                    const tx2 = db.transaction('backups', 'readwrite');
                    const store2 = tx2.objectStore('backups');
                    const req = store2.openCursor(null, 'prev');
                    let count = 0;
                    req.onsuccess = (e) => {
                        const cursor = e.target.result;
                        if (cursor) {
                            count++;
                            if (count > 5) {
                                cursor.delete();
                            }
                            cursor.continue();
                        }
                    };
                    tx2.oncomplete = () => {
                        triggerAutoSave();
                        resolve(true);
                    };
                };
                tx.onerror = () => reject(tx.error);
            }).catch(reject);
        });
    };

    const getLatestAutoBackup = () => {
        return new Promise((resolve) => {
            init().then(db => {
                const tx = db.transaction('backups', 'readonly');
                const store = tx.objectStore('backups');
                const req = store.openCursor(null, 'prev'); // Get newest first
                req.onsuccess = (e) => {
                    const cursor = e.target.result;
                    if (cursor) {
                        resolve(cursor.value);
                    } else {
                        resolve(null);
                    }
                };
                req.onerror = () => resolve(null);
            }).catch(() => resolve(null));
        });
    };


    // --- Local File Database Sync Implementation ---
    const getLinkedFileDB = () => {
        return new Promise((resolve) => {
            const request = indexedDB.open('StockMasterLinkedFileDB', 1);
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('FileHandles')) {
                    db.createObjectStore('FileHandles');
                }
            };
            request.onsuccess = (e) => resolve(e.target.result);
            request.onerror = () => resolve(null);
        });
    };

    const getLocalFileHandle = () => {
        return getLinkedFileDB().then(db => {
            if (!db) return null;
            return new Promise((resolve) => {
                const tx = db.transaction('FileHandles', 'readonly');
                const store = tx.objectStore('FileHandles');
                const req = store.get('localDbFileHandle');
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            });
        });
    };

    const saveLocalFileHandle = (handle) => {
        return getLinkedFileDB().then(db => {
            if (!db) return;
            return new Promise((resolve) => {
                const tx = db.transaction('FileHandles', 'readwrite');
                const store = tx.objectStore('FileHandles');
                const req = store.put(handle, 'localDbFileHandle');
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
            });
        });
    };

    const removeLocalFileHandle = () => {
        return getLinkedFileDB().then(db => {
            if (!db) return;
            return new Promise((resolve) => {
                const tx = db.transaction('FileHandles', 'readwrite');
                const store = tx.objectStore('FileHandles');
                const req = store.delete('localDbFileHandle');
                req.onsuccess = () => resolve();
                req.onerror = () => resolve();
            });
        });
    };

    const generateBackupPayload = async () => {
        const booksList = JSON.parse(localStorage.getItem('stockMasterBooks') || '[]');
        const currentBookId = localStorage.getItem('stockMasterActiveBook') || 'default';
        const currentPrices = JSON.parse(localStorage.getItem('stockMasterCurrentPrices') || '{}');
        
        const allBooksData = {};
        const allAggNotes = {};
        const historicalPrices = {};

        booksList.forEach(book => {
            const stored = localStorage.getItem(`stockMasterData_${book.id}`);
            allBooksData[book.id] = stored ? JSON.parse(stored) : [];
            const storedAggNotes = localStorage.getItem(`stockMasterAggNotes_${book.id}`);
            allAggNotes[book.id] = storedAggNotes ? JSON.parse(storedAggNotes) : {};
        });

        const tickers = await getAllTickers();
        for (const ticker of tickers) {
            const prices = await getPrices(ticker);
            historicalPrices[ticker] = prices || [];
        }

        return {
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
    };

    const verifyFilePermission = async (fileHandle, readWrite) => {
        const options = {};
        if (readWrite) {
            options.mode = 'readwrite';
        }
        try {
            if ((await fileHandle.queryPermission(options)) === 'granted') {
                return true;
            }
            if ((await fileHandle.requestPermission(options)) === 'granted') {
                return true;
            }
        } catch (e) {
            console.warn("Permission verification error:", e);
        }
        return false;
    };

    const writeDataToLinkedFile = async () => {
        if (!localFileHandle) {
            localFileHandle = await getLocalFileHandle();
        }
        if (!localFileHandle) return false;

        try {
            const hasPermission = await verifyFilePermission(localFileHandle, true);
            if (!hasPermission) {
                console.warn("No write permission for local database file.");
                updateLinkedFileUIStatus("Cần xác nhận quyền ghi file...", "warning");
                return false;
            }

            const payload = await generateBackupPayload();
            const writable = await localFileHandle.createWritable();
            await writable.write(JSON.stringify(payload, null, 2));
            await writable.close();
            
            localStorage.setItem('stockMasterLastSynced', payload.timestamp);
            updateLinkedFileUIStatus("Đồng bộ thành công lúc: " + new Date().toLocaleTimeString(), "success");
            return true;
        } catch (err) {
            console.error("Error writing to local database file:", err);
            updateLinkedFileUIStatus("Lỗi đồng bộ: " + err.message, "error");
            return false;
        }
    };

    const triggerAutoSave = () => {
        if (!localFileHandle) return; // Only trigger if a file is active
        if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
        autoSaveTimeout = setTimeout(() => {
            writeDataToLinkedFile();
        }, 800);
    };

    // Shared internal loader logic
    const importJSONPayload = async (parsed, fileName) => {
        if (!parsed.books || !parsed.data) {
            console.warn("Local database file invalid structure.");
            return false;
        }

        console.log("Loading data from database payload:", fileName);

        // Wipe local prefixes
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && (key.startsWith('stockMasterData_') || key.startsWith('stockMasterAggNotes_') || key.startsWith('stockMasterHistPrices_'))) {
                localStorage.removeItem(key);
            }
        }

        const tickers = await getAllTickers();
        for (const tk of tickers) {
            await rawDeletePrices(tk);
        }

        // Restore books & active
        localStorage.setItem('stockMasterBooks', JSON.stringify(parsed.books));
        
        const currentLocalActive = localStorage.getItem('stockMasterActiveBook') || localStorage.getItem('stockMasterCurrentBook');
        const activeBook = (currentLocalActive && parsed.books.some(b => b.id === currentLocalActive))
            ? currentLocalActive
            : (parsed.activeBook || parsed.books[0]?.id || 'default');
            
        localStorage.setItem('stockMasterActiveBook', activeBook);
        localStorage.setItem('stockMasterCurrentBook', activeBook);
        
        // Restore trades
        for (const [bookId, trades] of Object.entries(parsed.data)) {
            localStorage.setItem(`stockMasterData_${bookId}`, JSON.stringify(trades));
            await rawSaveTrades(bookId, trades);
        }

        // Restore metadata
        await rawSaveTrades('__metadata__', {
            booksList: parsed.books,
            currentBookId: activeBook,
            currentPrices: parsed.currentPrices || {},
            excludedTickers: [],
            updatedAt: new Date().toISOString()
        });

        // Restore historical prices
        if (parsed.historicalPrices) {
            for (const [tk, prices] of Object.entries(parsed.historicalPrices)) {
                await rawSavePrices(tk, prices);
            }
        }

        // Restore current prices
        if (parsed.currentPrices) {
            localStorage.setItem('stockMasterCurrentPrices', JSON.stringify(parsed.currentPrices));
        }

        // Restore settings
        if (parsed.theme) localStorage.setItem('stockMasterTheme', parsed.theme);
        if (parsed.rrgBenchmark) localStorage.setItem('rrgBenchmark', parsed.rrgBenchmark);
        if (parsed.rrgSelectedTickers) {
            localStorage.setItem('rrgSelectedTickers', typeof parsed.rrgSelectedTickers === 'string' ? parsed.rrgSelectedTickers : JSON.stringify(parsed.rrgSelectedTickers));
        }
        if (parsed.rrgTailLength) localStorage.setItem('rrgTailLength', parsed.rrgTailLength);
        if (parsed.rrgCycleType) localStorage.setItem('rrgCycleType', parsed.rrgCycleType);

        return true;
    };

    const loadDataFromLinkedFile = async () => {
        if (!localFileHandle) {
            localFileHandle = await getLocalFileHandle();
        }
        if (!localFileHandle) return false;

        try {
            const hasPermission = await verifyFilePermission(localFileHandle, false);
            if (!hasPermission) {
                updateLinkedFileUIStatus("Chờ xác nhận quyền đọc...", "warning");
                return false;
            }

            const file = await localFileHandle.getFile();
            const text = await file.text();
            if (!text || text.trim() === '') return false;
            
            const parsed = JSON.parse(text);
            const success = await importJSONPayload(parsed, file.name);
            if (success) {
                updateLinkedFileUIStatus(`Đã kết nối và nạp từ: ${file.name}`, "success");
                return true;
            }
            return false;
        } catch (err) {
            console.error("Error loading local file database:", err);
            updateLinkedFileUIStatus("Lỗi đọc file: " + err.message, "error");
            return false;
        }
    };

    const updateLinkedFileUIStatus = (message, type = "info") => {
        const el = document.getElementById('db-file-status');
        if (!el) return;
        
        let color = "#94a3b8"; 
        let icon = "fa-info-circle";
        
        if (type === "success") {
            color = "#10b981"; 
            icon = "fa-check-circle";
        } else if (type === "error") {
            color = "#ef4444"; 
            icon = "fa-exclamation-circle";
        } else if (type === "warning") {
            color = "#f59e0b"; 
            icon = "fa-triangle-exclamation";
        }
        
        el.style.borderColor = color + "33";
        el.style.color = color;
        el.innerHTML = `<i class="fa-solid ${icon}"></i> ${message}`;
        
        const btnLink = document.getElementById('link-db-file-btn');
        const btnUnlink = document.getElementById('unlink-db-file-btn');
        const btnSync = document.getElementById('sync-now-db-btn');
        
        const legacyName = localStorage.getItem('legacyDbFileName');
        if (localFileHandle) {
            if (btnLink) btnLink.innerHTML = `<i class="fa-solid fa-file-export"></i> Đổi File Database`;
            if (btnUnlink) btnUnlink.classList.remove('hidden');
            if (btnSync) {
                btnSync.classList.remove('hidden');
                btnSync.innerHTML = `<i class="fa-solid fa-rotate"></i> Lưu Lại`;
            }
        } else if (legacyName) {
            if (btnLink) btnLink.innerHTML = `<i class="fa-solid fa-file-export"></i> Nạp File Khác`;
            if (btnUnlink) btnUnlink.classList.remove('hidden');
            if (btnSync) {
                btnSync.classList.remove('hidden');
                btnSync.innerHTML = `<i class="fa-solid fa-download"></i> Tải Xuống DB`;
            }
        } else {
            if (btnLink) btnLink.innerHTML = `<i class="fa-solid fa-link"></i> Liên Kết File Database`;
            if (btnUnlink) btnUnlink.classList.add('hidden');
            if (btnSync) btnSync.classList.add('hidden');
        }
    };

    const handleLinkFile = async () => {
        try {
            if (typeof window.showOpenFilePicker !== 'function') {
                throw new Error("Trình duyệt không hỗ trợ File System Access API");
            }
            const [handle] = await window.showOpenFilePicker({
                types: [{
                    description: 'StockMaster Database File (*.json, *.db)',
                    accept: {
                        'application/json': ['.json', '.db'],
                        'text/plain': ['.json', '.db']
                    }
                }],
                excludeAcceptAllOption: true,
                multiple: false
            });
            
            if (handle) {
                localFileHandle = handle;
                await saveLocalFileHandle(handle);
                localStorage.removeItem('legacyDbFileName');
                
                const file = await handle.getFile();
                const isRestore = await window.confirmAsync(`Bạn đã chọn liên kết file "${file.name}".\n\nBạn có muốn NẠP dữ liệu từ file này đè lên trang web hiện tại không?\n(Chọn 'Đồng ý' để nạp dữ liệu từ file, chọn 'Hủy bỏ' để GHI ĐÈ dữ liệu hiện tại trên web vào file này)`, "Liên kết File Database");
                
                if (isRestore) {
                    const loaded = await loadDataFromLinkedFile();
                    if (loaded) {
                        alert("Đã tải dữ liệu từ file database thành công! Trang web sẽ tự động reload.");
                        window.location.reload();
                    }
                } else {
                    const saved = await writeDataToLinkedFile();
                    if (saved) {
                        alert(`Đã liên kết và lưu dữ liệu hiện tại vào file: ${file.name}`);
                    }
                }
            }
        } catch (err) {
            console.error("Error picking database file:", err);
            if (err.name === 'AbortError') return;
            
            // Check for Iframe/Security errors or lack of FSA support
            const isIframeError = err.name === 'SecurityError' || 
                                 (err.message && (err.message.includes('sub frame') || err.message.includes('origin') || err.message.includes('cross-origin')));
            
            if (isIframeError || typeof window.showOpenFilePicker !== 'function') {
                await runLegacyFilePicker();
            } else {
                alert("Lỗi khi liên kết file: " + err.message);
            }
        }
    };

    const runLegacyFilePicker = async () => {
        return new Promise((resolve) => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json,.db';
            input.style.display = 'none';
            document.body.appendChild(input);
            
            input.addEventListener('change', async (e) => {
                const file = e.target.files[0];
                if (!file) {
                    document.body.removeChild(input);
                    resolve(false);
                    return;
                }
                
                try {
                    const text = await file.text();
                    const parsed = JSON.parse(text);
                    if (!parsed.books || !parsed.data) {
                        alert("Cấu trúc file database không đúng định dạng (.json hoặc .db hợp lệ)!");
                        document.body.removeChild(input);
                        resolve(false);
                        return;
                    }
                    
                    const isRestore = await window.confirmAsync(`Bạn đã chọn file "${file.name}".\n\nHệ thống phát hiện bạn đang chạy trong môi trường bảo mật của Iframe (không hỗ trợ Tự Động Lưu trực tiếp xuống file).\n\nBạn có muốn NẠP dữ liệu từ file này đè lên trang web hiện tại không?\n(Chọn 'Đồng ý' để nạp dữ liệu từ file, chọn 'Hủy bỏ' để GHI ĐÈ dữ liệu hiện tại trên web vào file này)`, "Nạp File Database trong Iframe");
                    
                    if (isRestore) {
                        const success = await importJSONPayload(parsed, file.name);
                        if (success) {
                            localFileHandle = null;
                            await removeLocalFileHandle();
                            localStorage.setItem('legacyDbFileName', file.name);
                            alert("Đã tải dữ liệu từ file database thành công! Trang web sẽ tự động reload.");
                            window.location.reload();
                        }
                    } else {
                        localFileHandle = null;
                        await removeLocalFileHandle();
                        localStorage.setItem('legacyDbFileName', file.name);
                        await downloadDatabaseFile(file.name);
                    }
                } catch (err) {
                    alert("Lỗi khi nạp file: " + err.message);
                }
                document.body.removeChild(input);
                resolve(true);
            });
            
            input.click();
        });
    };

    const downloadDatabaseFile = async (prefName) => {
        try {
            const payload = await generateBackupPayload();
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const fileName = prefName || localStorage.getItem('legacyDbFileName') || 'database.db';
            a.href = url;
            a.download = fileName.endsWith('.db') || fileName.endsWith('.json') ? fileName : fileName + '.db';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            // Set legacy file name indicator
            localStorage.setItem('legacyDbFileName', fileName);
            updateLinkedFileUIStatus(`Đã lưu và tải xuống: ${fileName}`, "success");
            return true;
        } catch (err) {
            alert("Lỗi khi tải xuống database: " + err.message);
            return false;
        }
    };

    const handleUnlinkFile = async () => {
        const confirmUnlink = await window.confirmAsync("Hủy liên kết sẽ dừng việc tự động đồng bộ hóa dữ liệu xuống file cục bộ. Dữ liệu hiện tại trên web vẫn được giữ nguyên. Bạn có muốn tiếp tục?", "Hủy liên kết file database");
        if (confirmUnlink) {
            localFileHandle = null;
            await removeLocalFileHandle();
            localStorage.removeItem('legacyDbFileName');
            updateLinkedFileUIStatus("Chưa liên kết file dữ liệu cục bộ");
            alert("Đã hủy liên kết file database.");
        }
    };

    const handleSyncNow = async () => {
        const legacyName = localStorage.getItem('legacyDbFileName');
        if (localFileHandle) {
            const saved = await writeDataToLinkedFile();
            if (saved) {
                alert("Đã đồng bộ toàn bộ dữ liệu xuống file cục bộ thành công!");
            } else {
                alert("Đồng bộ thất bại, vui lòng kiểm tra quyền truy cập file!");
            }
        } else if (legacyName) {
            const success = await downloadDatabaseFile(legacyName);
            if (success) {
                alert("Đã tạo và tải xuống bản cập nhật database thành công!");
            }
        }
    };

    const initLinkedFile = async () => {
        localFileHandle = await getLocalFileHandle();
        const legacyName = localStorage.getItem('legacyDbFileName');
        if (localFileHandle) {
            try {
                const opt = { mode: 'readwrite' };
                const perm = await localFileHandle.queryPermission(opt);
                if (perm === 'granted') {
                    const loaded = await loadDataFromLinkedFile();
                    if (loaded) {
                        console.log("Auto-loaded database from linked file.");
                    }
                } else {
                    const file = await localFileHandle.getFile();
                    updateLinkedFileUIStatus(`Chờ mở khóa file: ${file.name} (Bấm Đồng bộ hoặc Đổi file để kích hoạt)`, "warning");
                }
            } catch (e) {
                console.error("Error auto-initializing file handle:", e);
                updateLinkedFileUIStatus("Lỗi khởi tạo file cơ sở dữ liệu", "error");
            }
        } else if (legacyName) {
            updateLinkedFileUIStatus(`Chế độ Iframe: Đã liên kết với "${legacyName}". Hãy bấm Tải Xuống DB để sao lưu khi hoàn tất.`, "success");
        } else {
            updateLinkedFileUIStatus("Chưa liên kết file dữ liệu cục bộ");
        }
    };


    const close = () => {
        if (dbInstance) {
            dbInstance.close();
            dbInstance = null;
        }
    };

    return {
        init,
        getPrices,
        savePrices,
        deletePrices,
        getAllTickers,
        getAllPricesMetadata,
        getTrades,
        saveTrades,
        deleteTrades,
        saveAutoBackup,
        getLatestAutoBackup,
        getStats,
        close,

        // Raw operations
        rawSavePrices,
        rawDeletePrices,
        rawSaveTrades,
        rawDeleteTrades,

        // Linked File Sync API
        localFileHandle,
        getLocalFileHandle,
        saveLocalFileHandle,
        removeLocalFileHandle,
        writeDataToLinkedFile,
        loadDataFromLinkedFile,
        triggerAutoSave,
        initLinkedFile,
        handleLinkFile,
        handleUnlinkFile,
        handleSyncNow,
        updateLinkedFileUIStatus,
        importJSONPayload,
        runLegacyFilePicker,
        downloadDatabaseFile
    };
})();
