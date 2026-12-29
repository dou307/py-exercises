import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const bank = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/questions.json"), "utf8"));
const theoryQ = bank.find((q) => !q.testCases && q.type === "MULTIPLE_CHOICE");
const codingQ = bank.find((q) => Array.isArray(q.testCases) && q.testCases.length > 0);
const byId = Object.fromEntries(bank.map((q) => [q.id, q]));

class MemoryStorage {
  #map = new Map();
  getItem(k) { return this.#map.has(String(k)) ? this.#map.get(String(k)) : null; }
  setItem(k, v) { this.#map.set(String(k), String(v)); }
  removeItem(k) { this.#map.delete(String(k)); }
  clear() { this.#map.clear(); }
}

globalThis.localStorage = new MemoryStorage();
globalThis.window = {
  dispatchEvent() { return true; },
  addEventListener() {},
};
const stubNode = () => ({
  hidden: false,
  innerHTML: "",
  textContent: "",
  disabled: false,
  href: "",
  replaceChildren() {},
});
globalThis.document = {
  querySelector() { return stubNode(); },
  querySelectorAll() { return []; },
};
globalThis.Event = class Event {
  constructor(type) { this.type = type; }
};
globalThis.location = { protocol: "http:", origin: "http://127.0.0.1:8767", hash: "#/" };

const core = await import("../app/core.js");
const exam = await import("../app/exam.js");

function resetStudyState() {
  globalThis.localStorage.clear();
  core.state.records = {};
  core.state.history = [];
  core.state.days = {};
  core.state.exam = null;
  core.state.byId = byId;
  delete core.ui.autoStarWrong;
}

test.beforeEach(resetStudyState);

test("autoStarWrong defaults to enabled and auto-stars theory, coding non-AC, and offline self-redo", () => {
  assert.equal(core.autoStarWrong(), true);

  assert.equal(core.record(theoryQ, false, false), true);
  assert.equal(core.state.records[theoryQ.id].star, true);

  assert.equal(core.record(codingQ, false, false), true);
  assert.equal(core.state.records[codingQ.id].star, true);

  resetStudyState();
  assert.equal(core.record(codingQ, false, true), true);
  assert.equal(core.state.records[codingQ.id].star, true);
});

test("manual unstar (star=false) is preserved across theory, coding, and offline self-redo retries", () => {
  core.record(theoryQ, false, false);
  core.state.records[theoryQ.id].star = false;
  assert.equal(core.record(theoryQ, false, false), false);
  assert.equal(core.state.records[theoryQ.id].star, false);

  core.record(codingQ, false, false);
  core.state.records[codingQ.id].star = false;
  assert.equal(core.record(codingQ, false, false), false);
  assert.equal(core.state.records[codingQ.id].star, false);
  assert.equal(core.record(codingQ, false, true), false);
  assert.equal(core.state.records[codingQ.id].star, false);

  assert.doesNotThrow(() => core.validateStudyData({ "pystudy:records": core.state.records }, byId));
});

test("exam settlement auto-stars undecided wrong questions but preserves manual unstar (star=false)", async () => {
  const theoryQ2 = bank.find((q) => !q.testCases && q.type === "MULTIPLE_CHOICE" && q.id !== theoryQ.id);
  const wrongChoice = (q) => (q.answer === "A" ? "B" : "A");

  core.state.records[theoryQ.id] = { last: false, attempts: 1, right: 0, graded: 1, passed: 0, star: false };
  core.state.exam = {
    name: "测试模拟",
    end: Date.now() + 60000,
    points: 20,
    ids: [theoryQ.id, theoryQ2.id],
    answers: {
      [theoryQ.id]: wrongChoice(theoryQ),
      [theoryQ2.id]: wrongChoice(theoryQ2),
    },
    drafts: {},
  };

  await exam.finishExam();
  assert.equal(core.state.records[theoryQ.id].star, false);
  assert.equal(core.state.records[theoryQ2.id].star, true);
  assert.doesNotThrow(() => core.validateStudyData({ "pystudy:records": core.state.records }, byId));
});

test("disabling autoStarWrong suppresses auto-star on both record() and exam settlement", async () => {
  core.ui.autoStarWrong = false;
  assert.equal(core.autoStarWrong(), false);
  assert.equal(core.record(theoryQ, false, false), false);
  assert.equal(core.state.records[theoryQ.id].star, undefined);

  const theoryQ2 = bank.find((q) => !q.testCases && q.type === "MULTIPLE_CHOICE" && q.id !== theoryQ.id);
  core.state.exam = {
    name: "关闭开关模拟",
    end: Date.now() + 60000,
    points: 10,
    ids: [theoryQ2.id],
    answers: { [theoryQ2.id]: theoryQ2.answer === "A" ? "B" : "A" },
    drafts: {},
  };
  await exam.finishExam();
  assert.equal(core.state.records[theoryQ2.id].star, undefined);
});
