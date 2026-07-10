// ===== UTILS MODULE =====
function formatCurrency(value) {
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value);
}

function formatPriceDbPrice(value) {
    // Keeping exactly 2 decimal places (comma format for vi-VN locale, e.g. 22.200,00)
    return new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function getCurrentPrice(ticker) {
    if (!ticker) return 0;
    const cleanTicker = String(ticker).trim().toUpperCase();
    const price = currentPrices[cleanTicker] || 0;
    return price >= 1000 ? price / 1000 : price;
}

function calcSMA(data, period) {
    const sma = [];
    for (let i = 0; i < data.length; i++) {
        if (i < period - 1) {
            let sum = 0;
            for (let j = 0; j <= i; j++) sum += data[j];
            sma.push(sum / (i + 1));
        } else {
            let sum = 0;
            for (let j = 0; j < period; j++) sum += data[i - j];
            sma.push(sum / period);
        }
    }
    return sma;
}

function globalResampleData(dataList, mode) {
    const chrono = [...dataList].reverse();
    if (mode === 'daily') return chrono;

    const resampled = [];
    const seenWeeks = new Set();
    for (let i = chrono.length - 1; i >= 0; i--) {
        const date = new Date(chrono[i].dateVal);
        const year = date.getFullYear();
        const oneJan = new Date(year, 0, 1);
        const numberOfDays = Math.floor((date - oneJan) / (24 * 60 * 60 * 1000));
        const weekNum = Math.ceil((date.getDay() + 1 + numberOfDays) / 7);
        const weekKey = `${year}-${weekNum}`;

        if (!seenWeeks.has(weekKey)) {
            seenWeeks.add(weekKey);
            resampled.push(chrono[i]);
        }
    }
    return resampled.reverse();
}

function parseDateToTimestamp(s) {
    const p = s.split('/');
    return new Date(p[2], p[1]-1, p[0]).getTime();
}

function parseDate(val) {
    if (val instanceof Date) return val;
    if (!val) return new Date(0);
    if (typeof val === 'number') {
        const dateObj = XLSX.SSF.parse_date_code(val);
        if (dateObj) return new Date(dateObj.y, dateObj.m - 1, dateObj.d);
    }
    if (typeof val === 'string') {
        let s = val.trim().split(' ')[0].split('T')[0];
        if (s.includes('-')) {
            const parts = s.split('-');
            if (parts.length === 3) {
                return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
            }
        } else if (s.includes('/')) {
            const parts = s.split('/');
            if (parts.length === 3) {
                const yearStr = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
                return new Date(parseInt(yearStr), parseInt(parts[1]) - 1, parseInt(parts[0]));
            }
        }
    }
    return new Date(0);
}

function applyTheme(theme) {
    if (theme === 'light') {
        document.body.classList.add('light-theme');
        updateChartThemeColors(true);
    } else {
        document.body.classList.remove('light-theme');
        updateChartThemeColors(false);
    }
}

function updateChartThemeColors(isLight) {
    if (!equityChartInstance) return;
    const textColor = isLight ? '#0f172a' : '#f8fafc';
    const gridColor = isLight ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.05)';

    equityChartInstance.options.scales.y.ticks.color = textColor;
    equityChartInstance.options.scales.y.grid.color = gridColor;
    equityChartInstance.update();

    if (allocationChartInstance) {
        allocationChartInstance.options.plugins.legend.labels.color = textColor;
        allocationChartInstance.update();
    }
}

function formatNumberString(val) {
    if (val === undefined || val === null || val === '') return '';
    let cleanVal = String(val).replace(/[^0-9.]/g, '');
    const dotIndex = cleanVal.indexOf('.');
    if (dotIndex !== -1) {
        cleanVal = cleanVal.substring(0, dotIndex + 1) + cleanVal.substring(dotIndex + 1).replace(/\./g, '');
    }
    let parts = cleanVal.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (parts.length > 1) parts[1] = parts[1].substring(0, 4);
    return parts.join('.');
}

function initNumericInputsFormatting() {
    const ids = ['trade-volume', 'trade-price'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            // Format existing value on startup if any
            if (el.value) {
                el.value = formatNumberString(el.value);
            }

            el.addEventListener('input', (e) => {
                let cursorPosition = e.target.selectionStart;
                let originalLength = e.target.value.length;
                let cleanVal = e.target.value.replace(/[^0-9.]/g, '');
                const dotIndex = cleanVal.indexOf('.');
                if (dotIndex !== -1) {
                    cleanVal = cleanVal.substring(0, dotIndex + 1) + cleanVal.substring(dotIndex + 1).replace(/\./g, '');
                }
                let parts = cleanVal.split('.');
                parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
                if (parts.length > 1) parts[1] = parts[1].substring(0, 4);
                e.target.value = parts.join('.');
                let newLength = e.target.value.length;
                e.target.setSelectionRange(cursorPosition + (newLength - originalLength), cursorPosition + (newLength - originalLength));
            });
        }
    });
}

