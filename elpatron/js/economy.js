/* =========================================================
   Economía: modificadores, producción, mercado, finanzas,
   préstamos, negocios fachada, lujos e I+D
   ========================================================= */

/* ---------- Modificadores centrales (un solo lugar para todos los bonus) ---------- */
Core.B = { price: 1, speed: 1, capMult: 1, chems: false, launder: 0, heat: 1, defense: 1, prod: 1, raidKeep: 0 };

Core.Mods = {
    prod(k) {
        let m = Core.B.prod * legacyMult();
        if (hasTech('eff_1')) m *= 1.2;
        if (hasTech('prod_auto')) m *= 1.3;
        if (k === 'weed' && hasTech('hydro_1')) m *= 1.5;
        if (k === 'heroin' && hasTech('asia_net')) m *= 1.5;
        if (State.contacts.union) m *= 1.1;
        m *= 1 + 0.2 * Core.HR.eff('Químico');
        if (k === 'weed' && State.weatherCurrent === 2) m *= 0.5;
        m *= Core.Saga.mod('prod', k);
        return m;
    },
    price(k) {
        let m = Core.B.price * legacyMult();
        if (k === 'meth' && hasTech('blue_meth')) m *= 1.3;
        if (hasTech('prod_master')) m *= 1.25;
        m *= Core.Family.mod('price');
        m *= Core.Saga.mod('price', k);
        m *= 1 + (State.fortune || []).reduce((s, i) => s + FORTUNE[i].bonus, 0);
        return m;
    },
    heat() {
        let m = Core.B.heat;
        if (hasTech('sec_1')) m *= 0.9;
        if (hasTech('stealth_ai')) m *= 0.8;
        if (State.contacts.police) m *= 0.5;
        if (State.luxuries.tiger > 0) m *= 0.95;
        if (State.shadow.fiscal) m *= 0.5;
        m *= Math.max(0.4, 1 - 0.15 * Core.HR.eff('Relacionista'));
        m *= Core.Family.mod('heat');
        m *= Core.Saga.mod('heat');
        return Math.max(0.05, m);
    },
    launderFee() {
        let m = 1 - Core.B.launder;
        if (hasTech('stealth_cash')) m *= 0.8;
        m *= Math.max(0.3, 1 - 0.2 * Core.HR.eff('Contador'));
        m *= Math.max(0.5, 1 - State.luxuries.tiger * 0.05);
        m *= Core.Family.mod('fee');
        if (State.heat > State.heatCap * 0.5) m *= 1.6; // con mucha búsqueda, lavar cuesta más
        return Math.max(0.1, m);
    },
    routeSpeed() {
        let m = Core.B.speed;
        if (State.shadow.transport) m *= 1.5;
        if (hasTech('stealth_ai')) m *= 1.2;
        m *= 1 + State.luxuries.lambo * 0.05;
        m *= 1 + State.stocks.tran.owned * 0.01;
        m *= 1 + 0.05 * Core.HR.levelOf('Logístico');
        if (State.weatherCurrent === 1 || State.weatherCurrent === 2) m *= 0.75;
        return m;
    },
    seizure() {
        let m = 1;
        if (hasTech('ghost_log')) m *= 0.8;
        if (hasTech('stealth_drones')) m *= 0.75;
        if (State.contacts.customs) m *= 0.85;
        if (State.weatherCurrent === 3) m *= 0.8; // la niebla ayuda
        return m;
    },
    attack() {
        let m = 1;
        if (State.shadow.kremlin_pact) m *= 1.5;
        if (hasTech('war_1')) m *= 1.2;
        if (hasTech('war_4')) m *= 1.4;
        m *= 1 + 0.15 * Core.HR.eff('Comandante');
        return m;
    },
    defense() {
        let m = Core.B.defense;
        if (hasTech('war_2')) m *= 1.25;
        if (hasTech('war_4')) m *= 1.4;
        m *= 1 + 0.15 * Core.HR.eff('Comandante');
        return m;
    },
    vehicleCap(type) {
        const v = Config.vehicles[type];
        // los bonus de capacidad son porcentaje (antes sumaban kg a cada vehículo y una mula cargaba 4,700 kg)
        return v.cap > 0 ? Math.round(v.cap * Core.B.capMult) : 0;
    }
};

