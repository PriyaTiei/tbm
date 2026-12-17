/**
 * Idempotent provisioning script for Facility & Utility GL (level 30) and AM (level 40) users.
 *
 * Usage (on database server):
 *   node backend/scripts/seed_am_gl_users.js
 *   node backend/scripts/seed_am_gl_users.js --plant=utility --pass=Tiei@123
 *   node backend/scripts/seed_am_gl_users.js --plant=facility --reset-passwords
 */

const mongoose = require("mongoose");
const bcryptjs = require("bcryptjs");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config();

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const match = args.find((a) => a.startsWith(`--${name}=`));
  return match ? match.split("=")[1] : fallback;
};
const hasFlag = (flag) => args.includes(`--${flag}`);

const host = getArg("host", process.env.MONGO_PATH || "localhost");
const plantFilter = (getArg("plant", "all") || "all").toLowerCase();
const defaultPassword = getArg("pass", "tiei@123");
const resetPasswords = hasFlag("reset-passwords");

const PLANT_USERS = {
  facility: {
    dbName: "facilityAutoMaint",
    users: [
      { name: "Rajbabu m", email: "rajbabu@tiei.toyota-industries.com", role: "am", level: 40 },
      { name: "Ramesh H Gowda", email: "rameshgowda@tiei.toyota-industries.com", role: "gl", level: 30 },
      { name: "Shivakumara H C", email: "shivakumara.hc@tiei.toyota-industries.com", role: "gl", level: 30 },
      { name: "Karibasappa K J", email: "karibasappa.kj@tiei.toyota-industries.com", role: "gl", level: 30 },
    ],
  },
  utility: {
    dbName: "utilityAutoMaint",
    users: [
      { name: "Channaveeraiah S", email: "channaveeraiah.s@tiei.toyota-industries.com", role: "am", level: 40 },
      { name: "Anil Janagouda", email: "anil.j@tiei.toyota-industries.com", role: "gl", level: 30 },
      { name: "Sivakumar R", email: "sivakumar@tiei.toyota-industries.com", role: "gl", level: 30 },
      { name: "Puttappa E", email: "puttappa.e@tiei.toyota-industries.com", role: "gl", level: 30 },
      { name: "VIJAYAKUMARA N S", email: "vijayakumara.ns@tiei.toyota-industries.com", role: "gl", level: 30 },
    ],
  },
};

async function provisionPlant(plantKey, config, hashedPassword) {
  const mongoUri = `mongodb://${host}:27017/${config.dbName}`;
  const connection = await mongoose.createConnection(mongoUri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    serverSelectionTimeoutMS: 5000,
  });

  const usersCollection = connection.collection("users");
  console.log(`\n[${plantKey.toUpperCase()}] Connected to ${config.dbName}`);

  for (const spec of config.users) {
    const emailLower = spec.email.toLowerCase();
    const existing = await usersCollection.findOne({
      $or: [{ email: emailLower }, { name: spec.name }],
    });

    if (existing) {
      const updateSet = {
        role: spec.role,
        level: spec.level,
        email: emailLower,
        updatedAt: new Date(),
      };
      if (resetPasswords) {
        updateSet.password = hashedPassword;
      }
      await usersCollection.updateOne({ _id: existing._id }, { $set: updateSet });
      console.log(`  Updated: ${existing.name} (${emailLower}) -> role=${spec.role}, level=${spec.level}`);
    } else {
      await usersCollection.insertOne({
        name: spec.name,
        email: emailLower,
        password: hashedPassword,
        role: spec.role,
        level: spec.level,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      console.log(`  Created: ${spec.name} (${emailLower}) -> role=${spec.role}, level=${spec.level}`);
    }
  }

  await connection.close();
}

async function run() {
  const hashedPassword = await bcryptjs.hash(defaultPassword, 10);
  const targets =
    plantFilter === "all"
      ? Object.entries(PLANT_USERS)
      : Object.entries(PLANT_USERS).filter(([k]) => k === plantFilter);

  if (targets.length === 0) {
    console.error(`Unknown --plant=${plantFilter}. Use utility, facility, or all.`);
    process.exit(1);
  }

  for (const [key, cfg] of targets) {
    await provisionPlant(key, cfg, hashedPassword);
  }
  console.log("\nDone provisioning AM & GL users.");
  process.exit(0);
}

run().catch((err) => {
  console.error("Provisioning error:", err);
  process.exit(1);
});
