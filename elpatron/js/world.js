/* =========================================================
   EL MUNDO: expansión global al conquistar los 32 estados
   - 13 zonas conectadas (se avanza desde México por vecinos)
   - Cada expedición necesita élite, vehículos pesados (Yate, Submarino,
     Jet Privado o Semi-Sumergible) y dinero; tarda y puede fallar
   - Cada zona da cuota, agranda tu mercado y mejora rutas
   - Riesgos: Interpol y cárteles extranjeros atacan tus zonas
   Las posiciones (x, y) están en un lienzo de 1000 x 500: se pueden mover
   a la imagen de referencia sin tocar la lógica.
   ========================================================= */
Config.world = {
    zones: [
        { id: 'centro', name: 'Centroamérica', x: 225, y: 245, power: 900, cost: 25e6, secs: 120, veh: [5, 8, 9], links: ['mx', 'caribe', 'andes'], income: 6e5, route: null, rival: 'Mara Salvatrucha' },
        { id: 'caribe', name: 'Caribe', x: 280, y: 215, power: 1200, cost: 40e6, secs: 150, veh: [5, 8, 9], links: ['mx', 'centro', 'andes', 'usa', 'africa'], income: 8e5, route: 4, rival: 'Los Jamaiquinos' },
        { id: 'usa', name: 'Estados Unidos', x: 215, y: 150, power: 3000, cost: 120e6, secs: 240, veh: [9, 10], links: ['mx', 'caribe', 'canada', 'iberia'], income: 3e6, route: 4, rival: 'La DEA y las pandillas' },
        { id: 'canada', name: 'Canadá', x: 220, y: 85, power: 1800, cost: 80e6, secs: 180, veh: [10], links: ['usa', 'europa'], income: 1.5e6, route: 4, rival: 'Los Hells Angels' },
        { id: 'andes', name: 'Andes (Colombia, Perú)', x: 300, y: 300, power: 2000, cost: 60e6, secs: 180, veh: [5, 8, 9], links: ['centro', 'caribe', 'cono'], income: 1.2e6, route: null, rival: 'El Clan del Golfo', supply: 'coke' },
        { id: 'cono', name: 'Cono Sur (Brasil, Argentina)', x: 340, y: 390, power: 2200, cost: 70e6, secs: 200, veh: [8, 9, 10], links: ['andes', 'africa'], income: 1.4e6, route: 5, rival: 'El PCC' },
        { id: 'africa', name: 'África Occidental', x: 490, y: 270, power: 1600, cost: 90e6, secs: 220, veh: [9, 10], links: ['caribe', 'cono', 'iberia', 'medio'], income: 1.3e6, route: 5, rival: 'Los señores de Bissau' },
        { id: 'iberia', name: 'España y Portugal', x: 470, y: 150, power: 2600, cost: 150e6, secs: 240, veh: [9, 10], links: ['usa', 'africa', 'europa', 'balcanes'], income: 2.5e6, route: 5, rival: 'Los Gallegos' },
        { id: 'europa', name: 'Europa del Norte', x: 505, y: 95, power: 3400, cost: 220e6, secs: 270, veh: [9, 10], links: ['iberia', 'canada', 'balcanes'], income: 3.5e6, route: 5, rival: 'La Mocro Maffia' },
        { id: 'balcanes', name: 'Balcanes y Rusia', x: 660, y: 130, power: 3800, cost: 260e6, secs: 300, veh: [10], links: ['europa', 'iberia', 'medio', 'asia'], income: 3.8e6, route: 5, rival: 'La Bratva' },
        { id: 'medio', name: 'Medio Oriente (Dubái)', x: 640, y: 210, power: 3000, cost: 240e6, secs: 270, veh: [10], links: ['africa', 'balcanes', 'asia'], income: 4e6, route: 6, rival: 'Los jeques del hawala' },
        { id: 'asia', name: 'Asia (Hong Kong, Triada)', x: 800, y: 190, power: 4500, cost: 350e6, secs: 330, veh: [9, 10], links: ['medio', 'balcanes', 'oceania'], income: 6e6, route: 6, rival: 'La Triada 14K' },
        { id: 'oceania', name: 'Australia', x: 860, y: 380, power: 4000, cost: 300e6, secs: 330, veh: [10], links: ['asia'], income: 5e6, route: 6, rival: 'Los moteros de Sídney' }
    ],
    MX: { x: 165, y: 205 },
    EVENT_EVERY: 240
};