function getPeriodDates(period, customFrom, customTo) {
    const today = new Date();
    let fromDate = new Date();
    let toDate = new Date();

    today.setHours(0,0,0,0);

    switch(period) {
        case 'this-week':
            const dayOfWeek = today.getDay();
            const diffToMonday = today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1);
            fromDate = new Date(today.setDate(diffToMonday));
            fromDate.setHours(0,0,0,0);
            toDate = new Date();
            toDate.setHours(23,59,59,999);
            break;
        case 'last-week':
            const currentDay = today.getDay();
            const diffToLastMonday = today.getDate() - (currentDay === 0 ? 6 : currentDay - 1) - 7;
            fromDate = new Date(today.setDate(diffToLastMonday));
            fromDate.setHours(0,0,0,0);
            toDate = new Date(fromDate);
            toDate.setDate(fromDate.getDate() + 6);
            toDate.setHours(23,59,59,999);
            break;
        case 'this-month':
            fromDate = new Date(today.getFullYear(), today.getMonth(), 1);
            toDate = new Date();
            toDate.setHours(23,59,59,999);
            break;
        case 'last-month':
            fromDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
            toDate = new Date(today.getFullYear(), today.getMonth(), 0);
            toDate.setHours(23,59,59,999);
            break;
        case 'this-year':
            fromDate = new Date(today.getFullYear(), 0, 1);
            toDate = new Date();
            toDate.setHours(23,59,59,999);
            break;
        case 'last-year':
            fromDate = new Date(today.getFullYear() - 1, 0, 1);
            toDate = new Date(today.getFullYear() - 1, 11, 31);
            toDate.setHours(23,59,59,999);
            break;
        case 'custom':
            fromDate = customFrom ? new Date(customFrom) : new Date(0);
            fromDate.setHours(0,0,0,0);
            toDate = customTo ? new Date(customTo) : new Date();
            toDate.setHours(23,59,59,999);
            break;
    }
    return { fromDate, toDate };
}

function makeTableHeadersSortable(table) {
    if (!table) return;
    const headers = table.querySelectorAll('thead th');
    headers.forEach((header, index) => {
        const text = header.textContent.trim();
        if (text === 'Điều chỉnh' || text === 'Hành động' || text === '') return;

        header.style.cursor = 'pointer';
        header.title = 'Click để sắp xếp';
        
        // Add a sort icon if not already present
        let icon = header.querySelector('.sort-icon');
        if (!icon) {
            icon = document.createElement('i');
            icon.className = 'fa-solid fa-sort sort-icon';
            icon.style.marginLeft = '6px';
            icon.style.fontSize = '0.7rem';
            icon.style.opacity = '0.5';
            header.appendChild(icon);
        }

        header.addEventListener('click', () => {
            const rows = Array.from(table.querySelectorAll('tbody tr'));
            if (rows.length === 0 || rows[0].querySelector('.empty-state')) return;

            const isAscending = header.dataset.sortDirection !== 'asc';
            
            rows.sort((rowA, rowB) => {
                const cellA = rowA.cells[index]?.textContent.trim() || '';
                const cellB = rowB.cells[index]?.textContent.trim() || '';
                
                // Parse numeric/date values
                const numA = parseFormattedNumber(cellA);
                const numB = parseFormattedNumber(cellB);
                
                if (!isNaN(numA) && !isNaN(numB)) {
                    return isAscending ? numA - numB : numB - numA;
                }
                
                // Try parsing as dates if it looks like date (e.g. DD/MM/YYYY or YYYY-MM-DD)
                if ((cellA.includes('/') || cellA.includes('-')) && (cellB.includes('/') || cellB.includes('-'))) {
                    const dateA = new Date(parseDate(cellA));
                    const dateB = new Date(parseDate(cellB));
                    if (!isNaN(dateA) && !isNaN(dateB)) {
                        return isAscending ? dateA - dateB : dateB - dateA;
                    }
                }
                
                return isAscending 
                    ? cellA.localeCompare(cellB, 'vi', { sensitivity: 'base' })
                    : cellB.localeCompare(cellA, 'vi', { sensitivity: 'base' });
            });
            
            // Clear other header states
            headers.forEach(h => {
                h.dataset.sortDirection = '';
                const i = h.querySelector('.sort-icon');
                if (i) {
                    i.className = 'fa-solid fa-sort sort-icon';
                    i.style.opacity = '0.5';
                }
            });

            // Set state
            header.dataset.sortDirection = isAscending ? 'asc' : 'desc';
            icon.className = isAscending ? 'fa-solid fa-sort-up sort-icon' : 'fa-solid fa-sort-down sort-icon';
            icon.style.opacity = '1';

            // Re-render
            const tbody = table.querySelector('tbody');
            if (tbody) {
                tbody.innerHTML = '';
                rows.forEach(row => tbody.appendChild(row));
            }
        });
    });
}