/* ---------- PRODUCCIÓN ---------- */
Core.Ops = {
    progress: { weed: 0, meth: 0, coke: 0, heroin: 0, fenta: 0, tachas: 0, tusi: 0, azul: 0, mobile: 0 },

    // escalones de producción: cada 5 laboratorios de una línea, toda la línea rinde x1.5
    TIERS: ['Cocina', 'Laboratorio', 'Planta', 'Industria', 'Narcoimperio', 'Cártel Global'],
    tier(k) { return Math.floor((State.labs[k] || 1) / 5); },
    tierMult(k) { return Math.pow(1.5, this.tier(k)); },
    tierName(k) { return this.TIERS[Math.min(this.TIERS.length - 1, this.tier(k))]; },
    speed(k) { return (0.5 + State.ops[k] * 0.1) * Core.Mods.prod(k) * (State.labs[k] || 1) * this.tierMult(k); },
    rate(k) { return this.speed(k) / 10; }, // kg por segundo
    chemCost(k) {
        let c = Config.products[k].chems;
        if (!c || Core.B.chems) return 0;
        if (Core.HR.eff('Químico') > 0) c = Math.ceil(c / 2);
        return c;
    },
    upgradeCost(k) { return Math.floor(State.ops[k] * 1500 * Config.products[k].mult * Math.pow(1.06, State.ops[k])); },
    labCost(k) { const base = Config.products[k].unlock || 2000; return Math.floor(base * Math.pow(1.5, State.labs[k])); },

    render() {
        const grid = $('ops-grid');
        let html = '';
        // Químicos solo aparecen cuando ya fabricas algo que los necesita
        $('chem-card').classList.toggle('hidden', !Config.productKeys.some(k => State.ops[k] > 0 && Config.products[k].chems > 0) && State.inv.chems <= 0);
        // En Modo Historia solo se ve el siguiente producto por desbloquear
        const firstLocked = Config.productKeys.find(k => !(State.ops[k] > 0));
        const shown = State.mode === 'libre' ? Config.productKeys : Config.productKeys.filter(k => State.ops[k] > 0 || k === firstLocked);
        const hiddenCount = Config.productKeys.length - shown.length;
        shown.forEach(k => {
            const p = Config.products[k];
            const unlocked = State.ops[k] > 0;
            const cc = this.chemCost(k);
            html += `
            <div class="op-card ${unlocked ? '' : 'locked'}">
                <h3>${p.name.toUpperCase()} <span class="chip">$${fmt(p.basePrice)}/kg</span></h3>
                <div class="status-row"><span>${unlocked ? 'NIVEL ' + State.ops[k] : 'BLOQUEADO'}</span><span class="gold">${unlocked ? 'Labs: ' + State.labs[k] : ''}</span></div>
                ${unlocked ? `<div class="status-row tiny"><span>🏭 Escala: <b class="gold">${this.tierName(k)}</b> (x${this.tierMult(k).toFixed(2)})</span><span class="muted">${(this.tier(k) + 1) * 5 - (State.labs[k] || 1)} labs para el siguiente escalón</span></div>` : ''}
                ${unlocked ? `<div class="status-row"><span>${this.rate(k).toFixed(2)} kg/s</span><span>${cc ? cc + ' L químicos/kg' : 'Sin químicos'}</span></div>` : ''}
                <div class="progress-line"><div class="progress-active" id="prog-${k}"></div></div>
                ${unlocked ? `
                <div class="btn-row">
                    <button class="action-btn" onclick="Core.Ops.upgrade('${k}')">MEJORAR $${fmt(this.upgradeCost(k))}</button>
                    <button class="action-btn btn-green" onclick="Core.Ops.buyLab('${k}')">+LAB $${fmt(this.labCost(k))}</button>
                </div>
                <label class="toggle-wrapper"><input type="checkbox" class="toggle-input" ${State.opsStatus[k] ? 'checked' : ''} onchange="Core.Ops.toggle('${k}')"> ACTIVO</label>`
                    : this.storyLock(k) ? `<div class="tiny red">🔒 Se abre al terminar el capítulo "${this.storyLock(k).title}"</div>` : `<button class="action-btn btn-locked" onclick="Core.Ops.unlock('${k}')">DESBLOQUEAR $${fmt(p.unlock)} SUCIO</button>`}
            </div>`;
        });
        if (hiddenCount > 0) html += `<div class="op-card locked"><h3>🔒 ${hiddenCount} PRODUCTOS MÁS</h3><p class="tiny muted">Desbloquea el siguiente producto para descubrir los demás.</p></div>`;
        if (State.mode === 'libre' || State.ops.coke > 0) html += `
            <div class="op-card ${State.ops.mobile ? '' : 'locked'}" style="border-color:#444;">
                <h3>LABORATORIO MÓVIL</h3>
                <p class="tiny muted">Produce Coca lento y la protege por completo en las redadas.</p>
                <div class="progress-line"><div class="progress-active" id="prog-mobile"></div></div>
                <button class="action-btn ${State.ops.mobile ? '' : 'btn-locked'}" onclick="Core.Ops.unlockMobile()" ${State.ops.mobile ? 'disabled' : ''}>${State.ops.mobile ? 'OPERANDO' : 'COMPRAR UNIDAD ($50K LIMPIO)'}</button>
            </div>`;
        grid.innerHTML = html;
        $('auto-chem-toggle').checked = !!State.autoChem;
    },
    toggle(k) { State.opsStatus[k] = !State.opsStatus[k]; },
    toggleAutoChem() { State.autoChem = !State.autoChem; UI.notify(State.autoChem ? 'Auto-importación activada (compra 100 L cuando bajas de 1,000).' : 'Auto-importación desactivada.'); },

    tick() {
        if (Core.Game.isFrozen()) return;
        Config.productKeys.forEach(k => {
            if (!(State.ops[k] > 0 && State.opsStatus[k])) return;
            const cost = this.chemCost(k);
            if (!(cost > 0 && State.inv.chems < cost)) this.progress[k] += this.speed(k);
            while (this.progress[k] >= 100) {
                if (cost > 0) {
                    if (State.inv.chems < cost) { this.progress[k] = 99; break; }
                    State.inv.chems -= cost;
                }
                State.inv[k]++; State.stats['made_' + k] = (State.stats['made_' + k] || 0) + 1;
                this.progress[k] -= 100;
            }
            const bar = $(`prog-${k}`);
            if (bar) bar.style.width = Math.min(100, this.progress[k]) + '%';
        });
        if (State.ops.mobile && State.opsStatus.mobile) {
            this.progress.mobile += 0.3 * legacyMult();
            if (this.progress.mobile >= 100 && State.inv.chems >= 2) { State.inv.chems -= 2; State.inv.coke++; this.progress.mobile = 0; }
            const bar = $('prog-mobile'); if (bar) bar.style.width = Math.min(100, this.progress.mobile) + '%';
        }
        if (State.autoChem && State.ticks % 10 === 0 && State.inv.chems < 1000 && State.money.clean >= 3000) this.buyChems(100, true);
    },
    buyChems(amount, silent) {
        let cost = amount * 30;
        if (amount === 1000) cost = 28000;
        if (amount === 10000) cost = 250000;
        cost *= Math.max(0.7, 1 - State.stocks.chem.owned * 0.0005);
        cost = Math.floor(cost);
        if (State.money.clean >= cost) {
            State.money.clean -= cost;
            State.inv.chems += amount;
            if (!silent) Sfx.coin();
        } else if (!silent) { UI.notify('Falta dinero limpio', 'bad'); Sfx.error(); }
    },
    upgrade(k) {
        const cost = this.upgradeCost(k);
        if (!Core.pay('dirty', cost)) return;
        State.ops[k]++;
        Sfx.levelup();
        this.render();
    },
    buyLab(k) {
        const cost = this.labCost(k);
        if (!Core.pay('dirty', cost)) return;
        State.labs[k]++;
        Sfx.coin();
        this.render();
    },
    storyLock(k) { const r = Config.products[k].reqStory; return r && !Core.Saga.done(r) ? Config.story[Config.chapterIdx(r)] : null; },
    unlock(k) {
        const lk = this.storyLock(k);
        if (lk) return UI.notify(`🔒 ${Config.products[k].name} se abre al terminar el capítulo "${lk.title}".`, 'bad');
        if (!Core.pay('dirty', Config.products[k].unlock)) return;
        State.ops[k] = 1; State.labs[k] = 1;
        Sfx.levelup();
        UI.notify(`¡${Config.products[k].name} desbloqueada!`);
        this.render();
        Core.Logistics.updateUI();
    },
    unlockMobile() {
        if (!Core.pay('clean', 50000)) return;
        State.ops.mobile = true;
        this.render();
    }
};