Core.World = {
    W() { return State.world; },
    zone(id) { return Config.world.zones.find(z => z.id === id); },
    owned(id) { return !!(this.W().zones[id] && this.W().zones[id].owned); },
    ownedList() { return Config.world.zones.filter(z => this.owned(z.id)); },
    unlocked() { return this.W().open || Core.War.owned().length >= Config.territories.length; },
    reachable(z) { return !this.owned(z.id) && z.links.some(l => l === 'mx' || this.owned(l)); },
    scale() { return dynMult(); },
    defense(z) { const n = this.ownedList().length; return Math.round(z.power * (1 + 0.12 * n) * this.scale()); },
    cost(z) { return Math.round(z.cost * this.scale()); },
    vehiclesFor(z) { return State.fleet.filter(v => z.veh.includes(v.type) && Core.Logistics.usable(v)); },
    chance(z, eli) { return Core.War.chance(Core.War.power(0, eli), this.defense(z)); },

    /* ----- abrir el mundo ----- */
    tick() {
        const W = this.W();
        if (!W) return;
        if (!W.open && this.unlocked()) {
            W.open = true;
            UI.buildNav();
            Sfx.fanfare();
            Core.News.add(`"${Core.Me.alias()}" controla todo México. Gobiernos de tres continentes en alerta`, 'bad', true);
            UI.modal('🌎 MÉXICO ES TUYO', 'Los 32 estados te pertenecen. Ya no hay a quién quitarle una plaza... dentro del país.\n\nSe abre EL MUNDO: Centroamérica, el Caribe, los Andes, Europa, Asia. Cada zona necesita élite, vehículos pesados (Yate, Submarino, Jet Privado) y dinero.\n\nCada zona que tomes paga cuota, agranda tu mercado y protege tus rutas internacionales.', [{ text: 'VER EL MUNDO', style: 'btn-gold', cb: () => UI.nav('mundo') }]);
        }
        if (!W.open) return;
        const t = State.stats.playTime;
        // expedición terminada
        if (W.exp && t >= W.exp.end) this.resolve();
        // cuota mundial cada minuto
        if (t >= (W.nextIncome || 0)) {
            W.nextIncome = t + 60;
            const inc = this.income();
            if (inc > 0) { State.money.dirty += inc; State.stats.dirtyEarned += inc; }
        }
        // riesgos: Interpol y cárteles extranjeros
        if (this.ownedList().length && t >= (W.nextEvent || 0)) {
            W.nextEvent = t + Config.world.EVENT_EVERY * (0.7 + Math.random() * 0.6);
            this.event();
        }
        if (UI.current === 'mundo') this.render();
    },
    income() {
        const t = State.stats.playTime;
        return Math.round(this.ownedList().reduce((s, z) => s + z.income * ((this.W().zones[z.id].frozenUntil || 0) > t ? 0 : 1), 0) * this.scale());
    },
    // el mercado crece con cada zona (se vende más sin saturar)
    marketBonus() { return 0.6 * this.ownedList().length; },
    routeSeize(d) { let m = 1; this.ownedList().forEach(z => { if (z.route === d) m *= 0.85; }); return Math.max(0.4, m); },
    routePrice(d) { let m = 1; this.ownedList().forEach(z => { if (z.route === d) m += 0.05; }); return m; },

    /* ----- expediciones ----- */
    select(id) { this.sel = id; this.render(); },
    setEli(v) { this.eli = Math.max(0, Math.floor(+v || 0)); this.render(); },
    launch(id) {
        const z = this.zone(id), W = this.W();
        if (W.exp) return UI.notify('Ya hay una expedición en marcha.', 'bad');
        if (!this.reachable(z)) return UI.notify('Primero toma una zona vecina.', 'bad');
        const eli = Math.min(this.eli || 0, State.elite);
        if (eli < 10) return UI.notify('Manda al menos 10 de élite (escógelos arriba). Fuera de México los sicarios no sirven.', 'bad');
        const vs = this.vehiclesFor(z);
        if (vs.length < 2) return UI.notify(`Necesitas 2 vehículos libres de: ${z.veh.map(t => Config.vehicles[t].icon + ' ' + Config.vehicles[t].name).join(', ')}.`, 'bad');
        if (!Core.pay('clean', this.cost(z))) return;
        const t = State.stats.playTime;
        const send = vs.slice(0, 2);
        send.forEach(v => v.abroad = t + z.secs);
        State.elite -= eli;
        W.exp = { id, eli, end: t + z.secs, secs: z.secs, chance: this.chance(z, eli), uids: send.map(v => v.uid) };
        Core.Heat.add(10);
        State.aguila.attention = Math.min(100, (State.aguila.attention || 0) + 5);
        Sfx.alert();
        UI.notify(`🌎 Expedición a ${z.name} en marcha (${fmtTime(z.secs)}). Probabilidad ${Math.round(W.exp.chance * 100)}%.`, 'event');
        this.render();
    },
    resolve() {
        const W = this.W(), e = W.exp, z = this.zone(e.id);
        W.exp = null;
        State.fleet.forEach(v => { if (e.uids.includes(v.uid)) v.abroad = 0; });
        const ok = Math.random() < e.chance;
        let lost = 0; for (let i = 0; i < e.eli; i++) if (Math.random() < (ok ? 0.04 : 0.2)) lost++;
        const back = e.eli - lost;
        if (ok) {
            const garrison = Math.ceil(back * 0.5);
            State.elite += back - garrison;
            W.zones[z.id] = { owned: true, garrison, since: State.stats.playTime };
            State.stats.worldZones = this.ownedList().length;
            Sfx.fanfare();
            Core.News.add(`Cártel mexicano toma el control de ${z.name}; ${z.rival} se repliega`, 'bad', true);
            UI.modal(`🌎 ${z.name.toUpperCase()} ES TUYA`, `Tu gente desembarcó y ${z.rival} se tuvo que replegar.\n\nBajas: ${lost} de élite. Se quedan ${garrison} de guarnición.\n+$${fmt(z.income * this.scale())} sucio por minuto · mercado más grande${z.route ? ' · ruta ' + Config.routes[z.route].name + ' más segura y mejor pagada' : ''}${z.supply ? ' · coca más barata de producir' : ''}.`, [{ text: 'A LA SIGUIENTE', style: 'btn-gold', cb: () => { } }]);
            if (this.ownedList().length === Config.world.zones.length) Core.News.add(`"${Core.Me.alias()}", el primer narco con presencia en los cinco continentes`, 'bad', true);
        } else {
            State.elite += back;
            Sfx.error();
            Core.News.add(`Fracasa desembarco de narcos mexicanos en ${z.name}`, 'bad');
            UI.modal(`🌎 FALLÓ LA EXPEDICIÓN A ${z.name.toUpperCase()}`, `${z.rival} los estaba esperando. Regresaron ${back} de ${e.eli} de élite.\n\nPuedes volver a intentarlo con más gente.`, [{ text: 'MALDITA SEA', style: 'btn-red', cb: () => { } }]);
        }
        Core.Logistics.updateUI && Core.Logistics.updateUI();
    },
    reinforce(id, n) {
        const Z = this.W().zones[id];
        if (!Z || !Z.owned) return;
        n = Math.min(n, State.elite);
        if (n <= 0) return UI.notify('No tienes élite libre.', 'bad');
        State.elite -= n; Z.garrison += n; Sfx.click(); this.render();
    },
    // Interpol congela una zona o un cártel local intenta recuperarla
    event() {
        const list = this.ownedList();
        const z = pick(list), Z = this.W().zones[z.id];
        if (Math.random() < 0.45) {
            Z.frozenUntil = State.stats.playTime + 180;
            Core.News.add(`Operativo de Interpol en ${z.name}: congelan cuentas y bodegas`, 'bad', true);
            UI.notify(`🚔 Interpol en ${z.name}: esa zona no paga cuota por 3 minutos.`, 'bad');
        } else {
            const atk = Math.round(this.defense(z) * (0.25 + Math.random() * 0.35));
            const def = Core.War.power(0, Z.garrison) * 1.2;
            if (def >= atk) {
                const loss = Math.floor(Z.garrison * 0.1 * Math.random());
                Z.garrison -= loss;
                UI.notify(`🌎 ${z.rival} atacó ${z.name} y tu guarnición aguantó (−${loss} de élite).`, 'event');
            } else {
                delete this.W().zones[z.id];
                Sfx.explosion();
                Core.News.add(`${z.rival} recupera ${z.name} y expulsa a los mexicanos`, 'bad', true);
                UI.notify(`🔥 Perdiste ${z.name}: ${z.rival} superó a tu guarnición. Manda más élite cuando la recuperes.`, 'bad');
                Core.Vendetta.add({ kind: 'plaza', sev: 2, title: `${z.rival} te sacó de ${z.name}`, desc: 'Perdiste una zona del mundo.' });
            }
        }
    },

    /* ----- dibujo ----- */
    // continentes muy simplificados (solo fondo)
    LAND: [
        'M60,60 L330,40 L360,120 L300,170 L250,210 L200,235 L150,215 L110,150 Z',
        'M250,240 L300,250 L360,300 L370,360 L330,450 L300,450 L285,360 L260,290 Z',
        'M430,70 L640,50 L760,70 L900,90 L940,170 L860,230 L780,250 L700,230 L640,180 L560,170 L480,170 L440,130 Z',
        'M440,190 L560,190 L610,240 L590,330 L540,400 L500,400 L470,320 L440,260 Z',
        'M800,340 L900,330 L930,390 L880,430 L810,420 Z'
    ],
    svg() {
        const C = Config.world, Wd = this.W(), sel = this.sel;
        const col = z => this.owned(z.id) ? '#c5a059' : this.reachable(z) ? '#e05555' : '#555';
        let s = `<svg viewBox="0 0 1000 480" class="world-svg">`;
        s += this.LAND.map(d => `<path d="${d}" fill="#1a1712" stroke="#2c2619" stroke-width="2"/>`).join('');
        const pos = id => id === 'mx' ? C.MX : this.zone(id);
        const done = new Set();
        C.zones.forEach(z => z.links.forEach(l => {
            const k = [z.id, l].sort().join('-'); if (done.has(k)) return; done.add(k);
            const a = pos(z.id), b = pos(l), on = (l === 'mx' || this.owned(l)) && this.owned(z.id);
            s += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${on ? '#c5a059' : '#3a3326'}" stroke-width="${on ? 3 : 1.5}" stroke-dasharray="${on ? '' : '6 5'}"/>`;
        }));
        s += `<circle cx="${C.MX.x}" cy="${C.MX.y}" r="16" fill="#c5a059"/><text x="${C.MX.x}" y="${C.MX.y + 34}" text-anchor="middle" class="wtxt">MÉXICO</text>`;
        C.zones.forEach(z => {
            const ex = Wd.exp && Wd.exp.id === z.id;
            s += `<g onclick="Core.World.select('${z.id}')" style="cursor:pointer">
                <circle cx="${z.x}" cy="${z.y}" r="${sel === z.id ? 17 : 13}" fill="${col(z)}" stroke="${sel === z.id ? '#fff' : '#000'}" stroke-width="2" ${ex ? 'class="world-pulse"' : ''}/>
                <text x="${z.x}" y="${z.y + 30}" text-anchor="middle" class="wtxt">${z.name.split(' (')[0]}</text></g>`;
        });
        return s + '</svg>';
    },
    panel() {
        const W = this.W(), z = this.sel ? this.zone(this.sel) : null;
        let h = `<div class="tiny" style="margin-bottom:8px;">🌎 Zonas: <b class="gold">${this.ownedList().length}/${Config.world.zones.length}</b> · Cuota mundial: <b class="gold">$${fmt(this.income())}/min</b> · Mercado +${Math.round(this.marketBonus() * 100)}%</div>`;
        if (W.exp) { const e = W.exp, ez = this.zone(e.id); h += `<div class="sg-box">🚢 Expedición a <b>${ez.name}</b> · ${fmt(e.eli)} élite · ${Math.round(e.chance * 100)}% · llega en ${fmtTime(e.end - State.stats.playTime)}<div class="progress-line"><div class="progress-active" style="width:${100 - (e.end - State.stats.playTime) / e.secs * 100}%"></div></div></div>`; }
        if (!z) return h + '<p class="tiny muted">Toca una zona del mapa. Las rojas son las que puedes atacar (vecinas de México o de tus zonas).</p>';
        const Z = W.zones[z.id], vs = this.vehiclesFor(z);
        h += `<div class="op-card"><h3>${z.name.toUpperCase()}</h3>
            <div class="status-row tiny"><span>Controla</span><span>${this.owned(z.id) ? '<b class="gold">TÚ</b>' : z.rival}</span></div>
            <div class="status-row tiny"><span>Cuota</span><span>$${fmt(z.income * this.scale())}/min${z.route ? ' · mejora ruta ' + Config.routes[z.route].name : ''}${z.supply ? ' · coca más barata' : ''}</span></div>`;
        if (this.owned(z.id)) {
            h += `<div class="status-row tiny"><span>Guarnición</span><span>${fmt(Z.garrison)} élite${(Z.frozenUntil || 0) > State.stats.playTime ? ' · 🚔 Interpol' : ''}</span></div>
                <div class="btn-row"><button class="action-btn btn-blue" onclick="Core.World.reinforce('${z.id}', 10)">+10 ÉLITE</button><button class="action-btn btn-blue" onclick="Core.World.reinforce('${z.id}', 50)">+50 ÉLITE</button></div>`;
        } else {
            const eli = Math.min(this.eli || 0, State.elite);
            h += `<div class="status-row tiny"><span>Defensa</span><span>${fmt(this.defense(z))}</span></div>
                <div class="status-row tiny"><span>Costo</span><span>$${fmt(this.cost(z))} limpio · ${fmtTime(z.secs)}</span></div>
                <div class="status-row tiny"><span>Vehículos (2)</span><span class="${vs.length >= 2 ? 'green' : 'red'}">${z.veh.map(t => Config.vehicles[t].icon).join(' / ')} · libres: ${vs.length}</span></div>
                <div class="tiny">Élite a enviar (libres ${fmt(State.elite)}): <input type="number" min="0" value="${this.eli || 0}" onchange="Core.World.setEli(this.value)" style="width:90px;"></div>
                <div class="status-row tiny"><span>Probabilidad</span><span>${Math.round(this.chance(z, eli) * 100)}%</span></div>
                ${this.reachable(z) ? `<button class="action-btn btn-red" onclick="Core.World.launch('${z.id}')" ${W.exp ? 'disabled' : ''}>🚢 LANZAR EXPEDICIÓN</button>` : '<div class="tiny muted">Primero toma una zona vecina.</div>'}`;
        }
        return h + '</div>';
    },
    render() {
        if (!$('world-map')) return;
        setHTML('world-map', this.svg());
        setHTML('world-panel', this.panel());
    }
};
