require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize, User, Product, Variant, Review } = require('../models');

// Placeholder catalogue. Edit names, prices and notes here (or later in the admin panel).
// Bottle images: frontend/public/products/<slug>.webp  Campaign posters: frontend/public/posters/<slug>.webp
const PRODUCTS = [
  {
    name: 'Oud Al Royale',
    slug: 'oud-al-royale',
    tagline: 'The finest oud, for those who seek more',
    description: 'A majestic blend of rare oud, rich spices and sensual woods, crafted for the elite. Our most premium article.',
    family: 'Woody',
    mood: 'Evening',
    gender: 'Unisex',
    profile: 'Rose, Saffron, Oud, Sandalwood, Musk',
    notesTop: 'Bergamot, Saffron, Rose',
    notesHeart: 'Jasmine, Oud, Amber',
    notesBase: 'Sandalwood, Musk, Patchouli',
    badge: 'Most premium article',
    longevity: 5,
    sillage: 5,
    accent: '#6B0F1A',
    featured: true,
    variants: [{ ml: 50, price: 2699, compareAtPrice: 3199, stock: 30 }],
  },
  {
    name: 'Sultan e Sehar',
    slug: 'sultan-e-sehar',
    tagline: 'A fragrance that awakens your soul',
    description: 'A royal blend of tradition and mystery, crafted for unforgettable nights.',
    family: 'Woody',
    mood: 'Evening',
    gender: 'Unisex',
    profile: 'Citrus, Floral, Spicy, Woody, Musky',
    notesTop: 'Bergamot, Grapefruit, Citrus',
    notesHeart: 'Lavender, Violet, Pepper',
    notesBase: 'Sandalwood, Musk, Cedarwood',
    inspiredBy: 'TF Opium',
    longevity: 4,
    sillage: 4,
    accent: '#1E2340',
    featured: true,
    variants: [{ ml: 50, price: 2499, stock: 30 }],
  },
  {
    name: 'Eternelle',
    slug: 'eternelle',
    tagline: 'A fragrance that stays beyond time',
    description: 'A timeless blend of elegance, warmth and irresistible charm.',
    family: 'Floral',
    mood: 'Everyday',
    gender: 'Unisex',
    profile: 'Fruity, Fresh, Floral, Woody, Musky',
    notesTop: 'Bergamot, Lemon, Fruity notes',
    notesHeart: 'Jasmine, Rose, Spicy notes',
    notesBase: 'Oud, Amber, Musk, Sandalwood',
    longevity: 4,
    sillage: 3,
    accent: '#7A5320',
    featured: false,
    variants: [{ ml: 50, price: 2499, stock: 30 }],
  },
  {
    name: 'Pehchan',
    slug: 'pehchan',
    tagline: 'A fragrance that defines your identity',
    description: 'Bold, mysterious and unforgettable, a true reflection of your presence.',
    family: 'Amber',
    mood: 'Evening',
    gender: 'Men',
    profile: 'Warm Spicy, Woody, Amber, Leather, Sweet',
    notesTop: 'Bergamot, Mandarin, Pink pepper',
    notesHeart: 'Jasmine, Lotus, Vanilla',
    notesBase: 'Patchouli, Amber, Sandalwood',
    inspiredBy: 'TF Opium',
    longevity: 5,
    sillage: 4,
    accent: '#4A1410',
    featured: true,
    variants: [{ ml: 50, price: 2299, stock: 30 }],
  },
  {
    name: 'Fleurea',
    slug: 'fleurea',
    tagline: 'A fragrance that blooms with you',
    description: 'A delicate blend of fruits and florals, crafted for the modern woman.',
    family: 'Fruity Floral',
    mood: 'Daytime',
    gender: 'Women',
    profile: 'Fruity, Floral, Sweet, Clean',
    notesTop: 'Passionfruit, Grapefruit, Pineapple, Mandarin orange, Strawberry, Cherry',
    notesHeart: 'Peony, Jasmine, Red berries, Lily of the valley, Vanilla orchid',
    notesBase: 'Musk, Woody notes, Oakmoss',
    longevity: 4,
    sillage: 3,
    accent: '#9C3D55',
    featured: true,
    variants: [{ ml: 50, price: 2299, stock: 30 }],
  },
];

async function seed() {
  await sequelize.sync({ force: true });

  const admin = await User.create({
    name: 'Store Admin',
    email: process.env.ADMIN_EMAIL || 'admin@aljawad.pk',
    passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin@123', 10),
    role: 'admin',
  });
  const customer = await User.create({
    name: 'Ayesha Khan',
    email: 'customer@aljawad.pk',
    phone: '0300-1234567',
    passwordHash: await bcrypt.hash('Customer@123', 10),
  });
  const reviewer = await User.create({ name: 'Hamza Ali', email: 'hamza@example.com', passwordHash: await bcrypt.hash('Hamza@1234', 10) });

  for (const [i, { variants, ...p }] of PRODUCTS.entries()) {
    const product = await Product.create({ ...p, image: `/products/${p.slug}.webp`, poster: `/posters/${p.slug}.webp`, sortOrder: i });
    await Variant.bulkCreate(variants.map((v) => ({ ...v, productId: product.id })));
  }

  const bySlug = Object.fromEntries((await Product.findAll()).map((p) => [p.slug, p.id]));
  await Review.bulkCreate([
    { userId: customer.id, productId: bySlug['oud-al-royale'], rating: 5, title: 'Lasts all night', comment: 'Wore it to a wedding and people kept asking what it was. Still there the next morning.' },
    { userId: reviewer.id, productId: bySlug['oud-al-royale'], rating: 4, title: 'Rich and strong', comment: 'Proper oud with a soft rose. Two sprays are enough.' },
    { userId: customer.id, productId: bySlug['fleurea'], rating: 5, title: 'My everyday scent', comment: 'Fruity and fresh, not too sweet. Perfect for university.' },
    { userId: reviewer.id, productId: bySlug['pehchan'], rating: 5, title: 'Compliment magnet', comment: 'Warm and sweet with a spicy start. Great for evenings.' },
    { userId: reviewer.id, productId: bySlug['sultan-e-sehar'], rating: 4, title: 'Fresh then woody', comment: 'Citrus opening, dries down to a lovely woody musk.' },
  ]);

  console.log(`Seeded ${PRODUCTS.length} perfumes for Al Jawad Collections.`);
  console.log(`Admin login:    ${admin.email} / ${process.env.ADMIN_PASSWORD || 'Admin@123'}`);
  console.log('Customer login: customer@aljawad.pk / Customer@123');
  await sequelize.close();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
