// Textos del showreel, en los dos idiomas. Todo sale de la web
// (index.html y en/index.html): si cambia un dato allí, se cambia aquí
// y se vuelve a generar el vídeo (ver README.md de esta carpeta).
// Las cifras de las barras, los peldaños y las estrellas están en
// reel.js (FIGURES), compartidas por los dos idiomas.
window.CONTENT = {
  es: {
    who: 'Daniel Navarro Delgado',
    chapters: ['', '01 — Perfil', '02 — Del dato a la decisión', '03 — Caso de cliente', '04 — Caso interno',
      '05 — Trayectoria', '06 — Formación', '07 — Certificaciones', '08 — Método', '09 — Explora en 3D', 'Barcelona'],
    intro: { words: ['Finanzas.', 'Tecnología.', 'IA aplicada.'], line: 'Del dato de origen a la decisión' },
    name: {
      eyebrow: 'Finance & Technology Consultant',
      first: 'Daniel', middle: 'Navarro', last: 'Delgado',
      sub: 'Transformación financiera, Oracle EPM e inteligencia artificial aplicada',
      meta: ['Deloitte', 'Barcelona'],
    },
    flow: {
      title: ['Del dato de origen', 'a la <em>decisión</em>'],
      stations: [
        { k: 'Origen', t: 'Sistemas de negocio', d: 'SAP y otras fuentes financieras y operativas' },
        { k: 'Integración', t: 'Metadatos, mappings y cargas', d: 'ODI, Data Exchange y EPM Automate' },
        { k: 'Modelo', t: 'Oracle EPM Cloud', d: 'Cubos, dimensiones, jerarquías y reglas de negocio' },
        { k: 'Salida', t: 'Presupuesto, forecast y reporting', d: 'Data Forms, Task Lists, Smart View y dashboards' },
      ],
      foot: 'Automatización e IA aplicada, en cualquiera de los cuatro pasos',
    },
    c02: {
      kicker: 'Caso 02 · Proyecto de cliente · Deloitte',
      title: ['Planificación y controlling', 'de un grupo industrial,', 'hacia <em>Oracle EPM Cloud</em>'],
      context: 'Uno de los 10 mayores grupos empresariales de España por facturación',
      barsLabel: 'Resultados · tiempo de proceso',
      bars: ['Cubo de cálculo 1', 'Cubo de cálculo 2'],
      before: 'Antes · 100',
      fteUnit: 'FTE',
      fte: 'de carga manual eliminada al automatizar las amortizaciones',
      stats: [
        { v: '≈100', l: 'reglas de cálculo diseñadas y validadas' },
        { v: '10+', l: 'integraciones con coordinación funcional' },
        { v: '30–40', l: 'mapeos coordinados entre sistemas' },
      ],
    },
    c01: {
      kicker: 'Caso 01 · Iniciativa interna · Deloitte',
      title: ['De una metodología', 'en hojas de cálculo', 'a una <em>herramienta</em>', 'de diagnóstico'],
      role: 'Desarrollo completo de la herramienta',
      domains: 'dominios financieros',
      domainsSub: 'De un primer dominio a nueve, todos incorporados a la herramienta',
      levers: ['Procesos', 'Tecnología', 'Organización'],
      maturity: 'Madurez del 1 al 5',
    },
    career: {
      title: ['De analista', 'a <em>consultor</em>'],
      steps: [
        { when: 'Jul — Dic 2024', role: 'IT Business Consultant', org: 'CleverStrategy' },
        { when: 'Ene — Jun 2025', role: 'Finance & Technology Analyst', org: 'Deloitte' },
        { when: 'Jul 2025 — Jun 2026', role: 'Finance & Technology Senior Analyst', org: 'Deloitte', badge: 'FY26 · Supera expectativas' },
        { when: 'Jul 2026 — Hoy', role: 'Finance & Technology Consultant', org: 'Deloitte', badge: 'Puesto actual' },
      ],
    },
    edu: {
      title: ['Economía, negocio', 'y <em>psicología</em>'],
      items: [
        { grade: '9,7', of: 'sobre 10', name: 'Grado en Economía', school: 'Universitat Pompeu Fabra', note: 'TFG premiado y publicado' },
        { grade: '29/30', of: '', name: 'Erasmus — International Business Economics', school: 'Università Milano-Bicocca', note: 'Magna Cum Laude' },
        { grade: '1,3', of: 'nota A', name: 'Máster en Psicología Empresarial y Organizativa', school: 'Steinbeis University Berlin', note: '' },
      ],
    },
    certs: {
      unit: 'certificaciones',
      ai: '20 de ellas en inteligencia artificial',
      legendAi: 'Inteligencia artificial',
      legendOther: 'Oracle Cloud, gestión y consultoría',
    },
    method: { kicker: 'Cómo trabajo', words: ['Entender', 'Construir', 'Probar', 'Compartir'] },
    world: {
      kicker: 'Explora en 3D',
      title: 'El valle del <em>dato</em>',
      sub: 'Mi trayectoria convertida en un paisaje que se explora con la cámara',
      url: 'danielnavarro1600.github.io/explora',
    },
    close: {
      role: 'Finance & Technology Consultant',
      meta: 'Deloitte · Barcelona',
      ask: '¿Hablamos de tu proyecto?',
      url: 'danielnavarro1600.github.io',
    },
  },

  en: {
    who: 'Daniel Navarro Delgado',
    chapters: ['', '01 — Profile', '02 — From data to decision', '03 — Client case', '04 — Internal case',
      '05 — Experience', '06 — Education', '07 — Certifications', '08 — Approach', '09 — Explore in 3D', 'Barcelona'],
    intro: { words: ['Finance.', 'Technology.', 'Applied AI.'], line: 'From source data to the decision' },
    name: {
      eyebrow: 'Finance & Technology Consultant',
      first: 'Daniel', middle: 'Navarro', last: 'Delgado',
      sub: 'Finance transformation, Oracle EPM and applied artificial intelligence',
      meta: ['Deloitte', 'Barcelona'],
    },
    flow: {
      title: ['From source data', 'to the <em>decision</em>'],
      stations: [
        { k: 'Source', t: 'Business systems', d: "SAP and the organisation's other finance and operational sources" },
        { k: 'Integration', t: 'Metadata, mappings and loads', d: 'ODI, Data Exchange and EPM Automate' },
        { k: 'Model', t: 'Oracle EPM Cloud', d: 'Cubes, dimensions, hierarchies and business rules' },
        { k: 'Output', t: 'Budget, forecast and reporting', d: 'Data Forms, Task Lists, Smart View and dashboards' },
      ],
      foot: 'Automation and applied AI, at any of the four steps',
    },
    c02: {
      kicker: 'Case 02 · Client project · Deloitte',
      title: ['Planning and controlling', 'for an industrial group,', 'moving to <em>Oracle EPM Cloud</em>'],
      context: "One of Spain's ten largest business groups by revenue",
      barsLabel: 'Results · processing time',
      bars: ['Calculation cube 1', 'Calculation cube 2'],
      before: 'Before · 100',
      fteUnit: 'FTE',
      fte: 'of manual workload removed by automating depreciation',
      stats: [
        { v: '≈100', l: 'calculation rules designed and validated' },
        { v: '10+', l: 'integrations under functional coordination' },
        { v: '30–40', l: 'mappings coordinated across systems' },
      ],
    },
    c01: {
      kicker: 'Case 01 · Internal initiative · Deloitte',
      title: ['From a spreadsheet', 'methodology', 'to a <em>diagnostic</em>', 'tool'],
      role: 'Full development of the tool',
      domains: 'finance domains',
      domainsSub: 'From a first domain to nine, all built into the tool',
      levers: ['Processes', 'Technology', 'Organisation'],
      maturity: 'Maturity from 1 to 5',
    },
    career: {
      title: ['From analyst', 'to <em>consultant</em>'],
      steps: [
        { when: 'Jul — Dec 2024', role: 'IT Business Consultant', org: 'CleverStrategy' },
        { when: 'Jan — Jun 2025', role: 'Finance & Technology Analyst', org: 'Deloitte' },
        { when: 'Jul 2025 — Jun 2026', role: 'Finance & Technology Senior Analyst', org: 'Deloitte', badge: 'FY26 · Exceeds expectations' },
        { when: 'Jul 2026 — Now', role: 'Finance & Technology Consultant', org: 'Deloitte', badge: 'Current role' },
      ],
    },
    edu: {
      title: ['Economics, business', 'and <em>psychology</em>'],
      items: [
        { grade: '9.7', of: 'out of 10', name: 'BSc in Economics', school: 'Universitat Pompeu Fabra', note: 'Award-winning, published thesis' },
        { grade: '29/30', of: '', name: 'Erasmus — International Business Economics', school: 'Università Milano-Bicocca', note: 'Magna Cum Laude' },
        { grade: '1.3', of: 'grade A', name: 'MSc in Business and Organisational Psychology', school: 'Steinbeis University Berlin', note: '' },
      ],
    },
    certs: {
      unit: 'certifications',
      ai: '20 of them in artificial intelligence',
      legendAi: 'Artificial intelligence',
      legendOther: 'Oracle Cloud, management and consulting',
    },
    method: { kicker: 'How I work', words: ['Understand', 'Build', 'Test', 'Share'] },
    world: {
      kicker: 'Explore in 3D',
      title: 'The valley of <em>data</em>',
      sub: 'My professional path turned into a landscape you explore with the camera',
      url: 'danielnavarro1600.github.io/en/explore',
    },
    close: {
      role: 'Finance & Technology Consultant',
      meta: 'Deloitte · Barcelona',
      ask: 'Shall we talk about your project?',
      url: 'danielnavarro1600.github.io',
    },
  },
};
