const mongoose = require("mongoose");
const User = require("../mongoSchema/userModel");

mongoose.connect("mongodb://10.82.126.73/facilityAutoMaint");

async function createUsers() {
  try {
    const users = [
      {
        name: "RajbabuM",
        password: "RajbabuM",
        role: "admin",
        level: 10000,
      },
      {
        name: "RameshG",
        password: "RameshG",
        role: "admin",
        level: 10000,
      },
      {
        name: "ShivakumaraHC",
        password: "ShivakumaraHC",
        role: "admin",
        level: 10000,
      },
      {
        name: "KaribasappaKJ",
        password: "KaribasappaKJ",
        role: "admin",
        level: 10000,
      },
      {
        name: "test1",
        password: "test",
        role: "gl",
        level: 30,
      },
    ];

    for (const u of users) {
      const existing = await User.findOne({ name: u.name });

      if (!existing) {
        await new User(u).save();
        console.log(`Created: ${u.name}`);
      } else {
        console.log(`Exists: ${u.name}`);
      }
    }

    console.log("Done");
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

createUsers();
