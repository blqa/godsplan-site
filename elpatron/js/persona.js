/* =========================================================
   TU PERSONAJE Y LAS DECISIONES DE LA HISTORIA
   - Al empezar eliges apodo, nombre del cártel, emblema y color
   - En varios capítulos tomas decisiones: honor (+) o terror (−)
   - Al retirarte, tus decisiones definen tu leyenda
   ========================================================= */
Config.me = {
    emblems: ['🦂', '🐍', '🦅', '🐺', '💀', '👑', '🐆', '🌵', '🃏', '🔥'],
    colors: ['#c5a059', '#3fbf6f', '#3aa0ff', '#e8e8e8', '#ff5fa2', '#2ad4c4'],
    aliasIdeas: ['El Patrón', 'El Señor de los Cielos', 'El Fantasma', 'La Patrona', 'El Licenciado', 'El Tigre del Sureste', 'El Jaguar', 'La Jefa'],
    cartelIdeas: ['Cártel del Sureste', 'Los Jaguares', 'Cártel Maya', 'La Nueva Hermandad', 'Cártel de la Península', 'Los Intocables'],
    // Leyendas según tus decisiones
    legends: [
        { min: 3, title: 'EL PADRINO DEL PUEBLO', text: 'El pueblo te canta corridos y te esconde cuando llegan los soldados. Nunca fuiste un santo, pero fuiste SU patrón.' },
        { max: -3, title: 'EL CARNICERO', text: 'Tu nombre todavía se dice en voz baja. Nadie te quiso: todos te temieron. Y eso, en este negocio, también es una forma de respeto.' },
        { title: 'EL FANTASMA', text: 'Unos dicen que fuiste generoso, otros que fuiste cruel. La verdad es que nadie supo nunca quién eras. Así se escapa un rey.' }
    ]
};

/* ----- Decisiones de la historia -----
   atId: sale al LLEGAR a ese capítulo (decisiones chicas, suman Honor/Terror).
   end:  sale al CUMPLIR el objetivo de ese capítulo (hitos); el capítulo no avanza hasta decidir.
   req:  variante según cómo vas (por ejemplo, si Chuy te es leal o no).
   favor: true = esa opción suma un Favor con el gobierno (contador oculto del final El Presidente). */
