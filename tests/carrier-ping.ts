import assert from "node:assert/strict";
import { selectCarrierTasks, type PingTaskSelection } from "../src/lib/carrier-ping";
import { summarizePingRecords } from "../src/lib/ping";

const automatic: PingTaskSelection = {
  telecom: "", telecomV6: "", mobile: "", mobileV6: "", unicom: "", unicomV6: "",
};
const labels = (names: string[], selection = automatic) =>
  selectCarrierTasks(names.map((name, id) => ({ name, id })), selection).map((row) => row.label);

const pairs = ["电信", "移动", "联通"].flatMap((name) => [name + " IPv4", name + " IPv6"]);
assert.deepEqual(labels(["DNS", ...pairs.toReversed().map((name) => "示例" + name)]), pairs);
assert.deepEqual(labels(["DNS", "示例移动 v4", "联通 IPV4"]), ["移动 IPv4", "联通 IPv4"]);
assert.deepEqual(labels(["CMCC", "甲", "乙"]), ["电信", "移动", "联通"]);
assert.deepEqual(labels(["自定义甲", "自定义乙", "DNS"], {
  ...automatic, mobile: "自定义甲", mobileV6: "自定义乙", unicom: "自定义甲",
}), ["移动 IPv4", "移动 IPv6"]);
const totals = summarizePingRecords([{ task_id: 1, time: "2026-01-01T00:00:00Z", value: -1 }], true);
assert.equal(totals.tasks[0].latestLatency, null);
assert.equal(totals.tasks[0].loss, 100);
assert.equal(totals.tasks[0].history[0].loss, 100);
assert.equal(totals.hasData, false);
