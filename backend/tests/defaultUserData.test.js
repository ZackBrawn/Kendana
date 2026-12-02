jest.mock('../config/db', () => ({
  prisma: {
    transactionType: { upsert: jest.fn() },
    wallet: { createMany: jest.fn() },
    category: { createMany: jest.fn() },
    customNotification: { create: jest.fn() }
  }
}));

const { prisma } = require('../config/db');
const { seedDefaultUserData } = require('../controllers/auth');

describe('seedDefaultUserData', () => {
  afterEach(() => jest.clearAllMocks());

  test('seeds the configured expense categories for a new user', async () => {
    await seedDefaultUserData(7);

    const expenses = prisma.category.createMany.mock.calls[0][0].data;
    expect(expenses.map(({ category_name }) => category_name)).toEqual([
      'Makanan',
      'Minuman',
      'Transportasi',
      'Belanja Bulanan',
      'Tagihan & Utilitas',
      'Kesehatan',
      'Pendidikan',
      'Hiburan & Rekreasi',
      'Pulsa & Internet',
      'Pakaian & Gaya Hidup',
      'Otomotif & Service',
      'Hobi & Olahraga',
      'Tempat Tinggal',
      'Rokok',
      'Snack'
    ]);
  });
});
