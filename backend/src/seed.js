import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import { resetOfficialScenarioData } from './services/demoScenarioSeeder.js';

async function seed() {
  await connectDB();

  console.log('[Seed] Ensuring demo accounts...');
  await User.deleteMany({});
  const adminPasswordHash = await bcrypt.hash('Admin@123', 10);
  const coordPasswordHash = await bcrypt.hash('Coord@123', 10);
  const [adminUser] = await User.create([
    {
      name: 'Rohan Sharma',
      email: 'admin@festguard.edu',
      passwordHash: adminPasswordHash,
      role: 'admin',
      avatarInitials: 'RS',
    },
    {
      name: 'Priya Menon',
      email: 'coord@festguard.edu',
      passwordHash: coordPasswordHash,
      role: 'coordinator',
      avatarInitials: 'PM',
    },
  ]);

  console.log('[Seed] Seeding Official Problem 3 scenario (5,000 attendees / 50 volunteers / 10 venues / 30 events / ₹5,00,000)...');
  const result = await resetOfficialScenarioData({ adminUserId: adminUser._id });

  console.log('[Seed] Complete!');
  console.log(`  - Target Attendees: ${result.totalAttendees}`);
  console.log(`  - Venues: ${result.venues} (10 venues incl. VEN-06 cap 220 & VEN-07 cap 120)`);
  console.log(`  - Volunteers: ${result.volunteers} (staggered shifts)`);
  console.log(`  - Events: ${result.events} (incl. EVT-SPK & EVT-WS200 200-attendee workshop)`);
  console.log(`  - Resources: ${result.resources}`);
  console.log(`  - Baseline Operating Cost: ₹${result.totalOperatingCost.toLocaleString('en-IN')} / ₹5,00,000`);
  console.log(`  - Baseline Valid: ${result.baselineRevision.validationSummary.isValid} (Score: ${result.baselineRevision.scoreSnapshot.totalScore}/100)`);
  console.log('  - Demo Admin Login: admin@festguard.edu / Admin@123');
  console.log('  - Demo Coord Login: coord@festguard.edu / Coord@123');
  process.exit(0);
}

seed().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
