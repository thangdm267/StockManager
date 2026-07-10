// ===== CHART CONTROLLER MODULE =====
function initChart() {
    const ctx = document.getElementById('equityChart').getContext('2d');

    const gradientProfit = ctx.createLinearGradient(0, 0, 0, 400);
    gradientProfit.addColorStop(0, 'rgba(59, 130, 246, 0.4)');
    gradientProfit.addColorStop(1, 'rgba(59, 130, 246, 0.0)');

    const gradientLoss = ctx.createLinearGradient(0, 0, 0, 400);
    gradientLoss.addColorStop(0, 'rgba(239, 68, 68, 0.4)');
    gradientLoss.addColorStop(1, 'rgba(239, 68, 68, 0.0)');

    equityChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Lãi/Lỗ',
                data: [],
                yAxisID: 'y',
                borderColor: '#3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                fill: {
                    target: 'origin',
                    above: gradientProfit,
                    below: gradientLoss
                },
                borderWidth: 2,
                tension: 0.4,
                pointRadius: 2.5,
                pointHoverRadius: 5,
                pointBackgroundColor: '#3b82f6',
                pointBorderColor: '#3b82f6',
                pointBorderWidth: 1
            }, {
                label: 'Vốn',
                data: [],
                yAxisID: 'y1',
                borderColor: '#10b981',
                backgroundColor: 'transparent',
                borderWidth: 2,
                borderDash: [],
                fill: false,
                tension: 0.4,
                pointRadius: 2.5,
                pointHoverRadius: 5,
                pointBackgroundColor: '#10b981',
                pointBorderColor: '#10b981',
                pointBorderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        title: function (context) {
                            const index = context[0].dataIndex;
                            return equityChartInstance.tradeDetails ? equityChartInstance.tradeDetails[index] : context[0].label;
                        },
                        label: function (context) {
                            let label = context.dataset.label || '';
                            if (label) label += ': ';
                            let val = context.parsed.y;
                            return label + new Intl.NumberFormat('vi-VN').format(val);
                        }
                    }
                }
            },
            scales: {
                x: {
                    display: true,
                    title: {
                        display: true,
                        text: 'Tiến trình giao dịch (Phiên / Ngày)',
                        color: '#f8fafc',
                        font: { size: 12, weight: 'bold' }
                    },
                    grid: { display: false },
                    ticks: { color: '#f8fafc', maxRotation: 45, minRotation: 45 }
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: {
                        display: true,
                        text: 'Lãi / Lỗ (VND)',
                        color: '#3b82f6',
                        font: { size: 12, weight: 'bold' }
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#f8fafc' }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: {
                        display: true,
                        text: 'Tổng vốn đầu tư (VND)',
                        color: '#10b981',
                        font: { size: 12, weight: 'bold' }
                    },
                    grid: { drawOnChartArea: false },
                    ticks: { color: '#f8fafc' }
                }
            },
            onClick: (event, elements) => {
                if (elements && elements.length > 0) {
                    const firstElement = elements[0];
                    const index = firstElement.index;
                    if (equityChartInstance.allocationSnapshots && equityChartInstance.allocationSnapshots[index]) {
                        const snapshot = equityChartInstance.allocationSnapshots[index];
                        if (allocationChartInstance) {
                            const allocLabels = Object.keys(snapshot);
                            const allocData = Object.values(snapshot);
                            allocationChartInstance.data.labels = allocLabels;
                            allocationChartInstance.data.datasets[0].data = allocData;
                            const allocTitle = document.querySelector('#allocationChart')?.closest('.glass')?.querySelector('h3');
                            if (allocTitle) {
                                const dateLabel = equityChartInstance.data.labels[index];
                                allocTitle.innerHTML = `<i class="fa-solid fa-chart-pie"></i> Phân bổ danh mục (${dateLabel === 'Bắt đầu' ? 'Ban đầu' : 'Mốc ' + dateLabel})`;
                            }
                            allocationChartInstance.update();
                        }
                    }
                }
            }
        }
    });

    // Allocation chart
    const ctxAlloc = document.getElementById('allocationChart');
    if (ctxAlloc) {
        allocationChartInstance = new Chart(ctxAlloc.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: [],
                datasets: [{
                    data: [],
                    backgroundColor: [
                        '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
                        '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1',
                        '#14b8a6', '#e11d48', '#0ea5e9', '#a855f7', '#d946ef'
                    ],
                    borderWidth: 0,
                    hoverOffset: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '55%',
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            color: '#f8fafc',
                            padding: 12,
                            font: { size: 11 },
                            usePointStyle: true,
                            pointStyle: 'circle'
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                const value = context.parsed;
                                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                const pct = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                                return `${context.label}: ${new Intl.NumberFormat('vi-VN').format(value)} (${pct}%)`;
                            }
                        }
                    }
                }
            }
        });
    }
}