/* Cobra dinero; si no alcanza, avisa. Devuelve true/false */
Core.pay = function (currency, amount, silent) {
    if (State.money[currency] >= amount) { State.money[currency] -= amount; return true; }
    if (!silent) { UI.notify(`Falta dinero ${currency === 'dirty' ? 'sucio' : 'limpio'} ($${fmt(amount - State.money[currency])})`, 'bad'); Sfx.error(); }
    return false;
};

/* ---------- MERCADO (con saturación) ---------- */
Core.Market = {
    // Precio por kg de un producto en una ruta, con todos los bonus
    price(k, dist = 2) {
        const r = Config.routes[dist];
        let p = Config.products[k].basePrice * State.market[k] / (1 + State.sat[k]) * Core.Mods.price(k) * r.mult;
        if (dist === 5 && k === 'fenta') p *= 3;
        p *= Core.Saga.routeMult(dist);
        p *= Core.World.routePrice(dist);
        if (dist === 6 && k === 'heroin') p *= 3;
        return Math.floor(p);
    },
    // Tamaño de tu mercado: crece con cada plaza que controlas (más calles, más clientes)
    size() { return 1 + 0.5 * Core.War.weight() + Core.World.marketBonus(); },
    // Las rutas lejanas venden en otros mercados y saturan menos el local
    ROUTE_SAT: { 1: 1, 2: 0.8, 3: 0.5, 4: 0.3, 5: 0.15, 6: 0.15 },
    MAX_SAT: 2.5, // el precio nunca baja de ~30%
    sell(k, amount, dist = 2) {
        State.sat[k] = Math.min(this.MAX_SAT, State.sat[k] + amount / (400 * this.size()) * (this.ROUTE_SAT[dist] || 1));
        // una sola noticia cuando se satura (antes salía en cada venta)
        State.satNews = State.satNews || {};
        if (State.sat[k] > 1.5 && !State.satNews[k]) {
            State.satNews[k] = true;
            Core.News.add(`Se desploma el precio de la ${Config.products[k].name.toLowerCase()} en las calles por exceso de oferta`);
        }
    },
    fluctuate() {
        Config.productKeys.forEach(k => {
            State.market[k] = clamp(State.market[k] + (Math.random() * 0.2 - 0.1), 0.5, 2.0);
            State.sat[k] *= 0.97; // se recupera en unos minutos
            if (State.sat[k] < 0.7 && State.satNews) State.satNews[k] = false;
            if (State.sat[k] < 0.001) State.sat[k] = 0;
        });
        Object.keys(State.stocks).forEach(k => {
            const base = Config.stocks.find(s => s.id === k).basePrice;
            // camina al azar con ligera atracción hacia su precio base
            let p = State.stocks[k].price * (0.955 + Math.random() * 0.1) + (base - State.stocks[k].price) * 0.01;
            State.stocks[k].price = Math.max(10, p);
        });
        if (isVisible('finance')) Core.Finance.renderStocks();
        if (isVisible('logistics')) this.render();
    },
    render() {
        let html = '';
        Config.productKeys.forEach(k => {
            const unlocked = State.ops[k] > 0;
            const m = State.market[k];
            const color = m >= 1.05 ? '#8f8' : (m < 0.95 ? '#f66' : '#888');
            const satPct = Math.min(100, Math.round(State.sat[k] / (1 + State.sat[k]) * 100));
            html += `<div class="ticker" style="opacity:${unlocked ? 1 : 0.4}">
                <div class="row-between"><span>${Config.products[k].name}</span><span style="color:${color}">$${fmt(this.price(k, 2))}/kg ${m >= 1.05 ? '▲' : m < 0.95 ? '▼' : '■'}</span></div>
                <div class="row-between tiny"><span>Saturación ${satPct}%</span><span>Tendencia x${m.toFixed(2)}</span></div>
                <div class="sat-bar"><div style="width:${satPct}%"></div></div></div>`;
        });
        html += `<p class="tiny muted" style="margin-top:8px;">Tamaño de tu mercado: <b class="gold">x${this.size().toFixed(1)}</b> (crece con cada plaza). Las rutas largas e internacionales saturan mucho menos que las cortas.</p>`;
        setHTML('market-ticker', html);
    }
};

