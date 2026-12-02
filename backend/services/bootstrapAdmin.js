const bcrypt = require('bcryptjs');
const { prisma } = require('../config/db');
const { seedDefaultUserData } = require('../controllers/auth');

const ADMIN_USERNAME = 'Admin';

async function bootstrapAdmin() {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('ADMIN_PASSWORD is required in production to bootstrap the Admin account');
    }
    return;
  }
  if (password.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters');
  }

  const existingAdmin = await prisma.user.findUnique({
    where: { username: ADMIN_USERNAME }
  });
  if (existingAdmin) return;

  const hashedPassword = await bcrypt.hash(password, 10);
  await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.create({
      data: {
        name: ADMIN_USERNAME,
        username: ADMIN_USERNAME,
        email: null,
        password: hashedPassword,
        email_notifications: false,
        push_notifications: false
      }
    });
    await seedDefaultUserData(user.id, transaction);
  });

  console.log('Bootstrap Admin account created.');
}

module.exports = { bootstrapAdmin };
