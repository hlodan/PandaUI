


    function getLocalISOString() {
        const tzoffset = (new Date()).getTimezoneOffset() * 60000;
        return (new Date(Date.now() - tzoffset)).toISOString().slice(0, 16);
    }

    export const originalOptions = {
        data() {
            return {
                currentTab: 'dashboard', isDarkMode: false,
                strains: [], vendors: [], products: [], logs: [], purchases: [], statsRange: 30,
                newLog: { productId: null, amount: 0.0, datetime: getLocalISOString(), stomachEmpty: true },
                editingLog: null,
                buyingProduct: null, buyAmount: 0, buyPrice: 0,
                newStrain: { name: '' }, 
                newVendorName: '',
                newProduct: { name: '', vendorId: null, strainId: null, amount: null, price: null, mitraPct: 1.5 },
                selectedProductId: null,
                tBreakTempDays: 7, 
                settings: { taperActive: false, taperStartDose: 15, taperStep: 0.2, taperStartDate: new Date().toISOString(), dailyLimit: 0, userWeight: 75, tolerance: 1, tBreakActive: false, tBreakStart: null, tBreakTarget: 7 },
                currentLevel: 0, currentGrams: 0, charts: {}
            }
        },
        computed: {
            recentLogs() { return [...this.logs].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 10); },
            sortedPurchases() { return [...this.purchases].sort((a, b) => new Date(b.timestamp || b.id) - new Date(a.timestamp || a.id)); },
            todayGrams() { return this.logs.filter(l => new Date(l.timestamp).toDateString() === new Date().toDateString() && !l.isAdjustment).reduce((s, l) => s + l.amount, 0); },
            totalSpent() { return this.purchases.reduce((sum, p) => sum + p.price, 0); },
            currentStreak() {
                if (this.logs.length === 0) return 0;
                let streak = 0; let currentDay = new Date(); currentDay.setHours(0,0,0,0);
                const oldestLog = new Date(Math.min(...this.logs.map(l => new Date(l.timestamp))));
                while (currentDay >= oldestLog) {
                    let g = this.logs.filter(l => !l.isAdjustment && new Date(l.timestamp).toDateString() === currentDay.toDateString()).reduce((s,l)=>s+l.amount,0);
                    let limit = this.settings.dailyLimit;
                    if (this.settings.taperActive) {
                        let daysPassed = Math.floor((currentDay - new Date(new Date(this.settings.taperStartDate).setHours(0,0,0,0))) / 86400000);
                        if (daysPassed >= 0) { limit = this.settings.dailyLimit; }
                    }
                    if (limit > 0 && g > limit) { if(currentDay.toDateString() !== new Date().toDateString()) break; } else { streak++; }
                    currentDay.setDate(currentDay.getDate() - 1);
                }
                return streak;
            },
            suggestedTolerance() { return null; },
            tBreakCurrentDay() {
                if(!this.settings.tBreakActive || !this.settings.tBreakStart) return 0;
                const diff = new Date() - new Date(this.settings.tBreakStart);
                return Math.floor(diff / 86400000) + 1; 
            },
            doseColorClass() { return 'bg-[#34C759]'; },
            doseTextColorClass() { return 'text-gray-500'; },
            doseInfoText() { return this.newLog.amount > 0 ? 'Zaznamenané množství: '+this.newLog.amount.toFixed(1)+' g' : 'Zapiš skutečné množství již užité dávky'; },
            timeSinceLastDoseStr() {
                const realLogs = this.logs.filter(l => !l.isAdjustment);
                if (realLogs.length === 0) return 'První dávka';
                const lastLogTime = new Date(Math.max(...realLogs.map(l => new Date(l.timestamp))));
                const diffMins = Math.floor((new Date() - lastLogTime) / 60000);
                if (diffMins < 0) return 'Teď';
                const h = Math.floor(diffMins / 60); const m = diffMins % 60;
                return h > 0 ? `${h}h ${m}m` : `${m}m`;
            },
            timeToCleanStr() { return '—'; },
            activePauseStr() {
                const realLogs = [...this.logs].filter(l => !l.isAdjustment).sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp));
                if(realLogs.length < 2) return "---";
                let totalMins = 0; let gapsCount = 0;
                for(let i=0; i<realLogs.length-1; i++) {
                    let start = new Date(realLogs[i].timestamp); let end = new Date(realLogs[i+1].timestamp);
                    if((end - start) > 48 * 3600000) continue; 
                    let curr = new Date(start);
                    while(curr < end) {
                        let h = curr.getHours(); let m = curr.getMinutes(); let timeFloat = h + (m/60);
                        if (!(timeFloat >= 23.5 || timeFloat < 5.0)) { totalMins++; }
                        curr.setMinutes(curr.getMinutes() + 1);
                    }
                    gapsCount++;
                }
                if(gapsCount === 0) return "---";
                let avg = Math.floor(totalMins / gapsCount);
                let h = Math.floor(avg / 60); let m = avg % 60;
                return `${h}h ${m}m`;
            },
            todayTaperLimit() { return 0; },
            taperRemaining() { return 0; },
            groupedCatalog() {
                let groups = {};
                this.strains.forEach(s => { groups[s.id] = { strainName: s.name, products: [] }; });
                groups['other'] = { strainName: 'Ostatní / Bez zařazení', products: [] };
                this.products.forEach(p => { if (groups[p.strainId]) { groups[p.strainId].products.push(p); } else { groups['other'].products.push(p); } });
                return Object.values(groups).filter(g => g.products.length > 0);
            },

            inventoryByProduct() { return []; },
            groupedInventory() { return []; },
            totalInventory() { return 0; },
            avgDailyGrams() {
                const realLogs = this.logs.filter(l => !l.isAdjustment); if(realLogs.length === 0) return 0;
                const oldest = new Date(Math.min(...realLogs.map(l => new Date(l.timestamp))));
                const days = Math.max(1, Math.ceil((new Date() - oldest) / 86400000));
                return realLogs.reduce((s, l) => s + l.amount, 0) / days;
            },
            daysRemaining() { return '—'; },
            lowStockWarnings() { return []; },
            taperCalendar() { return Array.from({length:28},(_,i)=>{const d=new Date();d.setDate(d.getDate()-27+i);const has=this.logs.some(l=>!l.isAdjustment&&new Date(l.timestamp).toDateString()===d.toDateString());return {date:d,label:d.getDate(),color:has?'bg-[#007AFF]':'bg-gray-200 dark:bg-gray-800 text-transparent'};}); },
            periodLogs() { return this.logs.filter(l => !l.isAdjustment && (new Date() - new Date(l.timestamp)) < this.statsRange * 86400000); },
            periodGrams() { return this.periodLogs.reduce((s, l) => s + l.amount, 0); },
            periodCost() {
                const p = this.purchases.filter(x => x.price > 0);
                const avgPrice = p.length > 0 ? (p.reduce((s,x)=>s+x.price,0) / p.reduce((s,x)=>s+x.amount,0)) : 4;
                return this.periodGrams * avgPrice;
            },
            projectedMonthlyCost() { return (this.periodCost / this.statsRange) * 30.4; },
            projectedYearlyCost() { return (this.periodCost / this.statsRange) * 365; },
            lastWeekToday() {
                const target = new Date(); target.setDate(target.getDate() - 7);
                return this.logs.filter(l => !l.isAdjustment && new Date(l.timestamp).toDateString() === target.toDateString()).reduce((s, l) => s + l.amount, 0);
            },
            savedTaperGrams() {
                if(!this.settings.taperActive) return 0;
                const start = new Date(this.settings.taperStartDate);
                const actualConsumed = this.logs.filter(l => !l.isAdjustment && new Date(l.timestamp) >= start).reduce((s, l) => s + l.amount, 0);
                const days = Math.ceil((new Date() - start) / 86400000);
                return Math.max((days * this.settings.taperStartDose) - actualConsumed, 0);
            },
            savedTaperMoney() {
                const p = this.purchases.filter(x => x.price > 0);
                const avgPrice = p.length > 0 ? (p.reduce((s,x)=>s+x.price,0) / p.reduce((s,x)=>s+x.amount,0)) : 4;
                return this.savedTaperGrams * avgPrice;
            }
        },
        methods: {
            vibrate() { if(navigator.vibrate) navigator.vibrate(25); },
            setTab(t) { this.vibrate(); this.currentTab = t; if(t === 'stats') this.$nextTick(this.renderStats); if(t === 'dashboard') this.$nextTick(this.renderDash); },
            toggleDarkMode(manual = false) { 
                if(manual) this.vibrate(); if(this.isDarkMode) { document.documentElement.classList.add('dark'); } else { document.documentElement.classList.remove('dark'); }
                if(manual) localStorage.setItem('kr_dark', this.isDarkMode); this.$nextTick(() => { this.renderStats(); this.renderDash(); });
            },
            toggleTaper() { this.vibrate(); if(this.settings.taperActive && !this.settings.taperStartDate) this.settings.taperStartDate = new Date().toISOString(); this.saveData(); if(!this.settings.taperActive && !this.settings.tBreakActive && this.currentTab === 'taper') this.setTab('dashboard'); },
            startTBreak() { this.vibrate(); if(confirm('Zahájit Tolerance Break?')) { this.settings.tBreakActive = true; this.settings.tBreakStart = new Date().toISOString(); this.settings.tBreakTarget = this.tBreakTempDays || 7; this.saveData(); } },
            stopTBreak() { this.vibrate(); if(confirm('Ukončit pauzu?')) { this.settings.tBreakActive = false; this.saveData(); if(!this.settings.taperActive && this.currentTab === 'taper') this.setTab('dashboard'); } },
            adjustDose(v) { this.vibrate(); if(this.newLog.amount + v >= 0) this.newLog.amount += v; },
            setExactDose(v) { this.vibrate(); this.newLog.amount = v; },
            
            getLogCost(log) {
                if(log.isAdjustment) return 0;
                const p = this.products.find(x => x.id === log.productId);
                if(p && p.amount > 0) return (log.amount * (p.price / p.amount)).toFixed(1);
                return 0;
            },

            openBuyModal(id) {
                this.vibrate();
                const p = this.products.find(x => x.id === id);
                if(p) {
                    this.buyingProduct = p;
                    this.buyAmount = p.amount || 50; 
                    this.buyPrice = p.price || 0;
                }
            },
            updateBuyPrice() {
                if(this.buyingProduct && this.buyingProduct.amount > 0) {
                    const pricePerGram = this.buyingProduct.price / this.buyingProduct.amount;
                    this.buyPrice = Math.round(this.buyAmount * pricePerGram);
                }
            },
            confirmBuy() {
                this.vibrate();
                this.purchases.push({ 
                    id: Date.now(), timestamp: new Date().toISOString(), 
                    productId: this.buyingProduct.id, productName: this.buyingProduct.name, 
                    vendorId: this.buyingProduct.vendorId, amount: this.buyAmount, price: this.buyPrice 
                });
                this.saveData();
                this.buyingProduct = null;
            },
            
            addLog() {
                this.vibrate(); if(!this.newLog.productId) return alert('Zvolte produkt!');
                if(this.settings.tBreakActive) { if(!confirm('Porušit T-Break?')) return; this.settings.tBreakActive = false; }
                const logTime = new Date(this.newLog.datetime).toISOString();
                this.logs.push({ id: Date.now(), productId: this.newLog.productId, amount: this.newLog.amount, timestamp: logTime, stomachEmpty: this.newLog.stomachEmpty });
                this.newLog.datetime = getLocalISOString(); this.saveData(); this.updateMetrics(); this.renderDash();
            },
            deleteLog(id) { this.vibrate(); if(confirm("Smazat?")) { this.logs = this.logs.filter(l => l.id !== id); this.saveData(); this.updateMetrics(); this.renderDash(); } },
            openEditModal(log) { this.vibrate(); const d = new Date(log.timestamp); const tzoffset = d.getTimezoneOffset() * 60000; this.editingLog = { ...log, datetime: (new Date(d - tzoffset)).toISOString().slice(0, 16) }; },
            saveEditLog() { this.vibrate(); const index = this.logs.findIndex(l => l.id === this.editingLog.id); if (index !== -1) { this.logs[index].productId = this.editingLog.productId; this.logs[index].amount = parseFloat(this.editingLog.amount); this.logs[index].timestamp = new Date(this.editingLog.datetime).toISOString(); this.saveData(); this.updateMetrics(); this.renderDash(); } this.editingLog = null; },
            exportCSV() {
                this.vibrate(); let csv = "Datum,Cas,Produkt,Mnozstvi(g),Nalacno\n";
                this.logs.filter(l => !l.isAdjustment).forEach(l => { let d = new Date(l.timestamp); csv += `${d.toLocaleDateString('cs-CZ')},${d.toLocaleTimeString('cs-CZ')},"${this.getProductName(l.productId)}",${l.amount},${l.stomachEmpty ? 'Ano' : 'Ne'}\n`; });
                const dlNode = document.createElement('a'); dlNode.href = "data:text/csv;charset=utf-8,\uFEFF" + encodeURIComponent(csv); dlNode.download = "BananaPro_Export.csv"; dlNode.click();
            },
            factoryReset() { if(prompt("Napiš SMAZAT") === "SMAZAT") { localStorage.removeItem('banana_v7'); localStorage.removeItem('banana_v6'); location.reload(); } },
            exportData() { const dlNode = document.createElement('a'); dlNode.href = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({strains: this.strains, vendors: this.vendors, products: this.products, purchases: this.purchases, logs: this.logs, settings: this.settings})); dlNode.download = "BananaPro_Zaloha.json"; dlNode.click(); },
            importData(e) { const file = e.target.files[0]; if(!file) return; const reader = new FileReader(); reader.onload = ev => { try { const d = JSON.parse(ev.target.result); if(d.logs) { Object.assign(this, d); this.saveData(); location.reload(); } } catch { alert("Chyba."); } }; reader.readAsText(file); },
            getProductName(id) { return this.products.find(x => x.id === id)?.name || 'Smazaný'; },
            getStrainColorByString(name) {
                if(!name) return 'bg-[#007AFF]'; let n = name.toLowerCase();
                if(n.includes('zel') || n.includes('green')) return 'bg-green-500'; if(n.includes('bíl') || n.includes('bil') || n.includes('white')) return 'bg-gray-300'; if(n.includes('červ') || n.includes('cerv') || n.includes('red')) return 'bg-red-500'; if(n.includes('zlat') || n.includes('gold') || n.includes('žlu')) return 'bg-yellow-400';
                return 'bg-[#007AFF]';
            },
            getStrainColorByProd(prodId) { const p = this.products.find(x => x.id === prodId); return this.getStrainColorByString(this.strains.find(x => x.id === p?.strainId)?.name); },
            formatRelativeTime(iso) { const d = new Date(iso); const today = new Date(); if (d.toDateString() === today.toDateString()) return `Dnes ${d.toLocaleTimeString('cs-CZ', {hour: '2-digit', minute:'2-digit'})}`; return d.toLocaleDateString('cs-CZ') + ' ' + d.toLocaleTimeString('cs-CZ', {hour: '2-digit', minute:'2-digit'}); },
            addStrain() { if(this.newStrain.name) { this.strains.push({...this.newStrain, id: Date.now()}); this.newStrain.name=''; this.saveData(); } },
            deleteStrain(id) { this.strains = this.strains.filter(s=>s.id !== id); this.saveData(); },
            addVendor() { if(this.newVendorName) { this.vendors.push({name: this.newVendorName, id: Date.now()}); this.newVendorName=''; this.saveData(); } },
            deleteVendor(id) { this.vendors = this.vendors.filter(v=>v.id !== id); this.saveData(); },
            addProduct() { if(this.newProduct.name && this.newProduct.vendorId && this.newProduct.strainId && this.newProduct.amount && this.newProduct.price) { this.products.push({...this.newProduct, id: Date.now()}); this.newProduct.name = ''; this.saveData(); if(this.products.length === 1) this.newLog.productId = this.products[0].id; } else alert('Vyplňte vše.'); },
            deleteProduct(id) { if(confirm("Smazat šablonu z katalogu?")) { this.products = this.products.filter(p => p.id !== id); this.saveData(); } },
            saveData() { localStorage.setItem('banana_v7', JSON.stringify({strains: this.strains, vendors: this.vendors, products: this.products, purchases: this.purchases, logs: this.logs, settings: this.settings})); },
            loadData() { let d = JSON.parse(localStorage.getItem('banana_v7')) || JSON.parse(localStorage.getItem('banana_v6')); if(d) { Object.assign(this, d); this.settings = {...this.settings, ...d.settings}; } if(this.products.length > 0 && !this.newLog.productId) this.newLog.productId = this.products[0].id; const savedDark = localStorage.getItem('kr_dark'); this.isDarkMode = savedDark === 'true'; this.toggleDarkMode(false); },
            updateMetrics() { this.currentLevel = 0; this.currentGrams = this.todayGrams; },
                        // OPRAVA GRAFŮ
            renderDash() { const ctx=document.getElementById('dashChart'); if(!ctx)return;if(this.charts.dash)this.charts.dash.destroy();const labels=[],data=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);labels.push(d.toLocaleDateString('cs-CZ',{day:'numeric',month:'numeric'}));data.push(this.logs.filter(l=>!l.isAdjustment&&new Date(l.timestamp).toDateString()===d.toDateString()).reduce((s,l)=>s+l.amount,0));}this.charts.dash=new Chart(ctx,{type:'line',data:{labels,datasets:[{data,borderColor:'#34C759',backgroundColor:'rgba(52,199,89,0.15)',fill:true,tension:.4,pointRadius:0}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{color:this.isDarkMode?'#A1A1AA':'#6B7280'}},y:{beginAtZero:true,title:{display:true,text:'Zaznamenáno (g)'},ticks:{color:this.isDarkMode?'#A1A1AA':'#6B7280'}}}}}); },
            renderStats() {
                const tickColor = this.isDarkMode ? '#A1A1AA' : '#6B7280';
                const gridColor = this.isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';

                const ctxD = document.getElementById('dayOfWeekChart'); if(ctxD) {
                    if(this.charts.day) this.charts.day.destroy(); const daySums = new Array(7).fill(0); const dayCounts = new Array(7).fill(0); const logsByDay = {};
                    this.logs.forEach(l => { if(l.isAdjustment) return; const d = new Date(l.timestamp); const dateStr = d.toDateString(); if(!logsByDay[dateStr]) { logsByDay[dateStr] = 0; dayCounts[(d.getDay() + 6) % 7]++; } logsByDay[dateStr] += l.amount; });
                    Object.keys(logsByDay).forEach(dateStr => { daySums[(new Date(dateStr).getDay() + 6) % 7] += logsByDay[dateStr]; });
                    const avgData = daySums.map((s, i) => dayCounts[i] ? s/dayCounts[i] : 0);
                    
                    this.charts.day = new Chart(ctxD, { 
                        type: 'bar', 
                        data: { labels: ['Po','Út','St','Čt','Pá','So','Ne'], datasets: [{ data: avgData, backgroundColor: '#FF9500', borderRadius: 4 }] }, 
                        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: tickColor } }, y: { display: true, grid: { color: gridColor }, ticks: { color: tickColor } } } } 
                    });
                }
                const ctxP = document.getElementById('strainPieChart'); if(ctxP) {
                    if(this.charts.pie) this.charts.pie.destroy(); const strainSums = {};
                    this.periodLogs.forEach(l => { const pName = this.products.find(p=>p.id === l.productId)?.name || 'Jiný'; strainSums[pName] = (strainSums[pName] || 0) + l.amount; });
                    this.charts.pie = new Chart(ctxP, { 
                        type: 'doughnut', 
                        data: { labels: Object.keys(strainSums), datasets: [{ data: Object.values(strainSums), backgroundColor: ['#34C759', '#007AFF', '#FF9500', '#AF52DE', '#FF3B30'], borderWidth: 0 }] }, 
                        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: tickColor } } }, cutout: '70%' } 
                    });
                }
                const ctxH = document.getElementById('historyChart'); if(ctxH) {
                    if(this.charts.stats) this.charts.stats.destroy(); const labels = []; const data = []; const now = new Date();
                    for(let i=6; i>=0; i--) { const d = new Date(); d.setDate(now.getDate() - i); labels.push(d.toLocaleDateString('cs-CZ').slice(0,5)); data.push(this.logs.filter(l => !l.isAdjustment && new Date(l.timestamp).toDateString() === d.toDateString()).reduce((s, l) => s + l.amount, 0)); }
                    this.charts.stats = new Chart(ctxH, { 
                        type: 'bar', 
                        data: { labels, datasets: [{ data, backgroundColor: '#007AFF', borderRadius: 4 }] }, 
                        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: tickColor, maxTicksLimit: 7 } }, y: { display: true, grid: { color: gridColor }, ticks: { color: tickColor } } } } 
                    });
                }
            }
        },
        mounted() { this.loadData(); this.updateMetrics(); this.$nextTick(this.renderDash); setInterval(this.updateMetrics, 60000); }
    };
