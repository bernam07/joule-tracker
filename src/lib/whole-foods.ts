export interface FoodSearchItem {
  id: string;
  name: string;
  brand: string | null;
  source: "whole_food" | "open_food_facts";
  default_grams: number;
  serving_label: string | null;
  per_100g: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
  aliases?: string[];
}

export const WHOLE_FOODS: FoodSearchItem[] = [
  {
    id: "wf-chicken-breast",
    name: "Chicken breast, grilled",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 150,
    serving_label: "1 breast (~150g)",
    per_100g: { calories: 165, protein_g: 31, carbs_g: 0, fat_g: 3.6, fiber_g: 0 },
    aliases: ["frango", "peito de frango", "chicken"],
  },
  {
    id: "wf-turkey-breast",
    name: "Turkey breast, cooked",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 150,
    serving_label: "1 portion (150g)",
    per_100g: { calories: 135, protein_g: 30, carbs_g: 0, fat_g: 1.5, fiber_g: 0 },
    aliases: ["peru", "peito de peru", "turkey"],
  },
  {
    id: "wf-egg-whole",
    name: "Whole egg, boiled or scrambled",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 60,
    serving_label: "1 large egg (60g)",
    per_100g: { calories: 143, protein_g: 12.6, carbs_g: 0.7, fat_g: 9.5, fiber_g: 0 },
    aliases: ["ovo", "ovos", "egg", "eggs"],
  },
  {
    id: "wf-egg-white",
    name: "Egg whites",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 100,
    serving_label: "3 whites (~100g)",
    per_100g: { calories: 52, protein_g: 10.9, carbs_g: 0.7, fat_g: 0.2, fiber_g: 0 },
    aliases: ["claras", "claras de ovo", "egg white"],
  },
  {
    id: "wf-salmon",
    name: "Salmon fillet, grilled",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 150,
    serving_label: "1 fillet (150g)",
    per_100g: { calories: 208, protein_g: 20.4, carbs_g: 0, fat_g: 13.4, fiber_g: 0 },
    aliases: ["salmao", "salmão", "salmon"],
  },
  {
    id: "wf-tuna-water",
    name: "Tuna canned in water, drained",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 85,
    serving_label: "1 small can (85g)",
    per_100g: { calories: 116, protein_g: 25.5, carbs_g: 0, fat_g: 0.8, fiber_g: 0 },
    aliases: ["atum", "atum em agua", "tuna"],
  },
  {
    id: "wf-cod",
    name: "Cod (bacalhau), cooked",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 150,
    serving_label: "1 fillet (150g)",
    per_100g: { calories: 105, protein_g: 22.8, carbs_g: 0, fat_g: 0.9, fiber_g: 0 },
    aliases: ["bacalhau", "cod"],
  },
  {
    id: "wf-beef-lean",
    name: "Lean beef steak, grilled",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 150,
    serving_label: "1 steak (150g)",
    per_100g: { calories: 195, protein_g: 28, carbs_g: 0, fat_g: 8.5, fiber_g: 0 },
    aliases: ["bife", "vaca", "carne", "beef", "steak"],
  },
  {
    id: "wf-rice-white-cooked",
    name: "White / basmati rice, cooked",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 150,
    serving_label: "1 cup cooked (150g)",
    per_100g: { calories: 130, protein_g: 2.7, carbs_g: 28.2, fat_g: 0.3, fiber_g: 0.4 },
    aliases: ["arroz", "arroz basmati", "arroz branco", "rice", "basmati"],
  },
  {
    id: "wf-rice-brown-cooked",
    name: "Brown rice, cooked",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 150,
    serving_label: "1 cup cooked (150g)",
    per_100g: { calories: 112, protein_g: 2.6, carbs_g: 23.5, fat_g: 0.9, fiber_g: 1.8 },
    aliases: ["arroz integral", "brown rice"],
  },
  {
    id: "wf-oats",
    name: "Rolled oats, dry",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 50,
    serving_label: "1 bowl (50g dry)",
    per_100g: { calories: 389, protein_g: 16.9, carbs_g: 66.3, fat_g: 6.9, fiber_g: 10.6 },
    aliases: ["aveia", "flocos de aveia", "oatmeal", "oats"],
  },
  {
    id: "wf-pasta-cooked",
    name: "Pasta, cooked",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 180,
    serving_label: "1 bowl cooked (180g)",
    per_100g: { calories: 131, protein_g: 5, carbs_g: 25, fat_g: 1.1, fiber_g: 1.8 },
    aliases: ["massa", "esparguete", "macarrao", "pasta", "spaghetti"],
  },
  {
    id: "wf-potato-boiled",
    name: "Potato, boiled or baked",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 200,
    serving_label: "1 medium potato (200g)",
    per_100g: { calories: 87, protein_g: 1.9, carbs_g: 20.1, fat_g: 0.1, fiber_g: 1.8 },
    aliases: ["batata", "batata cozida", "potato"],
  },
  {
    id: "wf-sweet-potato",
    name: "Sweet potato, baked",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 200,
    serving_label: "1 medium (200g)",
    per_100g: { calories: 90, protein_g: 2, carbs_g: 20.7, fat_g: 0.2, fiber_g: 3.3 },
    aliases: ["batata doce", "sweet potato"],
  },
  {
    id: "wf-bread-sourdough",
    name: "Bread (sourdough / whole wheat)",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 50,
    serving_label: "1 thick slice (50g)",
    per_100g: { calories: 255, protein_g: 9, carbs_g: 49, fat_g: 2.2, fiber_g: 4.5 },
    aliases: ["pao", "pão", "torrada", "bread", "toast", "sourdough"],
  },
  {
    id: "wf-banana",
    name: "Banana",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 120,
    serving_label: "1 medium banana (120g)",
    per_100g: { calories: 89, protein_g: 1.1, carbs_g: 22.8, fat_g: 0.3, fiber_g: 2.6 },
    aliases: ["banana"],
  },
  {
    id: "wf-apple",
    name: "Apple",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 180,
    serving_label: "1 medium apple (180g)",
    per_100g: { calories: 52, protein_g: 0.3, carbs_g: 13.8, fat_g: 0.2, fiber_g: 2.4 },
    aliases: ["maca", "maçã", "apple"],
  },
  {
    id: "wf-avocado",
    name: "Avocado",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 75,
    serving_label: "1/2 avocado (75g)",
    per_100g: { calories: 160, protein_g: 2, carbs_g: 8.5, fat_g: 14.7, fiber_g: 6.7 },
    aliases: ["abacate", "avocado"],
  },
  {
    id: "wf-skyr",
    name: "Skyr / High-protein Greek yogurt (0% fat)",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 150,
    serving_label: "1 pot (150g)",
    per_100g: { calories: 62, protein_g: 11, carbs_g: 4, fat_g: 0.2, fiber_g: 0 },
    aliases: ["skyr", "iogurte grego", "iogurte proteico", "greek yogurt", "yogurt"],
  },
  {
    id: "wf-cottage-cheese",
    name: "Cottage cheese (low fat)",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 150,
    serving_label: "1 serving (150g)",
    per_100g: { calories: 82, protein_g: 11.1, carbs_g: 3.4, fat_g: 2.3, fiber_g: 0 },
    aliases: ["queijo fresco", "cottage", "cottage cheese"],
  },
  {
    id: "wf-milk-semi",
    name: "Semi-skimmed milk",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 250,
    serving_label: "1 glass (250ml)",
    per_100g: { calories: 47, protein_g: 3.4, carbs_g: 4.8, fat_g: 1.6, fiber_g: 0 },
    aliases: ["leite", "leite meio gordo", "milk"],
  },
  {
    id: "wf-whey",
    name: "Whey protein powder",
    brand: "Supplement",
    source: "whole_food",
    default_grams: 30,
    serving_label: "1 scoop (30g)",
    per_100g: { calories: 390, protein_g: 78, carbs_g: 7, fat_g: 5.5, fiber_g: 1 },
    aliases: ["whey", "proteina", "protein shake", "protein powder"],
  },
  {
    id: "wf-olive-oil",
    name: "Extra virgin olive oil",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 10,
    serving_label: "1 tbsp (~10g)",
    per_100g: { calories: 884, protein_g: 0, carbs_g: 0, fat_g: 100, fiber_g: 0 },
    aliases: ["azeite", "olive oil"],
  },
  {
    id: "wf-peanut-butter",
    name: "Peanut butter (100% natural)",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 16,
    serving_label: "1 tbsp (16g)",
    per_100g: { calories: 588, protein_g: 25, carbs_g: 20, fat_g: 50, fiber_g: 6 },
    aliases: ["manteiga de amendoim", "amendoim", "peanut butter"],
  },
  {
    id: "wf-almonds",
    name: "Almonds, raw or roasted",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 30,
    serving_label: "1 handful (30g)",
    per_100g: { calories: 579, protein_g: 21.2, carbs_g: 21.6, fat_g: 49.9, fiber_g: 12.5 },
    aliases: ["amendoas", "amêndoas", "almonds", "nuts"],
  },
  {
    id: "wf-broccoli",
    name: "Broccoli, steamed",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 100,
    serving_label: "1 cup (100g)",
    per_100g: { calories: 35, protein_g: 2.4, carbs_g: 7.2, fat_g: 0.4, fiber_g: 3.3 },
    aliases: ["brocolos", "brócolos", "broccoli"],
  },
  {
    id: "wf-mixed-salad",
    name: "Mixed green salad (no dressing)",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 100,
    serving_label: "1 large bowl (100g)",
    per_100g: { calories: 18, protein_g: 1.4, carbs_g: 3.2, fat_g: 0.2, fiber_g: 1.8 },
    aliases: ["salada", "alface", "salad", "lettuce"],
  },
  {
    id: "wf-chickpeas",
    name: "Chickpeas, cooked",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 130,
    serving_label: "1/2 cup cooked (130g)",
    per_100g: { calories: 164, protein_g: 8.9, carbs_g: 27.4, fat_g: 2.6, fiber_g: 7.6 },
    aliases: ["grao", "grão de bico", "chickpeas"],
  },
  {
    id: "wf-black-beans",
    name: "Black / kidney beans, cooked",
    brand: "Whole food",
    source: "whole_food",
    default_grams: 130,
    serving_label: "1/2 cup cooked (130g)",
    per_100g: { calories: 132, protein_g: 8.9, carbs_g: 23.7, fat_g: 0.5, fiber_g: 8.7 },
    aliases: ["feijao", "feijão", "beans"],
  },
  {
    id: "wf-espresso",
    name: "Espresso / Black coffee",
    brand: "Beverage",
    source: "whole_food",
    default_grams: 40,
    serving_label: "1 cup",
    per_100g: { calories: 2, protein_g: 0.1, carbs_g: 0, fat_g: 0, fiber_g: 0 },
    aliases: ["cafe", "café", "bica", "coffee", "espresso"],
  },
];

export function searchWholeFoods(query: string): FoodSearchItem[] {
  const normalized = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  if (!normalized) return WHOLE_FOODS.slice(0, 8);

  const terms = normalized.split(/\s+/).filter(Boolean);

  return WHOLE_FOODS.filter((food) => {
    const haystack = [food.name, ...(food.aliases ?? [])]
      .join(" ")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    return terms.every((t) => haystack.includes(t));
  }).slice(0, 6);
}