const SG = () => Core.Saga;
Config.choices = [
    {
        atId: 'lavado', title: '🧒 EL NIÑO DEL BARRIO',
        text: () => `Un niño de la colonia te vio cargando la mula a las 3 de la mañana. Se te quedó viendo sin decir nada.\n\n¿Qué hace ${Core.Me.alias()}?`,
        a: { text: 'Regalarle una bici y $500', fx: () => { State.money.dirty = Math.max(0, State.money.dirty - 500); SG().chuy(5); return 'El niño ahora te avisa cuando pasa la patrulla. El barrio empieza a quererte.\nChuy sonríe: "Así se hace, compadre".'; }, honor: 1 },
        b: { text: 'Asustarlo para que no hable', fx: () => { Core.Heat.add(5); return 'El niño no volvió a salir de su casa. En el barrio ya saben que contigo no se juega.'; }, honor: -1 }
    },
    {
        end: 'soplon', title: '🐀 EL SOPLÓN',
        text: () => { const l = SG().thief(); Core.Choices.ctx = l ? l.id : null; return `Era ${l ? l.name + ', tu ' + l.role : 'uno de tus halcones'}. Le pasaba tus horarios a la policía por $${fmt(Math.max(2000, State.money.dirty * 0.1))} a la semana.\nChuy lo trae de rodillas: "Tú dices, compadre". Todos tus tenientes están mirando.`; },
        a: { text: 'Perdonarlo frente a todos (lealtad al 100%)', fx: () => { State.lieutenants.forEach(l => l.loyalty = 100); SG().chuy(15); return 'Lo perdonaste frente a todos. Tus tenientes te ven como un jefe justo: lealtad al 100%.\nChuy te da un abrazo: "Por eso te sigo, compadre".\n\n🔓 Se abren los GOLPES: operaciones de alto riesgo y alta recompensa.'; }, honor: 1 },
        b: { text: 'Ejecutarlo frente a todos', fx: () => { if (Core.Choices.ctx) State.lieutenants = State.lieutenants.filter(l => l.id !== Core.Choices.ctx); State.me.fear = true; SG().chuy(-15); Core.HR.render(); Core.Logistics.updateUI(); return 'Nadie te va a volver a robar. Tus tenientes pierden lealtad 30% más lento... por miedo.\nChuy se queda callado. Conocía a ese muchacho desde niño.\n\n🔓 Se abren los GOLPES: operaciones de alto riesgo y alta recompensa.'; }, honor: -1 }
    },
    {
        atId: 'fachadas', title: '🏳️ LOS HALCONES SE RINDEN',
        text: () => 'En Cancún capturaste a 40 halcones de La Dama. Están de rodillas en la playa, esperando lo que digas.',
        a: { text: 'Reclutarlos (+40 sicarios)', fx: () => { State.army += 40; return '40 hombres nuevos que te deben la vida. Algunos hasta te prenden veladoras.'; }, honor: 1 },
        b: { text: 'Fusilarlos (Los Zetaz −25% poder)', fx: () => { const R = State.rivals.halcones; if (R && !R.defeated) R.power = Math.round(R.power * 0.75); Core.Heat.add(15); Core.News.add('Hallan 40 cuerpos en una playa de Cancún', 'bad', true); return 'El mensaje llegó hasta La Dama. Sus hombres ya no quieren pelear contra ti.'; }, honor: -1 }
    },
    {
        atId: 'bautizo', title: '🎉 LA FERIA DEL PUEBLO',
        text: () => 'El pueblo quiere hacer la feria de su santo patrono, pero no hay dinero. El sacerdote vino a pedirte ayuda... y los comerciantes temen que les cobres cuota.',
        a: { text: () => `Pagar la feria ($${fmt(Core.Choices.feria())} limpio, −30% búsqueda)`, fx: () => { const c = Core.Choices.feria(); State.money.clean = Math.max(0, State.money.clean - c); State.heat *= 0.7; SG().chuy(5); return 'Hubo banda, jaripeo y fuegos artificiales. El pueblo te protege: tu búsqueda bajó 30%.'; }, honor: 1 },
        b: { text: () => `Cobrar cuota a los comerciantes (+$${fmt(Core.Choices.feria() * 2)} sucio)`, fx: () => { State.money.dirty += Core.Choices.feria() * 2; Core.Heat.add(20); return 'Te pagaron, pero ya nadie te saluda en la calle.'; }, honor: -1 }
    },
    {
        end: 'dama', title: '🥀 LA DAMA',
        text: () => 'La Dama te ofrece sus contactos en la policía y sus rutas de mercado a cambio de dejarla irse a Madrid para siempre.\nSi la matas, su flota es tuya... y todos los cárteles van a saber de qué eres capaz.',
        a: { text: 'Dejarla ir (contacto en la policía y +8% precio)', fx: () => { State.contacts.police = true; State.saga.flags.dama = 'viva'; SG().chuy(5); Core.Heat.add(10); return 'La Dama se fue a Madrid. Su comandante de policía ahora trabaja para ti (−50% búsqueda) y sus compradores te pagan 8% más.\nPero La Dama nunca olvida... ni a quién le debe.'; }, honor: 1 },
        b: { text: 'Ejecutarla (su flota es tuya, cárteles −15%)', fx: () => { State.saga.flags.dama = 'muerta'; Core.Rivals.alive().forEach(id => State.rivals[id].power = Math.round(State.rivals[id].power * 0.85)); Core.Heat.add(30); SG().giveVehicles([8, 4, 4]); Core.News.add('Video de una ejecución recorre las redes sociales', 'bad', true); return 'Todo el país vio el video. Los otros cárteles pierden 15% de poder por miedo (+30 búsqueda).\nTe quedas con su yate y dos avionetas.'; }, honor: -1 }
    },
    {
        end: 'sierra', title: '🤝 CHUY TE CUBRE', req: () => !SG().chuyTraitor(),
        text: () => `Chuy bajó de la sierra con un hombre amarrado en la caja de la pickup.\n"Este quería venderte a los del Golfo, compadre. Me ofreció la mitad de todo." Escupe al piso. "Yo no traiciono a mi compadre."\n\nChuy te salvó la vida. ¿Cómo le pagas?`,
        a: { text: 'Darle el mando del norte (+2 niveles a Chuy)', fx: () => { const c = SG().chuyLt(); if (c) { c.level = Math.min(5, c.level + 2); c.loyalty = 100; } State.saga.chuy.state = 'leal'; SG().chuy(20); return 'Chuy es ahora tu jefe en el norte. Va a estar contigo hasta el final.'; }, honor: 1 },
        b: { text: () => `Pagarle $${fmt(SG().chuyPay())} y que se regrese a la sierra`, fx: () => { State.money.dirty = Math.max(0, State.money.dirty - SG().chuyPay()); State.saga.chuy.state = 'leal'; SG().chuy(-10); return 'Chuy cuenta los billetes sin mirarte. "Gracias, patrón." Ya no te dice compadre.'; }, honor: 0 }
    },
    {
        end: 'sierra', title: '🐍 CHUY TE TRAICIONÓ', req: () => SG().chuyTraitor(),
        text: () => `Chuy no regresó de la sierra. Se llevó $${fmt(SG().chuyLoot())} y la lista de todos tus contactos.\nDejó un recado con tu gente: "Dile a mi compadre que se acuerde de cómo me trató".\n\nSi sigue vivo cuando llegue el final, te va a entregar.`,
        a: { text: 'Ir por él (cuenta pendiente en AJUSTE DE CUENTAS)', fx: () => { SG().chuyBetray(true); return 'Pusiste precio a su cabeza. Tienes una cuenta pendiente: cázalo antes de que se esconda.\nSi se te escapa, siempre puedes volver a buscarlo desde HISTORIA.'; }, honor: -1 },
        b: { text: 'Dejarlo ir (sabe demasiado...)', fx: () => { SG().chuyBetray(false); return 'Lo dejaste ir. Tus tenientes respetan que no hayas derramado sangre de compadre.\nPero Chuy sabe todo de ti. Puedes buscarlo después desde HISTORIA.'; }, honor: 1 }
    },
    {
        end: 'hijo', title: '⚖️ EL HIJO DEL VERDUGO', req: () => SG().flag('hijo') === 'cazado',
        text: () => 'Tienes al Hijo del Verdugo amarrado en una bodega de Monterrey. Tiene 19 años y los ojos de su padre.',
        a: { text: 'Entregarlo a la justicia (−30% búsqueda)', fx: () => { State.heat *= 0.7; return 'Lo dejaste en la puerta de la Fiscalía con un moño. La prensa te llama "el narco que entrega narcos".'; }, honor: 1 },
        b: { text: 'Colgarlo de un puente (+25 búsqueda, el norte te teme)', fx: () => { Core.Heat.add(25); Core.Rivals.alive().forEach(id => State.rivals[id].power = Math.round(State.rivals[id].power * 0.9)); Core.News.add('Aparece colgado en un puente de Monterrey el hijo de un capo', 'bad', true); return 'Nadie en el norte se va a volver a levantar contra ti. Los cárteles que quedan pierden 10% de poder.'; }, honor: -1 }
    },
    {
        end: 'hijo', title: '🏃 EL HIJO SE ESCAPÓ', req: () => SG().flag('hijo') !== 'cazado',
        text: () => 'El Hijo del Verdugo cruzó a Texas antes de que tu gente llegara. Dicen que se fue jurando venganza.',
        a: { text: () => `Ofrecer recompensa por él ($${fmt(SG().bounty())} sucio)`, fx: () => { State.money.dirty = Math.max(0, State.money.dirty - SG().bounty()); State.saga.flags.hijo = 'recompensa'; return 'Dos semanas después, alguien te manda una foto. Ya no es un problema.'; }, honor: -1 },
        b: { text: 'Dejarlo ir', fx: () => { State.saga.flags.hijo = 'libre'; return 'Que se vaya. Pero los hijos de los capos siempre regresan...'; }, honor: 1 }
    },
    {
        end: 'plata', title: '🎖️ PLATA O PLOMO',
        text: () => 'El general pone sus condiciones: dos de tus estados pasan a "control militar" y él te garantiza paz. Nada de operativos, nada de retenes.\nSi le dices que no, va a mandar a sus soldados a cobrarse solos.',
        a: { text: 'Plata: cederle 2 estados (sin operativos, −15% búsqueda ganada)', fx: () => { SG().cedeStates(2); State.saga.flags.general = true; return 'El general se queda con dos plazas. A cambio, tus convoyes pasan los retenes saludando.'; }, honor: 0 },
        b: { text: 'Plomo: decirle que no (pierdes 15% de sicarios libres)', fx: () => { const lost = Math.floor(State.army * 0.15); State.army -= lost; Core.Heat.add(20); State.saga.flags.plomo = true; return `Esa misma noche cayeron tres de tus casas de seguridad. Perdiste ${fmt(lost)} sicarios.\nPero nadie te va a volver a cobrar piso.`; }, honor: 1 }
    },
    {
        end: 'elecciones', title: '🗳️ ELECCIONES',
        text: () => `Paloma te explica: "Si financiamos al candidato, nos debe la gubernatura. Si no, nos quedamos limpios... y sin amigos en el gobierno".`,
        a: { text: () => `Financiar la campaña ($${fmt(SG().politicsCost(1))} limpio, el gobernador te debe un favor)`, favor: true, fx: () => { State.money.clean = Math.max(0, State.money.clean - SG().politicsCost(1)); SG().addFavor('elecciones'); SG().addLaw('seguridad'); return 'Tu candidato ganó por 4 puntos. Su primera ley: "reorganizar" la policía estatal.\n⚖️ Ley de Seguridad: −15% búsqueda ganada.'; }, honor: -1 },
        b: { text: 'No meterte en política', fx: () => 'Ganó el otro. No te debe nada... ni tú a él.', honor: 1 }
    },
    {
        end: 'escandalo', title: '📰 EL PERIODISTA',
        text: () => `El periodista ya tiene tu foto con el candidato y va a publicar quién es ${Core.Me.alias()} en primera plana.`,
        a: { text: () => `Que el gobierno entierre la nota ($${fmt(Core.Choices.feria() * 3)} limpio, te deben un favor)`, favor: true, fx: () => { State.money.clean = Math.max(0, State.money.clean - Core.Choices.feria() * 3); SG().addFavor('escandalo'); return 'Una llamada desde Gobernación y la nota nunca salió. El periódico cambió de director.\nAhora el gobierno te cubre... y tú le debes algo al gobierno.'; }, honor: 1 },
        b: { text: 'Desaparecerlo (+40 búsqueda)', fx: () => { Core.Heat.add(40); Core.News.add('Desaparece periodista que investigaba al narco', 'bad', true); return 'La nota nunca salió... y el periodista tampoco volvió. Todo el país está viendo.'; }, honor: -1 }
    },
    {
        end: 'presidente', title: '📞 EL PRESIDENTE',
        text: () => '"Señor, le comunico con el Presidente."\n\nLa voz es amable. "Usted me ayudó a tener paz. Ahora necesito que me ayude a ganar la reelección. Hay un senador de oposición que estorba... usted sabrá cómo."',
        a: { text: 'Aceptar el favor sucio (−30% búsqueda, el Presidente te debe)', favor: true, fx: () => { State.heat *= 0.7; SG().addFavor('presidente'); return 'El senador se retiró "por motivos de salud". El Presidente ya tiene tu número en marcación rápida.'; }, honor: -1 },
        b: { text: 'Negarte (el gobierno te declara la guerra política)', fx: () => { State.saga.flags.polWar = true; return 'Colgaste. Desde mañana, cada operativo federal lleva tu nombre: +20% búsqueda ganada el resto de la partida.\nPero nadie podrá decir que fuiste el sicario del Presidente.'; }, honor: 1 }
    },
    {
        end: 'golpe', title: '🏛️ LA SILLA DEL GOBERNADOR',
        text: () => 'El gobernador renunció "por motivos personales" y salió del país esa misma noche.\nLa silla está vacía. Tú decides quién se sienta.',
        a: { text: 'Poner a tu títere (+10% precio de venta)', favor: true, fx: () => { SG().addFavor('golpe'); SG().addLaw('titere'); return 'El nuevo gobernador firma lo que Paloma le pone enfrente.\n⚖️ Ley del Títere: +10% precio de venta.'; }, honor: -1 },
        b: { text: 'Que el pueblo elija', fx: () => { State.heat *= 0.8; return 'Hubo elecciones limpias. El pueblo sabe que pudiste quedarte con todo y no lo hiciste (−20% búsqueda).'; }, honor: 1 }
    },
    {
        end: 'redada', title: '🚨 LA REDADA',
        text: () => 'Cole tiene a tres de tus hombres en un cuarto de interrogatorio en Houston. Alguien va a hablar.\nPaloma puede pelearlo en los tribunales... o puedes darle a Cole un culpable.',
        a: { text: 'Entregar a un teniente como chivo expiatorio (−40 cacería FBI)', fx: () => { SG().scapegoat(); State.escape.fbi = Math.max(0, State.escape.fbi - 40); SG().chuy(-10); return 'Cole se lleva a tu teniente en un avión de la DEA. La cacería se enfría... y tu gente aprende que eres capaz de venderlos.'; }, honor: -1 },
        b: { text: () => `Pelearlo con la Lic. Paloma ($${fmt(SG().politicsCost(0.7))} limpio, −20 cacería FBI)`, fx: () => { State.money.clean = Math.max(0, State.money.clean - SG().politicsCost(0.7)); State.escape.fbi = Math.max(0, State.escape.fbi - 20); State.saga.flags.paloma = true; SG().chuy(5); return 'Paloma consigue que anulen el caso por un error de procedimiento. Cole rompe un vaso contra la pared.'; }, honor: 1 }
    },
    {
        end: 'pacto', title: '🦅 EL PACTO',
        text: () => 'El senador pone las cartas sobre la mesa: si colaboras con información sobre otros cárteles del mundo, Washington mira hacia otro lado.\nSi te niegas, tus células en EE.UU. trabajan sin permiso... y sin miedo.',
        a: { text: 'Firmar con el Águila (−50% atención, +20 influencia)', fx: () => { State.saga.flags.pacto = 'firmado'; State.aguila.attention *= 0.5; State.aguila.influence += 20; return 'Firmaste. Cole se entera por la radio y entiende que ya no tiene a su jefe de su lado.\n(Tu Emboscada a Cole será más fácil.)'; }, honor: 1 },
        b: { text: 'Romper con el Águila (+25 atención, células +50% venta)', fx: () => { State.saga.flags.pacto = 'roto'; State.aguila.attention = Math.min(100, State.aguila.attention + 25); return 'Rompiste la mesa. Tus células venden 50% más, pero Washington ya no tiene razones para protegerte.\n(La Emboscada a Cole será más difícil, pero un Rey que desafió al Águila deja +10 de Legado.)'; }, honor: -1 }
    },
    {
        end: 'rusa', title: '🐻 LA BRATVA',
        text: () => 'Volkov sirve dos vasos de vodka. "Mis puertos, tu producto. 25% más ganancia en Europa y Asia. Pero en Rusia, socio que traiciona... desaparece. Y socio que es traicionado, también."',
        a: { text: 'Ser socios (+25% en rutas internacionales, riesgo de traición)', fx: () => { State.saga.flags.rusos = 'socios'; return 'Brindaron. Tus cargamentos internacionales valen 25% más.\nPero los rusos cuentan cada kilo... y a veces se quedan con alguno.'; }, honor: 0 },
        b: { text: 'Rechazarlos (te vuelves su enemigo en el mar)', fx: () => { State.saga.flags.rusos = 'enemigos'; return 'Volkov tira el vodka al mar. "Entonces el mar será de quien sepa nadar."\nTus rutas internacionales tienen más riesgo de decomiso.'; }, honor: 1 }
    },
    {
        end: 'trato', title: '🥀 EL REGRESO DE LA DAMA', req: () => SG().flag('dama') === 'viva',
        text: () => 'La Dama regresó de Madrid. Más vieja, más elegante, más peligrosa.\n"Me dejaste vivir. Las deudas se pagan: tengo un contacto que borra expedientes del FBI. O puedes venderme a Cole y quedarte con mi recompensa."',
        a: { text: 'Aceptar su ayuda (−30 cacería FBI)', fx: () => { State.escape.fbi = Math.max(0, State.escape.fbi - 30); return 'La Dama cumplió. Tu expediente en el FBI perdió veinte carpetas.\n"Ahora estamos a mano", dice, y desaparece otra vez.'; }, honor: 1 },
        b: { text: 'Venderla a Cole (−15 cacería, −20 atención de Washington)', fx: () => { State.escape.fbi = Math.max(0, State.escape.fbi - 15); State.aguila.attention = Math.max(0, State.aguila.attention - 20); Core.News.add('Capturan en Cancún a la exlíder de Los Zetaz', 'bad', true); return 'Cole se toma la foto con La Dama esposada. Por un rato, se olvida de ti.'; }, honor: -1 }
    },
    {
        end: 'trato', title: '⚖️ EL TRATO DE PALOMA', req: () => SG().flag('dama') !== 'viva',
        text: () => `La Lic. Paloma te cita en su despacho, a puerta cerrada.\n"Puedo borrar tu rastro del sistema financiero. Me cuesta $${fmt(SG().politicsCost(1.5))}. O puedes no confiar en mí. Pero la que sabe dónde está todo tu dinero, soy yo."`,
        a: { text: () => `Pagarle a Paloma ($${fmt(SG().politicsCost(1.5))} limpio, −35 cacería FBI)`, fx: () => { State.money.clean = Math.max(0, State.money.clean - SG().politicsCost(1.5)); State.escape.fbi = Math.max(0, State.escape.fbi - 35); State.saga.flags.paloma = true; return 'Paloma cumple, como siempre. Tu dinero ya no deja huella.'; }, honor: 1 },
        b: { text: 'Callarla para siempre (−10 cacería, +20 búsqueda)', fx: () => { State.escape.fbi = Math.max(0, State.escape.fbi - 10); Core.Heat.add(20); State.saga.flags.paloma = 'muerta'; return 'Nadie vuelve a ver a la Lic. Paloma. Ahora nadie más sabe dónde está tu dinero... ni siquiera tú, del todo.'; }, honor: -1 }
    },
    {
        atId: 'trato', title: '👑 TU HEREDERO',
        text: () => `Pronto vas a desaparecer. ¿Qué pasa con ${Core.Me.cartel()} cuando ya no estés?`,
        a: { text: 'Dejárselo a tu mejor teniente', fx: () => 'Tu gente seguirá trabajando. El cártel sobrevivirá sin ti.', honor: 1 },
        b: { text: 'Quemarlo todo cuando te vayas', fx: () => 'Nadie va a heredar lo que construiste. Cuando desaparezcas, desaparece todo contigo.', honor: -1 }
    }
];

