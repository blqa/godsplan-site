/* =========================================================
   FINALES (6 + 1 secreto), LOGROS DE CARRERA (100% / 101%)
   y PERIÓDICO DINÁMICO
   ========================================================= */

/* ---------- LOS FINALES ----------
   Rey de Reyes · El Presidente · Traicionado (forzado por Chuy) · El Fantasma ·
   Emperador Global · Testigo Protegido · ✨ Final Secreto */
const goalsN = arr => [arr.filter(Boolean).length, arr.length];
Config.endings = {
    rey: { icon: '👑', name: 'El Rey de Reyes', why: 'Siempre disponible',
        goal: 'Cumple el Plan de Retiro (menú RETIRO)',
        text: 'No queda nadie arriba de ti.\nSolo falta lo más difícil: desaparecer con todo... y que tu nombre viva para siempre.\n\nJunta $10B offshore, los 32 estados, toda la I+D y las 5 misiones de escape (menú RETIRO).',
        progress: () => [Core.Legacy.goalsMet(), 4] },
    presidente: { icon: '🏛️', name: 'El Presidente', why: 'Necesitas 3 favores con el gobierno',
        avail: () => Core.Saga.favors() >= 3,
        goal: 'Ten La Presidencia (Gabinete Sombra), los 32 estados y $500M limpios',
        text: 'No vas a esconderte. Vas a quedarte.\nLos favores que cobraste estos años se convierten en votos, y los votos en una banda presidencial.\n\nCompra La Presidencia en el Gabinete Sombra, controla el país entero y junta el dinero limpio de la campaña. Después ve a RETIRO.',
        progress: () => goalsN([State.shadow.presidencia, Core.War.owned().length >= Config.territories.length, State.money.clean >= 5e8]) },
    fantasma: { icon: '👻', name: 'El Fantasma', why: 'Nunca te cayó una redada y tu honor no es negativo',
        avail: () => (State.stats.raids || 0) === 0 && State.me.honor >= 0,
        goal: 'Las 5 misiones de escape, $3B offshore y búsqueda por debajo de 20%',
        text: 'Nadie tiene una foto tuya. Nadie sabe tu nombre real.\nEl Fantasma no se retira: simplemente deja de existir.\n\nTermina el Plan de Escape, junta $3B offshore y baja tu búsqueda a menos del 20%. Sin ruido.',
        progress: () => goalsN([Core.Escape.allDone(), State.money.offshore >= 3e9, State.heat < State.heatCap * 0.2]),
        pts: () => 28, cine: 'Una mañana, tu mansión amaneció vacía. Ni ropa, ni papeles, ni huellas.\nCole todavía cree que te tiene ubicado en Sudamérica. Interpol, en Asia. La verdad es que nadie lo sabrá jamás.\n\nEL FANTASMA.' },
    emperador: { icon: '🌎', name: 'Emperador Global', why: 'Necesitas 7 zonas de EL MUNDO',
        avail: () => Core.World.ownedList().length >= 7,
        goal: 'Toma las 13 zonas de EL MUNDO y junta $10B offshore',
        text: 'México se te hizo chico. Tu bandera está en cinco continentes.\n\nConquista todas las zonas del mundo y junta $10B offshore. Después ve a RETIRO.',
        progress: () => goalsN([Core.World.ownedList().length >= Config.world.zones.length, State.money.offshore >= 1e10]),
        pts: () => 40, cine: 'Desde Medellín hasta Sídney, desde Rotterdam hasta Hong Kong, nada se mueve sin tu permiso.\nLos gobiernos ya no te persiguen: negocian contigo.\n\nEL EMPERADOR GLOBAL.' },
    testigo: { icon: '🤝', name: 'Testigo Protegido', why: 'Necesitas haber firmado El Pacto con el Águila',
        avail: () => Core.Saga.flag('pacto') === 'firmado',
        goal: 'Junta $2B offshore, 3 misiones de escape y 60 de influencia en Washington',
        text: 'El Águila te ofrece lo que nadie más puede: una vida nueva.\nA cambio, les entregas todo. Tu red, tus rutas, tus nombres.\n\nJunta $2B offshore, 3 misiones de escape y 60 de influencia. Después ve a RETIRO.',
        progress: () => goalsN([State.money.offshore >= 2e9, Core.Escape.doneCount() >= 3, State.aguila.influence >= 60]),
        pts: () => 12, cine: 'Tienes otro nombre, otra cara y una casa con cerca blanca en Arizona.\nCada mañana, un agente federal te saluda desde la esquina. Te cuidan... y te vigilan.\nTu cártel cayó en una semana. Tú sigues vivo.\n\nTESTIGO PROTEGIDO.' },
    secreto: { icon: '✨', name: 'La Leyenda de Mérida', hidden: true,
        avail: () => Core.Finale.secretReady(),
        pts: () => 60, cine: 'Regresaste a la parcela de Mérida, la de las 3 de la mañana. Chuy te espera con la linterna, más viejo, igual de leal.\nLa Dama mandó flores desde Madrid. Cole está preso. Nadie te debe nada y tú no le debes nada a nadie.\n\nPlantas una última semilla.\n"Todo empieza y termina en Mérida."\n\nLA LEYENDA DE MÉRIDA.' }
};

