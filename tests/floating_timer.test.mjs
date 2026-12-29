import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Timer = require("../app/floating-timer.js");

function withFakeNow(initialMs, fn) {
  let now = initialMs;
  const origNow = Date.now;
  Date.now = () => now;
  const advance = (ms) => { now += ms; };
  try {
    return fn({ advance, getNow: () => now });
  } finally {
    Date.now = origNow;
  }
}

test("shanghaiToday returns Asia/Shanghai calendar date across UTC midnight", () => {
  // 2026-12-29 16:30:00Z is 2026-12-30 00:30:00 in Asia/Shanghai (UTC+8)
  assert.equal(Timer.shanghaiToday(new Date("2026-12-29T16:30:00.000Z")), "2026-12-30");
  // 2026-12-29 15:59:59Z is 2026-12-29 23:59:59 in Asia/Shanghai (UTC+8)
  assert.equal(Timer.shanghaiToday(new Date("2026-12-29T15:59:59.000Z")), "2026-12-29");
});

test("pause, resume, and finish accumulate elapsed seconds without double counting", () => {
  withFakeNow(1_700_000_000_000, ({ advance }) => {
    const ctrl = Timer.mount({
      role: "subsite",
      subject: "py",
      subjectShort: "Python",
      dayTasks: [{ id: "d02-py1", title: "Python 速检", subject: "py", subjectShort: "Python", minutes: 25 }],
    });
    ctrl.focusTask({ id: "d02-py1", title: "Python 速检", subject: "py", subjectShort: "Python", minutes: 25, logDate: "2026-12-30" });

    // Run 5 minutes then pause
    advance(5 * 60 * 1000);
    ctrl.pause();
    let snap = ctrl.getSnapshot();
    assert.equal(snap.running, false);
    assert.equal(snap.seconds, 20 * 60);
    assert.equal(snap.accumulatedSeconds, 5 * 60);

    // Pause idle 10 minutes should not accumulate
    advance(10 * 60 * 1000);
    ctrl.start();
    // Run 3 more minutes then finish
    advance(3 * 60 * 1000);
    ctrl.finish();
    snap = ctrl.getSnapshot();
    assert.equal(snap.running, false);
    assert.equal(snap.todayFocusMinutes, 8);
    assert.equal(snap.focusEvents.length, 1);
    assert.equal(snap.focusEvents[0].minutes, 8);
    assert.equal(snap.focusEvents[0].date, "2026-12-30");
    ctrl.destroy();
  });
});

test("finish while paused uses accumulatedSeconds without re-adding totalSeconds - remaining", () => {
  withFakeNow(1_700_000_000_000, ({ advance }) => {
    const ctrl = Timer.mount({ role: "subsite", subject: "py" });
    ctrl.focusTask({ id: "t-paused", title: "暂停结算测试", subject: "py", subjectShort: "Python", minutes: 25, logDate: "2026-12-30" });
    advance(6 * 60 * 1000);
    ctrl.pause();
    assert.equal(ctrl.getSnapshot().accumulatedSeconds, 6 * 60);
    ctrl.finish();
    const snap = ctrl.getSnapshot();
    assert.equal(snap.todayFocusMinutes, 6);
    assert.equal(snap.focusEvents[0].minutes, 6);
    ctrl.destroy();
  });
});

test("multiple pause/resume cycles stay strictly additive with no double counting", () => {
  withFakeNow(1_700_000_000_000, ({ advance }) => {
    const ctrl = Timer.mount({ role: "subsite", subject: "py" });
    ctrl.focusTask({ id: "t-multi", title: "多段暂停测试", subject: "py", subjectShort: "Python", minutes: 25, logDate: "2026-12-30" });
    advance(3 * 60 * 1000);
    ctrl.pause();
    assert.equal(ctrl.getSnapshot().accumulatedSeconds, 3 * 60);
    advance(5 * 60 * 1000);
    ctrl.start();
    advance(4 * 60 * 1000);
    ctrl.pause();
    assert.equal(ctrl.getSnapshot().accumulatedSeconds, 7 * 60);
    ctrl.start();
    advance(2 * 60 * 1000);
    ctrl.finish();
    const snap = ctrl.getSnapshot();
    assert.equal(snap.todayFocusMinutes, 9);
    assert.equal(snap.focusEvents[0].minutes, 9);
    ctrl.destroy();
  });
});