Core.Me = {
    alias() { return (State.me && State.me.alias) || 'El Patrón'; },
    cartel() { return (State.me && State.me.cartel) || 'tu cártel'; },
    color() { return (State.me && State.me.color) || '#c5a059'; },
    emblem() { return (State.me && State.me.emblem) || '👑'; },
    // reemplaza las menciones del jugador en textos
    fill(txt) {
        return String(txt).replace(/\{alias\}/g, this.alias()).replace(/\{cartel\}/g, this.cartel())
            .replace(/"El Patrón"/g, `"${this.alias()}"`).replace(/El Patrón(?! II)/g, this.alias());
    },
    legend() {
        const h = (State.me && State.me.honor) || 0;
        return Config.me.legends.find(l => (l.min !== undefined ? h >= l.min : l.max !== undefined ? h <= l.max : true));
    },

    /* ----- Pantalla para crear tu personaje ----- */
    pending: 'story',
    sel: { emblem: '🦂', color: '#c5a059' },
    open(mode) {
        this.pending = mode;
        $('mode-screen').classList.add('hidden');
        $('me-screen').classList.remove('hidden');
        if (!$('me-alias').value) $('me-alias').value = pick(Config.me.aliasIdeas);
        if (!$('me-cartel').value) $('me-cartel').value = pick(Config.me.cartelIdeas);
        this.renderPick();
        Sfx.click();
    },
    back() { $('me-screen').classList.add('hidden'); $('mode-screen').classList.remove('hidden'); },
    random(which) {
        $(which === 'alias' ? 'me-alias' : 'me-cartel').value = pick(which === 'alias' ? Config.me.aliasIdeas : Config.me.cartelIdeas);
        Sfx.click();
    },
    pickEmblem(e) { this.sel.emblem = e; this.renderPick(); Sfx.click(); },
    pickColor(c) { this.sel.color = c; this.renderPick(); Sfx.click(); },
    renderPick() {
        setHTML('me-emblems', Config.me.emblems.map(e => `<button class="me-chip ${this.sel.emblem === e ? 'on' : ''}" onclick="Core.Me.pickEmblem('${e}')">${e}</button>`).join(''));
        setHTML('me-colors', Config.me.colors.map(c => `<button class="me-chip me-color ${this.sel.color === c ? 'on' : ''}" style="background:${c}" onclick="Core.Me.pickColor('${c}')"></button>`).join(''));
        const a = ($('me-alias').value || 'El Patrón').trim(), k = ($('me-cartel').value || 'Mi Cártel').trim();
        setHTML('me-preview', `<span style="font-size:2.2rem">${this.sel.emblem}</span><div><div style="color:${this.sel.color}; font-family:Cinzel,serif; font-size:1.3rem; letter-spacing:2px;">${a.toUpperCase()}</div><div class="tiny muted">${k}</div></div>`);
    },
    confirm() {
        const alias = ($('me-alias').value || '').trim().slice(0, 28) || 'El Patrón';
        const cartel = ($('me-cartel').value || '').trim().slice(0, 34) || 'Cártel del Sureste';
        const me = { alias, cartel, emblem: this.sel.emblem, color: this.sel.color, honor: 0, fear: false, choices: {} };
        $('me-screen').classList.add('hidden');
        Core.Game.startMode(this.pending, me);
    },
    // cabecera del juego
    renderTag() {
        setHTML('me-tag', `<span>${this.emblem()}</span> <span style="color:${this.color()}">${this.alias().toUpperCase()}</span><span class="muted"> · ${this.cartel()}</span>`);
    }
};

