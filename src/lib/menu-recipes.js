// Menu item → ingredient mappings (synced from restaurant-pos-v2/src/utils/constants.js)
// An item is "sold out" when ANY required ingredient has current_stock === 0 in the POS inventory table.

export const menuRecipes = {
  "Regular chicken": ['kenkey', 'chicken', 'omelette', 'chicken_frank'],
  "Regular fish": ['kenkey', 'fish', 'omelette', 'chicken_frank'],
  "Turkey delight": ['kenkey', 'turkey', 'omelette', 'chicken_frank'],
  "Double k sardine": ['kenkey', 'sardine', 'omelette', 'chicken_frank'],
  "Double k tuna": ['kenkey', 'tuna', 'omelette', 'chicken_frank'],
  "Pork lovers": ['kenkey', 'pork', 'omelette', 'chicken_frank'],
  "Bossu": ['kenkey', 'chicken', 'gizzard', 'omelette', 'chicken_frank'],
  "YOLO / Twa we num": ['kenkey', 'fish', 'chicken', 'pork', 'gizzard', 'turkey', 'omelette', 'chicken_frank', 'beef_sausage'],
  "Cedi saver": ['kenkey', 'chicken'],
  "Beefy up": ['kenkey', 'beef_sausage', 'omelette'],
  "Meatlovers": ['kenkey', 'chicken', 'fish', 'turkey', 'beef_sausage', 'omelette'],
  "Promo pack": ['kenkey', 'chicken', 'omelette', 'chicken_frank'],
  "TikTok Turkey": ['kenkey', 'turkey', 'omelette', 'chicken_frank'],
  "Ghanaman": ['kenkey', 'fish', 'chicken', 'omelette'],
  "Assorted rice": ['assorted_rice', 'chicken'],
  "Bossu reloaded": ['kenkey', 'chicken', 'gizzard', 'turkey', 'omelette', 'chicken_frank'],
  "Gizzard pack with 1 kenkey": ['kenkey', 'gizzard', 'omelette'],
  "Gizzard pack with 2 kenkey": ['kenkey', 'gizzard', 'omelette'],
  "Students Promo - Option 1": ['kenkey', 'chicken', 'omelette', 'gizzard'],
  "Students Promo - Option 2": ['kenkey', 'turkey', 'fish', 'omelette'],
  // Extras
  "1 kenkey": ['kenkey'],
  "1 omelette": ['omelette'],
  "1 piece chicken": ['chicken'],
  "1 piece fish": ['fish'],
  "1 beef sausage": ['beef_sausage'],
  "Extra komis sauce": ['komis_sauce'],
  "1 kenkey + sauces": ['kenkey', 'komis_sauce'],
  "1 chicken sausage": ['chicken_frank'],
  "1 tin sardine": ['sardine'],
  "1 tin tuna": ['tuna'],
  "1 bottle sobolo (small)": ['sobolo_small'],
  "1 bottle sobolo (big)": ['sobolo_big'],
  "1 turkey": ['turkey'],
  "Pork": ['pork'],
  "Gizzard": ['gizzard'],
  "Soft drinks": ['soft_drink'],
  "Bottled water": ['bottled_water'],
  "1 plate of assorted rice": ['assorted_rice'],
  "Tsoofi": ['tsoofi'],
  "Shrimps": ['shrimps'],
};

/**
 * Given a set of out-of-stock ingredient IDs, return the set of menu item names that are sold out.
 * An item is sold out when ANY of its required ingredients is out of stock.
 */
export function computeSoldOutItems(outOfStockIngredients) {
  const soldOut = new Set();
  for (const [itemName, ingredients] of Object.entries(menuRecipes)) {
    if (ingredients.some((id) => outOfStockIngredients.has(id))) {
      soldOut.add(itemName);
    }
  }
  return soldOut;
}
