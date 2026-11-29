/* =========================================================
   Guerra: mapa animado, conquistas, mejoras de plaza,
   cárteles rivales con personalidad y defensa en vivo
   ========================================================= */
const MAP_W = 600, MAP_H = 430;

// Silueta aproximada del país (solo decorativa)
const MAP_SHAPES = [
    [[20, 22], [250, 28], [300, 62], [345, 78], [420, 92], [445, 140], [432, 200], [442, 258], [472, 298], [503, 288], [522, 232], [588, 198], [598, 240], [562, 302], [503, 332], [470, 332], [462, 382], [432, 412], [362, 402], [292, 397], [222, 335], [190, 284], [160, 232], [120, 172], [80, 112], [58, 62], [20, 22]],
    [[22, 34], [44, 42], [72, 112], [110, 190], [132, 232], [114, 238], [80, 172], [44, 102], [18, 44], [22, 34]]
];

Core.War = {
    canvas: null, ctx: null, selected: null, particles: [], dpr: 1, t: 0,

    neighbors(id) {
        return Config.edges.filter(e => e[0] === id || e[1] === id).map(e => e[0] === id ? e[1] : e[0]);
    },
    owned() { return State.territories.filter(t => t.owner === 'player'); },

    /* ===================== EJÉRCITO ===================== */
    // Unidades: el sicario escala con tu armamento; la élite pega fuerte, casi no muere y cobra en limpio
    U: {
        sic: { cost: 1000, upkeep: 20, atk: 1, def: 1.5 },
        eli: { cost: 25000, upkeep: 250, atk: 15, def: 12 }
    },
    totalSic() { return State.army + this.owned().reduce((s, t) => s + t.troops, 0) + this.busy('sic'); },
    totalElite() { return State.elite + this.owned().reduce((s, t) => s + (t.elite || 0), 0) + this.busy('eli'); },
    // tropas fuera de la reserva y de las plazas (operaciones del ejército y golpes)
    busy(k) {
        const g = State.golpes && State.golpes.active;
        return (State.armyOps || []).reduce((s, o) => s + o[k], 0) + (g ? g[k] : 0);
    },
    totalTroops() { return this.totalSic() + this.totalElite(); },
    // Cuartel: cuántos hombres puedes mantener (más plazas y fortalezas = más espacio)
    // "peso" de tus plazas en la escala vieja de 14 (para que 32 estados no rompan el balance)
    weight() { const n = this.owned().length; return n ? 1 + (n - 1) * 13 / (Config.territories.length - 1) : 0; }, // 1 estado = 1 plaza vieja, 32 = 14
    capacity() { return 200 + Math.round(this.weight() * 150) + this.owned().reduce((s, t) => s + t.up.fort * 75 + (t.role === 'cuartel' ? 100 : 0), 0); },
    room() { return Math.max(0, this.capacity() - this.totalTroops()); },
    payrollCost() { const m = Core.WarX.payrollMult(); return { dirty: Math.round(this.totalSic() * this.U.sic.upkeep * m), clean: Math.round(this.totalElite() * this.U.eli.upkeep * m) }; },
    sicCost() { return Math.round(this.U.sic.cost * Core.WarX.recruitMult('sic')); },
    eliCost() { return Math.round(this.U.eli.cost * Core.WarX.recruitMult('eli')); },
    weaponCost() { return Math.floor(5000 * Math.pow(1.5, State.weaponsLvl || 0)); },

    recruit(n) {
        const room = this.room();
        if (n === 'max') n = Math.min(room, Math.floor(State.money.dirty / this.sicCost()));
        n = Math.min(n, room);
        if (room <= 0) return UI.notify('Tu cuartel está lleno. Conquista plazas o construye fortalezas para tener más espacio.', 'bad');
        if (n <= 0) return UI.notify('No te alcanza el dinero sucio.', 'bad');
        if (!Core.pay('dirty', n * this.sicCost())) return;
        State.army += n;
        Sfx.gun();
        UI.notify(`Reclutaste ${n} sicarios.`);
        this.refresh(true);
    },
    recruitElite(n) {
        const room = this.room();
        if (n === 'max') n = Math.min(room, Math.floor(State.money.clean / this.eliCost()));
        n = Math.min(n, room);
        if (room <= 0) return UI.notify('Tu cuartel está lleno.', 'bad');
        if (n <= 0) return UI.notify('No te alcanza el dinero limpio.', 'bad');
        if (!Core.pay('clean', n * this.eliCost())) return;
        State.elite += n;
        Sfx.burst(2);
        UI.notify(`${n} de Fuerzas Especiales se unieron.`);
        this.refresh(true);
    },
    buyWeapons() {
        if (!Core.pay('clean', this.weaponCost())) return;
        State.weaponsLvl = (State.weaponsLvl || 0) + 1;
        State.armyPower += 0.5;
        Sfx.gun();
        UI.notify(`Armamento nivel ${State.weaponsLvl}: cada sicario ahora vale x${State.armyPower.toFixed(1)}.`);
        this.refresh(true);
    },
    // Nómina cada minuto. Si no alcanza, desertan.
    payroll() {
        const c = this.payrollCost();
        if (c.dirty > 0) {
            if (State.money.dirty >= c.dirty) State.money.dirty -= c.dirty;
            else { const lost = Math.ceil(State.army * 0.1); State.army -= lost; if (lost) UI.notify(`Sin nómina: desertaron ${lost} sicarios. Necesitas $${fmt(c.dirty)} sucio por minuto.`, 'bad'); }
        }
        if (c.clean > 0) {
            if (State.money.clean >= c.clean) State.money.clean -= c.clean;
            else { const lost = Math.ceil(State.elite * 0.1); State.elite -= lost; if (lost) UI.notify(`Sin nómina: ${lost} de élite se fueron. Necesitan $${fmt(c.clean)} limpio por minuto.`, 'bad'); }
        }
    },

    /* ----- poder ----- */
    power(sic, eli, withMlrs = true) {
        return (sic * State.armyPower * this.U.sic.atk + eli * this.U.eli.atk + (withMlrs ? State.military[7] * 50 : 0)) * Core.Mods.attack();
    },
    attackPower() { return this.power(State.army, State.elite); },
    defenseWith(id, sic, eli, tanks) {
        const t = State.territories[id];
        return (20 + sic * State.armyPower * this.U.sic.def + eli * this.U.eli.def + tanks * 300) * (1 + 0.3 * t.up.fort) * Core.Mods.defense() * this.plazaMod(id);
    },
    /* ----- Roles y tácticas de plaza ----- */
    plazaMod(id) {
        const t = State.territories[id], P = State.stats.playTime;
        let m = 1;
        if (t.role === 'bastion') m *= 1.3;
        if ((t.shieldUntil || 0) > P) m *= 1.5;
        if ((t.unstableUntil || 0) > P) m *= 0.7;
        return m;
    },
    plazaCost(mult) { return Math.round(40000 * (1 + 0.3 * this.weight()) * dynMult() * mult); },
    setRole(id, role) {
        const t = State.territories[id];
        if (t.owner !== 'player' || t.role === role) return;
        if ((role === 'cuartel' || role === 'halcones') && !Core.Unlocks.isOpen('cuartel')) return UI.notify(`🔒 Cuarteles y Redes de halcones se abren en el capítulo ${Core.Unlocks.chapterFor('cuartel')} (después de Bautizo de Fuego).`, 'bad');
        if (role !== 'none' && !Core.pay('dirty', this.plazaCost(1))) return;
        t.role = role;
        const R = Config.plazaRoles[role];
        UI.notify(`${R.icon} ${Config.territories[id].name}: ${R.name}.`);
        Sfx.levelup();
        this.calcBonuses(); this.refresh(true);
    },
    shield(id) {
        const t = State.territories[id], P = State.stats.playTime;
        if (t.owner !== 'player' || (t.shieldCd || 0) > P) return;
        if (!Core.pay('dirty', this.plazaCost(1.5))) return;
        t.shieldUntil = P + 180; t.shieldCd = P + 600;
        UI.notify(`🛡️ ${Config.territories[id].name} blindada 3 minutos (+50% defensa).`);
        Sfx.levelup(); this.refresh(true);
    },
    stabilize(id) {
        const t = State.territories[id];
        if ((t.unstableUntil || 0) <= State.stats.playTime) return;
        if (!Core.pay('dirty', this.plazaCost(0.8))) return;
        t.unstableUntil = 0;
        UI.notify(`🤝 ${Config.territories[id].name} estabilizada: le pagaste a la gente y a la policía local.`);
        Sfx.coin(); this.refresh(true);
    },
    toggleRetreat(id) { const t = State.territories[id]; t.retreat = !t.retreat; Sfx.click(); this.refresh(true); },

    /* ----- Preajustes de organización ----- */
    recallAll(silent) {
        let s = 0, e = 0;
        this.owned().forEach(t => { s += t.troops; e += t.elite || 0; State.army += t.troops; State.elite += t.elite || 0; t.troops = 0; t.elite = 0; State.military[6] += t.tanks || 0; t.tanks = 0; });
        if (!silent) UI.notify(`Regresaron a la reserva ${fmt(s)} sicarios y ${fmt(e)} de élite.`);
    },
    preset(kind) {
        if (kind === 'regroup') return this.withdrawSafe();
        this.recallAll(true);
        const res = { front: 0, balanced: 0.3, attack: 0.6 }[kind];
        if ($('org-reserve')) $('org-reserve').value = String(res);
        this.autoDistribute(res);
        
    },
    // ¿cuántos minutos de nómina tienes?
    cushion() {
        const c = this.payrollCost();
        return { sic: c.dirty ? State.money.dirty / c.dirty : Infinity, eli: c.clean ? State.money.clean / c.clean : Infinity };
    },
    cushionHTML() {
        const k = this.cushion();
        const f = m => m === Infinity ? '∞' : m >= 60 ? '60+ min' : `${Math.floor(m)} min`;
        const col = m => m < 2 ? 'red' : m < 5 ? 'gold' : 'green';
        return `Colchón de nómina: sicarios <b class="${col(k.sic)}">${f(k.sic)}</b> · élite <b class="${col(k.eli)}">${f(k.eli)}</b>${Math.min(k.sic, k.eli) < 2 ? ' <span class="red">⚠️ ¡van a desertar!</span>' : ''}`;
    },

    /* ----- Operaciones del ejército (con tropa de la reserva) ----- */
    opPower(type) { return (State.armyOps || []).filter(o => o.type === type).reduce((s, o) => s + this.power(o.sic, o.eli, false), 0); },
    escortFactor() { return Math.min(1, this.opPower('escort') / (250 * (1 + 0.3 * this.weight()) * dynMult())); },
    startOp(type, frac, rid) {
        const sic = Math.floor(State.army * frac), eli = Math.floor(State.elite * frac);
        if (sic + eli < 5) return UI.notify('Necesitas al menos 5 hombres libres en la reserva.', 'bad');
        if (type === 'harass') {
            if (!rid || !Core.Rivals.inContact(rid)) return UI.notify('No colindas con ese cártel.', 'bad');
            if (Core.Rivals.inTruce(rid)) return UI.notify('Estás en tregua con ese cártel.', 'bad');
        }
        State.army -= sic; State.elite -= eli;
        State.armyOps.push({ id: now() + Math.random(), type, rid: rid || null, sic, eli, until: type === 'harass' ? State.stats.playTime + 180 : 0 });
        UI.notify(type === 'harass' ? `🔥 ${fmt(sic)} sicarios y ${fmt(eli)} élite hostigan a ${Config.rivals[rid].name} por 3 minutos.` : `🚚 ${fmt(sic)} sicarios y ${fmt(eli)} élite escoltan tus rutas.`);
        Sfx.gun(); this.refresh(true);
    },
    endOp(id, msg) {
        const o = State.armyOps.find(x => x.id === id);
        if (!o) return;
        State.army += o.sic; State.elite += o.eli;
        State.armyOps = State.armyOps.filter(x => x.id !== id);
        if (msg !== false) UI.notify(o.type === 'harass' ? `Regresó tu gente del hostigamiento (${fmt(o.sic)} sicarios, ${fmt(o.eli)} élite).` : 'Tus escoltas regresaron a la reserva.');
        this.refresh(true);
    },
    // cada 3 segundos
    opsTick() {
        (State.armyOps || []).slice().forEach(o => {
            if (o.type !== 'harass') return;
            const R = State.rivals[o.rid];
            if (!R || R.defeated) return this.endOp(o.id, false);
            const p = this.power(o.sic, o.eli, false);
            R.power = Math.max(30, R.power - p * 0.0015);
            Core.Heat.add(0.4);
            // desgaste: de vez en cuando cae alguno
            if (Math.random() < 0.15 && o.sic > 0) o.sic -= Math.max(1, Math.floor(o.sic * 0.01));
            if (o.until <= State.stats.playTime) {
                Core.News.add(`Semana violenta: ${Core.Me.cartel()} hostiga plazas de ${Config.rivals[o.rid].name}`, 'bad');
                this.endOp(o.id);
            }
        });
        if (UI.current === 'war') this.renderOps();
    },
    renderOps() {
        const el = $('army-ops');
        if (!el) return;
        const ops = State.armyOps || [];
        const near = Core.Rivals.alive().filter(r => Core.Rivals.inContact(r));
        const ef = this.escortFactor();
        el.innerHTML = `<p class="tiny muted">Usa tropa libre de la reserva (${fmt(State.army)} sicarios, ${fmt(State.elite)} élite). Siguen cobrando nómina.</p>
            <div class="lbl">🔥 HOSTIGAR A UN RIVAL VECINO (3 min · le baja poder · +búsqueda)</div>
            <div class="btn-row">${near.length ? near.map(r => `<button class="action-btn btn-red" style="margin:0;" onclick="Core.War.startOp('harass', 0.25, '${r}')">${Config.rivals[r].name} · 25% reserva</button>`).join('') : '<span class="tiny muted">No colindas con ningún cártel vivo.</span>'}</div>
            <div class="lbl">🚚 ESCOLTAR RUTAS (menos asaltos y decomisos)</div>
            <div class="btn-row"><button class="action-btn btn-blue" style="margin:0;" onclick="Core.War.startOp('escort', 0.1)">+10% reserva</button><button class="action-btn btn-blue" style="margin:0;" onclick="Core.War.startOp('escort', 0.25)">+25% reserva</button></div>
            <div class="tiny ${ef >= 0.8 ? 'green' : ef > 0.3 ? 'gold' : 'muted'}">Cobertura de escolta: ${Math.round(ef * 100)}% (frena hasta 60% de asaltos y 30% de decomisos)</div>
            ${ops.length ? '<div class="lbl">EN CURSO</div>' + ops.map(o => `<div class="row-between tiny" style="margin:4px 0;"><span>${o.type === 'harass' ? '🔥 Hostigando a ' + Config.rivals[o.rid].name + ' · ' + fmtTime(o.until - State.stats.playTime) : '🚚 Escolta de rutas'} · ${fmt(o.sic)} sic + ${fmt(o.eli)} élite</span><button class="action-btn" style="margin:0; width:auto; padding:4px 10px;" onclick="Core.War.endOp(${o.id})">REGRESAR</button></div>`).join('') : ''}
            <div class="tiny muted" style="margin-top:6px;">💡 Las cacerías del AJUSTE DE CUENTAS y los GOLPES también usan tu reserva.</div>`;
    },
    defenseOf(id) { const t = State.territories[id]; return this.defenseWith(id, t.troops, t.elite || 0, t.tanks); },
    // Ataque más fuerte que te puede llegar a esa plaza (0 si nadie colinda)
    threat(id) {
        if (id === Config.baseId) return 0;
        let max = 0;
        this.neighbors(id).forEach(n => {
            const o = State.territories[n].owner, R = State.rivals[o];
            if (R && !R.defeated) max = Math.max(max, R.power * 0.35);
        });
        return max;
    },
    status(id) {
        if (id === Config.baseId) return { txt: '🏠 Base', color: '#8fbc8f', key: 'base' };
        const th = this.threat(id);
        if (!th) return { txt: 'Sin frontera', color: '#777', key: 'inner' };
        const d = this.defenseOf(id);
        if (d >= th) return { txt: 'Segura', color: '#8f8', key: 'ok' };
        if (d >= th * 0.6) return { txt: 'En riesgo', color: '#fc0', key: 'risk' };
        return { txt: 'PELIGRO', color: '#f55', key: 'danger' };
    },
    enemyDefense(id) {
        const c = Config.territories[id], t = State.territories[id];
        const r = State.rivals[t.owner];
        if (!r) return 0;
        const ally = this.allyMult();
        if (c.hq) return (Config.rivals[t.owner].bossPower * dynMult() * (1 + r.power / 3000) + t.troops * 3) * ally * this.phaseMult(id);
        return (c.power * dynMult() * (1 + r.power / 2000) + t.troops * 2) * ally;
    },
    /* ----- La Alianza: cada cártel que cae hace más fuertes a los que quedan ----- */
    defeatedCount() { return Object.values(State.rivals).filter(R => R.defeated).length; },
    allyMult() { return 1 + 0.2 * this.defeatedCount(); },
    /* ----- Asedio a la guarida: 3 fases ----- */
    PHASES: [
        { name: 'LAS AFUERAS', desc: 'Limpias los halcones y retenes que rodean la guarida.', mult: 0.45 },
        { name: 'LA FORTALEZA', desc: 'Rompes los muros y entras a la casa de seguridad.', mult: 0.75 },
        { name: 'CARA A CARA', desc: 'El jefe y su escolta personal. Aquí se acaba todo.', mult: 1 }
    ],
    SIEGE_SECS: 360, // si tardas más que esto entre fases, el jefe se reorganiza
    siegePhase(id) {
        const s = State.siege[id];
        if (!s || s.until < State.stats.playTime) return 1;
        return s.phase;
    },
    phaseMult(id) { return this.PHASES[this.siegePhase(id) - 1].mult; },
    hqLocked(id) {
        const c = Config.territories[id], owner = State.territories[id].owner;
        return c.hq && State.territories.some(t => t.owner === owner && t.id !== id);
    },
    canAttack(id) {
        const t = State.territories[id];
        if (t.owner === 'player') return false;
        if (!this.neighbors(id).some(n => State.territories[n].owner === 'player')) return false;
        return !this.hqLocked(id);
    },
    oddsAll(id) { return this.chance(this.power(State.army, State.elite), this.enemyDefense(id)); },
    forceFrac: 1,
    setForce(f) { this.forceFrac = f; this.plan.sic = f >= 1 ? null : Math.floor(State.army * f); this.plan.eli = f >= 1 ? null : Math.floor(State.elite * f); },
    lootOf(id) { const c = Config.territories[id]; return Math.round(c.power * (c.hq ? 400 : 120) * dynMult()); },
    chance(my, en) {
        if (my <= 0) return 0;
        return clamp((my * 1.15 - en) / (my * 0.3), 0, 1); // tu poder varía entre 85% y 115%
    },

    /* ----- plan de ataque: cuántos mandas y cuántos se quedan si ganas ----- */
    plan: { sic: null, eli: null, keep: 0.5 },
    planned() {
        const sic = this.plan.sic === null ? State.army : Math.min(this.plan.sic, State.army);
        const eli = this.plan.eli === null ? State.elite : Math.min(this.plan.eli, State.elite);
        return { sic, eli };
    },
    setPlan(kind, val) {
        if (kind === 'keep') this.plan.keep = +val;
        else this.plan[kind] = +val;
        this.updatePlanUI();
    },
    updatePlanUI() {
        const id = this.selected;
        if (id === null || !$('plan-power')) return;
        const p = this.planned();
        const my = this.power(p.sic, p.eli), en = this.enemyDefense(id), ch = this.chance(my, en);
        setText('plan-sic', fmt(p.sic)); setText('plan-eli', fmt(p.eli));
        setText('plan-power', fmt(my));
        const c = $('plan-chance'); c.textContent = Math.round(ch * 100) + '%'; c.style.color = ch > 0.6 ? '#8f8' : ch > 0.2 ? '#fc0' : '#f55';
        setText('plan-keep-txt', `Si ganas se quedan ~${Math.round(p.sic * 0.9 * this.plan.keep)} sicarios y ${Math.round(p.eli * this.plan.keep)} de élite a cuidar la plaza`);
    },

    launchAttack() {
        const id = this.selected;
        if (id === null) return;
        const t = State.territories[id], c = Config.territories[id];
        const p = this.planned();
        if (Core.Game.isFrozen()) return UI.notify('Operaciones congeladas por el Plan de Escape.', 'bad');
        if (!this.neighbors(id).some(n => State.territories[n].owner === 'player')) return UI.notify('No hay frontera con esa plaza.', 'bad');
        if (this.hqLocked(id)) return UI.notify('Primero quítale todas sus otras plazas.', 'bad');
        if (p.sic + p.eli < 5) return UI.notify('Manda mínimo 5 hombres (sicarios + élite).', 'bad');
        if (c.hq) {
            const R = Config.rivals[t.owner], ph = this.siegePhase(id), P = this.PHASES[ph - 1];
            Sfx.alert();
            UI.modal(`⚔️ ${R.leader.toUpperCase()} TE ESPERA · FASE ${ph}/3`,
                `${ph === 1 ? pick(R.taunts) + '\n\n' : ''}FASE ${ph}: ${P.name}\n${P.desc}\n\nDefensa de esta fase: ${fmt(this.enemyDefense(id))}\nTu ataque: ${fmt(this.power(p.sic, p.eli))} (${fmt(p.sic)} sicarios + ${fmt(p.eli)} élite)\nProbabilidad: ${Math.round(this.chance(this.power(p.sic, p.eli), this.enemyDefense(id)) * 100)}%`,
                [{ text: '¡AL ATAQUE!', style: 'btn-red', cb: () => this.battle(id) }, { text: 'Retirarse', cb: () => { } }]);
            return;
        }
        this.battle(id);
    },
    battling: null,
    battle(id) {
        if (this.battling) return UI.notify('Tu gente ya está peleando: espera el resultado.', 'bad');
        const p = this.planned(), T = Config.territories[id];
        if (!Core.WarX.beginAttack(p)) return;
        const from = this.neighbors(id).filter(n => State.territories[n].owner === 'player').map(n => Config.territories[n])
            .sort((a, b) => Math.hypot(a.x - T.x, a.y - T.y) - Math.hypot(b.x - T.x, b.y - T.y))[0];
        if (!from) return this.doAttack(id);
        this.plan.sic = p.sic; this.plan.eli = p.eli; // se congela cuánta gente va
        this.battling = { id, from: from.id, start: performance.now(), dur: 2800, n: Math.min(18, 4 + Math.round(Math.sqrt(p.sic + p.eli * 3))) };
        Sfx.alert(); setTimeout(() => Sfx.burst(4), 1500);
        if (Core.LiveMap.panelRefresh) Core.LiveMap.panelRefresh(true);
        setTimeout(() => {
            this.battling = null;
            if (State.territories[id].owner !== 'player') this.doAttack(id);
            if (Core.LiveMap.panelRefresh) Core.LiveMap.panelRefresh(true);
        }, 2800);
    },
    doAttack(id) {
        const t = State.territories[id], c = Config.territories[id];
        const prevOwner = t.owner;
        const { sic, eli } = this.planned();
        const my = this.power(sic, eli) * (0.85 + Math.random() * 0.3);
        const en = this.enemyDefense(id);
        State.military[7] = 0; // los MLRS se gastan
        Core.Heat.add(15);
        Sfx.burst(6);
        this.boom(c.x, c.y, 1.3);
        const won = my > en;
        // bajas: la élite casi no muere
        const sicLost = Math.floor(sic * (won ? 0.05 + Math.random() * 0.1 : 0.15 + Math.random() * 0.15));
        let eliLost = 0;
        for (let i = 0; i < eli; i++) if (Math.random() < (won ? 0.02 : 0.08)) eliLost++;
        State.army -= sicLost; State.elite -= eliLost;
        const lossTxt = `Bajas: ${sicLost} sicarios${eliLost ? ` y ${eliLost} de élite` : ''}.`;
        if (won && c.hq && this.siegePhase(id) < 3) {
            // fase ganada: el asedio avanza, pero la guarida no cae todavía
            const ph = this.siegePhase(id), R = Config.rivals[prevOwner];
            State.siege[id] = { phase: ph + 1, until: State.stats.playTime + this.SIEGE_SECS };
            t.troops = Math.floor(t.troops * 0.7);
            State.rivals[prevOwner].power = Math.max(30, State.rivals[prevOwner].power * 0.85);
            Sfx.explosion();
            this.lastBattle = { id, won: true, phase: ph, sicLost, eliLost, at: performance.now() };
            UI.modal(`✔ FASE ${ph} GANADA: ${this.PHASES[ph - 1].name}`,
                `${lossTxt}\n\nSiguiente: FASE ${ph + 1} · ${this.PHASES[ph].name}\n${this.PHASES[ph].desc}\n\nTienes ${fmtTime(this.SIEGE_SECS)} para lanzar la siguiente fase antes de que ${R.leader} se reorganice. Y ojo: va a contraatacar.`,
                [{ text: 'ENTENDIDO', style: 'btn-gold', cb: () => { } }]);
            Core.News.add(`Asedio a la guarida de ${R.leader}: cae ${this.PHASES[ph - 1].name.toLowerCase()}`, 'bad', true);
            // contraataque del jefe a una de tus plazas vecinas
            const mine = this.neighbors(id).filter(n => State.territories[n].owner === 'player' && n !== Config.baseId && !State.incoming.some(i => i.target === n));
            if (mine.length) Core.Rivals.spawnAttack(prevOwner, pick(mine), 0.35);
            this.plan.sic = null; this.plan.eli = null;
            this.calcBonuses(); this.refresh(true);
            return;
        }
        if (won) {
            if (c.hq) delete State.siege[id];
            const gs = Math.round((sic - sicLost) * this.plan.keep), ge = Math.round((eli - eliLost) * this.plan.keep);
            t.owner = 'player';
            t.troops = gs; t.elite = ge; t.tanks = 0;
            State.army -= gs; State.elite -= ge;
            t.up = { fort: 0, lab: 0, bodega: 0 };
            t.role = 'none'; t.unstableUntil = State.stats.playTime + 180; t.shieldUntil = 0;
            t.graceUntil = State.stats.playTime + (this.owned().length <= 5 ? 240 : 90); // los rivales se reagrupan antes de contraatacar
            State.stats.conquests++;
            const loot = this.lootOf(id);
            State.money.dirty += loot;
            this.lastBattle = { id, won: true, sicLost, eliLost, gs, ge, loot, at: performance.now() };
            const R = State.rivals[prevOwner];
            if (R) R.power = Math.max(30, R.power - c.power * 0.3);
            UI.notify(`¡${c.name.toUpperCase()} CONQUISTADA! ${lossTxt} Se quedan ${gs} sicarios y ${ge} de élite. 💰 Botín: $${fmt(loot)} sucio.`);
            Core.News.add(`Balacera en ${c.name}: un nuevo grupo toma el control de la plaza`, 'bad', true);
            setTimeout(() => Sfx.explosion(), 300);
            if (c.hq) Core.Rivals.defeat(prevOwner);
            else Core.WarX.onConquest(id, prevOwner);
        } else {
            this.lastBattle = { id, won: false, sicLost, eliLost, at: performance.now() };
            UI.notify(`Ataque a ${c.name} fallido. ${lossTxt}`, 'bad');
            State.lieutenants.forEach(l => l.loyalty = Math.max(0, l.loyalty - 8));
            Core.News.add(`Enfrentamiento en ${c.name} deja varios muertos; el grupo local resiste`, 'bad');
        }
        this.plan.sic = null; this.plan.eli = null; this.forceFrac = 1;
        this.calcBonuses();
        this.refresh(true);
    },

    /* ----- mover tropas ----- */
    move(id, kind, n) {
        const t = State.territories[id];
        if (!t || t.owner !== 'player') return;
        const pool = kind === 'eli' ? 'elite' : 'army', here = kind === 'eli' ? 'elite' : 'troops';
        t[here] = t[here] || 0;
        if (n === 'all') n = State[pool];
        if (n === '-all') n = -t[here];
        if (n > 0) { const m = Math.min(n, State[pool]); State[pool] -= m; t[here] += m; }
        else { const m = Math.min(-n, t[here]); t[here] -= m; State[pool] += m; }
        Sfx.click();
        this.refresh(true);
    },
    modifyTroops(n) { if (this.selected !== null) this.move(this.selected, 'sic', n); },
    // Regresa a la reserva las tropas de plazas que nadie puede atacar
    withdrawSafe() {
        let s = 0, e = 0;
        this.owned().forEach(t => {
            if (this.threat(t.id) > 0) return;
            s += t.troops; e += t.elite || 0;
            State.army += t.troops; State.elite += t.elite || 0;
            t.troops = 0; t.elite = 0; State.military[6] += t.tanks || 0; t.tanks = 0;
        });
        UI.notify(s + e ? `Regresaron a la reserva ${fmt(s)} sicarios y ${fmt(e)} de élite de plazas seguras.` : 'No hay tropas en plazas sin frontera.');
        this.refresh(true);
    },
    // REFUERZOS: primero la reserva; si no alcanza, jala gente de tus otros estados
    // (solo lo necesario para ganar con margen y sin dejar a ninguno con menos del 40%)
    reinforcePlan(inc) {
        const t = State.territories[inc.target], need = inc.power * 1.2;
        let sic = t.troops + State.army, eli = (t.elite || 0) + State.elite;
        const moves = [], def = () => this.defenseWith(inc.target, sic, eli, t.tanks);
        if (def() < need) {
            const donors = this.owned().filter(o => o.id !== inc.target && !State.incoming.some(i => i.target === o.id))
                .sort((a, b) => this.defenseOf(b.id) - this.defenseOf(a.id));
            for (const o of donors) {
                if (def() >= need) break;
                const fs = Math.floor(o.troops * 0.6), fe = Math.floor((o.elite || 0) * 0.6);
                let ms = 0, me = 0;
                while (me < fe && def() < need) { const k = Math.min(5, fe - me); me += k; eli += k; }
                while (ms < fs && def() < need) { const k = Math.min(20, fs - ms); ms += k; sic += k; }
                if (ms || me) moves.push({ id: o.id, sic: ms, eli: me });
            }
        }
        return { moves, def: def(), sic: sic - t.troops, eli: eli - (t.elite || 0) };
    },
    reinforce(inc) {
        const t = State.territories[inc.target], p = this.reinforcePlan(inc);
        t.troops += State.army; t.elite = (t.elite || 0) + State.elite; State.army = 0; State.elite = 0;
        p.moves.forEach(m => { const o = State.territories[m.id]; o.troops -= m.sic; o.elite = (o.elite || 0) - m.eli; t.troops += m.sic; t.elite += m.eli; });
        if (p.moves.length) UI.notify(`Refuerzos: llegaron ${fmt(p.sic)} 🔫 y ${fmt(p.eli)} 🎖️ (de la reserva y de ${p.moves.map(m => Config.territories[m.id].name).join(', ')}).`);
    },
    // Los T-90 solo sirven defendiendo: se despliegan todos, uno por uno a la plaza más débil
    placeTanks(list, score) {
        let n = 0;
        while (State.military[6] > 0 && list.length) {
            const t = list.reduce((a, b) => score(b) < score(a) ? b : a);
            t.tanks = (t.tanks || 0) + 1; State.military[6]--; n++;
        }
        return n;
    },
    // Reparte la reserva entre las plazas con frontera según el peligro de cada una
    autoDistribute(res) {
        const reserve = res !== undefined ? res : +($('org-reserve') ? $('org-reserve').value : 0.3);
        let sic = Math.floor(State.army * (1 - reserve)), eli = Math.floor(State.elite * (1 - reserve));
        const front = this.owned().filter(t => this.threat(t.id) > 0);
        if (!front.length) return this.spreadEven(sic, eli);
        const deficit = id => this.threat(id) * 1.15 - this.defenseOf(id);
        let moved = 0;
        // de 5 en 5 sicarios a la plaza que más lo necesita; luego la élite de 1 en 1
        while (sic > 0) {
            const worst = front.slice().sort((a, b) => deficit(b.id) - deficit(a.id))[0];
            if (deficit(worst.id) <= 0) break;
            const m = Math.min(5, sic);
            worst.troops += m; State.army -= m; sic -= m; moved += m;
        }
        while (eli > 0) {
            const worst = front.slice().sort((a, b) => deficit(b.id) - deficit(a.id))[0];
            if (deficit(worst.id) <= 0) break;
            worst.elite = (worst.elite || 0) + 1; State.elite--; eli--; moved++;
        }
        // lo que sobra (fuera de la reserva que elegiste) también se va a las fronteras,
        // más a las que tienen más peligro; nadie se queda de vago en la reserva
        const ratio = t => this.defenseOf(t.id) / Math.max(1, this.threat(t.id));
        const give = (n, unit) => {
            const step = Math.max(unit === 'sic' ? 5 : 1, Math.ceil(n / (front.length * 25)));
            while (n > 0) {
                const t = front.reduce((a, b) => ratio(b) < ratio(a) ? b : a), m = Math.min(step, n);
                if (unit === 'sic') { t.troops += m; State.army -= m; } else { t.elite = (t.elite || 0) + m; State.elite -= m; }
                n -= m; moved += m;
            }
        };
        give(sic, 'sic'); give(eli, 'eli');
        const tk = this.placeTanks(front, ratio);
        const still = front.filter(t => deficit(t.id) > 0).length;
        const left = State.army + State.elite;
        UI.notify(moved || tk ? `Repartí ${fmt(moved)} hombres${tk ? ` y ${tk} T-90 🪖` : ''} en tus ${front.length} fronteras.${left ? ` Quedan ${fmt(left)} libres (la reserva para atacar).` : ''}${still ? ` ${still} plaza(s) siguen débiles: recluta más.` : ''}` : 'No tienes gente libre para repartir.', still ? 'bad' : 'good');
        this.refresh(true);
    },

    // Sin rivales en la frontera: reparte parejo entre todas tus plazas (los restos de cárteles
    // atacan cualquiera, sobre todo las que eran suyas), llenando primero la más débil
    spreadEven(sic, eli) {
        const plazas = this.owned().filter(t => t.id !== Config.baseId);
        if (!plazas.length) return UI.notify('Aún no tienes plazas además de tu base.', 'bad');
        const tk = this.placeTanks(plazas, t => this.defenseOf(t.id));
        if (sic + eli <= 0) { this.refresh(true); return UI.notify(tk ? `Desplegué ${tk} T-90 🪖 en tus plazas más débiles.` : 'No tienes tropas en la reserva para repartir.', tk ? 'good' : 'bad'); }
        // las plazas que eran de un cártel derrotado pesan el doble (ahí atacan sus restos)
        const w = t => { const o = Config.territories[t.id].owner, R = State.rivals[o]; return R && R.defeated ? 2 : 1; };
        const score = t => this.defenseOf(t.id) / w(t);
        const give = (n, unit) => {
            const step = Math.max(unit === 'sic' ? 5 : 1, Math.ceil(n / (plazas.length * 25)));
            while (n > 0) {
                const t = plazas.reduce((a, b) => score(b) < score(a) ? b : a);
                const m = Math.min(step, n);
                if (unit === 'sic') { t.troops += m; State.army -= m; }
                else { t.elite = (t.elite || 0) + m; State.elite -= m; }
                n -= m;
            }
        };
        give(sic, 'sic'); give(eli, 'eli');
        UI.notify(`Sin rivales en tus fronteras: repartí ${fmt(sic + eli)} hombres parejo entre tus ${plazas.length} plazas (más donde atacan los restos de cárteles).`, 'good');
        this.refresh(true);
    },

    deployTank() {
        const id = this.selected;
        if (id === null || State.territories[id].owner !== 'player') return UI.notify('Selecciona una de tus plazas en el mapa.', 'bad');
        if (State.military[6] <= 0) return UI.notify('No tienes T-90 en reserva. Cómpralos en FLOTA.', 'bad');
        State.military[6]--;
        State.territories[id].tanks++;
        Sfx.engine();
        UI.notify(`T-90 desplegado en ${Config.territories[id].name}.`);
        this.refresh(true);
    },
    upgradeCost(type, lvl) { return Math.floor(Config.territoryUpgrades.find(u => u.id === type).base * Math.pow(lvl + 1, 1.8)); },
    upgrade(type) {
        const id = this.selected;
        if (id === null || State.territories[id].owner !== 'player') return;
        const t = State.territories[id];
        if (t.up[type] >= 3) return;
        if (!Core.pay('dirty', this.upgradeCost(type, t.up[type]))) return;
        t.up[type]++;
        Sfx.levelup();
        this.calcBonuses();
        this.refresh(true);
    },

    calcBonuses() {
        const B = { price: 1, speed: 1, capMult: 1, chems: false, launder: 0, heat: 1, defense: 1, prod: 1, raidKeep: 0 };
        const txt = [];
        State.territories.forEach(t => {
            if (t.owner !== 'player') return;
            const b = Config.territories[t.id].bonus;
            if (b.type === 'price') B.price += b.val;
            if (b.type === 'speed') B.speed += b.val;
            if (b.type === 'cap') B.capMult += b.val;
            if (b.type === 'chems') B.chems = true;
            if (b.type === 'launder') B.launder += b.val;
            if (b.type === 'heat') B.heat -= b.val;
            if (b.type === 'defense') B.defense += b.val;
            if (b.type === 'prod') B.prod += b.val;
            B.prod += 0.08 * t.up.lab;
            B.capMult += 0.02 * t.up.bodega + (t.role === 'acopio' ? 0.04 : 0);
            B.raidKeep += 0.05 * t.up.bodega;
            txt.push(b.text);
        });
        Core.B = B;
        setText('active-bonuses', txt.join(' · ') || 'Ninguno');
        setText('count-territory', this.owned().length);
        setText('count-territory-total', Config.territories.length);
        setHTML('map-legend', `<div><i style="background:#c5a059"></i>Tú</div>` + Object.values(Config.rivals).filter(r => !State.rivals[r.id].defeated)
            .map(r => `<div><i style="background:${r.color}"></i>${r.name}</div>`).join(''));
    },

    select(id) { this.selected = id; this.plan.sic = null; this.plan.eli = null; this.renderPanel(); },
    // Actualiza todo lo de la pestaña Guerra. force = redibuja también el panel de la plaza.
    refresh(force) {
        this.renderArmy();
        this.renderOrg();
        const p = $('troop-controls');
        if (force || !p || !p.contains(document.activeElement)) this.renderPanel();
    },
    renderArmy() {
        const c = this.payrollCost();
        setText('val-army', fmt(State.army));
        setText('val-elite', fmt(State.elite));
        setText('val-attack', fmt(this.attackPower()));
        setText('val-barracks', `${fmt(this.totalTroops())} / ${fmt(this.capacity())}`);
        setText('val-payroll', `$${fmt(c.dirty)} sucio + $${fmt(c.clean)} limpio por minuto`);
        setHTML('warx-info', Core.WarX.html());
        setText('val-siccost', '$' + fmt(this.sicCost())); setText('val-elicost', '$' + fmt(this.eliCost()));
        setHTML('org-payroll', this.cushionHTML());
        this.renderOps();
        setText('val-armypower', 'x' + State.armyPower.toFixed(1));
        setText('btn-weapons', `MEJORAR ARMAMENTO (NV ${(State.weaponsLvl || 0) + 1}) · $${fmt(this.weaponCost())} LIMPIO`);
        setText('btn-deploy-tanks', `T-90 (${State.military[6]}) · DESPLEGAR`);
        setText('mlrs-count', `MLRS LISTOS: ${State.military[7]} (no se reparten: se disparan solos en tu próximo ataque, +${fmt(State.military[7] * 50)} de ataque)`);
    },
    flags(t) {
        const P = State.stats.playTime, f = [];
        if (t.role && t.role !== 'none') f.push(Config.plazaRoles[t.role].icon);
        if ((t.shieldUntil || 0) > P) f.push('🛡️');
        if ((t.unstableUntil || 0) > P) f.push('⚠️');
        if (t.retreat) f.push('🏃');
        if (State.incoming.some(i => i.target === t.id)) f.push('⚔️');
        return f.length ? `<div class="tiny">${f.join(' ')}</div>` : '';
    },
    tacticsHTML(id) {
        const t = State.territories[id], P = State.stats.playTime, R = Config.plazaRoles;
        const unstable = (t.unstableUntil || 0) > P, shielded = (t.shieldUntil || 0) > P, cd = (t.shieldCd || 0) > P;
        const rivals = [...new Set(this.neighbors(id).map(n => State.territories[n].owner).filter(o => State.rivals[o] && !State.rivals[o].defeated))];
        const sup = [t.up.lab ? `🧪 lab nv${t.up.lab}` : '', t.up.bodega ? `📦 bodega nv${t.up.bodega}` : '', t.up.fort ? `🏰 fortaleza nv${t.up.fort}` : ''].filter(Boolean).join(' · ') || 'sin mejoras';
        return `<div class="lbl" style="margin-top:12px;">ESTADO DE LA PLAZA</div>
            <div class="tiny">⚔️ Amenazas: ${rivals.length ? rivals.map(r => `<span style="color:${Config.rivals[r].color}">${Config.rivals[r].name}</span>`).join(', ') : '<span class="green">ninguna</span>'}${State.incoming.some(i => i.target === id) ? ' · <b class="red">ATAQUE EN CAMINO</b>' : ''}</div>
            <div class="tiny">📦 Suministros: ${sup}</div>
            <div class="tiny">${unstable ? `<span class="red">⚠️ Inestable ${fmtTime(t.unstableUntil - P)} (−30% defensa)</span>` : '<span class="green">✔ Estable</span>'}${shielded ? ` · <span class="blue">🛡️ Blindada ${fmtTime(t.shieldUntil - P)}</span>` : ''}${(t.graceUntil || 0) > P ? ` · <span class="green">🕊️ Rivales reagrupándose ${fmtTime(t.graceUntil - P)}</span>` : ''}${t.retreat ? ' · 🏃 Repliegue activo' : ''}</div>
            <div class="lbl" style="margin-top:10px;">ROL DE LA PLAZA</div>
            <select onchange="Core.War.setRole(${id}, this.value)">${Object.keys(R).map(k => `<option value="${k}" ${(t.role || 'none') === k ? 'selected' : ''}>${R[k].icon} ${R[k].name}${k === 'none' ? '' : ' · ' + R[k].desc}</option>`).join('')}</select>
            <div class="tiny muted">Cambiar de rol cuesta $${fmt(this.plazaCost(1))} sucio.</div>
            <div class="lbl" style="margin-top:10px;">ACCIONES TÁCTICAS</div>
            <div class="btn-row" style="margin-top:2px;">
                <button class="action-btn btn-blue" style="margin:0;" onclick="Core.War.shield(${id})" ${cd ? 'disabled' : ''}>🛡️ ${cd ? (shielded ? 'BLINDADA' : 'RECARGANDO ' + fmtTime(t.shieldCd - P)) : `BLINDAR 3 MIN · $${fmt(this.plazaCost(1.5))}`}</button>
                ${unstable ? `<button class="action-btn btn-gold" style="margin:0;" onclick="Core.War.stabilize(${id})">🤝 ESTABILIZAR · $${fmt(this.plazaCost(0.8))}</button>` : ''}
                <button class="action-btn ${t.retreat ? 'btn-green' : ''}" style="margin:0;" onclick="Core.War.toggleRetreat(${id})">🏃 REPLIEGUE AUTOMÁTICO: ${t.retreat ? 'SÍ' : 'NO'}</button>
            </div>
            <div class="tiny muted">Con repliegue, si pierdes la plaza se salvan 60% de los sicarios y toda la élite.</div>`;
    },
    renderOrg() {
        const el = $('army-org');
        if (!el) return;
        const rows = this.owned().slice().sort((a, b) => this.threat(b.id) - this.threat(a.id));
        const danger = rows.filter(t => this.status(t.id).key === 'danger').length;
        setText('org-alert', danger ? `⚠️ ${danger} plaza(s) en PELIGRO` : '');
        el.innerHTML = rows.map(t => {
            const c = Config.territories[t.id], st = this.status(t.id);
            const rivals = [...new Set(this.neighbors(t.id).map(n => State.territories[n].owner).filter(o => State.rivals[o] && !State.rivals[o].defeated))];
            const th = this.threat(t.id);
            return `<tr>
                <td><b class="white" style="cursor:pointer;" onclick="Core.War.select(${t.id})">${c.name}</b><div class="tiny" style="white-space:normal;">${rivals.map(r => `<span style="color:${Config.rivals[r].color}">●</span>`).join(' ') || '—'}</div></td>
                <td><span style="color:${st.color}">${st.txt}</span>${th ? `<div class="tiny muted">ataque máx. ~${fmt(th)}</div>` : ''}${this.flags(t)}</td>
                <td class="gold">${fmt(this.defenseOf(t.id))}</td>
                <td>${fmt(t.troops)} <span class="org-btns"><button onclick="Core.War.move(${t.id},'sic',-10)">-10</button><button onclick="Core.War.move(${t.id},'sic',10)">+10</button><button onclick="Core.War.move(${t.id},'sic',50)">+50</button><button onclick="Core.War.move(${t.id},'sic','-all')">0</button></span></td>
                <td>${fmt(t.elite || 0)} <span class="org-btns"><button onclick="Core.War.move(${t.id},'eli',-1)">-1</button><button onclick="Core.War.move(${t.id},'eli',1)">+1</button><button onclick="Core.War.move(${t.id},'eli',5)">+5</button><button onclick="Core.War.move(${t.id},'eli','-all')">0</button></span></td>
                <td>${t.tanks || 0}</td></tr>`;
        }).join('');
    },
    renderPanel() {
        this.renderArmy();
        const p = $('troop-controls');
        if (!p) return;
        const id = this.selected;
        if (id === null) { p.innerHTML = '<h3>SELECCIONA UNA PLAZA</h3><p class="muted">Toca un punto del mapa. Solo puedes atacar plazas conectadas a las tuyas.</p>' + this.legendHTML(); return; }
        const c = Config.territories[id], t = State.territories[id];
        const ownerName = t.owner === 'player' ? `${Core.Me.emblem()} ${Core.Me.cartel().toUpperCase()}` : Config.rivals[t.owner].name.toUpperCase();
        const ownerColor = t.owner === 'player' ? Core.Me.color() : Config.rivals[t.owner].color;
        const inc = State.incoming.find(i => i.target === id);
        let html = `<h3>${c.hq ? '👑 ' : ''}${c.name.toUpperCase()}</h3>
            <div class="tiny" style="color:${ownerColor}; margin-bottom:6px;">● ${ownerName}${c.hq ? ' · GUARIDA DEL JEFE' : ''}</div>
            <div class="chip green">${c.bonus.text}</div>
            ${inc ? `<div class="red tiny" style="margin-top:6px;">⚔️ ¡BAJO ATAQUE! ${Math.ceil(inc.left)}s</div>` : ''}`;
        if (t.owner === 'player') {
            const st = this.status(id), th = this.threat(id);
            if (id === Config.baseId) html += `<p class="tiny green" style="margin-top:8px;">🏠 Es tu base: los cárteles nunca la atacan. No necesitas dejar tropas aquí.</p>`;
            else if (!th) html += `<p class="tiny green" style="margin-top:8px;">Ningún cártel colinda con esta plaza: no la pueden atacar.</p>`;
            html += `<div class="row-between" style="margin-top:10px;"><span>DEFENSA</span><b class="gold">${fmt(this.defenseOf(id))}</b></div>
                ${th ? `<div class="row-between tiny"><span>Ataque rival máximo</span><span style="color:${st.color}">~${fmt(th)} · ${st.txt}</span></div>` : ''}
                <div class="lbl">SICARIOS AQUÍ: ${fmt(t.troops)} <span class="muted">(libres ${fmt(State.army)})</span></div>
                <div class="btn-row" style="margin-top:2px;">
                    <button class="action-btn" style="margin:0;" onclick="Core.War.move(${id},'sic',-10)">-10</button>
                    <button class="action-btn" style="margin:0;" onclick="Core.War.move(${id},'sic',10)">+10</button>
                    <button class="action-btn btn-green" style="margin:0;" onclick="Core.War.move(${id},'sic','all')">TODOS</button>
                    <button class="action-btn btn-red" style="margin:0;" onclick="Core.War.move(${id},'sic','-all')">VACIAR</button>
                </div>
                <div class="lbl">ÉLITE AQUÍ: ${fmt(t.elite || 0)} <span class="muted">(libres ${fmt(State.elite)})</span></div>
                <div class="btn-row" style="margin-top:2px;">
                    <button class="action-btn" style="margin:0;" onclick="Core.War.move(${id},'eli',-1)">-1</button>
                    <button class="action-btn" style="margin:0;" onclick="Core.War.move(${id},'eli',1)">+1</button>
                    <button class="action-btn btn-blue" style="margin:0;" onclick="Core.War.move(${id},'eli','all')">TODOS</button>
                    <button class="action-btn btn-red" style="margin:0;" onclick="Core.War.move(${id},'eli','-all')">VACIAR</button>
                </div>
                ${t.tanks ? `<div class="tiny muted" style="margin-top:6px;">🪖 T-90 desplegados: ${t.tanks}</div>` : ''}
                <div class="lbl" style="margin-top:12px;">MEJORAS DE PLAZA</div>
                ${Config.territoryUpgrades.map(u => {
                const lvl = t.up[u.id];
                return `<div class="up-row"><div><div>${u.icon} ${u.name} <span class="pips">${'●'.repeat(lvl)}${'○'.repeat(3 - lvl)}</span></div><div class="tiny muted">${u.desc}</div></div>
                    ${lvl < 3 ? `<button class="action-btn btn-gold" onclick="Core.War.upgrade('${u.id}')">$${fmt(this.upgradeCost(u.id, lvl))}</button>` : '<span class="tiny gold">MAX</span>'}</div>`;
            }).join('')}` + (id === Config.baseId ? '' : this.tacticsHTML(id));
        } else {
            const adj = this.neighbors(id).some(n => State.territories[n].owner === 'player');
            html += `<div class="row-between" style="margin-top:10px;"><span>DEFENSA ENEMIGA</span><b class="red">${fmt(this.enemyDefense(id))}</b></div>`;
            if (this.defeatedCount()) html += `<p class="tiny red">🤝 La Alianza: +${Math.round((this.allyMult() - 1) * 100)}% de defensa por los cárteles que ya cayeron.</p>`;
            if (c.hq) {
                const ph = this.siegePhase(id), s = State.siege[id];
                html += `<div class="tiny gold" style="margin-top:4px;">🏰 ASEDIO · FASE ${ph}/3: ${this.PHASES[ph - 1].name}</div><div class="tiny muted">${this.PHASES[ph - 1].desc}</div>`;
                if (ph > 1 && s) html += `<div class="tiny red">⏳ Se reorganiza en ${fmtTime(s.until - State.stats.playTime)}</div>`;
            }
            if (!adj) html += `<p class="tiny red">Sin frontera: conquista una plaza vecina primero.</p>`;
            else if (this.hqLocked(id)) html += `<p class="tiny red">🔒 Guarida protegida: quítale a ${Config.rivals[t.owner].leader} todas sus otras plazas.</p>`;
            else {
                const p = this.planned();
                html += `<div class="lbl" style="margin-top:12px;">FUERZA DE ATAQUE</div>
                <div class="row-between tiny"><span>Sicarios: <b id="plan-sic">${fmt(p.sic)}</b> / ${fmt(State.army)}</span></div>
                <input type="range" min="0" max="${State.army}" value="${p.sic}" oninput="Core.War.setPlan('sic', this.value)">
                <div class="row-between tiny"><span>Élite: <b id="plan-eli">${fmt(p.eli)}</b> / ${fmt(State.elite)}</span></div>
                <input type="range" min="0" max="${State.elite}" value="${p.eli}" oninput="Core.War.setPlan('eli', this.value)">
                <label class="lbl">SI GANAS, DEJAR CUIDANDO LA PLAZA</label>
                <select onchange="Core.War.setPlan('keep', this.value)">
                    ${[0.25, 0.5, 0.75].map(k => `<option value="${k}" ${this.plan.keep === k ? 'selected' : ''}>${k * 100}% de los que sobrevivan</option>`).join('')}
                </select>
                <div class="tiny muted" id="plan-keep-txt" style="margin-top:4px;"></div>
                <div class="row-between" style="margin-top:8px;"><span>TU ATAQUE</span><b class="gold" id="plan-power">0</b></div>
                <div class="row-between"><span>PROBABILIDAD</span><b id="plan-chance">0%</b></div>
                <button class="action-btn btn-red" onclick="Core.War.launchAttack()">${c.hq ? '👑 ENFRENTAR AL JEFE' : 'INICIAR INVASIÓN'}</button>`;
            }
        }
        p.innerHTML = html;
        this.updatePlanUI();
    },
    legendHTML() {
        return `<div class="tiny" style="margin-top:12px; line-height:1.8;">
            <div><span class="gold">●</span> Tus plazas</div>
            ${Object.values(Config.rivals).map(r => `<div><span style="color:${r.color}">●</span> ${r.name}${State.rivals[r.id].defeated ? ' <s>(derrotado)</s>' : ''}</div>`).join('')}
            <div class="muted">👑 = guarida del jefe · línea roja = frente de guerra</div></div>`;
    },

    /* ---------- Canvas ---------- */
    initCanvas() {
        this.canvas = $('war-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.canvas.addEventListener('pointerdown', e => this.click(e));
        this.canvas.addEventListener('pointermove', e => { const r = this.canvas.getBoundingClientRect(); const id = this.stateAt((e.clientX - r.left) / r.width * MAP_W, (e.clientY - r.top) / r.height * MAP_H); this.hoverId = id; this.canvas.style.cursor = id !== null ? 'pointer' : 'default'; });
        this.canvas.addEventListener('pointerleave', () => { this.hoverId = null; });
        const loop = () => { this.draw(); requestAnimationFrame(loop); };
        requestAnimationFrame(loop);
    },
    resize() {
        const c = $('war-container');
        if (!c || !c.clientWidth) return;
        this.dpr = Math.min(2, window.devicePixelRatio || 1);
        this.canvas.width = c.clientWidth * this.dpr;
        this.canvas.height = c.clientHeight * this.dpr;
    },
    toScreen() { return { sx: this.canvas.width / MAP_W, sy: this.canvas.height / MAP_H }; },
    click(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width * MAP_W;
        const y = (e.clientY - rect.top) / rect.height * MAP_H;
        const best = this.pickAt(x, y);
        if (best !== null) { Sfx.click(); this.select(best); }
    },
    // plaza más cercana a un punto del mapa (coordenadas 600x430)
    pickAt(x, y, radius = 26) {
        const hit = this.stateAt(x, y);
        if (hit !== null) return hit;
        let best = null, bd = radius * 0.5;
        Config.territories.forEach(t => { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = t.id; } });
        return best;
    },
    // qué estado hay en un punto del mapa (coordenadas 600x430), usando su forma real
    stateAt(x, y) {
        if (!this._hit) this._hit = document.createElement('canvas').getContext('2d');
        const sx = (x - MAP_SVG.x) / MAP_SVG.k, sy = (y - MAP_SVG.y) / MAP_SVG.k, all = this.statePaths();
        for (let i = 0; i < all.length; i++) if (all[i].some(p => this._hit.isPointInPath(p, sx, sy))) return i;
        return null;
    },
    // convoy más cercano a un punto del mapa
    routeAt(x, y, radius = 18) {
        let best = null, bd = radius;
        State.routes.forEach(r => {
            if (r.fx === undefined) return;
            const p = Math.min(1, r.progress / 100), rx = r.fx + (r.tx - r.fx) * p, ry = r.fy + (r.ty - r.fy) * p;
            const d = Math.hypot(rx - x, ry - y); if (d < bd) { bd = d; best = r; }
        });
        return best;
    },
    boom(x, y, size = 1) {
        for (let i = 0; i < 26 * size; i++) {
            const a = Math.random() * Math.PI * 2, s = (0.5 + Math.random() * 2.5) * size;
            this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color: pick(['#ffb347', '#ff6b3b', '#ffd27f', '#fff']), r: 1 + Math.random() * 2.5 * size });
        }
        this.particles.push({ x, y, ring: true, life: 1, r: 4, max: 40 * size });
    },
    draw() {
        if (!this.ctx || !isVisible('war')) return;
        const W = this.canvas.width, H = this.canvas.height;
        if (!W) { this.resize(); return; }
        const { sx, sy } = this.toScreen();
        this.ctx.clearRect(0, 0, W, H);
        this.renderMap(this.ctx, { ox: 0, oy: 0, sx, sy });
    },
    // Dibuja el mapa en el canvas que se le pase (lo usa el menú Guerra).
    tick() { const n = performance.now(); if (n - (this._lt || 0) > 8) { this.t += 1 / 60; this._lt = n; this._step = true; } else this._step = false; },
    // Recorre los estados con sus formas ya transformadas al lienzo (px = grosor de 1 pixel en coords del SVG)
    _paths: null,
    statePaths() { return this._paths || (this._paths = STATE_PATHS.map(list => list.map(d => new Path2D(d)))); },
    eachState(ctx, v, fn) {
        const k = MAP_SVG.k, px = 1 / (k * Math.min(v.sx, v.sy)), all = this.statePaths();
        ctx.save();
        ctx.translate(v.ox + MAP_SVG.x * v.sx, v.oy + MAP_SVG.y * v.sy);
        ctx.scale(k * v.sx, k * v.sy);
        State.territories.forEach(t => fn(t, Config.territories[t.id], all[t.id], px));
        ctx.restore();
    },
    renderMap(ctx, v) {
        this.tick();
        const sx = v.sx, sy = v.sy, s = Math.min(sx, sy) * (v.label || 1);
        const X = x => v.ox + x * sx, Y = y => v.oy + y * sy;

        // ESTADOS: cada uno pintado del color de su dueño, con sus fronteras reales
        const P = State.stats.playTime;
        const sel = this.selected, hov = this.hoverId;
        this.eachState(ctx, v, (t, c, paths) => {
            const mine = t.owner === 'player', col = mine ? Core.Me.color() : Config.rivals[t.owner].color;
            ctx.fillStyle = '#16261c'; paths.forEach(p => ctx.fill(p));
            ctx.globalAlpha = mine ? 0.55 : 0.3; ctx.fillStyle = col; paths.forEach(p => ctx.fill(p)); ctx.globalAlpha = 1;
            if (State.incoming.some(i => i.target === t.id)) { ctx.globalAlpha = 0.25 + 0.25 * Math.sin(this.t * 8); ctx.fillStyle = '#ff2020'; paths.forEach(p => ctx.fill(p)); ctx.globalAlpha = 1; }
            if (hov === t.id && sel !== t.id) { ctx.globalAlpha = 0.18; ctx.fillStyle = '#fff'; paths.forEach(p => ctx.fill(p)); ctx.globalAlpha = 1; }
        });
        // fronteras entre estados (línea fina) y frentes de guerra (rojo)
        this.eachState(ctx, v, (t, c, paths, px) => { ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 1.2 * px; paths.forEach(p => ctx.stroke(p)); });
        // estado seleccionado: todo su contorno iluminado
        if (sel !== null && sel !== undefined) this.eachState(ctx, v, (t, c, paths, px) => {
            if (t.id !== sel) return;
            ctx.save(); ctx.shadowColor = '#ffe9a8'; ctx.shadowBlur = 14;
            ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 3 * px; paths.forEach(p => ctx.stroke(p));
            ctx.restore();
            ctx.globalAlpha = 0.12; ctx.fillStyle = '#fff'; paths.forEach(p => ctx.fill(p)); ctx.globalAlpha = 1;
        });
        // a quién puedes atacar: contorno punteado del color de tu probabilidad
        const odds = {}, warOn = Core.Unlocks.isOpen('war') && !(Core.Game.isFrozen && Core.Game.isFrozen());
        if (warOn) this.eachState(ctx, v, (t, c, paths, px) => {
            if (!this.canAttack(t.id)) return;
            const o = odds[t.id] = this.oddsAll(t.id), col = o >= 0.75 ? '80,230,120' : o >= 0.45 ? '255,200,80' : '255,90,90';
            ctx.strokeStyle = `rgba(${col},${0.55 + 0.35 * Math.sin(this.t * 4)})`; ctx.lineWidth = 2.2 * px;
            ctx.setLineDash([6 * px, 4 * px]); ctx.lineDashOffset = -this.t * 20 * px; paths.forEach(p => ctx.stroke(p));
            ctx.setLineDash([]); ctx.lineDashOffset = 0;
        });
        Config.edges.forEach(([a, b]) => {
            const A = Config.territories[a], Bt = Config.territories[b];
            const front = (State.territories[a].owner === 'player') !== (State.territories[b].owner === 'player');
            if (!front) return;
            ctx.strokeStyle = 'rgba(255,70,70,0.6)'; ctx.lineWidth = 1.6 * s; ctx.setLineDash([4 * s, 4 * s]);
            ctx.beginPath(); ctx.moveTo(X(A.x), Y(A.y)); ctx.lineTo(X(Bt.x), Y(Bt.y)); ctx.stroke();
        });
        ctx.setLineDash([]);

        // rutas animadas
        ctx.font = `${14 * s}px sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        State.routes.slice(-30).forEach(r => {
            if (r.fx === undefined) return;
            const p = Math.min(1, r.progress / 100);
            ctx.strokeStyle = 'rgba(197,160,89,0.18)'; ctx.lineWidth = 1 * s;
            ctx.setLineDash([2 * s, 5 * s]);
            ctx.beginPath(); ctx.moveTo(X(r.fx), Y(r.fy)); ctx.lineTo(X(r.tx), Y(r.ty)); ctx.stroke();
            ctx.setLineDash([]);
            const x = r.fx + (r.tx - r.fx) * p, y = r.fy + (r.ty - r.fy) * p;
            ctx.fillText(Config.vehicles[r.type].icon, X(x), Y(y) - 2 * s);
        });

        // batalla en curso: tu gente avanza y se agarra a balazos en la plaza
        const B = this.battling;
        if (B) {
            const A = Config.territories[B.from], T = Config.territories[B.id], k = (performance.now() - B.start) / B.dur;
            ctx.fillStyle = Core.Me.color();
            for (let i = 0; i < B.n; i++) {
                const d = clamp((k - i * 0.02) / 0.55, 0, 1), jx = Math.sin(i * 7.1) * 6, jy = Math.cos(i * 3.7) * 6;
                const x = A.x + (T.x - A.x) * d + jx * (d < 1 ? 0.4 : 1), y = A.y + (T.y - A.y) * d + jy * (d < 1 ? 0.4 : 1);
                ctx.beginPath(); ctx.arc(X(x), Y(y), 2.2 * s, 0, Math.PI * 2); ctx.fill();
            }
            if (k > 0.5) {
                for (let i = 0; i < 6; i++) if (Math.random() < 0.5) {
                    const a = Math.random() * 6.28, r = Math.random() * 12;
                    ctx.fillStyle = Math.random() < 0.5 ? '#ffd27a' : '#ff6a3a';
                    ctx.beginPath(); ctx.arc(X(T.x + Math.cos(a) * r), Y(T.y + Math.sin(a) * r), (1 + Math.random() * 2) * s, 0, Math.PI * 2); ctx.fill();
                }
                ctx.font = `${(16 + 4 * Math.sin(this.t * 20)) * s}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText('⚔️', X(T.x), Y(T.y) - 16 * s);
            }
        }

        // marcadores y nombres de los estados
        State.territories.forEach(t => {
            const c = Config.territories[t.id];
            const color = t.owner === 'player' ? Core.Me.color() : Config.rivals[t.owner].color;
            const x = X(c.x), y = Y(c.y), rad = (c.hq ? 7 : 4.5) * s;
            const room = c.r * Math.min(sx, sy); // qué tan grande se ve el estado en pantalla
            const attacked = State.incoming.some(i => i.target === t.id);
            if (attacked) {
                const pr = (this.t * 1.5) % 1;
                ctx.strokeStyle = `rgba(255,50,50,${1 - pr})`; ctx.lineWidth = 3 * s;
                ctx.beginPath(); ctx.arc(x, y, rad + pr * 24 * s, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.fillStyle = color; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5 * s;
            ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            if (c.hq) { ctx.font = `${11 * s}px sans-serif`; ctx.fillText('👑', x, y - rad - 7 * s); }
            if (t.owner === 'player') {
                const ic = [];
                if (t.role && t.role !== 'none') ic.push(Config.plazaRoles[t.role].icon);
                if ((t.shieldUntil || 0) > P) ic.push('🛡️');
                if ((t.unstableUntil || 0) > P) ic.push('⚠️');
                if (t.up.fort) ic.push('🏰'.repeat(t.up.fort));
                if (ic.length && room > 12) { ctx.font = `${8 * s}px sans-serif`; ctx.fillText(ic.join(''), x, y + rad + 26 * s); }
            }
            // nombre: completo si cabe, abreviado en los estados chiquitos
            const big = room > 26, name = big ? c.name : c.key;
            ctx.shadowColor = '#000'; ctx.shadowBlur = 4 * s;
            ctx.font = `bold ${(big ? 9.5 : 8) * s}px monospace`; ctx.fillStyle = t.id === sel ? '#ffe08a' : '#eee';
            ctx.fillText(name, x, y + rad + 7 * s);
            if (odds[t.id] !== undefined) {
                const o = odds[t.id];
                ctx.font = `bold ${8 * s}px monospace`; ctx.fillStyle = o >= 0.75 ? '#6f6' : o >= 0.45 ? '#fc5' : '#f66';
                ctx.fillText(`⚔${Math.round(o * 100)}%`, x, y + rad + 16 * s);
            } else if (t.owner === 'player' && t.id !== Config.baseId) {
                ctx.font = `${7.5 * s}px monospace`; ctx.fillStyle = (t.troops + (t.elite || 0)) ? '#cfc' : '#f88';
                ctx.fillText(`🔫${fmt(t.troops)}${t.elite ? ' 🎖️' + fmt(t.elite) : ''}`, x, y + rad + 16 * s);
            } else if (room > 34) {
                const def = t.owner === 'player' ? this.defenseOf(t.id) : this.enemyDefense(t.id);
                ctx.font = `${7.5 * s}px monospace`; ctx.fillStyle = '#aaa';
                ctx.fillText(`DEF ${fmt(def)}`, x, y + rad + 16 * s + (t.owner === 'player' && room > 12 ? 0 : 0));
            }
            ctx.shadowBlur = 0;
        });


        // partículas
        this.particles = this.particles.filter(p => p.life > 0);
        this.particles.forEach(p => {
            if (p.ring) {
                if (this._step) { p.r += (p.max - p.r) * 0.12; p.life -= 0.03; }
                ctx.strokeStyle = `rgba(255,180,80,${p.life})`; ctx.lineWidth = 3 * s;
                ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.r * s, 0, Math.PI * 2); ctx.stroke();
            } else {
                if (this._step) { p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; p.life -= 0.022; }
                ctx.globalAlpha = Math.max(0, p.life);
                ctx.fillStyle = p.color;
                ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.r * s, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = 1;
            }
        });
    }
};