/* ---------- FINANZAS ---------- */
Core.Finance = {
    renderAll() { this.renderLoan(); this.renderStocks(true); this.renderLaundering(); },

    renderStocks(force) {
        const d = $('stock-market-grid');
        if (!d) return;
        const active = document.activeElement;
        if (!force && active && active.id && active.id.startsWith('stock-amount-')) return;
        const typed = {};
        Config.stocks.forEach(s => { const el = $('stock-amount-' + s.id); if (el) typed[s.id] = el.value; });
        d.innerHTML = Config.stocks.map(s => {
            const st = State.stocks[s.id];
            const color = st.price > s.basePrice ? '#8f8' : (st.price < s.basePrice ? '#f66' : '#fff');
            return `<div class="op-card">
                <h3>${s.symbol} <span style="color:${color}; float:right; font-family:var(--font-data);">$${fmt(st.price)}</span></h3>
                <div class="tiny muted">${s.name} · ${s.desc}</div>
                <div class="tiny" style="margin:6px 0;">Tienes ${fmt(st.owned)} · Valor $${fmt(st.owned * st.price)}</div>
                <input type="number" id="stock-amount-${s.id}" value="${typed[s.id] || 10}" min="1">
                <div class="btn-row">
                    <button class="action-btn btn-green" onclick="Core.Finance.tradeStock('${s.id}', true)">COMPRAR</button>
                    <button class="action-btn btn-red" onclick="Core.Finance.tradeStock('${s.id}', false)">VENDER</button>
                </div></div>`;
        }).join('');
    },
    tradeStock(id, buy) {
        const st = State.stocks[id];
        const amount = parseInt($('stock-amount-' + id).value) || 0;
        if (amount <= 0) return UI.notify('Cantidad inválida.', 'bad');
        const cost = Math.floor(st.price * amount);
        if (buy) {
            if (!Core.pay('clean', cost)) return;
            st.owned += amount;
            st.price *= 1 + Math.min(0.05, amount / 20000); // comprar mucho sube el precio
            UI.notify(`Compraste ${fmt(amount)} acciones de ${id.toUpperCase()}.`);
        } else {
            if (st.owned < amount) return UI.notify(`Solo tienes ${st.owned} acciones.`, 'bad');
            st.owned -= amount;
            State.money.clean += cost;
            st.price *= 1 - Math.min(0.05, amount / 20000);
            UI.notify(`Vendiste ${fmt(amount)} acciones por $${fmt(cost)}.`);
        }
        Sfx.coin();
        this.renderStocks(true);
    },

    renderLaundering() {
        const div = $('laundering-grid');
        const fee = Core.Mods.launderFee();
        div.innerHTML = Config.laundering.map(m => {
            const unlocked = State.launderingLevels.includes(m.id);
            const eff = 1 - (1 - m.rate) * fee;
            return `<div class="op-card ${unlocked ? '' : 'locked'}">
                <h3>${m.name}</h3>
                <p class="tiny muted">Recibes ${(eff * 100).toFixed(0)}% · Límite $${fmt(m.limit)} por operación</p>
                ${unlocked ? `<div class="btn-row"><input type="number" id="launder-${m.id}" placeholder="$" style="flex:2;">
                    <button class="action-btn auto-w" style="margin:0;" onclick="Core.Finance.launder('${m.id}')">LAVAR</button>
                    <button class="action-btn btn-green auto-w" style="margin:0;" onclick="Core.Finance.launder('${m.id}', true)">MÁX</button></div>`
                    : `<button class="action-btn btn-locked" onclick="Core.Finance.unlock('${m.id}')">DESBLOQUEAR $${fmt(m.unlock)} SUCIO</button>`}
            </div>`;
        }).join('');
    },
    unlock(id) {
        const m = Config.laundering.find(x => x.id === id);
        if (!Core.pay('dirty', m.unlock)) return;
        State.launderingLevels.push(id);
        this.renderLaundering();
    },
    launder(id, max) {
        const m = Config.laundering.find(x => x.id === id);
        const inp = $('launder-' + id);
        let val = max ? Math.min(m.limit, Math.floor(State.money.dirty)) : parseInt(inp.value);
        if (!(val > 0)) return UI.notify('Escribe un monto.', 'bad');
        if (val > m.limit) return UI.notify('El monto excede el límite.', 'bad');
        if (val > State.money.dirty) return UI.notify('No tienes tanto dinero sucio.', 'bad');
        if (val > m.limit * 0.5) Core.Heat.add(4);
        const fee = (1 - m.rate) * Core.Mods.launderFee();
        const got = Math.floor(val * (1 - fee));
        State.money.dirty -= val;
        State.money.clean += got;
        State.stats.laundered += got;
        inp.value = '';
        Sfx.cash();
    },

    passiveIncome() {
        if (State.ticks % 30 === 0) {
            let income = 0;
            Config.investments.forEach(i => income += (State.investments[i.id] || 0) * i.income);
            State.money.clean += income;
            this.perSec = income / 3 + (State.shadow.presidencia ? 10000 : 0);
            if (State.money.offshore > 0) {
                if (State.heat > State.heatCap * 0.75 && Math.random() < 0.01) {
                    const loss = Math.floor(State.money.offshore * 0.2);
                    State.money.offshore -= loss;
                    UI.notify('¡Fondos offshore congelados! Perdiste 20%.', 'bad');
                    Core.News.add('Congelan cuentas en paraíso fiscal ligadas a empresario yucateco', 'bad');
                } else State.money.offshore += Math.floor(State.money.offshore * 0.0005);
            }
        }
        if (State.shadow.presidencia) State.money.clean += 1000; // $10K/s
    },
    deposit() {
        const val = parseInt($('inp-offshore').value);
        if (val > 0 && State.money.clean >= val) { State.money.clean -= val; State.money.offshore += val; State.stats.offshoreIn = (State.stats.offshoreIn || 0) + val; $('inp-offshore').value = ''; Sfx.coin(); }
        else UI.notify('Monto inválido.', 'bad');
    },
    depositAll() {
        const val = Math.floor(State.money.clean);
        if (val <= 0) return;
        State.money.clean -= val; State.money.offshore += val; State.stats.offshoreIn = (State.stats.offshoreIn || 0) + val; Sfx.coin();
    },
    withdraw() {
        const val = parseInt($('inp-offshore').value);
        if (val > 0 && State.money.offshore >= val) { State.money.offshore -= val; State.money.clean += val; $('inp-offshore').value = ''; Sfx.coin(); }
        else UI.notify('Monto inválido.', 'bad');
    },

    /* ----- PRÉSTAMOS: Don Usura -----
       Todo corre en TIEMPO DE JUEGO (State.stats.playTime): a x10 el plazo, los intereses y los
       castigos avanzan 10 veces más rápido, pero en la misma proporción (nada se descuadra).
       Historial crediticio: pagar a tiempo sube tu nivel (más límite, menos interés);
       atrasarte o que te cobren a la fuerza lo baja. */
    LOAN_TERM: 600, LOAN_RATE: 0.001, PENALTY_GAP: 30,
    CREDIT_LEVELS: [
        { name: 'Moroso', icon: '🚫', min: 0, limit: 0.5, rate: 1.5, fee: 0.15 },
        { name: 'Cliente nuevo', icon: '🙂', min: 25, limit: 1, rate: 1, fee: 0.10 },
        { name: 'Cumplido', icon: '🤝', min: 50, limit: 1.6, rate: 0.85, fee: 0.08 },
        { name: 'Preferente', icon: '⭐', min: 70, limit: 2.5, rate: 0.7, fee: 0.06 },
        { name: 'Compadre de Don Usura', icon: '👑', min: 90, limit: 4, rate: 0.5, fee: 0.04 }
    ],
    loanNorm() {
        const L = State.loan, t = State.stats.playTime;
        // partidas viejas: el plazo estaba en hora real (milisegundos) → pasarlo a tiempo de juego
        if (L.dueAt > 1e11) L.dueAt = L.debt > 0 ? t + Math.max(0, (L.dueAt - now()) / 1000) : 0;
        if (L.lastPenalty > 1e11) L.lastPenalty = 0;
        if (!L.credit) L.credit = { score: 35, onTime: 0, late: 0, forced: 0 };
        return L;
    },
    credit() {
        const C = this.loanNorm().credit;
        let lvl = 0;
        this.CREDIT_LEVELS.forEach((x, i) => { if (C.score >= x.min) lvl = i; });
        return Object.assign({ lvl }, this.CREDIT_LEVELS[lvl]);
    },
    creditScore(d, why) {
        const C = this.loanNorm().credit, before = this.credit().lvl;
        C.score = clamp(C.score + d, 0, 100);
        const after = this.credit();
        if (after.lvl !== before) UI.notify(`${after.icon} Don Usura te ${after.lvl > before ? 'subió' : 'bajó'} a nivel "${after.name}"${why ? ' (' + why + ')' : ''}. Límite x${after.limit}, interés x${after.rate}.`, after.lvl > before ? 'event' : 'bad');
    },
    creditLimit() { return Math.max(50000, Math.floor(State.respect * 0.25 * this.credit().limit)); },
    borrow(frac) {
        const L = this.loanNorm(), cr = this.credit();
        const avail = this.creditLimit() - L.debt;
        if (L.anger > 0) return UI.notify('Don Usura no le presta a quien le debe.', 'bad');
        const amount = Math.floor(avail * frac);
        if (amount < 1000) return UI.notify('Ya llegaste a tu límite de crédito.', 'bad');
        if (L.debt === 0) { L.dueAt = State.stats.playTime + this.LOAN_TERM; L.late = false; L.peak = 0; L.start = State.stats.playTime; }
        L.debt += Math.floor(amount * (1 + cr.fee));
        L.peak = Math.max(L.peak || 0, L.debt);
        State.money.dirty += amount;
        Sfx.cash();
        UI.notify(`Don Usura te prestó $${fmt(amount)} (comisión ${Math.round(cr.fee * 100)}%). Tienes ${fmtTime(L.dueAt - State.stats.playTime)} de juego para pagar.`, 'event');
        this.renderLoan();
    },
    payLoan(frac) {
        const L = this.loanNorm();
        if (L.debt <= 0) return;
        const amount = Math.min(Math.ceil(L.debt * frac), Math.floor(State.money.dirty));
        if (amount <= 0) return UI.notify('No tienes dinero sucio para pagar.', 'bad');
        State.money.dirty -= amount;
        L.debt -= amount;
        Sfx.coin();
        if (L.debt <= 1) this.loanClosed(false);
        this.renderLoan();
    },
    // la deuda quedó en cero: se califica cómo pagaste
    loanClosed(forced) {
        const L = State.loan, C = L.credit;
        L.debt = 0; L.anger = 0; L.dueAt = 0;
        if (forced) return;
        State.stats.loansPaid++;
        const held = State.stats.playTime - (L.start || 0);
        if (!L.late && held < 60) {
            this.creditScore(1);
            UI.notify('Deuda liquidada. Don Usura no gana nada si le pagas al instante: para subir tu historial, usa el préstamo al menos 1 minuto.', 'good');
        } else if (!L.late) {
            C.onTime++;
            // préstamos más grandes (comparados con tu límite) dan más historial
            const size = clamp((L.peak || 0) / Math.max(1, this.creditLimit()), 0.2, 1);
            this.creditScore(Math.round(4 + 6 * size), 'pagaste a tiempo');
            UI.notify('Deuda liquidada a tiempo. Don Usura sonríe y apunta tu nombre en su libreta buena.', 'good');
        } else {
            UI.notify('Deuda liquidada... tarde. Don Usura no olvida.', 'good');
        }
    },
    loanTick() {
        const L = this.loanNorm(), t = State.stats.playTime;
        if (L.debt <= 0) return;
        L.debt *= 1 + this.LOAN_RATE * this.credit().rate; // por cada 3 s de juego
        L.peak = Math.max(L.peak || 0, L.debt);
        if (t < L.dueAt) return;
        if (!L.late) { L.late = true; L.credit.late++; this.creditScore(-18, 'te atrasaste'); }
        L.anger += 1;
        if (t - L.lastPenalty < this.PENALTY_GAP) return;
        L.lastPenalty = t;
        Sfx.alert();
        if (L.anger < 20) {
            UI.notify('Don Usura: "Se te acabó el plazo. No me hagas ir por ti."', 'bad');
            Core.Heat.add(5);
        } else if (L.anger < 40) {
            const lost = Math.ceil(State.army * 0.1);
            State.army -= lost;
            this.creditScore(-3);
            UI.notify(`Los cobradores de Don Usura mataron a ${lost} de tus sicarios.`, 'bad');
            Core.Vendetta.add({ kind: 'usura', who: 'los cobradores de Don Usura', sev: 2, title: 'Don Usura mató a tu gente', desc: `Sus cobradores mataron a ${lost} de tus sicarios.` });
            Core.News.add('Aparecen cuerpos con mensaje: "Así pagan los que no pagan"', 'bad');
            Sfx.burst(3);
        } else if (L.anger < 60) {
            const v = State.fleet.find(x => !Core.Logistics.isBusy(x.uid));
            this.creditScore(-3);
            if (v) { v.hp = 0; UI.notify(`Don Usura quemó tu ${Config.vehicles[v.type].name} "${v.name}".`, 'bad'); Sfx.explosion(); Core.Vendetta.add({ kind: 'usura', who: 'los cobradores de Don Usura', sev: 1, title: 'Don Usura quemó tu vehículo', desc: `Le prendieron fuego a "${v.name}".` }); }
        } else {
            const take = Math.min(Math.floor(State.money.dirty * 0.3), Math.floor(L.debt));
            State.money.dirty -= take; L.debt -= take;
            UI.notify(`Don Usura se cobró a la fuerza $${fmt(take)}.`, 'bad');
            Core.Vendetta.add({ kind: 'usura', who: 'los cobradores de Don Usura', sev: 2, loot: take, title: 'Don Usura te robó', desc: `Se llevó $${fmt(take)} de tu bodega.` });
            if (L.debt <= 1) { L.credit.forced++; this.creditScore(-20, 'te cobró a la fuerza'); this.loanClosed(true); }
        }
        if (isVisible('finance')) this.renderLoan();
    },
    renderLoan() {
        const L = this.loanNorm(), cr = this.credit(), C = L.credit;
        const left = L.dueAt - State.stats.playTime;
        const avail = Math.max(0, this.creditLimit() - L.debt);
        const perMin = (Math.pow(1 + this.LOAN_RATE * cr.rate, 20) - 1) * 100;
        const next = this.CREDIT_LEVELS[cr.lvl + 1];
        const anger = L.anger > 0 ? `<div class="red tiny">😠 ENOJO: ${Math.min(100, Math.floor(L.anger))}% — cada ${this.PENALTY_GAP} s de juego castiga más fuerte</div>` : '';
        setHTML('loan-card', `
            <h3 class="red">🦈 DON USURA, PRESTAMISTA</h3>
            <p class="tiny muted">Te presta dinero sucio al instante. Comisión ${Math.round(cr.fee * 100)}% + ~${perMin.toFixed(1)}% de interés por minuto de juego. Tienes ${fmtTime(this.LOAN_TERM)} de juego para pagar (si aceleras el tiempo, el plazo corre igual de rápido que tu dinero).</p>
            <div class="row-between"><span>DEUDA</span><b class="${L.debt > 0 ? 'red' : 'green'}" style="font-family:var(--font-data); font-size:1.3rem;">$${fmt(L.debt)}</b></div>
            ${L.debt > 0 ? `<div class="row-between tiny"><span>Plazo</span><span class="${left < 60 ? 'red' : ''}">${left > 0 ? fmtTime(left) : 'VENCIDO'}</span></div>` : ''}
            ${anger}
            <div class="row-between tiny"><span>Crédito disponible</span><span>$${fmt(avail)}</span></div>
            <div class="sg-box" style="margin:8px 0;">
                <div class="row-between tiny"><span>📒 HISTORIAL</span><span class="gold">${cr.icon} ${cr.name}</span></div>
                <div class="progress-line"><div class="progress-active" style="width:${C.score}%"></div></div>
                <div class="tiny muted">Puntaje ${Math.round(C.score)}/100 · límite x${cr.limit} · interés x${cr.rate} · ✔ ${C.onTime} a tiempo · ⏰ ${C.late} atrasados · 💀 ${C.forced} cobrados a la fuerza</div>
                <div class="tiny muted">${next ? `Siguiente nivel: ${next.icon} ${next.name} con ${next.min} puntos. Liquida antes del plazo para subir; atrasarte baja tu nivel.` : 'Nivel máximo: Don Usura te trata como de la familia.'}</div>
            </div>
            <div class="btn-row">
                <button class="action-btn btn-red" onclick="Core.Finance.borrow(0.25)">PEDIR 25%</button>
                <button class="action-btn btn-red" onclick="Core.Finance.borrow(1)">PEDIR TODO</button>
            </div>
            <div class="btn-row">
                <button class="action-btn" onclick="Core.Finance.payLoan(0.25)" ${L.debt > 0 ? '' : 'disabled'}>PAGAR 25%</button>
                <button class="action-btn btn-green" onclick="Core.Finance.payLoan(1)" ${L.debt > 0 ? '' : 'disabled'}>LIQUIDAR</button>
            </div>`);
    }
};