Core.Finale = {
    end() { return State.saga.ending; },
    def(e) { return Config.endings[e || this.end() || 'rey'] || Config.endings.rey; },
    clues() { return (State.saga.clues || []).length; },
    // El final secreto: decisiones cruzadas + pistas + haber vivido otra dinastía
    secretReady() {
        const S = State.saga;
        return State.mode === 'story' && (State.dynasty || 0) >= 1 && S.chuy.state === 'leal' && S.flags.dama === 'viva'
            && Core.Saga.opCount('colefinal') > 0 && this.clues() >= 3;
    },
    // La Elección con todas las rutas
    eleccion() {
        if (State.saga.ending || Core.Choices.busy()) return;
        const c = State.saga.chuy;
        if (c.state === 'traidor' || c.state === 'despedido') return Core.Saga.traicionado();
        const opts = [], closed = [];
        Object.keys(Config.endings).forEach(k => {
            const E = Config.endings[k];
            const ok = !E.avail || E.avail();
            if (ok) opts.push({ text: E.hidden ? '✨ ???' : `${E.icon} ${E.name}`, style: k === 'rey' ? 'btn-gold' : E.hidden ? 'btn-blue' : 'btn-green', cb: () => k === 'secreto' ? this.secret() : Core.Saga.setEnding(k) });
            else if (!E.hidden) closed.push(`🔒 ${E.icon} ${E.name}: ${E.why}`);
        });
        UI.modal('⚖️ LA ELECCIÓN', `Tienes el dinero, el país y la ruta de salida. ¿Qué vas a ser cuando esto termine?${closed.length ? '\n\nRutas que no construiste:\n' + closed.join('\n') : ''}${this.clues() ? `\n\n🔎 Pistas: ${this.clues()}/3` : ''}`, opts);
    },
    secret() {
        State.saga.ending = 'secreto';
        const E = Config.endings.secreto;
        const pts = Core.Legacy.pointsFor() + E.pts() + Core.Family.legacyBonus();
        Sfx.fanfare();
        UI.modal('✨ LA LEYENDA DE MÉRIDA', `${E.cine}\n\nEncontraste el final secreto.\n+${pts} de Legado.`, [{ text: 'NUEVA DINASTÍA', style: 'btn-gold', cb: () => Core.Legacy.retire(pts, true, 'LA LEYENDA DE MÉRIDA') }]);
    },
    // ganar con fantasma / emperador / testigo
    win(e) {
        const E = Config.endings[e], L = Core.Me.legend(), extreme = L.min !== undefined || L.max !== undefined ? 5 : 0;
        const pts = Core.Legacy.pointsFor() + E.pts() + extreme + Core.Family.legacyBonus();
        Sfx.fanfare();
        UI.modal(`${E.icon} ${E.name.toUpperCase()}`, `${E.cine}\n\nTU LEYENDA: ${L.title}\n+${pts} puntos de Legado.`, [{ text: 'NUEVA DINASTÍA', style: 'btn-gold', cb: () => Core.Legacy.retire(pts, true, E.name.toUpperCase()) }]);
    },
    // al retirarte: se guarda qué final lograste (para logros, ecos y Salón de la Fama)
    record(won, title) {
        let e = null;
        if (State.mode === 'story') { if (won || title === 'TRAICIONADO') e = State.saga.ending || (won ? 'rey' : null); }
        else if (won) e = 'rey';
        if (!e) return;
        Legacy.endings = Array.from(new Set((Legacy.endings || []).concat([e])));
        Core.Achievements.career(['end_' + e]);
    },
    routeHTML() {
        if (State.mode !== 'story') return '';
        const e = this.end();
        if (!e || e === 'rey' || e === 'traicionado' || e === 'secreto') return '';
        const E = this.def(e), [v, max] = E.progress();
        return `<div class="op-card glow"><h3>${E.icon} RUTA: ${E.name.toUpperCase()}</h3><p class="tiny">${E.goal} · <b class="gold">${v}/${max}</b></p></div>`;
    }
};

