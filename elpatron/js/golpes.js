/* =========================================================
   GOLPES: misiones especiales con planeación
   Mandas un equipo (sicarios + élite), se planea durante un tiempo y luego
   se resuelve: entre más fuerza mandes, más probabilidad de éxito.
   Un golpe a la vez; cada uno tiene tiempo de espera para repetirse.
   ========================================================= */
Config.golpes = [
    { id: 'tren', purpose: 'recurso', role: 'Químico', icon: '🚂', name: 'Asaltar a La Bestia', sic: 30, eli: 0, secs: 60, diff: 60, cd: 420, heat: 10,
      desc: 'El tren de carga trae químicos de Lázaro Cárdenas. Nadie lo cuida de noche.',
      reward: s => { const c = 3000 * s; State.inv.chems += c; const d = 40000 * s; State.money.dirty += d; return `+${fmt(c)} L de químicos y $${fmt(d)} sucios.`; } },
    { id: 'valores', purpose: 'botin', role: 'Contador', icon: '🚚', name: 'Camión de valores', sic: 50, eli: 2, secs: 90, diff: 110, cd: 600, heat: 25,
      desc: 'Un blindado sale del aeropuerto con la nómina de una minera.',
      reward: s => { const d = 150000 * s; State.money.dirty += d; return `$${fmt(d)} sucios en billetes nuevecitos.`; } },
    { id: 'avion', purpose: 'recurso', role: 'Mecánico', icon: '✈️', name: 'Robar una avioneta', sic: 25, eli: 5, secs: 90, diff: 130, cd: 900, heat: 15,
      desc: 'En el aeródromo de Toluca hay una avioneta que nadie va a extrañar.',
      reward: () => { const v = Config.vehicles.find(x => x.name === 'Avioneta'); State.fleet.push({ uid: State.nextUid++, type: v.id, name: 'La Robada ' + State.nextUid, hp: 100, km: 0, insured: false }); Core.Assets.renderFleet && Core.Assets.renderFleet(); return 'Una Avioneta nueva para tu flota (600 kg, gratis).'; } },
    { id: 'ejercito', purpose: 'estrategico', role: 'Comandante', icon: '🪖', name: 'Convoy del ejército', sic: 80, eli: 15, secs: 150, diff: 320, cd: 1200, heat: 35,
      desc: 'Un convoy con armamento nuevo va de la Ciudad de México a la frontera.',
      reward: () => { State.weaponsLvl++; return `Tu armamento sube a nivel ${State.weaponsLvl} sin pagar un peso.`; } },
    { id: 'contador', purpose: 'estrategico', role: 'Contador', icon: '💼', name: 'Secuestrar al contador de un rival', sic: 40, eli: 10, secs: 120, diff: 240, cd: 900, heat: 20, req: () => Core.Rivals.alive().length > 0,
      desc: 'Él sabe dónde guarda el dinero su jefe. Y lo va a decir.',
      reward: () => { const rid = pick(Core.Rivals.alive()), R = State.rivals[rid]; const d = Math.floor(R.power * 3000); R.power = Math.round(R.power * 0.75); State.money.dirty += d; return `Vaciaste una caja fuerte de ${Config.rivals[rid].name}: $${fmt(d)} sucios y su poder baja 25%.`; } },
    { id: 'carcel', purpose: 'personaje', role: 'Relacionista', icon: '⛓️', name: 'Fuga de Puente Grande', sic: 120, eli: 20, secs: 210, diff: 450, cd: 1800, heat: 40,
      desc: 'Adentro está "El Ingeniero", un genio que hizo túneles para medio país. Sácalo y trabajará para ti.',
      reward: () => {
          if (State.lieutenants.length >= 10) { State.lieutenants.forEach(l => l.xp += 300); return 'No había lugar para él, pero tus tenientes aprendieron de la fuga: +300 experiencia a todos.'; }
          const roles = Object.keys(Config.roles);
          State.lieutenants.push({ id: State.nextLtId++, name: 'El Ingeniero', role: pick(roles), trait: 'Genio', level: 3, xp: Config.ltLevels[2], loyalty: 100, active: Core.HR.activeCount() < 6 });
          Core.HR.render(); Core.Logistics.updateUI();
          return 'El Ingeniero se une a tu organización: teniente nivel 3, rasgo Genio, lealtad total.';
      } },
    { id: 'aduana', purpose: 'estrategico', role: 'Relacionista', icon: '🛃', name: 'Comprar la aduana de Manzanillo', sic: 40, eli: 8, secs: 120, diff: 260, cd: 1500, heat: 15,
      desc: 'El jefe de la aduana tiene deudas de juego. Con presión y dinero, tus contenedores pasan sin revisión.',
      reward: () => { State.golpes.buffs.aduana = State.stats.playTime + 1200; return 'Durante 20 minutos de juego, tus rutas largas e internacionales tienen −30% de decomisos.'; } },
    { id: 'arsenal', purpose: 'recurso', role: 'Comandante', icon: '💥', name: 'Asaltar el arsenal de la SEDENA', sic: 150, eli: 30, secs: 180, diff: 600, cd: 1800, heat: 45, req: () => Core.War.owned().length >= 8,
      desc: 'Un depósito militar en el Bajío guarda blindados que nadie ha contado en años.',
      reward: () => { State.military[6] += 2; return '+2 tanques T-90 en tu reserva (despliégalos en GUERRA).'; } },
    { id: 'expediente', purpose: 'personaje', role: 'Relacionista', icon: '🗂️', name: 'Robar el expediente de Cole', sic: 30, eli: 25, secs: 150, diff: 700, cd: 2400, heat: 30, once: true,
      req: () => State.mode !== 'story' || State.story.chapter >= Config.chapterIdx('cole'),
      desc: 'El Agente Cole guarda en una oficina de El Paso todo lo que sabe de ti. Si lo tienes tú, ya no lo tiene él.',
      reward: () => { State.saga.flags.coleFile = true; State.escape.fbi = Math.max(0, State.escape.fbi - 15); return 'Tienes el expediente de Cole: −15 cacería del FBI y +10% de probabilidad en la Emboscada a Cole.'; } },
    { id: 'boveda', purpose: 'personaje', role: 'Contador', icon: '🗝️', name: 'La bóveda de Don Aurelio', sic: 100, eli: 40, secs: 240, diff: 900, cd: 3000, heat: 35, once: true,
      req: () => State.rivals.serrana && State.rivals.serrana.defeated,
      desc: 'Dicen que Don Aurelio escondió en la sierra algo más valioso que el oro. Nadie ha regresado de buscarlo.',
      reward: s => { const d = Math.round(2000000 * s); State.money.dirty += d; Core.Golpes.clue('boveda'); return `$${fmt(d)} sucios en lingotes... y una libreta con una frase subrayada: "Todo empieza y termina en Mérida".`; } }
];

