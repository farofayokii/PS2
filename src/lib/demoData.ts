import type { GameProduct } from '../types/game';

/**
 * Generated hero artwork path (used for the storefront hero section).
 */
export const HERO_BANNER_IMAGE = '/src/assets/images/hero_ps2_banner_1797813244520.jpg';
export const DEMO_DISC_IMAGE = '/src/assets/images/demo_disc_ps2_silver_1797813246674.jpg';

/**
 * Demonstration products used ONLY until real products are registered or while
 * the admin has not dismissed demo mode. Clearly flagged with `isDemo: true`
 * and removable from the Admin Panel with one click.
 */
export const LOCAL_DEMO_GAMES: GameProduct[] = [
  {
    id: 'demo-vale-dos-colossos',
    code: 'PS2-001',
    name: 'Crônicas do Vale Antigo',
    slug: 'cronicas-do-vale-antigo',
    price: 189.9,
    category: 'aventura',
    description:
      'Exemplo de demonstração editável e removível no Painel Admin. Edição física completa com capa original em ótimo estado de conservação e disco revisado.',
    stock: 3,
    status: 'disponivel',
    platform: 'PlayStation 2',
    releaseYear: 2005,
    isNewRelease: true,
    isFeatured: true,
    isDemo: true,
    isLocalDemo: true,
    coverImageUrl: '/src/assets/images/demo_cover_colossus_1797813244133.jpg',
    discImageUrl: DEMO_DISC_IMAGE,
    spineStartRatio: 0.474,
    spineEndRatio: 0.526,
    createdBy: 'demo',
    createdAtMs: 1735000000004,
    updatedAtMs: 1735000000004,
  },
  {
    id: 'demo-midnight-express',
    code: 'PS2-002',
    name: 'Noite em Tóquio Drift',
    slug: 'noite-em-toquio-drift',
    price: 149.9,
    category: 'corrida',
    description:
      'Exemplo de demonstração editável e removível no Painel Admin. Corrida noturna em rodovias urbanas com embalagem de DVD em excelente estado e encarte preservado.',
    stock: 5,
    status: 'disponivel',
    platform: 'PlayStation 2',
    releaseYear: 2004,
    isNewRelease: true,
    isFeatured: false,
    isDemo: true,
    isLocalDemo: true,
    coverImageUrl: '/src/assets/images/demo_cover_midnight_drift_1797813246176.jpg',
    discImageUrl: DEMO_DISC_IMAGE,
    spineStartRatio: 0.474,
    spineEndRatio: 0.526,
    createdBy: 'demo',
    createdAtMs: 1735000000003,
    updatedAtMs: 1735000000003,
  },
  {
    id: 'demo-mansao-bruma',
    code: 'PS2-003',
    name: 'Mansão da Bruma',
    slug: 'mansao-da-bruma',
    price: 219.9,
    category: 'terror',
    description:
      'Exemplo de demonstração editável e removível no Painel Admin. Clássico de sobrevivência e atmosfera sombria com caixa azul translúcida preservada e disco sem riscos profundos.',
    stock: 2,
    status: 'disponivel',
    platform: 'PlayStation 2',
    releaseYear: 2003,
    isNewRelease: false,
    isFeatured: false,
    isDemo: true,
    isLocalDemo: true,
    coverImageUrl: '/src/assets/images/demo_cover_crimson_manor_1797813247940.jpg',
    discImageUrl: DEMO_DISC_IMAGE,
    spineStartRatio: 0.474,
    spineEndRatio: 0.526,
    createdBy: 'demo',
    createdAtMs: 1735000000002,
    updatedAtMs: 1735000000002,
  },
  {
    id: 'demo-lamina-lunar',
    code: 'PS2-004',
    name: 'Lâmina sob a Lua',
    slug: 'lamina-sob-a-lua',
    price: 169.9,
    category: 'acao',
    description:
      'Exemplo de demonstração editável e removível no Painel Admin. Ação samurai em cenários feudais sob luar azulado. Produto físico de colecionador, testado e funcionando perfeitamente.',
    stock: 4,
    status: 'disponivel',
    platform: 'PlayStation 2',
    releaseYear: 2006,
    isNewRelease: true,
    isFeatured: false,
    isDemo: true,
    isLocalDemo: true,
    coverImageUrl: '/src/assets/images/demo_cover_blade_moon_1797813247566.jpg',
    discImageUrl: DEMO_DISC_IMAGE,
    spineStartRatio: 0.474,
    spineEndRatio: 0.526,
    createdBy: 'demo',
    createdAtMs: 1735000000001,
    updatedAtMs: 1735000000001,
  },
];