// La Saga usa estos finales
Object.assign(Core.Saga, {
    eleccion() { Core.Finale.eleccion(); },
    finalProgress() { return Core.Finale.def().progress(); },
    canWin() {
        if (State.mode !== 'story' || !State.saga.ending) return Core.Legacy.goalsMet() >= 4;
        const [v, max] = Core.Finale.def().progress();
        return v >= max;
    }
});
// el último capítulo cambia según la ruta
(() => {
    const fin = Config.story[Config.story.length - 1];
    Object.defineProperty(fin, 'title', { get: () => Core.Finale.def(State.saga && State.saga.ending).name, configurable: true });
    Object.defineProperty(fin, 'goal', { get: () => Core.Finale.def(State.saga && State.saga.ending).goal || '', configurable: true });
    Object.defineProperty(fin, 'text', { get: () => Core.Finale.def(State.saga && State.saga.ending).text || '', configurable: true });
})();

/* ---------- LOGROS DE CARRERA ----------
   Los logros se guardan en tu Legado (cuentan entre dinastías).
   100%: todos los logros (sin el secreto) → Corona de Leyenda (+15% producción y precio para siempre).
   101%: Corona + el Final Secreto → Sello 101%. */
const L_ = () => Legacy.endings || [];
Config.achievements.push(
    { id: 'world_1', name: 'Primer Desembarco', desc: 'Toma una zona de EL MUNDO', check: () => Core.World.ownedList().length >= 1 },
    { id: 'world_all', name: 'Cinco Continentes', hard: true, desc: 'Controla las 13 zonas de EL MUNDO al mismo tiempo', check: () => Core.World.ownedList().length >= Config.world.zones.length },
    { id: 'fortune_1b', name: 'Primer Billón', desc: 'Alcanza el hito de fortuna de $1B', check: () => (State.fortune || []).includes(2) },
    { id: 'fortune_10b', name: 'Diez Billones', hard: true, desc: 'Alcanza el hito de fortuna de $10B', check: () => (State.fortune || []).includes(5) },
    { id: 'tier_max', name: 'Cártel Global', hard: true, desc: 'Lleva una línea de producción a 25 laboratorios', check: () => Config.productKeys.some(k => (State.labs[k] || 0) >= 25) },
    { id: 'azul', name: 'Química Pura', desc: 'Produce 1,000 kg de Cristal Azul', check: () => (State.stats.made_azul || 0) >= 1000 },
    { id: 'golpe_perfect', name: 'Plan Perfecto', desc: 'Gana un golpe con inteligencia, equipo táctico y el teniente ideal al mando', check: () => (State.stats.perfectGolpes || 0) >= 1 },
    { id: 'golpes_15', name: 'Profesional', desc: 'Completa 15 golpes', check: () => (State.golpes.done || 0) >= 15 },
    { id: 'once_all', name: 'Coleccionista', hard: true, desc: 'Completa los golpes únicos: el expediente de Cole y la bóveda de Don Aurelio', check: () => !!(State.golpes.once && State.golpes.once.expediente && State.golpes.once.boveda) },
    { id: 'credit_max', name: 'Compadre de Don Usura', desc: 'Llega al nivel máximo de historial crediticio', check: () => Core.Finance.credit().lvl >= 4 },
    { id: 'wall_50', name: 'La Muralla', hard: true, desc: 'Rechaza 50 ataques', check: () => State.stats.defended >= 50 },
    { id: 'blitz', name: 'Blitzkrieg', hard: true, desc: 'Conquista 5 estados en 5 minutos de juego (y aguanta las represalias)', check: () => Core.WarX.recent() >= 5 },
    { id: 'favors_4', name: 'Amigo del Poder', desc: 'Junta 4 favores con el gobierno', check: () => Core.Saga.favors() >= 4 },
    { id: 'cole', name: 'Se Acabó, Cole', desc: 'Gana la Emboscada a Cole', check: () => Core.Saga.opCount('colefinal') > 0 },
    { id: 'clues', name: 'Detective', hard: true, desc: 'Encuentra las 3 pistas escondidas', check: () => Core.Finale.clues() >= 3 },
    { id: 'dynasty_3', name: 'Tercera Generación', desc: 'Llega a la Dinastía III', check: () => (State.dynasty || 0) >= 2 },
    { id: 'end_rey', name: 'Final: El Rey de Reyes', hard: true, career: true, desc: 'Retírate como el Rey de Reyes', check: () => L_().includes('rey') },
    { id: 'end_presidente', name: 'Final: El Presidente', hard: true, career: true, desc: 'Termina como Presidente', check: () => L_().includes('presidente') },
    { id: 'end_traicionado', name: 'Final: Traicionado', hard: true, career: true, desc: 'Deja que Chuy te entregue', check: () => L_().includes('traicionado') },
    { id: 'end_fantasma', name: 'Final: El Fantasma', hard: true, career: true, desc: 'Termina como El Fantasma', check: () => L_().includes('fantasma') },
    { id: 'end_emperador', name: 'Final: Emperador Global', hard: true, career: true, desc: 'Termina como Emperador Global', check: () => L_().includes('emperador') },
    { id: 'end_testigo', name: 'Final: Testigo Protegido', hard: true, career: true, desc: 'Termina como Testigo Protegido', check: () => L_().includes('testigo') },
    { id: 'all_endings', name: 'Todas las Caras del Patrón', hard: true, career: true, desc: 'Consigue los 6 finales', check: () => ['rey', 'presidente', 'traicionado', 'fantasma', 'emperador', 'testigo'].every(e => L_().includes(e)) },
    { id: 'end_secreto', name: '???', secret: true, career: true, desc: 'Todo empieza y termina en Mérida.', check: () => L_().includes('secreto') }
);
Object.assign(Core.Achievements, {
    L() { return Legacy.ach || (Legacy.ach = []); },
    has(id) { return this.L().includes(id) || State.achievements.includes(id); },
    // los que cuentan para el 100% (todo menos el secreto)
    countable() { return Config.achievements.filter(a => !a.secret); },
    pct() { const c = this.countable(); return Math.floor(c.filter(a => this.has(a.id)).length / c.length * 100); },
    saveL() { try { localStorage.setItem(LEGACY_KEY, JSON.stringify(Legacy)); } catch (e) { } },
    career(ids) {
        let ch = false;
        ids.forEach(id => { if (!this.L().includes(id)) { this.L().push(id); ch = true; } });
        if (ch) { this.crownCheck(); this.saveL(); }
    },
    crownCheck() {
        if (!Legacy.crown && this.countable().every(a => this.L().includes(a.id))) {
            Legacy.crown = true;
            UI.modal('👑 CORONA DE LEYENDA', 'Conseguiste el 100% de los logros.\n\nTu nombre queda grabado como LEYENDA ABSOLUTA: +15% producción y precio de venta en todas tus dinastías.\n\nDicen que hay algo más allá del 100%...', [{ text: 'INMORTAL', style: 'btn-gold', cb: () => { } }]);
        }
        if (Legacy.crown && !Legacy.seal101 && this.L().includes('end_secreto')) {
            Legacy.seal101 = true;
            UI.modal('✨ SELLO 101%', 'Fuiste más allá del 100%: Corona de Leyenda y el Final Secreto.\nEn Mérida hay una placa con tu nombre que nadie sabe quién puso.', [{ text: '101%', style: 'btn-gold', cb: () => { } }]);
        }
    },
    check() {
        Config.achievements.forEach(a => {
            if (State.achievements.includes(a.id)) return;
            let ok = false;
            try { ok = !!a.check(); } catch (e) { ok = false; }
            if (!ok) return;
            State.achievements.push(a.id);
            if (!this.L().includes(a.id)) { this.L().push(a.id); this.crownCheck(); this.saveL(); }
            Sfx.levelup();
            UI.notify(`🏆 LOGRO${a.hard ? ' DIFÍCIL' : ''}: ${a.name}`, 'event');
            if (isVisible('achievements')) this.render();
        });
    },
    render() {
        const c = this.countable(), got = c.filter(a => this.has(a.id)).length;
        setText('ach-counter', `${got} / ${c.length} · ${Legacy.seal101 ? '101%' : this.pct() + '%'}${Legacy.crown ? ' 👑' : ''}`);
        const top = `<div class="op-card ${Legacy.crown ? 'glow' : ''}" style="grid-column:1/-1; padding:12px;">
            <b class="gold">${Legacy.seal101 ? '✨ SELLO 101%' : Legacy.crown ? '👑 CORONA DE LEYENDA' : `🎯 Carrera: ${this.pct()}%`}</b>
            <div class="tiny muted">Los logros cuentan entre dinastías. Al 100% ganas la Corona de Leyenda (+15% producción y precio para siempre). Y dicen que existe un 101%...</div></div>`;
        $('achievements-list').innerHTML = top + Config.achievements.map(a => {
            const ok = this.has(a.id), run = State.achievements.includes(a.id);
            if (a.secret && !ok) return `<div class="op-card locked" style="padding:12px;"><b>🔒 ???</b><div class="tiny muted">${Core.Finale.clues() ? a.desc : 'Secreto.'}</div></div>`;
            return `<div class="op-card ${ok ? 'glow' : 'locked'}" style="padding:12px;">
                <b class="${ok ? 'gold' : ''}">${ok ? '🏆' : '🔒'} ${a.name}${a.hard ? ' 💀' : ''}</b>
                <div class="tiny muted">${a.desc}${ok && !run ? ' · (dinastía anterior)' : ''}</div></div>`;
        }).join('');
    }
});

