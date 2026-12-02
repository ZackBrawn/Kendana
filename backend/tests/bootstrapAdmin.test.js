const bcrypt = require('bcryptjs');

jest.mock('../config/db', () => ({
  prisma: {
    user: {
      findUnique: jest.fn()
    },
    $transaction: jest.fn()
  }
}));

jest.mock('../controllers/auth', () => ({
  seedDefaultUserData: jest.fn()
}));

const { prisma } = require('../config/db');
const { seedDefaultUserData } = require('../controllers/auth');
const { bootstrapAdmin } = require('../services/bootstrapAdmin');

describe('bootstrapAdmin', () => {
  const transaction = { user: { create: jest.fn() } };
  const originalPassword = process.env.ADMIN_PASSWORD;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.ADMIN_PASSWORD = 'a-strong-password';
    process.env.NODE_ENV = 'production';
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.$transaction.mockImplementation((callback) => callback(transaction));
    transaction.user.create.mockResolvedValue({ id: 42 });
  });

  afterEach(() => {
    jest.clearAllMocks();
    if (originalPassword === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = originalPassword;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });

  test('creates an email-less Admin and seeds its default data transactionally', async () => {
    await bootstrapAdmin();

    const [{ data }] = transaction.user.create.mock.calls[0];
    expect(data).toMatchObject({
      name: 'Admin',
      username: 'Admin',
      email: null
    });
    expect(await bcrypt.compare(process.env.ADMIN_PASSWORD, data.password)).toBe(true);
    expect(seedDefaultUserData).toHaveBeenCalledWith(42, transaction);
  });

  test('does not replace an existing Admin account', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 42 });

    await bootstrapAdmin();

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  test('rejects missing or weak production passwords', async () => {
    delete process.env.ADMIN_PASSWORD;
    await expect(bootstrapAdmin()).rejects.toThrow('ADMIN_PASSWORD is required');

    process.env.ADMIN_PASSWORD = 'admin';
    await expect(bootstrapAdmin()).rejects.toThrow('at least 12 characters');
  });
});
