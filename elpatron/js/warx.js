/* =========================================================
   FRICCIÓN DE GUERRA
   - Cada ataque cuesta (municiones, camionetas, sobornos) y deja a tu gente cansada (ritmo)
   - Conquistar rápido = sobreextensión: más búsqueda, nómina más cara y represalias
   - Los rivales contraatacan por los flancos descubiertos
   - Defender cuesta: funerales, reparaciones y la plaza queda inestable
   - Reclutar sube de precio entre más grande es tu ejército
   - Las plazas pagan cuota y los corredores (frontera y puertos) afectan tus rutas
   Todo en tiempo de juego (funciona igual a x1 que a x10).
   ========================================================= */
Config.warx = {
    WINDOW: 300,            // s de juego: conquistas "recientes"
    BASE_CD: 20, CD_PER: 12, // descanso entre ataques
    BORDER: [0, 2, 3, 4, 5, 6],          // BC, SON, CHIH, COAH, NL, TAMS
    PORTS: [6, 7, 14, 18, 24, 31],       // TAMS, SIN, COL, MICH, VER, QROO
    CUOTA: 40                            // $ sucio por punto de poder de la plaza, por minuto
};

Core.WarX = {
    X() { return State.warx; },
    P() { return State.stats.playTime; },
    recent() { const X = this.X(), t = this.P(); X.recent = X.recent.filter(x => t - x < Config.warx.WINDOW); return X.recent.length; },
    // frentes abiertos: plazas tuyas con vecino enemigo
    fronts() { return Core.War.owned().filter(t => Core.War.neighbors(t.id).some(n => State.territories[n].owner !== 'player')).length; },

    /* ----- costos ----- */
    recruitMult(kind) {
        const W = Core.War;
        return kind === 'sic' ? 1 + W.totalSic() / 4000 : 1 + W.totalElite() / 800;
    },
    payrollMult() { return 1 + 0.04 * this.fronts() + 0.1 * this.recent(); },
    opCost(p) { return Math.round((p.sic * 60 + p.eli * 900) * (1 + 0.25 * this.recent()) * dynMult()); },
    cooldown() { return Config.warx.BASE_CD + Config.warx.CD_PER * this.recent(); },
    readyIn() { return Math.max(0, (this.X().nextAttackAt || 0) - this.P()); },

    // se llama al lanzar cualquier ataque (mapa o panel). false = no se ataca.
    beginAttack(p) {
        const wait = this.readyIn();
        if (wait > 0) { Sfx.error(); UI.notify(`⏳ Tu gente sigue reorganizándose: puedes atacar en ${fmtTime(wait)}. Entre más rápido conquistas, más tardan.`, 'bad'); return false; }
        const cost = this.opCost(p);
        if (!Core.pay('dirty', cost)) { UI.notify(`Este ataque cuesta $${fmt(cost)} sucio (municiones, camionetas y sobornos).`, 'bad'); return false; }
        this.X().nextAttackAt = this.P() + this.cooldown();
        return true;
    },

    /* ----- conquista: sobreextensión y represalias ----- */
    onConquest(id, prevOwner) {
        const X = this.X();
        X.recent.push(this.P());
        const n = this.recent();
        if (n >= 2) Core.Heat.add(4 * (n - 1));
        // entre más rápido avanzas, más seguro es que te respondan
        const chance = clamp(0.25 + 0.2 * (n - 1), 0, 0.95);
        const rid = State.rivals[prevOwner] && !State.rivals[prevOwner].defeated ? prevOwner : Core.Rivals.randomAlive();
        if (rid && Math.random() < chance) {
            const delay = 25 + Math.random() * 35;
            X.retal.push({ at: this.P() + delay, rid, share: clamp(0.22 + 0.06 * n, 0.22, 0.55) });
            if (n >= 3) UI.notify(`⚠️ Avanzas demasiado rápido: ${Config.rivals[rid].name} prepara una represalia contra tu flanco más débil.`, 'bad');
        }
    },
    // la plaza tuya más débil frente a sus vecinos enemigos
    weakFlank(rid) {
        const W = Core.War;
        // si vas sobreextendido (3+ conquistas en 5 min) el periodo de gracia ya no te protege
        const ignoreGrace = this.recent() >= 3 || W.owned().length > 5;
        const list = W.owned().filter(t => t.id !== Config.baseId && !State.incoming.some(i => i.target === t.id) && (ignoreGrace || (t.graceUntil || 0) <= this.P()));
        if (!list.length) return null;
        const score = t => W.defenseOf(t.id) / (1 + W.neighbors(t.id).filter(n => State.territories[n].owner === rid).length * 2 + W.neighbors(t.id).filter(n => State.territories[n].owner !== 'player').length);
        return list.sort((a, b) => score(a) - score(b))[0];
    },
    retaliate(r) {
        if (!State.rivals[r.rid] || State.rivals[r.rid].defeated) return;
        const t = this.weakFlank(r.rid);
        if (!t || State.incoming.length >= 3) { if ((r.tries = (r.tries || 0) + 1) < 4) { r.at = this.P() + 20; this.X().retal.push(r); } return; }
        Core.Rivals.spawnAttack(r.rid, t.id, r.share);
        const inc = State.incoming[State.incoming.length - 1];
        if (inc) inc.retal = true;
        Core.News.add(`${Config.rivals[r.rid].leader} responde: comando armado va sobre ${Config.territories[t.id].name}`, 'bad', true);
        UI.notify(`🔥 REPRESALIA: ${Config.rivals[r.rid].name} va sobre tu flanco débil, ${Config.territories[t.id].name}.`, 'bad');
    },

    /* ----- defender cuesta ----- */
    onDefend(inc, t) {
        const cost = Math.round(inc.power * 25 * dynMult());
        const paid = Math.min(cost, Math.floor(State.money.dirty));
        State.money.dirty -= paid;
        t.unstableUntil = Math.max(t.unstableUntil || 0, this.P() + 45);
        Core.Heat.add(3);
        return paid;
    },

    /* ----- plazas y corredores ----- */
    cuota() {
        const t = this.P();
        return Core.War.owned().reduce((s, x) => {
            let v = Config.territories[x.id].power * Config.warx.CUOTA;
            if ((x.unstableUntil || 0) > t) v *= 0.5;
            if (State.incoming.some(i => i.target === x.id)) v *= 0.3;
            return s + v;
        }, 0) * dynMult();
    },
    ownedOf(list) { return list.filter(i => State.territories[i].owner === 'player').length; },
    // multiplicador de decomiso según quién controla la frontera y los puertos
    corridor(d) {
        if (State.mode === 'libre' && Core.War.owned().length <= 1) return 1;
        if (d === 3 || d === 4) return clamp(1.35 - 0.1 * this.ownedOf(Config.warx.BORDER), 0.8, 1.35);
        if (d >= 5) return clamp(1.3 - 0.08 * this.ownedOf(Config.warx.PORTS), 0.85, 1.3);
        return 1;
    },

    tick() {
        const X = this.X(), t = this.P();
        if (!X) return;
        const due = X.retal.filter(r => r.at <= t);
        X.retal = X.retal.filter(r => r.at > t);
        due.forEach(r => this.retaliate(r));
        if (t >= (X.nextCuota || 0)) {
            X.nextCuota = t + 60;
            const c = Math.floor(this.cuota());
            if (c > 0) { State.money.dirty += c; State.stats.dirtyEarned += c; X.lastCuota = c; }
        }
    },
    html() {
        const r = this.recent(), wait = this.readyIn();
        return `<div class="tiny" style="margin-top:6px; line-height:1.6;">
            ${wait > 0 ? `<span class="red">⏳ Próximo ataque en ${fmtTime(wait)}</span>` : '<span class="green">⚔️ Listos para atacar</span>'}
            · Ritmo: ${r} conquista${r === 1 ? '' : 's'} en 5 min${r >= 2 ? ` <span class="red">(sobreextendido: +${Math.round(10 * r)}% nómina, represalias)</span>` : ''}<br>
            🧾 Cuota de plazas: <b class="gold">$${fmt(Math.floor(this.cuota()))}/min</b> · Frentes abiertos: ${this.fronts()}
            · 🛂 Frontera ${this.ownedOf(Config.warx.BORDER)}/6 · ⚓ Puertos ${this.ownedOf(Config.warx.PORTS)}/6</div>`;
    }
};