/* ---------- NEGOCIOS FACHADA ---------- */
Core.Fronts = {
    MAX_LVL: 10,
    capOf(f, lvl) { return f.cap * (1 + 0.5 * (lvl - 1)); },
    // probabilidad de auditoría por ciclo de 3 s
    auditRisk(f, s) {
        let r = f.risk * (1 + State.heat / 50) * (1 + 0.1 * (s.level - 1));
        if (hasTech('stealth_cash')) r *= 0.7;
        if (State.shadow.fiscal) r *= 0.75;          // el Fiscal General frena a Hacienda
        if (State.shadow.supreme_court) r *= 0.5;    // y los jueces también
        r *= Math.max(0.5, 1 - 0.1 * Core.HR.eff('Contador'));
        return r;
    },
    // cuánto lavan por minuto los negocios abiertos ahora mismo
    perMinute() {
        const fee = Core.Mods.launderFee();
        return Config.fronts.reduce((sum, f) => {
            const s = State.fronts[f.id];
            if (!s || !s.active || s.closedUntil > now()) return sum;
            return sum + this.capOf(f, s.level) * 20 * (1 - (1 - f.rate) * fee);
        }, 0);
    },
    upgradeCost(f, lvl) { return Math.floor(f.cost * lvl * 1.5); },
    render() {
        const fee = Core.Mods.launderFee();
        const pm = this.perMinute();
        const eta = pm > 0 ? State.money.dirty / pm : 0;
        const summary = `<div class="op-card" style="grid-column:1/-1; border-color:var(--gold);">
            <div class="row-between"><span>💵 Lavando ahora: <b class="green">$${fmt(pm)} limpio por minuto</b></span>
            <span class="tiny muted">${State.money.dirty > 0 && pm > 0 ? `Tu sucio ($${fmt(State.money.dirty)}) se lava en ~${eta < 60 ? Math.ceil(eta) + ' min' : (eta / 60).toFixed(1) + ' h'}` : ''}</span></div></div>`;
        $('fronts-grid').innerHTML = summary + Config.fronts.map(f => {
            const s = State.fronts[f.id];
            if (!s) return `<div class="op-card locked">
                <h3>${f.icon} ${f.name}</h3>
                <p class="tiny muted">${f.desc}</p>
                <div class="status-row"><span>Lava $${fmt(f.cap / 3)}/s</span><span>Riesgo ${'⚠'.repeat(Math.ceil(f.risk / 0.005))}</span></div>
                <button class="action-btn btn-green" onclick="Core.Fronts.buy('${f.id}')">ABRIR NEGOCIO $${fmt(f.cost)} SUCIO</button></div>`;
            const closed = s.closedUntil > now();
            const cap = this.capOf(f, s.level);
            const eff = 1 - (1 - f.rate) * fee;
            return `<div class="op-card ${closed ? '' : 'glow'}" style="${closed ? 'border-color:#7a2020;' : ''}">
                <h3>${f.icon} ${f.name} <span class="chip gold">NV ${s.level}</span></h3>
                <p class="tiny muted">${f.desc}</p>
                <div class="status-row"><span>Lava $${fmt(cap / 3)}/s</span><span>Recibes ${(eff * 100).toFixed(0)}%</span></div>
                <div class="status-row"><span>Total lavado: $${fmt(s.total || 0)}</span><span>Auditorías: ${s.audits || 0} · riesgo ${(this.auditRisk(f, s) * 20 * 100).toFixed(0)}%/min</span></div>
                ${closed ? `<div class="red tiny">🚫 CLAUSURADO por Hacienda · reabre en ${fmtTime((s.closedUntil - now()) / 1000)}</div>` : ''}
                <label class="toggle-wrapper"><input type="checkbox" class="toggle-input" ${s.active ? 'checked' : ''} onchange="Core.Fronts.toggle('${f.id}')"> LAVANDO</label>
                ${s.level < this.MAX_LVL ? `<button class="action-btn" onclick="Core.Fronts.upgrade('${f.id}')">AMPLIAR A NV ${s.level + 1} · $${fmt(this.upgradeCost(f, s.level))} SUCIO</button>` : '<div class="tiny gold" style="margin-top:6px;">NIVEL MÁXIMO</div>'}
            </div>`;
        }).join('');
    },
    buy(id) {
        const f = Config.fronts.find(x => x.id === id);
        if (!Core.pay('dirty', f.cost)) return;
        State.fronts[id] = { level: 1, active: true, closedUntil: 0, total: 0, audits: 0 };
        Sfx.cash();
        Core.News.add(`Abre sus puertas "${f.name}"; vecinos celebran la nueva inversión`);
        this.render();
    },
    upgrade(id) {
        const f = Config.fronts.find(x => x.id === id), s = State.fronts[id];
        if (!s || s.level >= this.MAX_LVL) return;
        if (!Core.pay('dirty', this.upgradeCost(f, s.level))) return;
        s.level++;
        Sfx.levelup();
        this.render();
    },
    toggle(id) { const s = State.fronts[id]; if (s) s.active = !s.active; },
    tick() {
        const fee = Core.Mods.launderFee();
        // apartan lo de 2 nóminas para que tus sicarios no deserten
        const keep = Core.War.payrollCost().dirty * 2;
        Config.fronts.forEach(f => {
            const s = State.fronts[f.id];
            if (!s || !s.active || s.closedUntil > now() || State.money.dirty - keep < 1) return;
            const amt = Math.min(Math.floor(State.money.dirty - keep), this.capOf(f, s.level));
            const got = Math.floor(amt * (1 - (1 - f.rate) * fee));
            State.money.dirty -= amt;
            State.money.clean += got;
            State.stats.laundered += got;
            s.total = (s.total || 0) + got;
            if (Math.random() < this.auditRisk(f, s)) {
                s.closedUntil = now() + 120000;
                s.audits = (s.audits || 0) + 1;
                Core.Heat.add(8);
                UI.notify(`Hacienda clausuró ${f.name} por 2 minutos.`, 'bad');
                Core.News.add(`Clausuran "${f.name}" por irregularidades fiscales`, 'bad');
                Sfx.siren();
            }
        });
    }
};

