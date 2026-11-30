export const photos = {
  hero: "https://images.unsplash.com/photo-1632776350300-11016768b521?auto=format&fit=crop&w=1600&q=85",
  avocado:
    "https://images.unsplash.com/photo-1567306295427-94503f8300d7?auto=format&fit=crop&w=900&q=85",
  tomato:
    "https://images.unsplash.com/photo-1589483233144-795633bf597c?auto=format&fit=crop&w=900&q=85",
  vegetables:
    "https://images.unsplash.com/photo-1656832020447-bc9446b5028a?auto=format&fit=crop&w=900&q=85",
  carrots:
    "https://images.unsplash.com/photo-1471193945509-9ad0617afabf?auto=format&fit=crop&w=900&q=85",
} as const;

export const productImages: Record<string, string> = {
  "AGU-0426": photos.avocado,
  "JIT-1082": photos.tomato,
  "CAN-0314": photos.vegetables,
  "ZAN-0881": photos.carrots,
  "LIM-0319": photos.vegetables,
  "MAN-0148": photos.tomato,
  "MAI-0932": photos.vegetables,
};