/* ---------- PERIÓDICO DINÁMICO ----------
   - No repite titulares (ni la misma plantilla con otros números) en las últimas ~60 notas
   - Titulares según lo que pasa en tu partida
   - Pistas ocasionales (clic en 🔎) hacia el final secreto */
(() => {
    const N = Core.News, add0 = N.add.bind(N);
    const key = t => t.toLowerCase().replace(/[\d$.,%]+/g, '#').replace(/\s+/g, ' ').trim();
    N.add = function (text, type = '', big = false, extra) {
        const filled = Core.Me.fill(text);
        State.newsHist = State.newsHist || [];
        const k = key(filled);
        if (!big && State.newsHist.includes(k)) return;
        State.newsHist.unshift(k); State.newsHist = State.newsHist.slice(0, 60);
        const before = State.news.length && State.news[0];
        add0(text, type, big);
        if (extra && State.news[0] && State.news[0] !== before) Object.assign(State.news[0], extra);
    };
    N.flavor = function () { if (Math.random() < 0.08) { const opts = Config.flavorNews.filter(t => !(State.newsHist || []).includes(key(Core.Me.fill(t)))); if (opts.length) this.add(pick(opts)); } };
    const render0 = N.render.bind(N);
    N.render = function () {
        render0();
        const items = document.querySelectorAll('#news-list .np-item');
        State.news.forEach((n, i) => {
            if (!n.clue || !items[i]) return;
            const found = (State.saga.clues || []).includes(n.clue);
            items[i].style.cursor = found ? '' : 'pointer';
            items[i].querySelector('h4').textContent = (found ? '✔ ' : '🔎 ') + n.text;
            if (!found) items[i].onclick = () => Core.Press.findClue(n.clue);
        });
    };
})();

