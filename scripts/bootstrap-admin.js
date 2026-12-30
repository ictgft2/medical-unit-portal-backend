import mongoose from 'mongoose';

const email = process.argv[2]?.trim().toLowerCase();
const mongoUri = process.env.MONGO_URI;

if (!email || !mongoUri) {
  throw new Error(
    'Usage: npm run auth:bootstrap-admin -- <existing-user-email>; MONGO_URI must be set',
  );
}

try {
  await mongoose.connect(mongoUri);
  const users = mongoose.connection.collection('users');
  const roles = mongoose.connection.collection('roles');
  const user = await users.findOne({ email }, { projection: { _id: 1 } });

  if (!user) {
    throw new Error(
      `No account found for ${email}. Sign up first, then run this command.`,
    );
  }

  const now = new Date();
  await roles.updateOne(
    { name: 'admin' },
    {
      $set: { permissions: ['roles:manage', 'users:read'] },
      $setOnInsert: { name: 'admin', createdAt: now },
      $currentDate: { updatedAt: true },
    },
    { upsert: true },
  );

  const adminRole = await roles.findOne({ name: 'admin' });
  await users.updateOne(
    { _id: user._id },
    { $addToSet: { roleIds: adminRole._id } },
  );

  console.log(`Admin role assigned to ${email}.`);
} finally {
  await mongoose.disconnect();
}
