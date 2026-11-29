/* =========================================================
   LA SAGA: lo que conecta los 38 capítulos
   - Personajes recurrentes: Chuy, La Dama, el Hijo del Verdugo, la Lic. Paloma y el Agente Cole
   - Favores con el gobierno (contador oculto → final El Presidente)
   - Operaciones especiales de capítulo, Cuentas Congeladas (bancos en 4 países)
   - Mafia Rusa, eventos de mapa, villanos de cada Dinastía y los 3 finales
   ========================================================= */

/* Desbloqueos y decisiones: de id de capítulo → número (así se pueden agregar capítulos sin romper nada) */
Object.keys(Config.unlockAt).forEach(k => Config.unlocks[k] = Config.chapterIdx(Config.unlockAt[k]));
Config.choices.forEach(c => c.at = Config.chapterIdx(c.atId || c.end));

Object.assign(Config.vendetta.kinds, {
    hijo: { icon: '🩸', huntName: 'Cazar al Hijo del Verdugo' },
    chuy: { icon: '🐍', huntName: 'Cazar a Chuy' },
    rusos: { icon: '🐻', huntName: 'Cobrarle a la Bratva' },
    villano: { icon: '😈', huntName: 'Cazar a tu némesis' }
});

Config.saga = {
    banks: [
        { id: 'sui', name: 'Suiza', icon: '🇨🇭' },
        { id: 'cay', name: 'Islas Caimán', icon: '🏝️' },
        { id: 'dub', name: 'Dubái', icon: '🇦🇪' },
        { id: 'hk', name: 'Hong Kong', icon: '🇭🇰' }
    ],
    SANC_TARGET: 200000000, SANC_WARN: 30, SANC_GAP: 45, SANC_MAX: 0.35,
    // villanos de las dinastías (uno distinto cada vez que te retiras)
    villains: {
        viuda: { name: 'La Viuda Negra', rid: 'halcones', icon: '🕷️', intro: 'Una mujer vestida de luto compró la mitad de los puertos del Golfo. Dicen que enterró a tres maridos, y todos eran capos.\nAhora dice que el siguiente eres tú.' },
        gemelos: { name: 'Los Gemelos Arce', rid: 'golfo', icon: '👬', intro: 'Dos hermanos idénticos, exmilitares, entrenados en Estados Unidos. Uno negocia, el otro mata. Nunca sabes con cuál estás hablando.\nYa juraron que el país les pertenece.' },
        coronel: { name: 'El Coronel Ibarra', rid: 'serrana', icon: '🎖️', intro: 'Un coronel retirado que cambió el uniforme por un rancho en la sierra. Tiene soldados, helicópteros y amigos en la Defensa.\nTe considera "un asunto de seguridad nacional".' },
        hijo_traidor: { name: 'El Hijo del Traidor', rid: 'golfo', icon: '🐍', exclusive: true, intro: 'Es el hijo de Chuy, el compadre que entregó a tu antecesor.\nCreció con la lana de esa traición y con una sola idea: que tu dinastía termine igual que la anterior.' }
    },
    VILLAIN_AT: { bautizo: 1, plata: 2, congeladas: 3 }
};