function parseFormattedNumber(str) {
    const cleanStr = str.replace(/[đ%đ\s]/g, '')
                        .replace(/\./g, '')
                        .replace(/,/g, '.')
                        .trim();
    if (cleanStr === '' || cleanStr === '-' || cleanStr === '---') return NaN;
    const val = parseFloat(cleanStr);
    return val;
}

// ===== RESPONSIVE MOBILE SIDEBAR TOGGLE =====
document.addEventListener('DOMContentLoaded', () => {
    initResponsiveSidebar();
});

function initResponsiveSidebar() {
    const sidebar = document.querySelector('.sidebar');
    const container = document.querySelector('.app-container');
    
    if (!sidebar || !container) return;

    // Create overlay if not already existing
    let overlay = document.querySelector('.sidebar-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'sidebar-overlay';
        container.appendChild(overlay);
    }

    // Create mobile toggle button if not already existing
    let toggleBtn = document.querySelector('.mobile-nav-toggle');
    if (!toggleBtn) {
        toggleBtn = document.createElement('button');
        toggleBtn.className = 'mobile-nav-toggle';
        toggleBtn.setAttribute('type', 'button');
        toggleBtn.setAttribute('aria-label', 'Toggle Navigation');
        toggleBtn.innerHTML = '<i class="fa-solid fa-bars"></i>';
        container.appendChild(toggleBtn);
    }

    // Toggle event listener
    toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        sidebar.classList.toggle('active');
        overlay.classList.toggle('active');
    });

    // Overlay click event listener to close
    overlay.addEventListener('click', () => {
        sidebar.classList.remove('active');
        overlay.classList.remove('active');
    });

    // Close sidebar when a navigation link or button is clicked
    const interactiveItems = sidebar.querySelectorAll('.nav-item, #add-trade-btn, select, button');
    interactiveItems.forEach(item => {
        // Exclude selectors that should not trigger sidebar close (like select itself, but options are fine)
        if (item.tagName.toLowerCase() === 'select') return;
        
        item.addEventListener('click', () => {
            // Give a tiny delay for any click action to register
            setTimeout(() => {
                sidebar.classList.remove('active');
                overlay.classList.remove('active');
            }, 150);
        });
    });
}

window.confirmAsync = function(message, title = "Xác nhận") {
    return new Promise((resolve) => {
        // Create elements
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.style.opacity = '0';
        overlay.style.transition = 'opacity 0.2s ease';
        overlay.style.zIndex = '99999';
        
        const modal = document.createElement('div');
        modal.className = 'modal-content glass';
        modal.style.maxWidth = '420px';
        modal.style.transform = 'translateY(-20px)';
        modal.style.transition = 'transform 0.2s ease';
        
        // Header
        const header = document.createElement('div');
        header.className = 'modal-header';
        header.innerHTML = `
            <h2 style="margin: 0; font-size: 1.25rem; display: flex; align-items: center; gap: 8px;">
                <i class="fa-solid fa-circle-question text-amber-500" style="color: #f59e0b;"></i> ${title}
            </h2>
        `;
        
        // Body (Message)
        const body = document.createElement('div');
        body.style.padding = '8px 0 20px 0';
        body.style.color = 'var(--text-secondary)';
        body.style.fontSize = '0.95rem';
        body.style.lineHeight = '1.5';
        body.style.whiteSpace = 'pre-wrap';
        body.textContent = message;
        
        // Actions
        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.justifyContent = 'flex-end';
        actions.style.gap = '12px';
        
        const btnNo = document.createElement('button');
        btnNo.className = 'btn secondary';
        btnNo.style.padding = '8px 16px';
        btnNo.style.fontSize = '0.9rem';
        btnNo.textContent = 'Hủy bỏ';
        
        const btnYes = document.createElement('button');
        btnYes.className = 'btn primary';
        btnYes.style.padding = '8px 16px';
        btnYes.style.fontSize = '0.9rem';
        btnYes.innerHTML = '<i class="fa-solid fa-check"></i> Đồng ý';
        
        actions.appendChild(btnNo);
        actions.appendChild(btnYes);
        
        modal.appendChild(header);
        modal.appendChild(body);
        modal.appendChild(actions);
        overlay.appendChild(modal);
        
        document.body.appendChild(overlay);
        
        // Trigger reflow & transition
        setTimeout(() => {
            overlay.style.opacity = '1';
            modal.style.transform = 'translateY(0)';
        }, 10);
        
        // Cleanup helper
        const close = (result) => {
            overlay.style.opacity = '0';
            modal.style.transform = 'translateY(-20px)';
            setTimeout(() => {
                if (document.body.contains(overlay)) {
                    document.body.removeChild(overlay);
                }
                resolve(result);
            }, 200);
        };
        
        btnNo.addEventListener('click', () => close(false));
        btnYes.addEventListener('click', () => close(true));
        
        // Close on clicking overlay outside modal
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) close(false);
        });
        
        // Support ESC key
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                document.removeEventListener('keydown', handleKeyDown);
                close(false);
            }
        };
        document.addEventListener('keydown', handleKeyDown);
    });
};

