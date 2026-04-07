// Menu data synced with POS system

const PLACEHOLDER_IMAGES = {
  package: '/images/placeholders/package.svg',
  promo: '/images/placeholders/promo.svg',
  extra: '/images/placeholders/extra.svg',
};

export const menuData = {
  mainPackages: [
    { name: "Regular chicken", price: 39, image: "/images/menu/regular-chicken.webp", description: "1 kenkey, chicken, omelette, chicken frank & sauces" },
    { name: "Regular fish", price: 48, image: "/images/menu/regular-fish.webp", description: "1 kenkey, fish, omelette, chicken frank & sauces" },
    { name: "Turkey delight", price: 48, image: "/images/menu/turkey-delight.webp", description: "1 kenkey, turkey, omelette, chicken frank & sauces" },
    { name: "Double k sardine", price: 50, image: "/images/menu/double-k-sardine.webp", description: "2 kenkey, sardine, omelette, chicken frank & sauces" },
    { name: "Double k tuna", price: 65, image: "/images/menu/double-k-tuna.webp", description: "2 kenkey, tuna, omelette, chicken frank & sauces" },
    { name: "Pork lovers", price: 60, image: "/images/menu/pork-lovers.webp", description: "2 kenkey, pork, omelette, chicken frank & sauces" },
    { name: "Bossu", price: 62, image: "/images/menu/bossu.webp", description: "2 kenkey, chicken, gizzard, omelette, frank & sauces" },
    { name: "YOLO / Twa we num", price: 150, image: "/images/menu/yolo.webp", description: "3 kenkey, fish, chicken, pork, gizzard, turkey & more" },
    { name: "Cedi saver", price: 24, image: PLACEHOLDER_IMAGES.package, description: "1 kenkey & chicken" },
    { name: "Beefy up", price: 30, image: PLACEHOLDER_IMAGES.package, description: "1 kenkey, beef sausage & omelette" },
    { name: "Meatlovers (Pork)", price: 110, image: "/images/menu/meatlovers-pork.webp", description: "2 kenkey, pork, fish, turkey, beef sausage & omelette" },
    { name: "Meatlovers (Gizzard)", price: 110, image: "/images/menu/meatlovers-gizzard.webp", description: "2 kenkey, gizzard, fish, turkey, beef sausage & omelette" },
    { name: "Assorted rice", price: 100, image: PLACEHOLDER_IMAGES.package, description: "Assorted rice plate with chicken" },
    { name: "Gizzard pack with 1 kenkey", price: 45, image: "/images/menu/gizzard-pack-1-kenkey.webp", description: "1 kenkey, gizzard & omelette" },
    { name: "Gizzard pack with 2 kenkey", price: 50, image: "/images/menu/gizzard-pack-2-kenkey.webp", description: "2 kenkey, gizzard & omelette" },
  ],
  extras: [
    { name: "1 plate of assorted rice", price: 20, image: "/images/extras/assorted-rice-plate.webp" },
    { name: "1 kenkey", price: 8, image: "/images/extras/kenkey.webp" },
    { name: "1 omelette", price: 7, image: "/images/extras/omelette.webp" },
    { name: "1 piece chicken", price: 13, image: "/images/extras/chicken-piece.webp" },
    { name: "1 piece fish", price: 17, image: "/images/extras/fish-piece.webp" },
    { name: "1 beef sausage", price: 10, image: "/images/extras/beef-sausage.webp" },
    { name: "Extra komis sauce", price: 8, image: "/images/extras/komis-sauce.webp" },
    { name: "1 kenkey + sauces", price: 10, image: "/images/extras/kenkey-sauces.webp" },
    { name: "1 chicken sausage", price: 7, image: "/images/extras/chicken-sausage.webp" },
    { name: "1 tin sardine", price: 17, image: "/images/extras/tin-sardine.webp" },
    { name: "1 tin tuna", price: 27, image: "/images/extras/tin-tuna.webp" },
    { name: "1 bottle sobolo (small)", price: 10, image: "/images/extras/sobolo-small.webp" },
    { name: "1 bottle sobolo (big)", price: 12, image: "/images/extras/sobolo-big.webp" },
    { name: "1 turkey", price: 17, image: "/images/extras/turkey.webp" },
    { name: "Pork", price: 30, image: "/images/extras/pork.webp" },
    { name: "Gizzard", price: 20, image: "/images/extras/gizzard.webp" },
    { name: "Soft drinks", price: 10, image: "/images/extras/soft-drinks.webp" },
    { name: "Bottled water", price: 5, image: "/images/extras/bottled-water.webp" },
    { name: "Ceres juice", price: 26, image: PLACEHOLDER_IMAGES.extra },
    { name: "Tsoofi", price: 35, image: "/images/extras/tsoofi.webp" },
    { name: "Shrimps", price: 20, image: PLACEHOLDER_IMAGES.extra },
  ],
  promotions: [
    { name: "Students Promo - Option 1", price: 50, image: "/images/promos/students-option1.webp", description: "1 kenkey, chicken, egg & gizzard" },
    { name: "Students Promo - Option 2", price: 50, image: "/images/promos/students-option2.webp", description: "1 kenkey, turkey, fish & egg" },
    { name: "Love box package", price: 200, image: PLACEHOLDER_IMAGES.promo, description: "Special love box package for two" },
  ],
};

export const categories = [
  { key: 'all', label: 'All', shortLabel: 'All' },
  { key: 'mainPackages', label: 'Packages', shortLabel: 'Packages' },
  { key: 'promotions', label: 'Promos', shortLabel: 'Promos' },
  { key: 'extras', label: 'Extras & Drinks', shortLabel: 'Extras' },
];

export function getAllItems() {
  return [
    ...menuData.mainPackages.map(item => ({ ...item, category: 'mainPackages' })),
    ...menuData.promotions.map(item => ({ ...item, category: 'promotions' })),
    ...menuData.extras.map(item => ({ ...item, category: 'extras' })),
  ];
}

export function formatPrice(amount) {
  return `GH\u20B5 ${Number(amount).toFixed(2)}`;
}