Core.Saga = {
    S() { return State.saga; },
    on() { return State.mode === 'story'; },
    idx(id) { return Config.chapterIdx(id); },
    cur() { return Config.story[State.story.chapter] || {}; },
    // ¿ya terminaste ese capítulo? (en Modo Libre todo cuenta como terminado)
    done(id) { return State.mode === 'libre' || State.story.chapter > this.idx(id); },
    flag(k) { return this.S().flags[k]; },
    favors() { return this.S().favors || 0; },
    opCount(id) { return this.S().ops[id] || 0; },
    // valores que los capítulos miden como "progreso nuevo desde que empezó el capítulo"
    VALS: {
        intl: () => State.saga.intl || 0,
        frontLv: () => Object.values(State.fronts).reduce((s, f) => s + (f.level || 1), 0),
        shadowN: () => Object.values(State.shadow).filter(Boolean).length,
        cellsN: () => Core.Aguila.totalLevels(),
        escapeN: () => Core.Escape.doneCount(),
        stocksValue: () => Core.Saga.stocksValue(),
        influence: () => State.aguila.influence,
        islands: () => State.investments.island || 0
    },
    val(stat) { return this.VALS[stat] ? this.VALS[stat]() : (State.stats[stat] || 0); },
    // si el capítulo empezó antes de que existiera esta medida, se toma la base hoy (nunca se autocompleta)
    since(stat) { const b = this.S().base; if (b[stat] === undefined) b[stat] = this.val(stat); return Math.max(0, this.val(stat) - b[stat]); },
    snapshot() {
        const b = { t: State.stats.playTime };
        Object.keys(State.stats).forEach(k => { if (typeof State.stats[k] === 'number') b[k] = State.stats[k]; });
        Object.keys(this.VALS).forEach(k => b[k] = this.val(k));
        return b;
    },
    // tiempo mínimo de juego por capítulo según el acto (para que no caigan varios en cadena)
    MIN_SECS: [0, 45, 90, 120, 150, 150, 150],
    minLeft() { const c = this.cur(); return State.mode === 'story' && c.id !== 'eleccion' ? Math.max(0, (this.MIN_SECS[c.act] || 0) - this.chapterSecs()) : 0; },
    chapterSecs() { return Math.max(0, State.stats.playTime - (this.S().base.t || 0)); },
    stocksValue() { return Object.keys(State.stocks).reduce((s, k) => s + State.stocks[k].owned * State.stocks[k].price, 0); },
    politicsCost(m) { return Math.round(Math.max(10000000, State.money.clean * 0.05) * m); },
    bounty() { return Math.round(Math.max(5000000, State.money.dirty * 0.05)); },
    queue(title, text, extra) { this.S().pending.push({ title, text, extra: extra || null }); },

    /* ---------- al llegar a un capítulo ---------- */
    onStart(id) {
        const S = this.S();
        S.base = this.snapshot();
        if (id === 'red') this.chuyJoin();
        if (id === 'malaracha') { S.flags.blight = State.stats.playTime + 240; Core.News.add('Plaga destruye cultivos en la península de Yucatán', 'bad'); }
        if (id === 'riviera') this.echo();
        if (id === 'bautizo') S.nextAttack = State.stats.playTime + 30;
        if (id === 'hijo') this.hijoStart();
        if (id === 'congeladas') { S.sanc = { ok: 0, n: 0, next: State.stats.playTime + 30, target: null, hitAt: 0 }; }
        if (id === 'trato') { this.releaseBanks(); if (S.flags.hijo === 'libre') this.addV({ kind: 'hijo', who: 'El Hijo del Verdugo', sev: 2, title: 'El Hijo del Verdugo regresó', desc: 'Lo dejaste ir. Ahora tiene gente y quiere cobrar.' }, 'hijo2'); }
        if (Config.saga.VILLAIN_AT[id]) this.villainStrike(Config.saga.VILLAIN_AT[id]);
    },

    /* ---------- CHUY ---------- */
    chuyLt() { return State.lieutenants.find(l => l.chuy); },
    chuy(n) { const c = this.S().chuy; if (c.state === 'none' || c.state === 'activo' || c.state === 'leal') c.trust = clamp(c.trust + n, 0, 100); },
    chuyJoin() {
        const c = this.S().chuy;
        if (c.state !== 'none' || this.chuyLt()) return;
        if (State.lieutenants.length >= 10) return;
        State.lieutenants.unshift({ id: State.nextLtId++, name: 'El Compadre Chuy', role: 'Comandante', trait: 'Leal', level: 1, xp: 0, loyalty: 100, active: Core.HR.activeCount() < 6, chuy: true });
        c.state = 'activo';
        UI.notify('🤝 El Compadre Chuy es tu primer teniente (Comandante). Trátalo bien: se acuerda de todo.', 'event');
        Core.HR.render();
    },
    // el que te vende en El Soplón: cualquier teniente que no sea Chuy
    thief() { const c = State.lieutenants.filter(l => !l.chuy); return c.find(l => l.role !== 'Logístico') || c[0] || null; },
    chuyTraitor() { const c = this.S().chuy; return c.state === 'traidor' || c.state === 'despedido' || (c.state !== 'leal' && c.trust < 45) || (c.state === 'activo' && !this.chuyLt()); },
    chuyPay() { return Math.round(Math.max(1000000, State.money.dirty * 0.05)); },
    chuyLoot() { return Math.floor(State.money.dirty * 0.2); },
    chuyBetray(hunt) {
        const c = this.S().chuy;
        const loot = c.state === 'despedido' ? Math.floor(State.money.dirty * 0.1) : this.chuyLoot();
        State.money.dirty = Math.max(0, State.money.dirty - loot);
        State.lieutenants = State.lieutenants.filter(l => !l.chuy);
        c.state = 'traidor'; c.trust = 0;
        Core.News.add('Excolaborador de un cártel desaparece con millones y una lista de nombres', 'bad', true);
        if (hunt) this.huntChuy(true);
        Core.HR.render(); Core.Logistics.updateUI();
    },
    huntChuy(free) {
        if (this.S().chuy.state !== 'traidor') return;
        if (State.vendettas.some(v => v.saga === 'chuy')) return UI.notify('Ya tienes una cuenta abierta contra Chuy en AJUSTE DE CUENTAS.', 'bad');
        if (!free && !Core.pay('dirty', this.bounty())) return;
        this.addV({ kind: 'chuy', who: 'El Compadre Chuy', sev: 3, title: 'Chuy te traicionó', desc: 'Tu compadre se llevó tu dinero y sabe todo de ti. Si sigue vivo al final, te va a entregar.' }, 'chuy');
        Core.Story.render();
    },

    /* ---------- personajes y efectos de decisiones ---------- */
    addV(o, tag) {
        if (!Core.Vendetta.on()) return false;
        Core.Vendetta.add(o);
        const v = State.vendettas.find(x => x.kind === o.kind && x.who === o.who && !x.saga);
        if (v) v.saga = tag;
        return !!v;
    },
    hijoStart() {
        if (!this.addV({ kind: 'hijo', who: 'El Hijo del Verdugo', sev: 3, title: 'El Hijo del Verdugo juró matarte', desc: 'Quemó dos de tus bodegas en Monterrey y dejó un mensaje con tu nombre.' }, 'hijo')) this.S().flags.hijo = 'escapado';
    },
    onVendettaClose(v, outcome) {
        const win = /Cacería exitosa|Golpe ejemplar|Ajuste silencioso/.test(outcome);
        if (v.saga === 'hijo') this.S().flags.hijo = win ? 'cazado' : 'escapado';
        if (v.saga === 'chuy') {
            if (win) { this.S().chuy.state = 'muerto'; Core.News.add('Encuentran sin vida a "El Compadre", exmano derecha de un cártel', 'bad', true); this.queue('🐍 SE ACABÓ CHUY', 'Tu gente encontró a Chuy en un rancho de Durango.\nYa no te va a entregar a nadie.\n\nLa traición tiene precio, compadre.'); }
            else this.queue('🐍 CHUY SE ESCAPÓ', 'Chuy sigue suelto. Si llega vivo a La Elección, te va a entregar.\n\nPuedes volver a ponerle precio a su cabeza desde la pestaña HISTORIA.');
        }
        if (v.saga === 'villano' && win) this.S().flags.villainHits = (this.S().flags.villainHits || 0) + 1;
        Core.Story.render();
    },
    giveVehicles(types) {
        const used = State.fleet.map(x => x.name);
        types.forEach(t => {
            const name = pick(Config.vehicleNames.filter(n => !used.includes(n))) || `Unidad ${State.nextUid}`;
            used.push(name);
            State.fleet.push({ uid: State.nextUid++, type: t, name, hp: 100, km: 0, insured: false });
        });
        Core.Logistics.updateUI();
    },
    cedeStates(n) {
        const to = Core.Rivals.alive()[0];
        if (!to) return;
        const list = State.territories.filter(t => t.owner === 'player' && t.id !== Config.baseId && !Config.territories[t.id].hq);
        for (let i = 0; i < n && list.length; i++) {
            const t = list.splice(Math.floor(Math.random() * list.length), 1)[0];
            State.army += t.troops; State.elite += t.elite || 0; State.military[6] += t.tanks || 0;
            t.owner = to; t.troops = 30; t.elite = 0; t.tanks = 0; t.role = 'none';
        }
        Core.War.calcBonuses(); Core.War.refresh && Core.War.refresh(true);
    },
    addFavor(id) { const S = this.S(); S.favors++; S.favorList.push(id); },
    addLaw(id) { if (!this.S().laws.includes(id)) this.S().laws.push(id); },
    scapegoat() {
        const l = this.thief();
        if (l) { State.lieutenants = State.lieutenants.filter(x => x.id !== l.id); Core.HR.render(); Core.Logistics.updateUI(); }
        else Core.Vendetta.loyalty(-20);
    },

    /* ---------- modificadores que leen economía, logística y FBI ---------- */
    mod(kind, k) {
        const S = State.saga; if (!S) return 1;
        let m = 1;
        if (kind === 'prod' && k === 'weed' && S.flags.blight > State.stats.playTime) m *= 0.5;
        if (kind === 'prod' && k === 'coke' && State.world && State.world.zones.andes) m *= 1.3;
        if (kind === 'price') { if (S.flags.dama === 'viva') m *= 1.08; if (S.laws.includes('titere')) m *= 1.1; }
        if (kind === 'heat') { if (S.laws.includes('seguridad')) m *= 0.85; if (S.flags.general) m *= 0.85; if (S.flags.polWar) m *= 1.2; }
        return m;
    },
    seize(d) {
        let m = 1;
        if (d >= 3 && this.opCount('tunel') > 0) m *= 0.75;
        if (this.done('satelite') && State.mode === 'story') m *= 0.85;
        if (d >= 5 && this.flag('rusos') === 'enemigos') m *= 1.3;
        return m;
    },
    routeMult(d) { return d >= 5 && this.flag('rusos') === 'socios' ? 1.25 : 1; },
    routeOpen(d) { return State.mode === 'story' && ((d === 5 && this.opCount('muro') > 0) || (d === 6 && this.done('seda'))); },
    cellMult() { return this.flag('pacto') === 'roto' ? 1.5 : 1; },
    fbiMult() { return State.mode === 'story' && this.done('isla') ? 0.8 : 1; },
    onDeliver(r) { if (r.dist >= 5) this.S().intl = (this.S().intl || 0) + 1; },

    /* ---------- OPERACIONES de capítulo ---------- */
    startOp() {
        const c = this.cur(), S = this.S();
        if (!c.op || S.op) return;
        if (this.opCount(c.id) >= c.op.times) return;
        if (!Core.pay(c.op.cur, c.op.cost)) return;
        S.op = { id: c.id, end: State.stats.playTime + c.op.secs, secs: c.op.secs };
        Sfx.click();
        UI.notify(`${c.op.icon} Operación "${c.op.name}" en marcha (${fmtTime(c.op.secs)}).`, 'event');
        Core.Story.render();
    },
    opTick() {
        const S = this.S(), o = S.op;
        if (!o || State.stats.playTime < o.end) return;
        S.op = null;
        const c = Config.story[this.idx(o.id)];
        if (!c || !c.op) return;
        const p = c.op.chance();
        if (Math.random() < p) {
            S.ops[o.id] = (S.ops[o.id] || 0) + 1;
            Sfx.fanfare();
            UI.notify(`✔ ${c.op.icon} ${c.op.name}: ¡salió bien! (${S.ops[o.id]}/${c.op.times})`, 'event');
            if (o.id === 'colefinal') this.queue('🎯 COLE CAYÓ', 'Le tendiste la trampa con su propio informante.\nCole terminó en una celda de una prisión mexicana, acusado de recibir sobornos... tuyos.\n\nYa nadie del otro lado conoce tu cara.');
        } else {
            const f = c.op.fail || {};
            if (f.heat) Core.Heat.add(f.heat);
            if (f.fbi) State.escape.fbi = clamp(State.escape.fbi + f.fbi, 0, 99);
            if (f.offshore) State.money.offshore = Math.floor(State.money.offshore * (1 - f.offshore));
            Sfx.error();
            UI.notify(`✖ ${c.op.icon} ${c.op.name} falló.${f.heat ? ` +${f.heat} búsqueda.` : ''}${f.fbi ? ` +${f.fbi} cacería FBI.` : ''} Puedes volver a intentarlo.`, 'bad');
        }
        Core.Story.render();
    },
    coleChance() {
        const A = State.aguila;
        let p = 0.3 + 0.07 * Core.Escape.doneCount() + 0.04 * ((A.def.infiltrado || 0) + (A.def.abogados || 0) + (A.def.tuneles || 0));
        if (this.flag('pacto') === 'firmado') p += 0.15;
        if (this.flag('pacto') === 'roto') p -= 0.1;
        if (this.flag('paloma') === true) p += 0.05;
        if (this.flag('coleFile')) p += 0.1;
        return clamp(p, 0.15, 0.95);
    },

    /* ---------- CUENTAS CONGELADAS ---------- */
    bankTotal() { const B = this.S().banks; return Object.values(B).reduce((s, x) => s + x, 0); },
    bankAdd(id) {
        const amt = Math.floor(State.money.offshore * 0.25);
        if (amt < 1000000) return UI.notify('Necesitas dinero en tu cuenta offshore (mínimo $4M) para repartir. Transfiérelo en FINANZAS.', 'bad');
        State.money.offshore -= amt; this.S().banks[id] += amt; Sfx.coin(); Core.Story.render();
    },
    bankOut(id) { const B = this.S().banks; State.money.offshore += B[id]; B[id] = 0; Sfx.click(); Core.Story.render(); },
    bankSpread() {
        const S = this.S(), B = S.banks;
        const ids = Config.saga.banks.map(b => b.id).filter(id => id !== S.sanc.target);
        const total = this.bankTotal();
        if (!total) return UI.notify('Primero mete dinero a tus bancos.', 'bad');
        Object.keys(B).forEach(k => B[k] = 0);
        ids.forEach(id => B[id] = Math.floor(total / ids.length));
        Sfx.coin();
        UI.notify(`⚖️ Paloma repartió $${fmt(total)} entre ${ids.length} países${S.sanc.target ? ' (fuera del banco amenazado)' : ''}.`);
        Core.Story.render();
    },
    sancTick() {
        const S = this.S(), Z = S.sanc, C = Config.saga, t = State.stats.playTime;
        if (Z.target) {
            if (t < Z.hitAt) return;
            const total = this.bankTotal(), amt = S.banks[Z.target];
            const b = C.banks.find(x => x.id === Z.target);
            S.banks[Z.target] = 0; S.frozen += amt;
            const pct = total ? amt / total : 1;
            Z.n++;
            if (total >= C.SANC_TARGET && pct <= C.SANC_MAX) { Z.ok++; Sfx.levelup(); UI.notify(`🧊 Congelaron ${b.icon} ${b.name}, pero solo era el ${Math.round(pct * 100)}% de tu dinero. Sanción resistida (${Z.ok}/3).`, 'event'); }
            else { Sfx.error(); UI.notify(`🧊 Congelaron ${b.icon} ${b.name} con $${fmt(amt)} (${Math.round(pct * 100)}%).${total < C.SANC_TARGET ? ' Tenías menos de $200M en bancos.' : ' Más del 35%: esta no cuenta.'}`, 'bad'); }
            Core.News.add(`El Tesoro de EE.UU. congela cuentas en ${b.name} ligadas al narco`, 'bad', true);
            Z.target = null; Z.next = t + C.SANC_GAP;
            Core.Story.render();
            return;
        }
        if (t < Z.next || this.bankTotal() < C.SANC_TARGET) return;
        const b = pick(C.banks);
        Z.target = b.id; Z.hitAt = t + C.SANC_WARN;
        Sfx.alert();
        UI.notify(`⚠️ Washington va a sancionar ${b.icon} ${b.name} en ${C.SANC_WARN} s. Saca el dinero de ahí (HISTORIA).`, 'bad');
        UI.setBadge('story', '!');
        Core.Story.render();
    },
    releaseBanks() {
        const S = this.S(), back = this.bankTotal() + Math.floor(S.frozen * 0.8);
        if (back <= 0) return;
        State.money.offshore += back;
        Object.keys(S.banks).forEach(k => S.banks[k] = 0); S.frozen = 0;
        UI.notify(`🏦 Paloma liberó tus cuentas: $${fmt(back)} regresan a tu offshore (lo congelado volvió con 20% de multa).`, 'event');
    },

    /* ---------- MAFIA RUSA: socios que a veces traicionan ---------- */
    rusosTick() {
        if (this.flag('rusos') !== 'socios' || !State.routes.some(r => r.dist >= 5)) return;
        if (Math.random() > 0.004) return;
        const loot = Math.floor(State.money.dirty * 0.08);
        State.money.dirty -= loot;
        Sfx.alert();
        UI.notify(`🐻 La Bratva se quedó con un cargamento y $${fmt(loot)}. "Comisión", dice Volkov.`, 'bad');
        this.addV({ kind: 'rusos', who: 'Volkov', sev: 2, loot, title: 'La Bratva te robó', desc: 'Tus socios rusos se quedaron con un cargamento en Rotterdam.' }, 'rusos');
    },

    /* ---------- EVENTOS DE MAPA: motines, operativos y golpes ---------- */
    mapEvent() {
        const mine = State.territories.filter(t => t.owner === 'player' && t.id !== Config.baseId);
        const enemy = State.territories.filter(t => t.owner !== 'player');
        const roll = Math.random();
        const nm = t => Config.territories[t.id].name;
        if (roll < 0.3 && mine.length) {
            const t = pick(mine), lost = Math.floor(t.troops * 0.25);
            t.troops -= lost;
            Core.News.add(`Motín en el penal de ${Config.territories[t.id].cap}: reos toman el control`, 'bad');
            UI.notify(`⛓️ Motín en ${nm(t)}: perdiste ${fmt(lost)} sicarios de esa plaza.`, 'bad');
        } else if (roll < 0.55 && mine.length) {
            const t = pick(mine);
            if (this.flag('general')) { UI.notify(`🎖️ El general frenó un operativo federal en ${nm(t)}. La plata sirvió.`, 'event'); return; }
            const lost = Math.floor(t.troops * 0.35);
            t.troops -= lost; Core.Heat.add(10);
            Core.News.add(`Operativo federal en ${nm(t)} deja decenas de detenidos`, 'bad', true);
            UI.notify(`🚁 Operativo federal en ${nm(t)}: −${fmt(lost)} sicarios y +10 búsqueda.`, 'bad');
        } else if (roll < 0.8 && enemy.length) {
            const t = pick(enemy);
            t.troops = Math.floor(t.troops * 0.6);
            Core.News.add(`Motín y fuga masiva en ${nm(t)}; el cártel local, debilitado`);
            UI.notify(`🔥 Motín en ${nm(t)} (enemigo): su defensa bajó 40%. Buen momento para atacar.`, 'event');
        } else if (State.story.chapter >= this.idx('gabinete') || State.mode === 'libre') {
            const gift = Math.round(Math.max(200000, State.money.clean * 0.02));
            State.money.clean += gift;
            const t = pick(Config.territories);
            Core.News.add(`Cae el gobernador de ${t.name}; su sucesor promete "orden"`);
            UI.notify(`🏛️ Golpe político en ${t.name}: el nuevo gobernador te manda $${fmt(gift)} limpios "de bienvenida".`, 'event');
        }
        Core.War.refresh && Core.War.refresh(true);
    },

    /* ---------- DINASTÍAS: villano nuevo y ecos de la partida anterior ---------- */
    newRun() {
        const S = this.S();
        const V = Config.saga.villains;
        let id = Legacy.nextVillain && V[Legacy.nextVillain] ? Legacy.nextVillain : null;
        if (!id && Legacy.runs > 0) { const normal = Object.keys(V).filter(k => !V[k].exclusive); id = normal[(Legacy.runs - 1) % normal.length]; }
        if (Legacy.nextVillain) { delete Legacy.nextVillain; try { localStorage.setItem(LEGACY_KEY, JSON.stringify(Legacy)); } catch (e) { } }
        S.villain = id;
        if (id) { const R = State.rivals[V[id].rid]; if (R) R.power = Math.round(R.power * 1.2); Core.News.add(`Se habla de un nuevo jefe en el bajo mundo: "${V[id].name}"`, 'bad'); }
    },
    villain() { const id = this.S().villain; return id ? Config.saga.villains[id] : null; },
    villainStrike(n) {
        const V = this.villain(); if (!V || !this.on()) return;
        const R = Config.rivals[V.rid];
        const lines = ['', `${V.intro}\n\nTrabaja con ${R.name} y ya te declaró la guerra.`, `${V.name} volvió. Esta vez compró a dos de tus comandantes y quemó un convoy completo.`, `${V.name} juega su última carta: atacar tu dinero. Si no le respondes, tu dinastía va a quedar marcada.`];
        this.queue(`${V.icon} ${V.name.toUpperCase()}`, `${lines[n]}\n\n(Tienes una cuenta pendiente en AJUSTE DE CUENTAS.)`);
        this.addV({ kind: 'villano', who: V.name, rid: State.rivals[V.rid] && !State.rivals[V.rid].defeated ? V.rid : null, sev: n, loot: Math.floor(State.money.dirty * 0.05 * n), title: `${V.name} te declaró la guerra`, desc: 'El villano de esta dinastía.' }, 'villano');
        State.money.dirty = Math.floor(State.money.dirty * (1 - 0.05 * n));
    },
    echo() {
        const E = Legacy.echo, S = this.S();
        if (!E || !State.dynasty || S.flags.echo) return;
        S.flags.echo = true;
        const out = [];
        if (E.dama === 'viva') { const R = State.rivals.halcones; if (R && !R.defeated) R.power = Math.round(R.power * 0.8); out.push(`🥀 La hija de La Dama te manda una carta: ${E.alias} le perdonó la vida a su madre. Los Zetaz pelean con menos ganas (−20% poder).`); }
        if (E.dama === 'muerta') { const R = State.rivals.halcones; if (R && !R.defeated) R.power = Math.round(R.power * 1.2); out.push(`🥀 La hija de La Dama creció viendo el video de la ejecución de su madre. Los Zetaz quieren venganza (+20% poder).`); }
        if (E.chuy === 'leal') { this.chuy(20); out.push('🤝 El hijo de Chuy le contó a tu compadre cómo su papá fue leal hasta el final. Chuy empieza con más confianza.'); }
        if (E.chuy === 'traidor' || E.chuy === 'despedido') { this.chuy(-10); out.push('🐍 En la colonia todavía se habla de la traición del otro Chuy. Tu compadre jura que él no es así... pero todos lo miran raro.'); }
        if (E.ending === 'presidente') { State.money.clean += 1000000; out.push(`🏛️ El expresidente ${E.alias} te manda $1M limpios y un consejo: "Los favores se cobran".`); }
        if (out.length) this.queue('📜 ECOS DE LA DINASTÍA PASADA', out.join('\n\n'));
    },

    /* ---------- LA ELECCIÓN y los 3 finales ---------- */
    eleccion() {
        if (this.S().ending || Core.Choices.busy()) return;
        const c = this.S().chuy;
        if (c.state === 'traidor' || c.state === 'despedido') return this.traicionado();
        const opts = [{ text: '👑 Desaparecer como el Rey de Reyes', style: 'btn-gold', cb: () => this.setEnding('rey') }];
        const f = this.favors();
        if (f >= 3) opts.push({ text: '🏛️ Quedarte: ser El Presidente', style: 'btn-green', cb: () => this.setEnding('presidente') });
        UI.modal('⚖️ LA ELECCIÓN', `Tienes el dinero, el país y la ruta de salida.\n\n${f >= 3 ? `Pero también tienes ${f} favores con el gobierno: el Presidente, gobernadores, jueces. Todos te deben algo.\nPuedes desaparecer... o quedarte y gobernar.` : 'El gobierno no te debe lo suficiente para quedarte (necesitarías 3 favores). Solo queda desaparecer.'}`, opts);
    },
    setEnding(e) {
        this.S().ending = e;
        Sfx.fanfare();
        Core.Story.check();
        Core.Story.render();
    },
    finalProgress() {
        if (this.S().ending === 'presidente') {
            const n = (State.shadow.presidencia ? 1 : 0) + (Core.War.owned().length >= Config.territories.length ? 1 : 0) + (State.money.clean >= 500000000 ? 1 : 0);
            return [n, 3];
        }
        return [Core.Legacy.goalsMet(), 4];
    },
    canWin() {
        if (State.mode === 'story' && this.S().ending === 'presidente') return this.finalProgress()[0] >= 3;
        return Core.Legacy.goalsMet() >= 4;
    },
    presidente() {
        const L = Core.Me.legend(), extreme = L.min !== undefined || L.max !== undefined ? 5 : 0;
        const pts = Core.Legacy.pointsFor() + 30 + extreme + Core.Family.legacyBonus() + this.favors() * 2;
        Sfx.fanfare();
        UI.modal('🏛️ EL PRESIDENTE', `${Core.Me.alias()} no se escondió. Se puso la banda presidencial.\n\nLos que te persiguieron ahora te hacen guardia. Los periódicos que te llamaban narco ahora te llaman "señor Presidente". Y ${Core.Me.cartel()} ya no necesita esconderse: es el gobierno.\n\nTU LEYENDA: ${L.title}\nFavores cobrados: ${this.favors()}\n\n+${pts} puntos de Legado.`, [
            { text: 'NUEVA DINASTÍA', style: 'btn-gold', cb: () => Core.Legacy.retire(pts, true, 'EL PRESIDENTE') }
        ]);
    },
    traicionado() {
        const S = this.S();
        S.ending = 'traicionado';
        const pts = Core.Legacy.pointsFor() + 15 + 10 + Core.Family.legacyBonus();
        Sfx.explosion();
        Core.News.add(`CAPTURAN A "${Core.Me.alias().toUpperCase()}": SU COMPADRE LO ENTREGÓ`, 'bad', true);
        UI.modal('🐍 CHUY TE ENTREGÓ', `Estabas a un día de desaparecer. Chuy le dio a Cole la dirección, la hora y la contraseña del búnker.\n\nCuando entraron, Chuy estaba con ellos.\n"Te lo dije, compadre: acuérdate de cómo me trataste."`, [
            {
                text: 'CAÍSTE, PERO TU DINASTÍA SIGUE', style: 'btn-gold', cb: () => setTimeout(() => UI.modal('⛓️ CAÍSTE, PERO TU DINASTÍA SIGUE', `Este final no es un castigo: es parte del ciclo.\n\n• Ganas +${pts} de Legado (incluye +10 de "Legado de traición").\n• Tu próxima dinastía tendrá un villano exclusivo de esta ruta: EL HIJO DEL TRAIDOR, el hijo de Chuy.\n• En el Salón de la Fama quedas como TRAICIONADO.\n\nLa próxima vez, cuida a tu compadre... o encuéntralo antes del final.`, [
                    { text: 'NUEVA DINASTÍA', style: 'btn-gold', cb: () => { Legacy.nextVillain = 'hijo_traidor'; Core.Legacy.retire(pts, false, 'TRAICIONADO'); } }
                ]), 60)
            }
        ]);
    },
    // variante del Rey de Reyes según tu leyenda
    reyText(L) {
        if (L.min !== undefined) return 'Te fuiste en un helicóptero, de noche, y nadie lloró. Pero en cada pueblo del país todavía se apaga la música cuando alguien dice tu nombre.\nEL REY DE SANGRE.';
        if (L.max !== undefined) return 'El día que desapareciste, los pueblos donde pagaste ferias y escuelas pusieron tu foto junto a la Virgen.\nEL REY DEL PUEBLO.';
        return 'Nadie te vio irte. Nadie sabe tu nombre real. Hay quien dice que nunca exististe.\nEL REY FANTASMA.';
    },
    winBonus() { return this.flag('pacto') === 'roto' ? 10 : 0; },
    // títulos para el Salón de la Fama según tus decisiones
    tags() {
        if (State.mode !== 'story') return [];
        const S = this.S(), t = [];
        if (S.flags.dama === 'viva') t.push('Perdonó a La Dama'); if (S.flags.dama === 'muerta') t.push('Ejecutó a La Dama');
        if (S.chuy.state === 'leal') t.push('Chuy hasta el final'); if (S.chuy.state === 'muerto') t.push('Cazó al traidor'); if (S.ending === 'traicionado') t.push('Vendido por su compadre');
        if (S.flags.pacto === 'firmado') t.push('Pactó con el Águila'); if (S.flags.pacto === 'roto') t.push('Desafió al Águila');
        if (S.favors >= 3) t.push(`${S.favors} favores`);
        if (this.opCount('colefinal')) t.push('Tumbó a Cole');
        if (S.villain && S.flags.villainHits) t.push(`Venció a ${Config.saga.villains[S.villain].name}`);
        return t;
    },
    beforeRetire() {
        if (State.mode !== 'story') return;
        const S = this.S();
        Legacy.echo = { dama: S.flags.dama || null, chuy: S.chuy.state, ending: S.ending || 'rey', alias: Core.Me.alias(), pacto: S.flags.pacto || null };
    },

    /* ---------- cada 3 segundos ---------- */
    tick() {
        const S = this.S();
        if (!S) return;
        if (State.mode === 'libre' || State.story.chapter >= this.idx('riviera')) {
            if (Math.random() < 0.0035 && Core.War.owned().length > 2) this.mapEvent();
        }
        if (!this.on()) return;
        if (S.pending.length && !Core.Choices.busy()) {
            const p = S.pending.shift();
            UI.modal(p.title, p.text, [{ text: 'CONTINUAR', style: 'btn-gold', cb: () => { } }]);
        }
        this.opTick();
        this.rusosTick();
        const id = this.cur().id;
        // Bautizo de Fuego: los Zetaz atacan seguido para que haya qué rechazar
        if (id === 'bautizo' && !State.incoming.length && State.stats.playTime >= S.nextAttack) {
            S.nextAttack = State.stats.playTime + 120;
            const rid = Core.Rivals.randomAlive();
            const mine = State.territories.filter(t => t.owner === 'player' && t.id !== Config.baseId);
            if (rid && mine.length) Core.Rivals.spawnAttack(rid, pick(mine).id, 0.12 + Math.random() * 0.1);
        }
        if (id === 'congeladas') this.sancTick();
        if (id === 'eleccion') this.eleccion();
        // si Chuy anda con la lealtad baja, se resiente
        const c = this.chuyLt();
        if (c) {
            if (c.loyalty < 35 && !S.chuy.low) { S.chuy.low = true; this.chuy(-6); UI.notify('😠 Chuy anda resentido: "Ya ni te acuerdas de tu compadre". Págale un bono.', 'bad'); }
            if (c.loyalty >= 60) S.chuy.low = false;
        }
    },

    /* ---------- pestaña HISTORIA ---------- */
    kindTag(c) { return c.kind === 'hito' ? '<span class="sg-kind hito">🎬 HITO</span>' : '<span class="sg-kind">🔧 TRANSICIÓN</span>'; },
    actOf(c) { return Config.acts[c.act] || Config.acts[0]; },
    cardHTML(c) {
        const S = this.S();
        let h = '';
        const [v, max] = Core.Story.progress();
        if (c.decide && v >= max && !Core.Choices.decided(c.id) && Core.Choices.forChapter(c.id)) h += `<button class="action-btn btn-gold" onclick="Core.Story.check()">⚖️ TOMAR LA DECISIÓN</button>`;
        if (c.op) {
            const n = this.opCount(c.id), o = S.op;
            if (o && o.id === c.id) {
                const pct = Math.round(100 * (1 - Math.max(0, o.end - State.stats.playTime) / o.secs));
                h += `<div class="sg-box"><b>${c.op.icon} ${c.op.name}</b> en marcha · ${fmtTime(o.end - State.stats.playTime)}<div class="progress-line"><div class="progress-active" style="width:${pct}%"></div></div></div>`;
            } else if (n < c.op.times) {
                h += `<div class="sg-box"><b>${c.op.icon} ${c.op.name}</b>${c.op.times > 1 ? ` (${n}/${c.op.times})` : ''}<div class="tiny muted">Costo $${fmt(c.op.cost)} ${c.op.cur === 'clean' ? 'limpio' : 'sucio'} · ${fmtTime(c.op.secs)} · probabilidad ${Math.round(c.op.chance() * 100)}%</div>
                    <button class="action-btn btn-green" onclick="Core.Saga.startOp()">LANZAR OPERACIÓN</button></div>`;
            }
        }
        if (c.id === 'congeladas') {
            const Z = S.sanc, tot = this.bankTotal();
            h += `<div class="sg-box"><b>🏦 TUS BANCOS</b> · total $${fmt(tot)} / $${fmt(Config.saga.SANC_TARGET)} · offshore libre $${fmt(State.money.offshore)}${S.frozen ? ` · 🧊 congelado $${fmt(S.frozen)}` : ''}
                ${Z.target ? `<div class="red" style="margin:6px 0;">⚠️ Sanción contra ${Config.saga.banks.find(b => b.id === Z.target).name} en ${fmtTime(Z.hitAt - State.stats.playTime)}</div>` : tot >= Config.saga.SANC_TARGET ? `<div class="tiny muted">Próxima sanción en ${fmtTime(Z.next - State.stats.playTime)}</div>` : '<div class="tiny muted">Las sanciones empiezan cuando tengas $200M en bancos.</div>'}
                <div class="sg-banks">${Config.saga.banks.map(b => `<div class="sg-bank ${Z.target === b.id ? 'hot' : ''}"><div>${b.icon} ${b.name}</div><div class="gold">$${fmt(S.banks[b.id])}</div>
                    <button class="action-btn" onclick="Core.Saga.bankAdd('${b.id}')">+25% offshore</button><button class="action-btn btn-red" onclick="Core.Saga.bankOut('${b.id}')">SACAR</button></div>`).join('')}</div>
                <button class="action-btn btn-gold" onclick="Core.Saga.bankSpread()">⚖️ REPARTIR PAREJO${Z.target ? ' (sin el amenazado)' : ''}</button></div>`;
        }
        if (S.chuy.state === 'traidor' && !State.vendettas.some(x => x.saga === 'chuy')) h += `<div class="sg-box red">🐍 Chuy anda suelto y sabe todo. Si sigue vivo en La Elección, te va a entregar.<br><button class="action-btn btn-red" onclick="Core.Saga.huntChuy()">PONER PRECIO A SU CABEZA ($${fmt(this.bounty())} sucio)</button></div>`;
        if (c.act >= 6 && this.favors() >= 3 && !S.ending) h += `<p class="tiny gold" style="margin-top:8px;">🏛️ Ya tienes ${this.favors()} favores con el gobierno. ¿Y si no te escapas... y te quedas?</p>`;
        if (c.id === 'eleccion' && !S.ending) h += `<button class="action-btn btn-gold" onclick="Core.Saga.eleccion()">⚖️ ELEGIR MI FINAL</button>`;
        const ml = this.minLeft();
        if (ml > 0 && v >= max) h += `<p class="tiny gold" style="margin-top:8px;">⏳ Objetivo cumplido. La historia avanza en ${fmtTime(ml)}...</p>`;
        if (S.flags.blight > State.stats.playTime) h += `<p class="tiny red">🐛 Plaga: la mota produce a la mitad por ${fmtTime(S.flags.blight - State.stats.playTime)}.</p>`;
        return h;
    },
    listHTML() {
        let h = '', act = -1;
        Config.story.forEach((s, i) => {
            if (s.act !== act) { act = s.act; const A = Config.acts[act]; h += `<div class="sg-acthead">ACTO ${A.n} · ${A.name}</div>`; }
            const st = i < State.story.chapter ? 'done' : i === State.story.chapter ? 'current' : 'locked';
            h += `<div class="story-item ${st}"><span class="si-num">${i + 1}</span><span>${st === 'locked' ? '???' : s.title}</span><span class="push-right tiny">${s.kind === 'hito' ? '🎬' : '🔧'} ${st === 'done' ? '✔' : st === 'current' ? '▶ EN CURSO' : '🔒'}</span></div>`;
        });
        const V = this.villain();
        h += `<div class="sg-acthead">ACTO VIII · DINASTÍAS</div><div class="story-item locked"><span class="si-num">∞</span><span>${dynastyName(State.dynasty || 0)}${V ? ` · némesis: ${V.icon} ${V.name}` : ''}</span><span class="push-right tiny">se abre al retirarte</span></div>`;
        return h;
    },

    /* ---------- migración de partidas con la historia vieja (11 capítulos) ---------- */
    migrate(m, data) {
        if (data.story && data.story.v >= 2) return;
        const OLD = ['kilos', 'lavado', 'red', 'riviera', 'fachadas', 'puerto', 'frontera', 'golfo', 'gabinete', 'patriarca', 'presidente'];
        const old = Math.max(0, Math.min(OLD.length - 1, (m.story && m.story.chapter) || 0));
        const id = OLD[old], idx = this.idx(id);
        m.story = { chapter: idx, id, v: 2 };
        const S = m.saga;
        S.base = { t: (m.stats && m.stats.playTime) || 0 }; // el resto de la base se toma al primer cálculo
        if (m.me && m.me.choices) {
            const ch = m.me.choices;
            const ren = { '💸 EL PRIMER RATERO': '🐀 EL SOPLÓN', '🥀 LA DAMA SUPLICA': '🥀 LA DAMA' };
            Object.keys(ren).forEach(k => { if (k in ch) { ch[ren[k]] = ch[k]; delete ch[k]; } });
            if (ch['🥀 LA DAMA'] === 'a') S.flags.dama = 'viva';
            if (ch['🥀 LA DAMA'] === 'b') S.flags.dama = 'muerta';
            if (ch['📰 EL PERIODISTA'] === 'a') { S.favors++; S.favorList.push('escandalo'); }
            // hitos nuevos que ya quedaron atrás: se dan por pasados
            Config.choices.forEach(c => { if (c.end && this.idx(c.end) < idx && !(c.title in ch) && !Config.choices.some(x => x.end === c.end && x.title in ch)) ch[c.title] = 'x'; });
        }
        // Chuy: si ya pasaste La Red, tu compadre ya estaba contigo
        if (idx > this.idx('red')) {
            let c = (m.lieutenants || []).find(l => l.name === 'Chuy');
            if (!c && m.lieutenants.length < 10) { c = { id: m.nextLtId++, name: 'El Compadre Chuy', role: 'Comandante', trait: 'Leal', level: 1, xp: 0, loyalty: 100, active: false }; m.lieutenants.push(c); }
            if (c) { c.chuy = true; S.chuy.state = idx > this.idx('sierra') ? 'leal' : 'activo'; }
        }
        if (idx > this.idx('dama') && !S.flags.dama) S.flags.dama = 'viva';
        if (idx > this.idx('hijo')) S.flags.hijo = 'escapado';
    }
};

