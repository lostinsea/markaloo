"use strict";

const { createHash, randomUUID } = require("node:crypto");

function exactSaveBody(source) {
  const bytes = Buffer.from(source, "utf8");
  // A lone surrogate would otherwise be written as U+FFFD and could never
  // match the captured document on readback.
  if (bytes.toString("utf8") !== source) return null;
  const length = Buffer.alloc(8);
  length.writeBigUInt64LE(BigInt(source.length));
  const hash = createHash("sha256").update(length).update(source, "utf16le").digest("hex");
  return { bytes, hash };
}

function createSaveReceipts(capacity) {
  const slots = new Map();
  const isCurrent = row => !!row && slots.get(row.slot) === row;
  return {
    reserve({ slot, id, previous }) {
      if (!Number.isSafeInteger(slot) || slot < 0 || slot >= capacity ||
          !Number.isSafeInteger(id) || id <= 0) return null;
      const old = slots.get(slot);
      if (old ? old.phase !== "released" || old.witness !== previous || id <= old.id
              : previous !== null) return null;
      const row = { slot, id, token: randomUUID(), phase: "reserved" };
      slots.set(slot, row);
      return row;
    },
    lookup(slot, id, token) {
      const row = slots.get(slot);
      return row && row.id === id && (token === null || row.token === token) ? row : null;
    },
    submit(row) {
      if (!isCurrent(row) || row.phase !== "reserved") return false;
      row.phase = "submitted";
      return true;
    },
    finish(row, proof) {
      if (row?.retired === true) {
        if (row.phase !== "submitted") return false;
      } else if (!isCurrent(row) || (row.phase !== "reserved" && row.phase !== "submitted")) {
        return false;
      }
      row.proof = proof;
      row.phase = "finished";
      return true;
    },
    acknowledge(row, proof) {
      if (!isCurrent(row) || row.proof !== proof ||
          !["finished", "acknowledged", "released"].includes(row.phase)) return false;
      if (row.phase === "finished") row.phase = "acknowledged";
      return true;
    },
    release(row) {
      if (!isCurrent(row) || (row.phase !== "acknowledged" && row.phase !== "released")) return null;
      if (row.phase === "acknowledged") {
        row.witness = randomUUID();
        row.phase = "released";
      }
      return { witness: row.witness };
    },
    hasPending() {
      return Array.from(slots.values()).some(row => row.phase !== "released");
    },
    retirePage() {
      // Disk work owns a detached submitted row until it drains. A fresh
      // page may reuse the slot, but can never ACK the detached outcome.
      for (const row of slots.values()) {
        if (row.phase === "submitted") row.retired = true;
      }
      slots.clear();
    },
  };
}

module.exports = { createSaveReceipts, exactSaveBody };