Core.Press = {
    findClue(id) {
        Core.Golpes.clue(id);
        Sfx.levelup();
        UI.notify(`🔎 Encontraste una pista (${Core.Finale.clues()}/3). "Todo empieza y termina en Mérida."`, 'event');
        Core.News.render();
    },
    // titulares según el estado real de la partida
    pool() {
        const S = State, out = [], a = Core.Me.alias();
        const heat = S.heat / S.heatCap;
        if (heat > 0.7) out.push(['Gobierno federal promete "mano dura" tras ola de violencia', 'bad'], [`Retenes en todas las carreteras: buscan al llamado "${a}"`, 'bad']);
        if (heat < 0.15) out.push(['Temporada tranquila: baja la violencia en el país', '']);
        const rec = Core.WarX.recent();
        if (rec >= 3) out.push([`Analistas: el avance de "${a}" es demasiado rápido para sostenerse`, 'bad'], ['Cárteles rivales se reagrupan en la sierra; temen contraofensiva', 'bad']);
        if (S.warx.retal.length) out.push(['Informantes advierten de una represalia inminente', 'bad']);
        if ((S.golpes.watchedUntil || 0) > S.stats.playTime) out.push(['Fuente anónima filtra planes de un grupo criminal a la policía', 'bad']);
        if (S.loan && S.loan.late) out.push(['Prestamistas del bajo mundo cobran a balazos', 'bad']);
        const owned = Core.War.owned().length;
        if (owned >= 16 && owned < 32) out.push([`"${a}" controla ya ${owned} de los 32 estados`, 'bad']);
        if (S.world && S.world.open) out.push(['Interpol crea grupo especial contra la expansión de cárteles mexicanos', 'bad'], [`Puertos europeos reportan récord de cocaína incautada`, '']);
        const w = Core.Fortune.wealth(), next = FORTUNE.find((f, i) => !(S.fortune || []).includes(i));
        if (next && w > next.at * 0.8) out.push([`Revistas financieras calculan que "${a}" está a punto de superar los $${fmt(next.at)}`, '']);
        if (S.mode === 'story') {
            const sg = S.saga;
            if (sg.chuy.state === 'activo' && sg.chuy.trust < 45) out.push(['En la colonia dicen que el compadre del jefe anda resentido', 'bad']);
            if (sg.flags.dama === 'viva') out.push(['Vista en Madrid: una mujer elegante que dicen fue jefa de Los Zetaz', '']);
            if (S.story.chapter >= Config.chapterIdx('cole') && !Core.Saga.opCount('colefinal')) out.push(['El agente Daniel Cole, de la DEA, recibe una condecoración por su "persistencia"', '']);
            if (sg.sanc && sg.sanc.target) out.push(['El Tesoro de EE.UU. prepara nuevas sanciones financieras', 'bad']);
            if (S.dynasty > 0) out.push([`Historiadores comparan al nuevo jefe con su antecesor, la ${dynastyName(S.dynasty - 1)}`, '']);
        }
        return out;
    },
    // pistas: una en el Acto IV, otra solo en dinastías posteriores
    clueNews() {
        const S = State, have = S.saga.clues || [];
        if (S.mode !== 'story') return null;
        if (!have.includes('cronica') && S.story.chapter >= Config.chapterIdx('gabinete') && Math.random() < 0.15)
            return ['Crónica: un viejo campesino de Mérida asegura que "el patrón siempre regresa a su parcela"', 'cronica'];
        if (!have.includes('dinastia') && (S.dynasty || 0) >= 1 && S.story.chapter >= Config.chapterIdx('trato') && Math.random() < 0.15)
            return ['Esquela anónima en Mérida: "Al que empezó con dos mulas. La linterna sigue prendida."', 'dinastia'];
        return null;
    },
    tick() {
        if (Math.random() > 0.035) return;
        const clue = this.clueNews();
        if (clue && !State.news.some(n => n.clue === clue[1])) return Core.News.add(clue[0], '', true, { clue: clue[1] });
        const pool = this.pool();
        if (pool.length) { const [t, type] = pick(pool); Core.News.add(t, type); }
    }
};