/* ---------- LUJOS, PROPIEDADES Y CASINO ---------- */
Core.Lifestyle = {
    render() {
        $('properties-grid').innerHTML = Config.investments.map(i => `
            <div class="op-card">
                <h3>${i.icon} ${i.name}</h3>
                <div class="status-row"><span>+$${fmt(i.income / 3)}/s limpio</span><span class="gold">Tienes ${State.investments[i.id] || 0}</span></div>
                ${i.desc ? `<p class="tiny muted">${i.desc}</p>` : ''}
                <div class="tiny muted" style="margin-top:6px">$${fmt(i.cost)} limpio c/u</div>${this.bulkBtns(`Core.Lifestyle.buyProperty('${i.id}'`, i.cost, 'btn-green')}
            </div>`).join('');
        $('luxury-grid').innerHTML = Config.luxuries.map(l => `
            <div class="op-card">
                <h3>${l.icon} ${l.name}</h3>
                <div class="status-row"><span>${l.desc} (acumulable)</span><span class="gold">x${State.luxuries[l.id]}</span></div>
                <div class="tiny muted" style="margin-top:6px">$${fmt(l.cost)} limpio c/u</div>${this.bulkBtns(`Core.Lifestyle.buyLuxury('${l.id}'`, l.cost, 'btn-purple')}
            </div>`).join('');
        const cp = $('casino-panel');
        if (State.investments.casino > 0) {
            if (!$('bet-amount')) cp.innerHTML = `
                <h3>🎰 RULETA VIP</h3>
                <div class="casino-wheel" id="wheel">🎡</div>
                <p class="tiny muted center">Rojo o negro paga x2 (47%). Verde paga x14 (6%).</p>
                <input type="number" id="bet-amount" placeholder="Apuesta en limpio...">
                <div class="btn-row">
                    <button class="action-btn btn-red" onclick="Core.Lifestyle.gamble('red')">🔴 ROJO</button>
                    <button class="action-btn" onclick="Core.Lifestyle.gamble('black')">⚫ NEGRO</button>
                    <button class="action-btn btn-green" onclick="Core.Lifestyle.gamble('green')">🟢 VERDE</button>
                </div>`;
        } else cp.innerHTML = '<p class="muted">Compra el Casino Golden Cage para jugar a la ruleta.</p>';
    },
    // botones de compra en bola: x1, x10, x100 y MÁX (todo lo que alcance con tu limpio)
    bulkBtns(call, cost, cls) {
        const max = Math.floor(State.money.clean / cost);
        return `<div class="btn-row bulk-row">${[1, 10, 100].map(n => `<button class="action-btn ${cls}" style="margin:0" onclick="${call}, ${n})" ${max < n ? 'disabled' : ''}>x${n}</button>`).join('')}
            <button class="action-btn ${cls}" style="margin:0" onclick="${call}, 'max')" ${max < 1 ? 'disabled' : ''}>MÁX${max > 1 ? ' (' + fmt(max) + ')' : ''}</button></div>`;
    },
    howMany(cost, n) { const max = Math.floor(State.money.clean / cost); return n === 'max' ? max : Math.min(+n || 1, max); },
    buyProperty(id, n = 1) {
        const p = Config.investments.find(i => i.id === id);
        n = this.howMany(p.cost, n);
        if (n < 1) return UI.notify('No te alcanza el dinero limpio.', 'bad');
        State.money.clean -= p.cost * n;
        State.investments[id] = (State.investments[id] || 0) + n;
        Sfx.cash();
        UI.notify(n > 1 ? `Compraste ${fmt(n)} × ${p.name} por $${fmt(p.cost * n)}.` : `${p.name} comprado.`);
        if (id === 'island') Core.News.add('Misterioso comprador adquiere isla privada en el Caribe');
        this.render();
    },
    buyLuxury(id, n = 1) {
        const l = Config.luxuries.find(i => i.id === id);
        n = this.howMany(l.cost, n);
        if (n < 1) return UI.notify('No te alcanza el dinero limpio.', 'bad');
        State.money.clean -= l.cost * n;
        State.luxuries[id] += n;
        if (id === 'ak47') State.armyPower += 0.1 * n;
        Sfx.cash();
        if (n > 1) UI.notify(`${l.icon} Compraste ${fmt(n)} × ${l.name} por $${fmt(l.cost * n)}. Ya tienes ${fmt(State.luxuries[id])}.`);
        this.render();
    },
    gamble(color) {
        const bet = parseInt($('bet-amount').value);
        if (!bet || bet <= 0 || bet > State.money.clean) return UI.notify('Apuesta inválida.', 'bad');
        State.money.clean -= bet;
        const w = $('wheel');
        const r = Math.random();
        const result = r < 0.06 ? 'green' : r < 0.53 ? 'red' : 'black';
        const icon = { red: '🔴', black: '⚫', green: '🟢' };
        let spins = 0;
        const iv = setInterval(() => {
            w.textContent = pick(['🔴', '⚫', '🔴', '⚫', '🟢']);
            if (++spins > 10) {
                clearInterval(iv);
                w.textContent = icon[result];
                if (result === color) {
                    const win = bet * (color === 'green' ? 14 : 2);
                    State.money.clean += win;
                    UI.notify(`¡GANASTE $${fmt(win)}!`); Sfx.cash();
                } else { UI.notify('La casa gana.', 'bad'); Sfx.error(); }
            }
        }, 80);
    }
};

/* ---------- I + D (árbol de 3 ramas) ---------- */
Core.RnD = {
    // La investigación toma tiempo: un laboratorio por rama, una tecnología a la vez en cada uno.
    // Así ya no se compra todo el árbol de un jalón cuando sobra el dinero.
    TIMES: [45, 90, 180, 300, 480, 720], // segundos según la posición en la rama
    slot(b) { return State.research[b] || null; },
    cost(t) { return Math.round(t.cost * legacyMult()); },
    baseTime(t) { const i = Config.techs.filter(x => x.branch === t.branch).indexOf(t); return this.TIMES[Math.min(i, this.TIMES.length - 1)]; },
    speed() { return 1 + 0.25 * Core.HR.eff('Químico'); },
    state(t) {
        if (hasTech(t.id)) return 'bought';
        const s = this.slot(t.branch);
        if (s && s.id === t.id) return 'researching';
        if (t.req && !hasTech(t.req)) return 'locked';
        return 'available';
    },
    tick(secs = 3) {
        Config.techBranches.forEach(b => {
            const s = this.slot(b.id);
            if (!s) return;
            s.left -= secs * this.speed();
            if (s.left > 0) return;
            const t = Config.techs.find(x => x.id === s.id);
            State.research[b.id] = null;
            if (!hasTech(t.id)) State.techs.push(t.id);
            Sfx.levelup();
            UI.notify(`🔬 Investigación completa: ${t.name}`);
            Core.News.add(`Laboratorio clandestino logra avance: "${t.name}"`);
            if (t.id === 'subs_1') Core.Assets.renderStore();
            UI.setBadge('rnd', '!');
        });
        if (UI.current === 'rnd') this.render();
    },
    render() {
        setText('tech-count', `${State.techs.length} / ${Config.techs.length}`);
        UI.setBadge('rnd', null);
        const sp = this.speed();
        setText('rnd-note', `Cada rama tiene su propio laboratorio: puedes investigar una tecnología a la vez en cada una. Velocidad x${sp.toFixed(2)}${sp > 1 ? ' (gracias a tus Químicos)' : ' (contrata Químicos para acelerar)'}.`);
        $('tech-tree').innerHTML = Config.techBranches.map(b => `
            <div class="tech-branch"><h4>${b.icon} ${b.name}</h4>
            ${Config.techs.filter(t => t.branch === b.id).map(t => {
            const st = this.state(t), busy = this.slot(b.id);
            let foot;
            if (st === 'bought') foot = '<span class="green tiny">✔ INVESTIGADO</span>';
            else if (st === 'researching') {
                const s = busy, pct = 100 - s.left / s.total * 100;
                foot = `<div class="tiny gold">🔬 INVESTIGANDO... ${fmtTime(Math.ceil(s.left / sp))}</div>
                    <div class="progress-line" style="height:6px; margin-top:4px;"><div class="progress-active" style="width:${clamp(pct, 0, 100)}%;"></div></div>`;
            }
            else if (st === 'locked') foot = `<span class="tiny muted">🔒 Requiere ${Config.techs.find(x => x.id === t.req).name}</span>`;
            else foot = `<button class="action-btn btn-gold" onclick="Core.RnD.buy('${t.id}')" ${busy ? 'disabled' : ''}>${busy ? 'LABORATORIO OCUPADO' : `INVESTIGAR $${fmt(this.cost(t))} · ${fmtTime(Math.ceil(this.baseTime(t) / sp))}`}</button>`;
            return `<div class="tech-node ${st === 'researching' ? 'available' : st}">
                    <b>${t.name}</b>
                    <div class="td">${t.desc}</div>
                    ${foot}
                </div>`;
        }).join('')}</div>`).join('');
    },
    buy(id) {
        const t = Config.techs.find(x => x.id === id);
        if (!t || this.state(t) !== 'available') return;
        if (this.slot(t.branch)) return UI.notify('Ese laboratorio ya está investigando algo.', 'bad');
        if (!Core.pay('clean', this.cost(t))) return;
        const total = this.baseTime(t);
        State.research[t.branch] = { id: t.id, left: total, total };
        Sfx.click();
        UI.notify(`🔬 Investigando ${t.name}: lista en ${fmtTime(Math.ceil(total / this.speed()))}.`);
        this.render();
    }
};

/* ---------- HITOS DE FORTUNA rumbo a los $10B ----------
   Patrimonio = offshore + limpio. Cada hito da un bono permanente al precio de venta
   (en esta partida) y sale en el periódico. */
Core.Fortune = {
    wealth() { return State.money.offshore + State.money.clean; },
    tick() {
        if (!State.fortune) State.fortune = [];
        const w = this.wealth();
        FORTUNE.forEach((f, i) => {
            if (w < f.at || State.fortune.includes(i)) return;
            State.fortune.push(i);
            Sfx.fanfare();
            Core.News.add(`Revista de negocios estima la fortuna de "${Core.Me.alias()}" en más de $${fmt(f.at)}`, 'bad', true);
            UI.notify(`💎 HITO DE FORTUNA: ${f.name} ($${fmt(f.at)})${f.bonus ? ` · +${Math.round(f.bonus * 100)}% precio de venta permanente` : ' · ¡meta final alcanzada!'}`, 'event');
        });
    },
    html() {
        const w = this.wealth();
        return `<div class="op-card" style="margin-top:12px;"><h3>💎 HITOS DE FORTUNA (offshore + limpio: $${fmt(w)})</h3>
            ${FORTUNE.map((f, i) => { const ok = (State.fortune || []).includes(i); const pct = Math.min(100, w / f.at * 100);
                return `<div class="status-row tiny"><span>${ok ? '✔' : '○'} ${f.name} · $${fmt(f.at)}</span><span class="${ok ? 'gold' : 'muted'}">${f.bonus ? '+' + Math.round(f.bonus * 100) + '% precio' : '🏁 meta final'}</span></div>
                ${ok ? '' : `<div class="progress-line"><div class="progress-active" style="width:${pct}%"></div></div>`}`; }).join('')}
            <p class="tiny muted">Para retirarte necesitas $10B en tu cuenta offshore. Los escalones de producción (cada 5 laboratorios, x1.5) y el Cristal Azul son el camino.</p></div>`;
    }
};
