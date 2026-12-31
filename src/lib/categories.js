// The three product categories. `id` is what goes in products.json.
export const categories = [
  { id: "fidgets", label: "Fidgets", blurb: "Something nice to keep your hands busy." },
  { id: "can-holders", label: "12 oz can holders", blurb: "Dress up your drink." },
  { id: "keychains", label: "Keychains", blurb: "A little something for your keys or bag." },
];
export const categoryLabel = (id) => categories.find((c) => c.id === id)?.label ?? id;