Core.Choices = {
    ctx: null,
    feria() { return Math.max(20000, Math.floor((State.money.clean + State.money.dirty) * 0.05)); },
    busy() { return !$('intro-screen').classList.contains('hidden') || !$('event-modal').classList.contains('hidden'); },
    // revisa si hay una decisión pendiente para el capítulo actual (cada 3 s)
    tick() {
        if (State.mode !== 'story' || !State.me) return;
        const ch = Config.choices.find(c => !c.end && c.at <= State.story.chapter && !(c.title in State.me.choices) && (!c.req || c.req()));
        if (ch && !this.busy()) this.show(ch);
    },
    // decisión de un hito: la variante que corresponde según cómo vas
    forChapter(id) { return Config.choices.find(c => c.end === id && (!c.req || c.req())); },
    decided(id) { return State.mode === 'libre' || !State.me || Config.choices.some(c => c.end === id && c.title in State.me.choices); },
    show(ch) {
        // si otra ventana tapó la decisión, se vuelve a mostrar
        if (!$('event-modal').classList.contains('hidden') && $('ev-title').textContent === `⚖️ DECISIÓN: ${ch.title}`) return;
        const lbl = o => typeof o.text === 'function' ? o.text() : o.text;
        const pickIt = (o, key) => {
            const res = o.fx();
            State.me.choices[ch.title] = key;
            State.me.honor += o.honor || 0;
            Sfx[o.honor > 0 ? 'coin' : 'burst'](3);
            const head = o.honor > 0 ? '🕊️ HONOR' : o.honor < 0 ? '🩸 TERROR' : '⚖️ DECIDIDO';
            setTimeout(() => UI.modal(head, `${res}\n\nTu leyenda: ${Core.Me.legend().title} (${State.me.honor > 0 ? '+' : ''}${State.me.honor})`, [{ text: 'CONTINUAR', style: 'btn-gold', cb: () => { if (ch.end) setTimeout(() => Core.Story.check(), 60); } }]), 50);
            Core.Story.render();
        };
        Sfx.alert();
        UI.modal(`⚖️ DECISIÓN: ${ch.title}`, ch.text(), [
            { text: lbl(ch.a), style: 'btn-green', cb: () => pickIt(ch.a, 'a') },
            { text: lbl(ch.b), style: 'btn-red', cb: () => pickIt(ch.b, 'b') }
        ]);
    },
    // resumen para la pestaña HISTORIA
    html() {
        if (!State.me) return '';
        const made = Config.choices.filter(c => (State.me.choices[c.title] === 'a' || State.me.choices[c.title] === 'b'));
        const L = Core.Me.legend();
        const txt = c => { const o = c[State.me.choices[c.title]]; return typeof o.text === 'function' ? o.text() : o.text; };
        return `<div class="op-card" style="border-color:${Core.Me.color()}">
            <h3>${Core.Me.emblem()} ${Core.Me.alias().toUpperCase()} · ${Core.Me.cartel()}</h3>
            <div class="status-row"><span>Tu leyenda hasta ahora</span><span class="gold">${L.title} (${State.me.honor > 0 ? '+' : ''}${State.me.honor})</span></div>
            <p class="tiny muted">🕊️ Honor suma, 🩸 terror resta. Con +3 o más serás El Padrino del Pueblo; con −3 o menos, El Carnicero. Una leyenda extrema da +5 de Legado al retirarte.</p>
            ${made.length ? '<ul class="tiny" style="margin-top:8px;">' + made.map(c => { const o = c[State.me.choices[c.title]]; return `<li>${c.title}: ${o.honor > 0 ? '🕊️' : o.honor < 0 ? '🩸' : '⚖️'} ${txt(c)}</li>`; }).join('') + '</ul>' : ''}
        </div>`;
    }
};
