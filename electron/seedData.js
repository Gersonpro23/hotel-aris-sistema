/**
 * Datos base oficiales de Hotel Aris III (Hotel Aris E.I.R.LTDA.)
 * Incluye las 28 habitaciones reales organizadas en sus 6 niveles,
 * catálogo oficial de bebidas, recepcionistas por turno y estado inicial.
 */

function daysFromToday(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const todayLocal = () => daysFromToday(0);
const yesterdayLocal = () => daysFromToday(-1);

const ROOM_BLUEPRINT = [
  // PLANTA BAJA
  { number: '101', floor: 'PLANTA BAJA', floorOrder: 1, type: 'STANDARD', baseRate: 70 },
  { number: '102', floor: 'PLANTA BAJA', floorOrder: 1, type: 'DOBLE', baseRate: 100 },
  // 2DO PISO
  { number: '201', floor: '2DO PISO', floorOrder: 2, type: 'STANDARD', baseRate: 80 },
  { number: '202', floor: '2DO PISO', floorOrder: 2, type: 'STANDARD', baseRate: 80 },
  { number: '203', floor: '2DO PISO', floorOrder: 2, type: 'DOBLE', baseRate: 100 },
  { number: '204', floor: '2DO PISO', floorOrder: 2, type: 'TRIPLE', baseRate: 130 },
  { number: '205', floor: '2DO PISO', floorOrder: 2, type: 'MATRIMONIAL', baseRate: 90 },
  { number: '206', floor: '2DO PISO', floorOrder: 2, type: 'MATRIMONIAL', baseRate: 90 },
  // 3ER PISO
  { number: '301', floor: '3ER PISO', floorOrder: 3, type: 'STANDARD', baseRate: 80 },
  { number: '302', floor: '3ER PISO', floorOrder: 3, type: 'STANDARD', baseRate: 90 },
  { number: '303', floor: '3ER PISO', floorOrder: 3, type: 'DOBLE', baseRate: 110 },
  { number: '304', floor: '3ER PISO', floorOrder: 3, type: 'TRIPLE', baseRate: 130 },
  { number: '305', floor: '3ER PISO', floorOrder: 3, type: 'MATRIMONIAL', baseRate: 90 },
  { number: '306', floor: '3ER PISO', floorOrder: 3, type: 'MATRIMONIAL', baseRate: 90 },
  // 4TO PISO
  { number: '401', floor: '4TO PISO', floorOrder: 4, type: 'STANDARD', baseRate: 80 },
  { number: '402', floor: '4TO PISO', floorOrder: 4, type: 'STANDARD', baseRate: 80 },
  { number: '403', floor: '4TO PISO', floorOrder: 4, type: 'DOBLE', baseRate: 100 },
  { number: '404', floor: '4TO PISO', floorOrder: 4, type: 'TRIPLE', baseRate: 130 },
  { number: '405', floor: '4TO PISO', floorOrder: 4, type: 'MATRIMONIAL', baseRate: 90 },
  { number: '406', floor: '4TO PISO', floorOrder: 4, type: 'MATRIMONIAL', baseRate: 70 },
  // 5TO PISO
  { number: '501', floor: '5TO PISO', floorOrder: 5, type: 'STANDARD', baseRate: 90 },
  { number: '502', floor: '5TO PISO', floorOrder: 5, type: 'STANDARD', baseRate: 90 },
  { number: '503', floor: '5TO PISO', floorOrder: 5, type: 'DOBLE', baseRate: 100 },
  { number: '504', floor: '5TO PISO', floorOrder: 5, type: 'TRIPLE', baseRate: 130 },
  { number: '505', floor: '5TO PISO', floorOrder: 5, type: 'MATRIMONIAL', baseRate: 90 },
  { number: '506', floor: '5TO PISO', floorOrder: 5, type: 'MATRIMONIAL', baseRate: 90 },
  // 6TO PISO
  { number: '601', floor: '6TO PISO', floorOrder: 6, type: 'STANDARD', baseRate: 80 },
  { number: '602', floor: '6TO PISO', floorOrder: 6, type: 'STANDARD', baseRate: 80 },
  { number: '603', floor: '6TO PISO', floorOrder: 6, type: 'DOBLE', baseRate: 100 },
  { number: '604', floor: '6TO PISO', floorOrder: 6, type: 'TRIPLE', baseRate: 130 }
];

const DEFAULT_PRODUCTS = [
  { id: 'agua-con-gas', name: 'AGUA CON GAS', price: 4.00, active: true },
  { id: 'agua-sin-gas', name: 'AGUA SIN GAS', price: 4.00, active: true },
  { id: 'cocacola-500', name: 'COCACOLA 500', price: 4.00, active: true },
  { id: 'inca-kola-500', name: 'INCA KOLA 500', price: 4.00, active: true },
  { id: 'fanta-naranja', name: 'FANTA NARANJA', price: 4.00, active: true },
  { id: 'fanta-rojo', name: 'FANTA ROJO', price: 4.00, active: true },
  { id: 'sprite', name: 'SPRITE', price: 4.00, active: true },
  { id: 'frugos-durazno', name: 'FRUGOS DURAZNO', price: 4.00, active: true }
];

function createEmptyRoom(bp) {
  return {
    number: bp.number,
    floor: bp.floor,
    floorOrder: bp.floorOrder,
    type: bp.type,
    baseRate: bp.baseRate,
    status: 'DISPONIBLE', // DISPONIBLE | OCUPADA | SUCIO | RESERVA | BLOQUEADO
    entryType: '',        // DIRECTO | RESERVA | AGENCIA | CORPORATIVO
    pax: '',
    guestName: '',        // Nombre del huésped o motivo de bloqueo/reserva
    nationality: '',
    documentId: '',       // DNI / Pasaporte
    checkInDate: '',      // YYYY-MM-DD
    checkOutDate: '',     // YYYY-MM-DD
    checkInTime: '',      // ej. 2:00PM
    checkOutTime: '',     // ej. 12:00PM
    nights: '',
    company: '',          // Compañía / Agencia (ej. EMPRESA DEMO)
    plan: '',             // S/D, C/D
    rate: '',             // Tarifa S/
    notes: ''
  };
}

function createCleanDatabase() {
  const today = todayLocal();
  const rooms = ROOM_BLUEPRINT.map(createEmptyRoom);
  return {
    meta: {
      hotelName: "HOTEL ARIS III",
      legalName: "Hotel Aris E.I.R.LTDA.",
      beverageHeader: "REPORTE DE BEBIDAS ARI'S HOTEL",
      receptionHeader: "REPORTE DE RECEPCIÓN ARI'S III",
      roomingHeader: "ROOMING LIST HOTEL ARIS III",
      schemaVersion: 1,
      updatedAt: new Date().toISOString()
    },
    settings: {
      activeDate: today,
      activeShift: 'A',
      receptionists: {
        A: 'SUELI RODRIGUEZ',
        B: 'LIA GUEDEZ',
        C: 'LUCIANO GUEDEZ'
      },
      staffList: ['SUELI RODRIGUEZ', 'LIA GUEDEZ', 'LUCIANO GUEDEZ'],
      updateConfig: {
        checkOnStartup: true,
        manifestUrl: '',
        githubOwner: 'Gersonpro23',
        githubRepo: 'hotel-aris-sistema',
        snoozedVersion: ''
      }
    },
    rooms,
    products: JSON.parse(JSON.stringify(DEFAULT_PRODUCTS)),
    receptionLogs: {
      [today]: {
        ingresos: [],
        salidas: [],
        cambios: []
      }
    },
    beverageReports: {
      [today]: createDayBeverageTemplate(DEFAULT_PRODUCTS, {
        A: 'SUELI RODRIGUEZ',
        B: 'LIA GUEDEZ',
        C: 'LUCIANO GUEDEZ'
      }, {})
    }
  };
}

function createDayBeverageTemplate(products, receptionists, initialStocksMap = {}) {
  const makeShiftItems = (useInitialMap) => {
    const items = {};
    for (const p of products) {
      const start = useInitialMap ? (Number(initialStocksMap[p.id]) || 0) : 0;
      items[p.id] = {
        startStock: start,
        price: Number(p.price) || 4.00,
        sold: 0,
        restock: 0
      };
    }
    return items;
  };

  return {
    A: {
      receptionist: receptionists.A || 'SUELI RODRIGUEZ',
      lockedStart: false,
      items: makeShiftItems(true),
      notes: []
    },
    B: {
      receptionist: receptionists.B || 'LIA GUEDEZ',
      lockedStart: true, // Arrastra cierre de Turno A automáticamente
      items: makeShiftItems(false),
      notes: []
    },
    C: {
      receptionist: receptionists.C || 'LUCIANO GUEDEZ',
      lockedStart: true, // Arrastra cierre de Turno B automáticamente
      items: makeShiftItems(false),
      notes: []
    }
  };
}

function createSeedDatabase() {
  const db = createCleanDatabase();
  const activeDate = todayLocal();
  db.settings.activeDate = activeDate;
  db.settings.activeShift = 'C';

  const setRoom = (num, patch) => {
    const idx = db.rooms.findIndex((r) => r.number === num);
    if (idx !== -1) {
      db.rooms[idx] = { ...db.rooms[idx], ...patch };
    }
  };

  // Estado fiel a la hoja Rooming List de Hotel Aris III
  setRoom('101', { status: 'BLOQUEADO', guestName: 'ALMACEN' });
  setRoom('102', { status: 'BLOQUEADO', guestName: 'ALMACEN' });

  setRoom('201', { status: 'RESERVA', entryType: 'RESERVA', guestName: 'RESERVA DEMO', checkInDate: todayLocal(), rate: 80 });
  setRoom('202', { status: 'SUCIO', nationality: 'PERUANO', documentId: '00000001', checkInDate: yesterdayLocal(), checkInTime: '2:00PM', checkOutTime: '5:04', company: 'EMPRESA DEMO' });
  setRoom('203', {
    status: 'OCUPADA',
    entryType: 'DIRECTO',
    pax: 2,
    guestName: 'HUESPED DEMO 01 Y DEMO 02',
    nationality: 'BRASILEÑA',
    documentId: '00000002',
    checkInDate: yesterdayLocal(),
    checkOutDate: todayLocal(),
    checkInTime: '8:26AM',
    nights: 1,
    plan: 'S/D',
    rate: 100
  });
  setRoom('204', { status: 'SUCIO' });
  setRoom('205', { status: 'SUCIO' });
  setRoom('206', { status: 'BLOQUEADO', guestName: 'USO INTERNO' });

  setRoom('301', { status: 'BLOQUEADO', guestName: 'USO INTERNO' });
  setRoom('302', {
    status: 'OCUPADA',
    entryType: 'DIRECTO',
    pax: 1,
    guestName: 'HUESPED DEMO 03 (TRASLADADO)',
    nationality: 'PERUANO',
    documentId: '00000003',
    checkInDate: yesterdayLocal(),
    checkOutDate: todayLocal(),
    checkInTime: '2:00PM',
    nights: 1,
    rate: 90
  });
  setRoom('303', {
    status: 'OCUPADA',
    entryType: 'DIRECTO',
    pax: 1,
    guestName: 'HUESPED DEMO 04',
    nationality: 'PERUANO',
    documentId: '00000004',
    checkInDate: yesterdayLocal(),
    checkOutDate: todayLocal(),
    checkInTime: '5:44AM',
    nights: 1,
    plan: 'S/D',
    rate: 110
  });
  setRoom('304', { status: 'SUCIO' });
  setRoom('305', { status: 'RESERVA', entryType: 'RESERVA', guestName: 'HUESPED DEMO 05', checkInDate: todayLocal(), rate: 90 });
  setRoom('306', { status: 'BLOQUEADO', guestName: 'BLOQUEADO' });

  setRoom('401', { status: 'DISPONIBLE' });
  setRoom('402', { status: 'SUCIO' });
  setRoom('403', { status: 'DISPONIBLE' });
  setRoom('404', { status: 'BLOQUEADO', guestName: 'USO INTERNO' });
  setRoom('405', { status: 'SUCIO' });
  setRoom('406', {
    status: 'OCUPADA',
    entryType: 'DIRECTO',
    pax: 1,
    guestName: 'HUESPED DEMO 06',
    nationality: 'PERUANO',
    documentId: '00000005',
    checkInDate: yesterdayLocal(),
    checkOutDate: todayLocal(),
    checkInTime: '4:15PM',
    nights: 1,
    rate: 70
  });

  setRoom('501', {
    status: 'OCUPADA',
    entryType: 'DIRECTO',
    pax: 1,
    guestName: 'HUESPED DEMO 07',
    nationality: 'PERUANO',
    documentId: '00000006',
    checkInDate: yesterdayLocal(),
    checkOutDate: todayLocal(),
    checkInTime: '8:20PM',
    nights: 1,
    company: 'EMPRESA DEMO',
    rate: 90
  });
  setRoom('502', {
    status: 'SUCIO',
    entryType: 'DIRECTO',
    pax: 2,
    guestName: '',
    nationality: 'PERUANA',
    documentId: '00000007',
    checkInDate: todayLocal(),
    checkInTime: '12:53AM',
    checkOutTime: '6:39',
    plan: 'S/D',
    rate: 90
  });
  setRoom('503', { status: 'BLOQUEADO', guestName: 'USO INTERNO' });
  setRoom('504', { status: 'DISPONIBLE' });
  setRoom('505', { status: 'SUCIO' });
  setRoom('506', {
    status: 'OCUPADA',
    entryType: 'DIRECTO',
    pax: 2,
    guestName: 'HUESPED DEMO 08',
    nationality: 'PERUANO',
    documentId: '00000008',
    checkInDate: yesterdayLocal(),
    checkOutDate: daysFromToday(2),
    checkInTime: '5:30PM',
    nights: 3,
    rate: 90
  });

  setRoom('601', { status: 'BLOQUEADO', guestName: 'BLOQUEADO' });
  setRoom('602', { status: 'BLOQUEADO', guestName: 'BLOQUEADO' });
  setRoom('603', { status: 'DISPONIBLE' });
  setRoom('604', { status: 'SUCIO' });

  // Reporte de Recepción inicial
  db.receptionLogs[activeDate] = {
    ingresos: [
      {
        id: 'ing-1',
        room: '506',
        guestName: 'HUESPED DEMO 08',
        pax: 2,
        nationality: 'PERUANO',
        company: '',
        rate: 90,
        time: '5:30PM',
        shift: 'B'
      },
      {
        id: 'ing-2',
        room: '501',
        guestName: 'HUESPED DEMO 07',
        pax: 1,
        nationality: 'PERUANO',
        company: 'EMPRESA DEMO',
        rate: 90,
        time: '8:20PM',
        shift: 'B'
      }
    ],
    salidas: [
      {
        id: 'sal-1',
        room: '303',
        guestName: 'HUESPED DEMO 04',
        pax: 1,
        nationality: 'PERUANO',
        company: '',
        rate: 110,
        time: '12:00PM',
        shift: 'A'
      },
      {
        id: 'sal-2',
        room: '302',
        guestName: 'HUESPED DEMO 03',
        pax: 1,
        nationality: 'PERUANO',
        company: '',
        rate: 90,
        time: '12:15PM',
        shift: 'A'
      }
    ],
    cambios: [
      {
        id: 'cam-1',
        room: '301 → 302',
        reason: 'Traslado solicitado para habilitar Hab. 301 uso interno',
        time: '2:00PM',
        shift: 'A'
      }
    ]
  };

  // Reporte de Bebidas fiel a la hoja de Ari's Hotel (Turnos A, B y C conectados)
  db.beverageReports[activeDate] = {
    A: {
      receptionist: 'SUELI RODRIGUEZ',
      lockedStart: false,
      items: {
        'agua-con-gas':   { startStock: 15, price: 4.00, sold: 2, restock: 0 },
        'agua-sin-gas':   { startStock: 21, price: 4.00, sold: 1, restock: 0 },
        'cocacola-500':   { startStock: 21, price: 4.00, sold: 4, restock: 0 },
        'inca-kola-500':  { startStock: 21, price: 4.00, sold: 0, restock: 0 },
        'fanta-naranja':  { startStock: 9,  price: 4.00, sold: 0, restock: 0 },
        'fanta-rojo':     { startStock: 16, price: 4.00, sold: 1, restock: 0 },
        'sprite':         { startStock: 0,  price: 4.00, sold: 0, restock: 0 },
        'frugos-durazno': { startStock: 0,  price: 4.00, sold: 0, restock: 0 }
      },
      notes: [
        { id: 'na-1', text: '1 FANTA ROJA Y 1 AGUA SIN GAS - SUELI', highlight: false, time: '08:45AM' },
        { id: 'na-2', text: '2 COCA COLA Y 2 AGUA CON GAS - HAB 503 - 10:10AM', highlight: true, time: '10:10AM' },
        { id: 'na-3', text: 'V.P 2 COCA COLA BB00-00000', highlight: true, time: '11:30AM' }
      ]
    },
    B: {
      receptionist: 'LIA GUEDEZ',
      lockedStart: true,
      items: {
        'agua-con-gas':   { startStock: 13, price: 4.00, sold: 0, restock: 0 },
        'agua-sin-gas':   { startStock: 20, price: 4.00, sold: 3, restock: 0 },
        'cocacola-500':   { startStock: 17, price: 4.00, sold: 1, restock: 0 },
        'inca-kola-500':  { startStock: 21, price: 4.00, sold: 1, restock: 0 },
        'fanta-naranja':  { startStock: 9,  price: 4.00, sold: 0, restock: 0 },
        'fanta-rojo':     { startStock: 15, price: 4.00, sold: 1, restock: 0 },
        'sprite':         { startStock: 0,  price: 4.00, sold: 0, restock: 0 },
        'frugos-durazno': { startStock: 0,  price: 4.00, sold: 0, restock: 0 }
      },
      notes: [
        { id: 'nb-1', text: 'HAB 203 6:28PM 1 INCA KOLA - 1 AGUA SIN GAS / 7:11PM 1 COCA COLA', highlight: true, time: '06:28PM' }
      ]
    },
    C: {
      receptionist: 'LUCIANO GUEDEZ',
      lockedStart: true,
      items: {
        'agua-con-gas':   { startStock: 13, price: 4.00, sold: 0, restock: 0 },
        'agua-sin-gas':   { startStock: 17, price: 4.00, sold: 1, restock: 0 },
        'cocacola-500':   { startStock: 16, price: 4.00, sold: 0, restock: 0 },
        'inca-kola-500':  { startStock: 20, price: 4.00, sold: 0, restock: 0 },
        'fanta-naranja':  { startStock: 9,  price: 4.00, sold: 0, restock: 0 },
        'fanta-rojo':     { startStock: 14, price: 4.00, sold: 1, restock: 0 },
        'sprite':         { startStock: 0,  price: 4.00, sold: 0, restock: 0 },
        'frugos-durazno': { startStock: 0,  price: 4.00, sold: 0, restock: 0 }
      },
      notes: [
        { id: 'nc-1', text: 'HAB 503 1 FANTA ROJA - 3:11AM', highlight: true, time: '03:11AM' }
      ]
    }
  };

  return db;
}

module.exports = {
  ROOM_BLUEPRINT,
  DEFAULT_PRODUCTS,
  createEmptyRoom,
  createCleanDatabase,
  createSeedDatabase,
  createDayBeverageTemplate
};