/* ---------- ecos de los finales nuevos en la siguiente dinastía ---------- */
(() => {
    const echo0 = Core.Saga.echo.bind(Core.Saga);
    Core.Saga.echo = function () {
        const E = Legacy.echo, had = State.saga.flags.echo;
        echo0();
        if (!E || !State.dynasty || had) return;
        const extra = {
            fantasma: ['👻 Nadie sabe qué pasó con tu antecesor. Los cárteles le tienen miedo a lo que no ven: −10% poder rival.', () => Core.Rivals.alive().forEach(id => State.rivals[id].power = Math.round(State.rivals[id].power * 0.9))],
            emperador: ['🌎 Tu antecesor dejó contactos en cinco continentes: +$5M limpios para empezar.', () => State.money.clean += 5e6],
            testigo: ['🤝 Tu antecesor cantó ante la DEA. Washington te ve con buenos ojos... y los cárteles con desconfianza (+15% poder rival).', () => { State.aguila.attention = 0; Core.Rivals.alive().forEach(id => State.rivals[id].power = Math.round(State.rivals[id].power * 1.15)); }],
            secreto: ['✨ En Mérida dicen que la linterna de la parcela nunca se apaga. Chuy empieza con confianza total.', () => Core.Saga.chuy(40)]
        }[E.ending];
        if (extra) { extra[1](); Core.Saga.queue('📜 ECOS DE TU ÚLTIMO FINAL', extra[0]); }
    };
})();