/* ---------- ganchos en sistemas existentes ---------- */
(() => {
    const V = Core.Vendetta, closeV = V.close;
    V.close = function (v, outcome) { closeV.call(this, v, outcome); if (v.saga) Core.Saga.onVendettaClose(v, outcome); };

    const H = Core.HR;
    const pb = H.payBonus, pa = H.payAll, betray = H.betray, fire = H.fire;
    H.payBonus = function (id) {
        const l = State.lieutenants.find(x => x.id === id), before = l && l.loyalty;
        pb.call(this, id);
        if (l && l.chuy && before < 100 && l.loyalty === 100) Core.Saga.chuy(3);
    };
    H.payAll = function () {
        const c = Core.Saga.chuyLt(), before = c && c.loyalty;
        pa.call(this);
        if (c && before < 100 && c.loyalty === 100) Core.Saga.chuy(3);
    };
    // Chuy no traiciona por la vía normal: se resiente (su traición llega en la Sierra)
    H.betray = function (l) {
        if (l.chuy) { l.loyalty = 40; Core.Saga.chuy(-15); UI.notify('😡 Chuy estuvo a punto de irse. "Me tienes muy olvidado, compadre." (−confianza)', 'bad'); return; }
        betray.call(this, l);
    };
    H.fire = function (id) {
        const l = State.lieutenants.find(x => x.id === id);
        if (!l || !l.chuy) return fire.call(this, id);
        UI.modal('¿DESPEDIR A CHUY?', 'Es tu compadre. Sabe dónde está cada kilo y cada peso.\nSi lo corres, se va resentido... y un compadre resentido es el peor enemigo.', [
            { text: 'DESPEDIRLO', style: 'btn-red', cb: () => { State.lieutenants = State.lieutenants.filter(x => x.id !== id); Core.Saga.S().chuy.state = 'despedido'; Core.Saga.S().chuy.trust = 0; Core.Heat.add(15); this.render(); Core.Logistics.updateUI(); } },
            { text: 'Cancelar', cb: () => { } }
        ]);
    };
})();
