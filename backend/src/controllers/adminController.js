const { fn, col, Op } = require('sequelize');
const { sequelize, Order, OrderItem, Variant, Product, User } = require('../models');

// GET /api/admin/stats
exports.stats = async (req, res) => {
  const notCancelled = { status: { [Op.ne]: 'cancelled' } };
  const [revenue, orderCount, customers, byStatus, lowStock, topProducts, recent] = await Promise.all([
    Order.sum('total', { where: notCancelled }),
    Order.count({ where: notCancelled }),
    User.count({ where: { role: 'customer' } }),
    Order.findAll({ attributes: ['status', [fn('COUNT', col('id')), 'count']], group: ['status'], raw: true }),
    Variant.findAll({
      where: { stock: { [Op.lte]: 5 } },
      include: [{ model: Product, as: 'product', attributes: ['name', 'slug'], where: { active: true } }],
      order: [['stock', 'ASC']],
      limit: 8,
    }),
    OrderItem.findAll({
      attributes: ['name', [fn('SUM', col('quantity')), 'sold'], [sequelize.literal('SUM("OrderItem"."price" * "OrderItem"."quantity")'), 'revenue']],
      include: [{ model: Order, attributes: [], where: notCancelled }],
      group: ['OrderItem.name'],
      order: [[sequelize.literal('sold'), 'DESC']],
      limit: 5,
      raw: true,
    }),
    Order.findAll({ order: [['createdAt', 'DESC']], limit: 5, attributes: ['orderNumber', 'fullName', 'total', 'status', 'paymentMethod', 'createdAt'] }),
  ]);

  res.json({
    success: true,
    data: {
      revenue: Number(revenue) || 0,
      orders: orderCount,
      customers,
      averageOrder: orderCount ? Math.round(Number(revenue || 0) / orderCount) : 0,
      byStatus: Object.fromEntries(byStatus.map((r) => [r.status, Number(r.count)])),
      lowStock: lowStock.map((v) => ({ id: v.id, name: v.product.name, slug: v.product.slug, ml: v.ml, stock: v.stock })),
      topProducts: topProducts.map((p) => ({ name: p.name, sold: Number(p.sold), revenue: Number(p.revenue) })),
      recentOrders: recent,
    },
  });
};

// GET /api/admin/customers
exports.customers = async (req, res) => {
  const users = await User.findAll({
    where: { role: 'customer' },
    attributes: {
      include: [
        [sequelize.literal('(SELECT COUNT(*) FROM "orders" WHERE "orders"."userId" = "User"."id")'), 'orderCount'],
        [sequelize.literal('(SELECT COALESCE(SUM("total"),0) FROM "orders" WHERE "orders"."userId" = "User"."id" AND "orders"."status" != \'cancelled\')'), 'totalSpent'],
      ],
    },
    order: [['createdAt', 'DESC']],
  });
  // Postgres returns counts and sums as strings; send numbers to the frontend
  res.json({
    success: true,
    data: users.map((u) => ({ ...u.toJSON(), orderCount: Number(u.get('orderCount')), totalSpent: Number(u.get('totalSpent')) })),
  });
};
