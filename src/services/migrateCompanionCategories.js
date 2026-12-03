const EventData = require("../models/EventData");
const { getCompanions } = require("./guestCompanions");

module.exports = async function migrateCompanionCategories() {
  const linked = { companionOf: { $ne: null }, category: { $ne: "Companion" } };
  await EventData.updateMany({ guests: { $elemMatch: linked } }, {
    $set: { "guests.$[child].category": "Companion" }, $inc: { __v: 1 },
  }, { arrayFilters: [{ "child.companionOf": { $ne: null }, "child.category": { $ne: "Companion" } }] });

  const legacy = { companionOf: null, remarks: /^Companion of /, category: { $ne: "Companion" } };
  const events = EventData.find({ guests: { $elemMatch: legacy } }).select("guests").lean().cursor();
  for await (const event of events) {
    for (const main of event.guests.filter((guest) => guest.remarks?.startsWith("Companions: "))) {
      for (const child of getCompanions(event, main)) {
        if (child.companionOf || child.category === "Companion") continue;
        const match = { ...legacy, _id: child._id, name: child.name, remarks: child.remarks };
        await EventData.updateOne({
          _id: event._id, $and: [
            { guests: { $elemMatch: { _id: main._id, name: main.name, remarks: main.remarks } } },
            { guests: { $elemMatch: match } },
          ],
        }, { $set: { "guests.$[child].category": "Companion" }, $inc: { __v: 1 } },
        { arrayFilters: [{ "child._id": child._id }] });
      }
    }
  }
};
