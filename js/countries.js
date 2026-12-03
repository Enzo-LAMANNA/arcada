// Liste des pays et drapeaux pour les profils & classements Arcada
(function () {
  const LIST = [
    { code: 'FR', name: 'France', flag: '🇫🇷' },
    { code: 'BE', name: 'Belgique', flag: '🇧🇪' },
    { code: 'CH', name: 'Suisse', flag: '🇨🇭' },
    { code: 'CA', name: 'Canada', flag: '🇨🇦' },
    { code: 'LU', name: 'Luxembourg', flag: '🇱🇺' },
    { code: 'MC', name: 'Monaco', flag: '🇲🇨' },
    { code: 'MA', name: 'Maroc', flag: '🇲🇦' },
    { code: 'DZ', name: 'Algérie', flag: '🇩🇿' },
    { code: 'TN', name: 'Tunisie', flag: '🇹🇳' },
    { code: 'SN', name: 'Sénégal', flag: '🇸🇳' },
    { code: 'CI', name: 'Côte d\'Ivoire', flag: '🇨🇮' },
    { code: 'CM', name: 'Cameroun', flag: '🇨🇲' },
    { code: 'MG', name: 'Madagascar', flag: '🇲🇬' },
    { code: 'HT', name: 'Haïti', flag: '🇭🇹' },
    { code: 'US', name: 'États-Unis', flag: '🇺🇸' },
    { code: 'GB', name: 'Royaume-Uni', flag: '🇬🇧' },
    { code: 'IE', name: 'Irlande', flag: '🇮🇪' },
    { code: 'DE', name: 'Allemagne', flag: '🇩🇪' },
    { code: 'ES', name: 'Espagne', flag: '🇪🇸' },
    { code: 'IT', name: 'Italie', flag: '🇮🇹' },
    { code: 'PT', name: 'Portugal', flag: '🇵🇹' },
    { code: 'NL', name: 'Pays-Bas', flag: '🇳🇱' },
    { code: 'AT', name: 'Autriche', flag: '🇦🇹' },
    { code: 'PL', name: 'Pologne', flag: '🇵🇱' },
    { code: 'SE', name: 'Suède', flag: '🇸🇪' },
    { code: 'NO', name: 'Norvège', flag: '🇳🇴' },
    { code: 'DK', name: 'Danemark', flag: '🇩🇰' },
    { code: 'FI', name: 'Finlande', flag: '🇫🇮' },
    { code: 'GR', name: 'Grèce', flag: '🇬🇷' },
    { code: 'CZ', name: 'Tchéquie', flag: '🇨🇿' },
    { code: 'RO', name: 'Roumanie', flag: '🇷🇴' },
    { code: 'HU', name: 'Hongrie', flag: '🇭🇺' },
    { code: 'UA', name: 'Ukraine', flag: '🇺🇦' },
    { code: 'TR', name: 'Turquie', flag: '🇹🇷' },
    { code: 'JP', name: 'Japon', flag: '🇯🇵' },
    { code: 'KR', name: 'Corée du Sud', flag: '🇰🇷' },
    { code: 'CN', name: 'Chine', flag: '🇨🇳' },
    { code: 'TW', name: 'Taïwan', flag: '🇹🇼' },
    { code: 'IN', name: 'Inde', flag: '🇮🇳' },
    { code: 'VN', name: 'Viêt Nam', flag: '🇻🇳' },
    { code: 'TH', name: 'Thaïlande', flag: '🇹🇭' },
    { code: 'ID', name: 'Indonésie', flag: '🇮🇩' },
    { code: 'PH', name: 'Philippines', flag: '🇵🇭' },
    { code: 'AU', name: 'Australie', flag: '🇦🇺' },
    { code: 'NZ', name: 'Nouvelle-Zélande', flag: '🇳🇿' },
    { code: 'BR', name: 'Brésil', flag: '🇧🇷' },
    { code: 'AR', name: 'Argentine', flag: '🇦🇷' },
    { code: 'MX', name: 'Mexique', flag: '🇲🇽' },
    { code: 'CO', name: 'Colombie', flag: '🇨🇴' },
    { code: 'CL', name: 'Chili', flag: '🇨🇱' },
    { code: 'PE', name: 'Pérou', flag: '🇵🇪' },
    { code: 'ZA', name: 'Afrique du Sud', flag: '🇿🇦' },
    { code: 'EG', name: 'Égypte', flag: '🇪🇬' },
    { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
    { code: 'AE', name: 'Émirats arabes unis', flag: '🇦🇪' },
    { code: 'SA', name: 'Arabie saoudite', flag: '🇸🇦' },
    { code: 'IL', name: 'Israël', flag: '🇮🇱' },
    { code: 'LB', name: 'Liban', flag: '🇱🇧' },
    { code: 'RU', name: 'Russie', flag: '🇷🇺' }
  ];

  const MAP = new Map(LIST.map((c) => [c.code, c]));

  window.ArcadaCountries = {
    list: LIST,
    get(code) {
      const k = String(code || 'FR').toUpperCase();
      return MAP.get(k) || { code: k, name: k, flag: '🏳️' };
    }
  };
})();
