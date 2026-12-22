// Textos del showreel, en los dos idiomas. Los datos salen todos de la web
// (index.html y en/index.html): si cambia uno allí, se cambia aquí y se
// vuelve a generar el vídeo (ver README.md). Las cifras escritas con cuentas
// (−80 %, −90 %, 2, 9 y 34) y las 20 estrellas doradas están en film.js.
// Entre asteriscos, lo que va en cursiva dorada. «|» separa líneas.
window.CONTENT = {
  es: {
    intro: ['Un dato, solo, no dice nada.', 'Miles juntos hacen ruido.', 'Hasta que das con *el ángulo.*'],
    name: { lines: ['Daniel', '*Navarro Delgado*'], role: 'Finance & Technology Consultant', meta: 'Deloitte · Barcelona' },
    flow: [
      ['Origen', 'SAP y otras fuentes de negocio'],
      ['Integración', 'ODI, Data Exchange y EPM Automate'],
      ['Modelo', 'Oracle EPM Cloud'],
      ['*Decisión*', 'Presupuesto, forecast y reporting'],
    ],
    c02: {
      title: { h: ['Uno de los 10 mayores', 'grupos empresariales', 'de España', 'por facturación'], v: ['Uno de los 10', 'mayores grupos', 'empresariales de España', 'por facturación'] },
      sub: { h: ['Su planificación,', 'en Oracle EPM Cloud'], v: ['Su planificación,', 'en Oracle EPM Cloud'] },
      time: 'de tiempo de proceso', cubes: ['Cubo de cálculo 1', 'Cubo de cálculo 2'],
      fte: { h: ['FTE de carga', 'manual *eliminada*'], v: ['FTE de carga', 'manual *eliminada*'] }, fteSub: 'al automatizar las amortizaciones',
    },
    c01: { title: { h: ['Nueve dominios', 'financieros,', '*una herramienta*'], v: ['Nueve dominios', 'financieros,', '*una herramienta*'] }, sub: ['Diagnóstico de', 'madurez financiera'] },
    edu: [['9,7', 'sobre 10', 'TFG de Economía', 'Pompeu Fabra'], ['29', 'sobre 30', 'Erasmus', 'Milano-Bicocca'], ['1,3', 'nota A', 'Máster en psicología empresarial', 'Steinbeis Berlin']],
    career: [
      ['IT Business', '*Consultant*', 'CleverStrategy', 'Jul — Dic 2024'],
      ['Finance & Technology', '*Analyst*', 'Deloitte', 'Ene — Jun 2025'],
      ['Finance & Technology', '*Senior Analyst*', 'Deloitte', 'Jul 2025 — Jun 2026'],
      ['Finance & Technology', '*Consultant*', 'Deloitte', 'Jul 2026 — Hoy'],
    ],
    certs: { unit: '*certificaciones*', ai: '20 en inteligencia artificial' },
    world: { title: ['El valle del *dato*'], sub: 'Mi trayectoria, en un mundo 3D que puedes recorrer' },
    close: { ask: ['¿Lo miramos', 'juntos?'], who: 'Daniel Navarro Delgado', url: 'danielnavarro1600.github.io' },
  },
  en: {
    intro: ['One data point says nothing.', 'Thousands of them make noise.', 'Until you find *the angle.*'],
    name: { lines: ['Daniel', '*Navarro Delgado*'], role: 'Finance & Technology Consultant', meta: 'Deloitte · Barcelona' },
    flow: [
      ['Source', 'SAP and other business systems'],
      ['Integration', 'ODI, Data Exchange and EPM Automate'],
      ['Model', 'Oracle EPM Cloud'],
      ['*Decision*', 'Budget, forecast and reporting'],
    ],
    c02: {
      title: { h: ['One of Spain’s ten', 'largest business groups', 'by revenue'], v: ['One of Spain’s ten', 'largest business', 'groups by revenue'] },
      sub: { h: ['Its planning,', 'on Oracle EPM Cloud'], v: ['Its planning,', 'on Oracle EPM Cloud'] },
      time: 'processing time', cubes: ['Calculation cube 1', 'Calculation cube 2'],
      fte: { h: ['FTE of manual', 'work *removed*'], v: ['FTE of manual', 'work *removed*'] }, fteSub: 'by automating depreciation',
    },
    c01: { title: { h: ['Nine finance', 'domains,', '*one tool*'], v: ['Nine finance', 'domains,', '*one tool*'] }, sub: ['Finance maturity', 'assessment'] },
    edu: [['9.7', 'out of 10', 'Economics thesis', 'Pompeu Fabra'], ['29', 'out of 30', 'Erasmus', 'Milano-Bicocca'], ['1.3', 'grade A', 'MSc in business psychology', 'Steinbeis Berlin']],
    career: [
      ['IT Business', '*Consultant*', 'CleverStrategy', 'Jul — Dec 2024'],
      ['Finance & Technology', '*Analyst*', 'Deloitte', 'Jan — Jun 2025'],
      ['Finance & Technology', '*Senior Analyst*', 'Deloitte', 'Jul 2025 — Jun 2026'],
      ['Finance & Technology', '*Consultant*', 'Deloitte', 'Jul 2026 — Now'],
    ],
    certs: { unit: '*certifications*', ai: '20 in artificial intelligence' },
    world: { title: ['The valley of *data*'], sub: 'My career, as a 3D world you can explore' },
    close: { ask: ['Shall we look', 'at it together?'], who: 'Daniel Navarro Delgado', url: 'danielnavarro1600.github.io' },
  },
};