/* =========================================================
   CÁRTELES RIVALES
   ========================================================= */
Core.Rivals = {
    alive() { return Object.keys(State.rivals).filter(id => !State.rivals[id].defeated); },
    randomAlive() { const a = this.alive(); return a.length ? pick(a) : null; },
    territoriesOf(rid) { return State.territories.filter(t => t.owner === rid); },
    truceCost(rid) { return Math.floor(State.rivals[rid].power * 200 * Config.rivals[rid].truceMult * Math.max(0.3, 1 - 0.3 * Core.HR.eff('Relacionista'))); },
    sabotageCost(rid) { return Math.floor(State.rivals[rid].power * 400); },
    inTruce(rid) { return State.rivals[rid].truceUntil > now() || State.timers.informant > now(); },
    // ¿Este cártel tiene alguna plaza pegada a una tuya?
    inContact(rid) {
        return State.territories.some(t => t.owner === 'player' && Core.War.neighbors(t.id).some(n => State.territories[n].owner === rid));
    },

    tick() {
        // asedios que se enfriaron: el jefe se reorganiza
        Object.keys(State.siege).forEach(id => {
            const S = State.siege[id];
            if (S.until >= State.stats.playTime) return;
            const own = State.territories[id].owner;
            // el jefe recupera UNA fase, no todo el asedio
            if (S.phase > 2) { S.phase--; S.until = State.stats.playTime + Core.War.SIEGE_SECS; } else delete State.siege[id];
            if (Config.rivals[own]) { UI.notify(`🏰 ${Config.rivals[own].leader} reforzó su guarida: el asedio regresa a la fase ${S.phase > 2 || State.siege[id] ? S.phase : 1}.`, 'bad'); Core.News.add(`${Config.rivals[own].leader} reconstruye sus defensas`); }
        });
        if (State.stats.playTime < 240) return; // 4 minutos de gracia al iniciar
        this.alive().forEach(rid => {
            const R = State.rivals[rid], C = Config.rivals[rid];
            const lands = this.territoriesOf(rid).length;
            R.power = Math.min(20000 * dynMult(), R.power + (0.4 + lands * 0.35 + State.respect / 2e8) * dynMult());

            // Comportamiento según personalidad
            // Solo te molestan si ya tienen frontera contigo (antes atacaban desde el otro lado del mapa)
            const contact = this.inContact(rid);
            if (rid === 'halcones' && contact && Math.random() < 0.015 && !this.inTruce(rid)) {
                Core.Heat.add(6);
                UI.notify('La Dama le pasó un pitazo a la policía sobre ti (+Heat).', 'bad');
                Core.Vendetta.add({ kind: 'pitazo', rid: 'halcones', sev: 1, title: 'La Dama te puso el dedo', desc: 'Un halcón de La Dama le pasó tu ubicación a la policía.' });
            }
            if (rid === 'golfo' && contact && Math.random() < 0.01 && State.routes.some(r => r.dist >= 2) && !this.inTruce(rid)) {
                // tu élite y tu Comandante pueden repeler el asalto
                const escort = Math.min(0.85, State.elite * 0.05 + 0.15 * Core.HR.eff('Comandante') + 0.6 * Core.War.escortFactor());
                if (Math.random() < escort) {
                    UI.notify('🛡️ Tu escolta repelió un asalto del Cártel del Gulfo a uno de tus convoyes.');
                    Sfx.burst(3);
                } else {
                    const r = Core.Logistics.hijack();
                    if (r) {
                        State.stats.hijacked = (State.stats.hijacked || 0) + 1;
                        UI.notify(`¡El Cártel del Gulfo asaltó tu cargamento de ${fmt(r.amount)} kg (${r.name})! Contrata élite para escoltar.`, 'bad');
                        Core.News.add(`Comando armado asalta convoy en carretera federal; se llevan ${fmt(r.amount)} kg`, 'bad');
                        Core.Vendetta.add({ kind: 'convoy', rid: 'golfo', sev: 1 + (r.val > 1e6 ? 1 : 0), loot: r.val || 0, title: `El Cártel del Gulfo asaltó "${r.name}"`, desc: `Se llevaron ${fmt(r.amount)} kg en la carretera.` });
                        Sfx.burst(4);
                    }
                }
            }
            if (rid === 'serrana' && Math.random() < 0.03) {
                const k = pick(Config.productKeys.filter(x => State.ops[x] > 0));
                State.sat[k] += 0.6;
                Core.News.add(`El Cártel de Sirnaloa inunda el mercado de ${Config.products[k].name.toLowerCase()}: el precio se desploma`);
            }

            // ¿Ataca al jugador?
            if (this.inTruce(rid)) return;
            if (State.incoming.length >= 2) return;
            // descanso entre ataques del mismo cártel (tiempo de juego, funciona igual a x10)
            if (State.stats.playTime < (R.lastAttack || 0) + (C.attackCd || 90)) return;
            if (State.incoming.some(i => i.rid === rid)) return;
            const targets = State.territories.filter(t => t.owner === 'player' && t.id !== Config.baseId && !State.incoming.some(i => i.target === t.id) && (t.graceUntil || 0) <= State.stats.playTime &&
                Core.War.neighbors(t.id).some(n => State.territories[n].owner === rid));
            if (!targets.length) return;
            targets.sort((a, b) => Core.War.defenseOf(a.id) - Core.War.defenseOf(b.id));
            const target = rid === 'halcones' ? targets[0] : pick(targets); // Los Zetaz van por la más débil
            const ratio = R.power / Math.max(30, Core.War.defenseOf(target.id));
            let chance = clamp(0.012 * C.aggression * Math.min(ratio, 3) * (1 + 0.25 * (State.dynasty || 0)) * (1 + 0.5 * Core.War.defeatedCount()), 0, 0.1);
            if (State.heat > State.heatCap * 0.5) chance *= 1.5;
            if (hasTech('war_3')) chance *= 0.8;
            if (Math.random() < chance) this.spawnAttack(rid, target.id);
        });

        // Guerra entre cárteles
        if (Math.random() < 0.04) this.rivalWar();
        this.remnantsTick();
    },
    rivalWar() {
        const a = this.randomAlive();
        if (!a) return;
        const options = State.territories.filter(t => t.owner !== a && t.owner !== 'player' && !Config.territories[t.id].hq &&
            Core.War.neighbors(t.id).some(n => State.territories[n].owner === a));
        if (!options.length) return;
        const t = pick(options), b = t.owner;
        const A = State.rivals[a], Bv = State.rivals[b];
        if (A.power * Math.random() > Bv.power * Math.random() * 0.8) {
            t.owner = a; t.troops = 15; t.elite = 0;
            A.power *= 0.95; Bv.power *= 0.9;
            Core.News.add(`${Config.rivals[a].leader} le arrebata ${Config.territories[t.id].name} a ${Config.rivals[b].leader}`, 'bad');
            Core.War.boom(Config.territories[t.id].x, Config.territories[t.id].y, 0.8);
        }
    },
    spawnAttack(rid, target, share) {
        const R = State.rivals[rid];
        const power = Math.floor(R.power * (share || (0.15 + Math.random() * 0.2)) * Core.War.allyMult());
        const watch = [target].concat(Core.War.neighbors(target)).some(n => State.territories[n].owner === 'player' && State.territories[n].role === 'halcones');
        const time = 20 + (hasTech('war_3') ? 15 : 0) + (watch ? 15 : 0);
        R.lastAttack = State.stats.playTime;
        State.incoming.push({ id: now(), rid, target, power, left: time, total: time });
        Sfx.alert();
        UI.setBadge('war', '!');
        UI.renderAttackAlert();
    },
    // Avanza los temporizadores (se llama cada 100 ms)
    incomingTick() {
        if (!State.incoming.length) return;
        State.incoming.forEach(i => i.left -= 0.1);
        const expired = State.incoming.filter(i => i.left <= 0);
        expired.forEach(i => this.resolve(i.id, 'fight'));
        if (State.ticks % 2 === 0) UI.renderAttackAlert();
    },
    resolve(incId, mode) {
        const inc = State.incoming.find(i => i.id === incId);
        if (!inc) return;
        const t = State.territories[inc.target], c = Config.territories[inc.target], C = Config.rivals[inc.rid];
        if (t.owner !== 'player') { State.incoming = State.incoming.filter(i => i.id !== incId); UI.renderAttackAlert(); return; }
        if (inc.remnant) return this.resolveRemnant(inc, mode);

        if (mode === 'negotiate') {
            const cost = this.negotiateCost(inc);
            if (!Core.pay('dirty', cost)) return;
            State.rivals[inc.rid].truceUntil = now() + 60000;
            State.rivals[inc.rid].relation += 5;
            UI.notify(`Pagaste $${fmt(cost)} a ${C.leader}. Se retiran... por ahora.`);
            Sfx.coin();
        } else if (mode === 'abandon') {
            State.army += t.troops;
            State.elite += t.elite || 0;
            State.military[6] += t.tanks;
            t.owner = inc.rid; t.troops = 10; t.elite = 0; t.tanks = 0; t.up = { fort: 0, lab: 0, bodega: 0 };
            State.stats.lostTerritories++;
            UI.notify(`Abandonaste ${c.name}. Tus hombres y tanques regresaron a la reserva.`, 'bad');
            Core.News.add(`${C.leader} recupera ${c.name} sin disparar un tiro`);
        } else {
            if (mode === 'reinforce') Core.War.reinforce(inc);
            const def = Core.War.defenseOf(inc.target) * (0.85 + Math.random() * 0.3);
            Core.War.boom(c.x, c.y, 1);
            Sfx.burst(5);
            if (inc.power > def) {
                // con repliegue automático se salva la élite completa y 60% de los sicarios
                const escaped = t.retreat ? (t.elite || 0) : Math.floor((t.elite || 0) / 2);
                const savedSic = t.retreat ? Math.floor(t.troops * 0.6) : 0;
                State.elite += escaped; State.army += savedSic;
                Core.Vendetta.add({ kind: 'plaza', rid: inc.rid, sev: 2, title: `${C.leader} te quitó ${c.name}`, desc: `${C.name} entró a sangre y fuego a tu plaza.` });
                t.owner = inc.rid; t.troops = 10; t.elite = 0; t.tanks = 0; t.up = { fort: 0, lab: 0, bodega: 0 };
                State.stats.lostTerritories++;
                UI.notify(`¡${C.name} tomó ${c.name}!${escaped || savedSic ? ` Se replegaron ${savedSic ? fmt(savedSic) + ' sicarios y ' : ''}${escaped} de élite.` : ''}`, 'bad');
                t.role = 'none'; t.retreat = false;
                Core.News.add(`${C.leader} retoma ${c.name} tras intensa balacera`, 'bad', true);
                setTimeout(() => Sfx.explosion(), 250);
            } else {
                const loss = Math.min(t.troops, Math.floor(t.troops * clamp(inc.power / def, 0, 1) * 0.35));
                t.troops -= loss;
                State.rivals[inc.rid].power = Math.max(30, State.rivals[inc.rid].power - inc.power * 0.25);
                State.stats.defended++;
                const dc = Core.WarX.onDefend(inc, t);
                UI.notify(`¡Defendimos ${c.name}! Perdimos ${loss} hombres${dc ? ` y $${fmt(dc)} en funerales y reparaciones` : ''}. La plaza queda inestable un rato.`);
                Core.News.add(`Repelen ataque de ${C.name} en ${c.name}`);
            }
        }
        State.incoming = State.incoming.filter(i => i.id !== incId);
        if (!State.incoming.length) UI.setBadge('war', null);
        Core.War.calcBonuses();
        Core.War.refresh(true);
        UI.renderAttackAlert();
    },
    /* ----- REMANENTES: células sueltas de los cárteles caídos ----- */
    remnantsTick() {
        const dead = Object.keys(State.rivals).filter(id => State.rivals[id].defeated);
        if (!dead.length || State.incoming.length || State.timers.informant > now()) return;
        if (Math.random() > 0.006 * dead.length) return; // más o menos cada 5-8 minutos
        const rid = pick(dead);
        // prefieren las plazas que eran de su cártel
        let targets = Core.War.owned().filter(t => t.id !== Config.baseId && Config.territories[t.id].owner === rid);
        if (!targets.length) targets = Core.War.owned().filter(t => t.id !== Config.baseId);
        if (!targets.length) return;
        const t = pick(targets);
        // su fuerza depende de tu defensa ahí: a veces resistes solo, a veces necesitas refuerzos
        const power = Math.max(150 * dynMult(), Math.floor(Core.War.defenseOf(t.id) * (0.5 + Math.random() * 0.9) * (1 + 0.1 * (State.dynasty || 0))));
        const time = 25 + (hasTech('war_3') ? 15 : 0);
        State.incoming.push({ id: now(), rid, target: t.id, power, left: time, total: time, remnant: true });
        Sfx.alert();
        UI.setBadge('war', '!');
        UI.renderAttackAlert();
    },
    resolveRemnant(inc, mode) {
        const t = State.territories[inc.target], c = Config.territories[inc.target];
        const label = inc.fbi ? 'la fuerza de tarea del FBI' : `los remanentes de ${Config.rivals[inc.rid].name}`;
        // saqueo: pierden un nivel de mejora y un poco de dinero sucio
        const loot = () => {
            const ups = Object.keys(t.up).filter(k => t.up[k] > 0);
            const u = ups.length ? pick(ups) : null;
            if (u) t.up[u]--;
            const cash = Math.floor(State.money.dirty * 0.02);
            State.money.dirty -= cash;
            return `${u ? `Perdiste un nivel de ${Config.territoryUpgrades.find(x => x.id === u).name}` : 'Destrozaron la plaza'} y se llevaron $${fmt(cash)}.`;
        };
        if (mode === 'negotiate') {
            const cost = this.negotiateCost(inc);
            if (!Core.pay('dirty', cost)) return;
            UI.notify(`Les pagaste $${fmt(cost)} a ${label}. Se fueron.`);
            Sfx.coin();
        } else if (mode === 'abandon') {
            UI.notify(`Dejaste que ${label} saquearan ${c.name}. ${loot()}`, 'bad');
        } else {
            if (mode === 'reinforce') Core.War.reinforce(inc);
            const def = Core.War.defenseOf(inc.target) * (0.85 + Math.random() * 0.3);
            Core.War.boom(c.x, c.y, 0.8);
            Sfx.burst(4);
            if (inc.power > def) {
                const lost = Math.floor(t.troops * 0.5), lostE = Math.floor((t.elite || 0) * 0.25);
                t.troops -= lost; t.elite = (t.elite || 0) - lostE;
                const cash0 = State.money.dirty;
                UI.notify(`${label.charAt(0).toUpperCase() + label.slice(1)} saquearon ${c.name}: murieron ${lost} sicarios${lostE ? ` y ${lostE} de élite` : ''}. ${loot()}`, 'bad');
                if (!inc.fbi) Core.Vendetta.add({ kind: 'saqueo', rid: inc.rid, sev: 1, loot: cash0 - State.money.dirty, title: `Saquearon ${c.name}`, desc: `Los remanentes de ${Config.rivals[inc.rid].name} destrozaron tu plaza.` });
                Core.News.add(`Comando armado saquea ${c.name}; autoridades culpan a "células" del crimen organizado`, 'bad');
            } else {
                const loss = Math.min(t.troops, Math.floor(t.troops * clamp(inc.power / def, 0, 1) * 0.2));
                t.troops -= loss;
                State.stats.defended++;
                UI.notify(`¡Repeliste a ${label} en ${c.name}! Perdiste ${loss} hombres.`);
                Core.News.add(`Frustran ataque de una célula criminal en ${c.name}`);
            }
        }
        State.incoming = State.incoming.filter(i => i.id !== inc.id);
        if (!State.incoming.length) UI.setBadge('war', null);
        Core.War.calcBonuses();
        Core.War.refresh(true);
        UI.renderAttackAlert();
    },
    negotiateCost(inc) { return Math.floor(inc.power * 400 * Config.rivals[inc.rid].truceMult * Math.max(0.3, 1 - 0.3 * Core.HR.eff('Relacionista'))); },
    truce(rid) {
        const cost = this.truceCost(rid);
        if (!Core.pay('dirty', cost)) return;
        State.rivals[rid].truceUntil = Math.max(now(), State.rivals[rid].truceUntil) + 120000;
        State.rivals[rid].relation += 10;
        UI.notify(`Tregua de 2 minutos con ${Config.rivals[rid].name}.`);
        Sfx.coin();
        this.render();
    },
    sabotage(rid) {
        const cost = this.sabotageCost(rid);
        if (!Core.pay('clean', cost)) return;
        State.rivals[rid].power *= 0.8;
        State.rivals[rid].relation -= 15;
        UI.notify(`Sabotaje exitoso: ${Config.rivals[rid].name} pierde 20% de su poder.`);
        Core.News.add(`Incendian bodegas de ${Config.rivals[rid].name}; nadie se atribuye el ataque`);
        Sfx.explosion();
        this.render();
    },
    defeat(rid) {
        const R = State.rivals[rid], C = Config.rivals[rid];
        R.defeated = true; R.power = 0;
        // LA ALIANZA: los que quedan se unen y se hacen más fuertes
        const rest = this.alive();
        rest.forEach(id => { const X = State.rivals[id]; X.power = Math.round(X.power * 1.2 + 250 * dynMult()); X.truceUntil = 0; });
        const allyTxt = rest.length === 2 ? `\n\n🤝 LA ALIANZA: ${Config.rivals[rest[0]].leader} y ${Config.rivals[rest[1]].leader} se reunieron en secreto. Ahora pelean juntos contra ti: son más fuertes, atacan más seguido y sus plazas defienden +${Math.round((Core.War.allyMult() - 1) * 100)}%.`
            : rest.length === 1 ? `\n\n🔥 ${Config.rivals[rest[0]].leader} se quedó solo y absorbió lo que quedaba de los demás. Es el más peligroso de todos.` : '';
        if (rest.length) Core.News.add(rest.length === 2 ? 'Los cárteles sobrevivientes pactan alianza contra "El Patrón"' : `${Config.rivals[rest[0]].leader} absorbe a los restos de sus aliados`, 'bad', true);
        State.territories.forEach(t => { if (t.owner === rid) { t.owner = 'player'; t.troops = 5; t.elite = 0; } });
        State.stats.bossesDefeated++;
        State.incoming = State.incoming.filter(i => i.rid !== rid);
        const reward = 500000 * Math.pow(4, State.stats.bossesDefeated);
        State.money.dirty += reward;
        Sfx.fanfare();
        Core.News.add(`CAE ${C.leader.toUpperCase()}: FIN DE ${C.name.toUpperCase()}`, 'bad', true);
        UI.modal(`👑 ${C.leader.toUpperCase()} HA CAÍDO`, `${C.name} ya no existe. Sus plazas, sus hombres y su dinero ahora son tuyos.\n\nBotín: $${fmt(reward)} sucios.${allyTxt}`, [{ text: 'CONTINUAR', style: 'btn-gold', cb: () => { } }]);
        Core.War.calcBonuses();
    },
    render() {
        $('rivals-grid').innerHTML = Object.values(Config.rivals).map(C => {
            const R = State.rivals[C.id];
            const lands = this.territoriesOf(C.id).length;
            if (R.defeated) return `<div class="op-card rival-card locked" style="border-left-color:${C.color}">
                <div class="rival-leader"><s>${C.leader}</s></div><div class="tiny muted">${C.name}</div>
                <p class="gold" style="margin-top:10px;">☠️ DERROTADO</p></div>`;
            const truce = R.truceUntil > now();
            const rel = R.relation > 20 ? 'Respetuosa' : R.relation < -20 ? 'Hostil' : 'Tensa';
            return `<div class="op-card rival-card" style="border-left-color:${C.color}">
                <div class="row-between"><div><div class="rival-leader">${C.leader}</div><div class="tiny" style="color:${C.color}">${C.name}</div></div>
                    <span class="chip ${truce ? 'green' : 'red'}">${truce ? 'TREGUA ' + fmtTime((R.truceUntil - now()) / 1000) : 'EN GUERRA'}</span></div>
                <p class="tiny muted" style="margin:8px 0;">${C.style}</p>
                <p class="tiny" style="font-style:italic; color:#999;">${C.taunts[0]}</p>
                <div class="row-between tiny"><span>PODER</span><span>${fmt(R.power)}</span></div>
                <div class="power-bar"><div style="width:${Math.min(100, R.power / 50)}%; background:${C.color}"></div></div>
                <div class="row-between tiny"><span>Plazas: ${lands}</span><span>Relación: ${rel}</span></div>
                <div class="btn-row">
                    <button class="action-btn btn-green" onclick="Core.Rivals.truce('${C.id}')">TREGUA 2 MIN $${fmt(this.truceCost(C.id))} SUCIO</button>
                    <button class="action-btn btn-red" onclick="Core.Rivals.sabotage('${C.id}')">SABOTAJE $${fmt(this.sabotageCost(C.id))} LIMPIO</button>
                </div></div>`;
        }).join('');
    }
};
