// Liste des pays et vrais drapeaux visuels (images nettes compatibles Windows / Mac / Mobile)
(function () {
  const LIST = [
    { code: 'FR', name: 'France' },
    { code: 'BE', name: 'Belgique' },
    { code: 'CH', name: 'Suisse' },
    { code: 'CA', name: 'Canada' },
    { code: 'LU', name: 'Luxembourg' },
    { code: 'MC', name: 'Monaco' },
    { code: 'MA', name: 'Maroc' },
    { code: 'DZ', name: 'Algérie' },
    { code: 'TN', name: 'Tunisie' },
    { code: 'SN', name: 'Sénégal' },
    { code: 'CI', name: 'Côte d\'Ivoire' },
    { code: 'CM', name: 'Cameroun' },
    { code: 'MG', name: 'Madagascar' },
    { code: 'HT', name: 'Haïti' },
    { code: 'US', name: 'États-Unis' },
    { code: 'GB', name: 'Royaume-Uni' },
    { code: 'IE', name: 'Irlande' },
    { code: 'DE', name: 'Allemagne' },
    { code: 'ES', name: 'Espagne' },
    { code: 'IT', name: 'Italie' },
    { code: 'PT', name: 'Portugal' },
    { code: 'NL', name: 'Pays-Bas' },
    { code: 'AT', name: 'Autriche' },
    { code: 'PL', name: 'Pologne' },
    { code: 'SE', name: 'Suède' },
    { code: 'NO', name: 'Norvège' },
    { code: 'DK', name: 'Danemark' },
    { code: 'FI', name: 'Finlande' },
    { code: 'GR', name: 'Grèce' },
    { code: 'CZ', name: 'Tchéquie' },
    { code: 'RO', name: 'Roumanie' },
    { code: 'HU', name: 'Hongrie' },
    { code: 'UA', name: 'Ukraine' },
    { code: 'TR', name: 'Turquie' },
    { code: 'JP', name: 'Japon' },
    { code: 'KR', name: 'Corée du Sud' },
    { code: 'CN', name: 'Chine' },
    { code: 'TW', name: 'Taïwan' },
    { code: 'IN', name: 'Inde' },
    { code: 'VN', name: 'Viêt Nam' },
    { code: 'TH', name: 'Thaïlande' },
    { code: 'ID', name: 'Indonésie' },
    { code: 'PH', name: 'Philippines' },
    { code: 'AU', name: 'Australie' },
    { code: 'NZ', name: 'Nouvelle-Zélande' },
    { code: 'BR', name: 'Brésil' },
    { code: 'AR', name: 'Argentine' },
    { code: 'MX', name: 'Mexique' },
    { code: 'CO', name: 'Colombie' },
    { code: 'CL', name: 'Chili' },
    { code: 'PE', name: 'Pérou' },
    { code: 'ZA', name: 'Afrique du Sud' },
    { code: 'EG', name: 'Égypte' },
    { code: 'NG', name: 'Nigeria' },
    { code: 'AE', name: 'Émirats arabes unis' },
    { code: 'SA', name: 'Arabie saoudite' },
    { code: 'IL', name: 'Israël' },
    { code: 'LB', name: 'Liban' },
    { code: 'RU', name: 'Russie' }
  ];

  const MAP = new Map(LIST.map((c) => [c.code, c]));

  function get(code) {
    const raw = String(code || 'FR').trim().toUpperCase();
    const k = /^[A-Z]{2}$/.test(raw) ? raw : 'FR';
    const entry = MAP.get(k) || { code: k, name: k };
    return {
      code: entry.code,
      name: entry.name,
      flagUrl: `https://flagcdn.com/24x18/${entry.code.toLowerCase()}.png`,
      flagUrl2x: `https://flagcdn.com/48x36/${entry.code.toLowerCase()}.png`
    };
  }

  function createFlagEl(code, size = 'sm') {
    const c = get(code);
    const img = document.createElement('img');
    img.src = size === 'lg' ? c.flagUrl2x : c.flagUrl;
    img.srcset = `${c.flagUrl} 1x, ${c.flagUrl2x} 2x`;
    img.alt = c.name;
    img.setAttribute('data-tooltip', c.name);
    img.className = size === 'lg' ? 'arc-flag arc-flag-lg' : 'arc-flag';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => {
      const fb = document.createElement('span');
      fb.className = 'arc-flag-fallback';
      fb.textContent = c.code;
      img.replaceWith(fb);
    };
    return img;
  }

  window.ArcadaCountries = {
    list: LIST,
    get,
    createFlagEl
  };
})();