Config.golpePurpose = {
    botin: { icon: '💰', name: 'Botín' }, recurso: { icon: '⚙️', name: 'Recurso' },
    estrategico: { icon: '🗺️', name: 'Estratégico' }, personaje: { icon: '👤', name: 'Historia / Final' }
};
Core.Golpes = {
    G() { const G = State.golpes; G.prep = G.prep || {}; G.buffs = G.buffs || {}; G.once = G.once || {}; return G; },
    // los golpes se hacen más difíciles conforme avanzas
    scale() { return (1 + 0.5 * Core.War.weight()) * dynMult(); },
    diff(g) { return Math.round(g.diff * this.scale()); },
    ready(g) { return (this.G().cd[g.id] || 0) <= State.stats.playTime; },
    crew(g) { const m = this.G().mult[g.id] || 1; return { sic: g.sic * m, eli: g.eli * m }; },
    setMult(id, v) { this.G().mult[id] = +v; this.render(); },
    prep(id) { const P = this.G().prep; return P[id] || (P[id] = { intel: false, gear: false, lt: null }); },
    setPrep(id, k, v) { const p = this.prep(id); p[k] = k === 'lt' ? (v === '' ? null : +v) : !!v; this.render(); },
    intelCost(g) { return Math.round(this.diff(g) * 400); },
    gearCost(g) { return Math.round(this.diff(g) * 250); },
    leader(g) { const p = this.prep(g.id); return p.lt !== null ? State.lieutenants.find(l => l.id === p.lt && !l.onMission) : null; },
    // probabilidad: fuerza contra dificultad + preparación − vigilancia
    chance(g) {
        const c = this.crew(g), p = this.prep(g.id), L = this.leader(g);
        let ch = Core.War.chance(Core.War.power(c.sic, c.eli), this.diff(g));
        if (p.intel) ch += 0.12;
        if (p.gear) ch += 0.1;
        if (L) ch += 0.03 * L.level + (L.role === g.role ? 0.06 : 0);
        if ((this.G().watchedUntil || 0) > State.stats.playTime) ch -= 0.1;
        return clamp(ch, 0.02, 0.97);
    },
    clue(id) { const S = State.saga; S.clues = S.clues || []; if (!S.clues.includes(id)) S.clues.push(id); },

    start(id) {
        const g = Config.golpes.find(x => x.id === id), G = this.G();
        if (G.active) return UI.notify('Ya tienes un golpe en marcha.', 'bad');
        if (!this.ready(g) || (g.once && G.once[g.id])) return;
        if (g.req && !g.req()) return UI.notify('Este golpe todavía no está disponible.', 'bad');
        const c = this.crew(g), p = this.prep(id), L = this.leader(g);
        if (State.army < c.sic || State.elite < c.eli) return UI.notify(`Necesitas ${fmt(c.sic)} sicarios y ${fmt(c.eli)} de élite libres en la reserva.`, 'bad');
        const dirty = p.intel ? this.intelCost(g) : 0, clean = p.gear ? this.gearCost(g) : 0;
        if (State.money.dirty < dirty || State.money.clean < clean) return UI.notify(`La preparación cuesta $${fmt(dirty)} sucio${clean ? ` y $${fmt(clean)} limpio` : ''}.`, 'bad');
        State.money.dirty -= dirty; State.money.clean -= clean;
        State.army -= c.sic; State.elite -= c.eli;
        if (L) L.onMission = true;
        G.active = { id, sic: c.sic, eli: c.eli, left: g.secs, total: g.secs, chance: this.chance(g), intel: p.intel, gear: p.gear, lt: L ? L.id : null };
        Sfx.click();
        UI.notify(`${g.icon} Empezó la planeación: ${g.name} (${fmtTime(g.secs)}).`);
        this.render();
    },
    // si sale mal, algo se complica
    complication(g, A) {
        const out = [];
        const L = A.lt !== null ? State.lieutenants.find(l => l.id === A.lt) : null;
        const r = Math.random();
        if (L && r < 0.3) {
            if (L.chuy) { L.loyalty = Math.max(0, L.loyalty - 30); Core.Saga.chuy(-10); out.push(`${L.name} escapó de milagro y te culpa a ti (−lealtad, −confianza).`); }
            else { State.lieutenants = State.lieutenants.filter(x => x.id !== L.id); Core.HR.render(); out.push(`🚔 Detuvieron a ${L.name}, tu teniente al mando.`); }
        } else if (r < 0.6) {
            const rid = Core.Rivals.randomAlive();
            if (rid) { State.warx.retal.push({ at: State.stats.playTime + 30, rid, share: 0.3 }); out.push(`🔥 ${Config.rivals[rid].name} se enteró y va a cobrártela en una de tus plazas.`); }
            else { Core.Heat.add(15); out.push('🚨 Las autoridades pusieron retenes en todo el estado (+15 búsqueda).'); }
        } else {
            this.G().watchedUntil = State.stats.playTime + 900;
            out.push('👁️ Hay un informante: tus próximos golpes tienen −10% de probabilidad por 15 minutos.');
        }
        return out.join('\n');
    },
    // cada 3 segundos
    tick() {
        const A = this.G().active;
        if (!A) return;
        A.left -= 3;
        if (A.left > 0) { if (UI.current === 'golpes') this.render(); return; }
        const g = Config.golpes.find(x => x.id === A.id), G = this.G();
        G.active = null;
        G.cd[g.id] = State.stats.playTime + g.cd;
        const ok = Math.random() < A.chance;
        const gearM = A.gear ? 0.5 : 1;
        const sicLost = Math.floor(A.sic * (ok ? 0.05 : 0.3) * Math.random() * gearM);
        let eliLost = 0; for (let i = 0; i < A.eli; i++) if (Math.random() < (ok ? 0.02 : 0.12) * gearM) eliLost++;
        State.army += A.sic - sicLost; State.elite += A.eli - eliLost;
        Core.Heat.add((ok ? g.heat : g.heat * 1.5) * (A.intel ? 0.7 : 1));
        const L = A.lt !== null && A.lt !== undefined ? State.lieutenants.find(l => l.id === A.lt) : null;
        if (L) { L.onMission = false; if (ok) L.xp += 120; }
        const loss = sicLost || eliLost ? `\nBajas: ${sicLost} sicarios${eliLost ? ` y ${eliLost} de élite` : ''}.` : '\nSin bajas.';
        if (ok) {
            const txt = g.reward(Core.Golpes.scale());
            G.done = (G.done || 0) + 1;
            if (g.once) G.once[g.id] = true;
            if (A.intel && A.gear && L && L.role === g.role) State.stats.perfectGolpes = (State.stats.perfectGolpes || 0) + 1;
            Sfx.fanfare();
            Core.News.add(`Golpe espectacular: "${g.name}". Autoridades sin pistas`, 'bad', true);
            UI.modal(`${g.icon} GOLPE EXITOSO`, `${g.name}\n\n${txt}${loss}`, [{ text: 'LIMPIO', style: 'btn-gold', cb: () => { } }]);
        } else {
            Sfx.error();
            Core.News.add(`Frustran asalto: "${g.name}" termina en balacera`, 'bad');
            const comp = this.complication(g, A);
            UI.modal(`${g.icon} EL GOLPE SALIÓ MAL`, `${g.name}\n\nAlguien les avisó. Tu gente tuvo que huir con las manos vacías.${loss}\n\n${comp}`, [{ text: 'MALDITA SEA', style: 'btn-red', cb: () => { } }]);
        }
        UI.setBadge('golpes', '!');
        this.render();
    },

    render() {
        const wrap = $('golpes-wrap');
        if (!wrap) return;
        UI.setBadge('golpes', null);
        const A = this.G().active;
        let html = '';
        if (A) {
            const g = Config.golpes.find(x => x.id === A.id);
            html += `<div class="op-card glow" style="border-color:var(--gold)"><h3>${g.icon} EN MARCHA: ${g.name.toUpperCase()}</h3>
                <div class="status-row"><span>${fmt(A.sic)} sicarios + ${fmt(A.eli)} élite · probabilidad ${Math.round(A.chance * 100)}%</span><span class="gold">${fmtTime(A.left)}</span></div>
                <div class="progress-line" style="height:8px;"><div class="progress-active" style="width:${100 - A.left / A.total * 100}%"></div></div></div>`;
        }
        html += `<p class="muted tiny" style="margin:10px 0;">Cada golpe tiene un propósito (💰 botín, ⚙️ recurso, 🗺️ estratégico o 👤 historia). Prepáralo: inteligencia, equipo táctico y un teniente al mando suben la probabilidad. Si sale mal, hay complicaciones: detienen a tu teniente, te cae una represalia o queda un informante. Libres ahora: ${fmt(State.army)} sicarios y ${fmt(State.elite)} élite. Hechos: ${this.G().done || 0}.</p><div class="grid-cards">`;
        html += Config.golpes.map(g => {
            const ready = this.ready(g), c = this.crew(g), ch = this.chance(g), m = this.G().mult[g.id] || 1;
            const avail = !g.req || g.req();
            const col = ch >= 0.75 ? 'green' : ch >= 0.45 ? 'gold' : 'red';
            const P = Config.golpePurpose[g.purpose] || Config.golpePurpose.botin, p = this.prep(g.id);
            const done = g.once && this.G().once[g.id];
            const lts = State.lieutenants.filter(l => !l.onMission);
            return `<div class="op-card ${avail && !done ? '' : 'locked'}">
                <h3>${g.icon} ${g.name.toUpperCase()}</h3>
                <div class="tiny"><span class="sg-kind ${g.purpose === 'personaje' ? 'hito' : ''}">${P.icon} ${P.name}</span>${g.once ? ' <span class="sg-kind">⭐ ÚNICO</span>' : ''}</div>
                <p class="tiny muted">${g.desc}</p>
                <div class="status-row tiny"><span>Dificultad</span><span>${fmt(this.diff(g))}</span></div>
                <div class="status-row tiny"><span>Equipo</span><span>${fmt(c.sic)} sicarios${c.eli ? ' + ' + fmt(c.eli) + ' élite' : ''}</span></div>
                <select onchange="Core.Golpes.setMult('${g.id}', this.value)">${[1, 2, 3, 5].map(x => `<option value="${x}" ${m === x ? 'selected' : ''}>Equipo x${x}</option>`).join('')}</select>
                <div class="tiny" style="margin:6px 0; line-height:1.7;">
                    <label><input type="checkbox" ${p.intel ? 'checked' : ''} onchange="Core.Golpes.setPrep('${g.id}','intel',this.checked)"> 🔭 Inteligencia ($${fmt(this.intelCost(g))} sucio): +12%, −30% búsqueda</label><br>
                    <label><input type="checkbox" ${p.gear ? 'checked' : ''} onchange="Core.Golpes.setPrep('${g.id}','gear',this.checked)"> 🛡️ Equipo táctico ($${fmt(this.gearCost(g))} limpio): +10%, mitad de bajas</label><br>
                    👤 Al mando: <select onchange="Core.Golpes.setPrep('${g.id}','lt',this.value)" style="width:auto;"><option value="">Nadie</option>${lts.map(l => `<option value="${l.id}" ${p.lt === l.id ? 'selected' : ''}>${l.name} (${l.role} nv${l.level})${l.role === g.role ? ' ★' : ''}</option>`).join('')}</select>
                    <span class="muted">(+3%/nivel, ★ ${g.role} +6%)</span>
                </div>
                <div class="status-row tiny"><span>Probabilidad</span><span class="${col}">${Math.round(ch * 100)}%${(this.G().watchedUntil || 0) > State.stats.playTime ? ' 👁️ vigilado' : ''}</span></div>
                ${done ? '<div class="tiny gold">✔ Ya lo hiciste.</div>' : !avail ? '<div class="tiny muted">Todavía no está disponible.</div>' : !ready ? `<div class="tiny muted" style="margin-top:6px;">⏳ Se puede repetir en ${fmtTime(this.G().cd[g.id] - State.stats.playTime)}</div>`
                    : `<button class="action-btn btn-red" onclick="Core.Golpes.start('${g.id}')" ${A ? 'disabled' : ''}>${A ? 'OTRO GOLPE EN MARCHA' : `PLANEAR · ${fmtTime(g.secs)}`}</button>`}
            </div>`;
        }).join('') + '</div>';
        setHTML('golpes-wrap', html);
    }
};
