// The product categories. `id` is what goes in products.json.
// `photo` is an optional homepage picture from public/products/. Without one, the first product's photo is used.
export const categories = [
  { id: "fidgets", label: "Fidgets", blurb: "Something nice to keep your hands busy.", photo: "dragon-egg-closed" },
  { id: "can-holders", label: "12 oz can holders", blurb: "Dress up your drink." },
  { id: "keychains", label: "Keychains", blurb: "A little something for your keys or bag.", photo: "can-openers-all" },
  { id: "extras", label: "Extras", blurb: "All the other little things I make.", photo: "earrings-both" },
];
export const categoryLabel = (id) => categories.find((c) => c.id === id)?.label ?? id;
