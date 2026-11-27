"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchPingHistory, fetchPingMetricStats } from "@/lib/api";
import {
  getExactPingLossByTask,
  summarizePingRecords,
} from "@/lib/ping";
import { selectCarrierTasks, type PingTaskSelection } from "@/lib/carrier-ping";
import type {
  PingHistoryResponse,
  PingMetricTaskStats,
} from "@/lib/types";

interface PingBar {
  key: string;
  className: string;
  tooltip: string;
}

export interface NodePingTaskRow {
  id: number;
  label: string;
  name: string;
  color: string;
  latencyDisplay: string;
  lossDisplay: string;
  latencyBars: PingBar[];
  lossBars: PingBar[];
}

interface NodePingStats {
  tasks: NodePingTaskRow[];
  latencyDisplay: string;
  lossDisplay: string;
  latencyBars: PingBar[];
  lossBars: PingBar[];
  loading: boolean;
}

interface PingData {
  history: PingHistoryResponse;
  metricStats: PingMetricTaskStats[];
}

interface CacheEntry {
  at: number;
  data?: PingData;
  promise?: Promise<PingData>;
}

const MAX_POINTS = 6000;
const BAR_COUNT = 20;
const CACHE_TTL = 60_000;
const REFRESH_INTERVAL = 60_000;
const cache = new Map<string, CacheEntry>();

async function fetchPingData(uuid: string, hours: number): Promise<PingData> {
  const [history, stats] = await Promise.all([
    fetchPingHistory(uuid, hours),
    fetchPingMetricStats(uuid, hours, MAX_POINTS).catch(() => null),
  ]);
  return {
    history,
    metricStats: stats?.stats ?? [],
  };
}

async function loadPingData(
  uuid: string,
  hours: number,
  force = false
): Promise<PingData> {
  const key = `${uuid}:${hours}`;
  const hit = cache.get(key);
  if (hit?.promise) return hit.promise;
  if (!force && hit?.data && Date.now() - hit.at < CACHE_TTL) {
    return hit.data;
  }

  const promise = fetchPingData(uuid, hours)
    .then((data) => {
      cache.set(key, { at: Date.now(), data });
      return data;
    })
    .catch((error) => {
      if (hit?.data) {
        cache.set(key, { at: hit.at, data: hit.data });
        return hit.data;
      }
      cache.delete(key);
      throw error;
    });

  cache.set(key, { at: hit?.at ?? 0, data: hit?.data, promise });
  return promise;
}

function latencyClass(ms: number): string {
  if (ms <= 60) return "bg-signal-1";
  if (ms <= 100) return "bg-signal-2";
  if (ms <= 160) return "bg-signal-3";
  if (ms <= 200) return "bg-signal-4";
  return "bg-signal-5";
}

function lossClass(percent: number): string {
  if (percent <= 1) return "bg-signal-1";
  if (percent <= 3) return "bg-signal-2";
  if (percent <= 6) return "bg-signal-3";
  if (percent <= 9) return "bg-signal-4";
  return "bg-signal-5";
}

function formatTime(time: string): string {
  return new Date(time).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function emptyBars(label: string): PingBar[] {
  return Array.from({ length: BAR_COUNT }, (_, index) => ({
    key: `empty-${index}`,
    className: "bg-muted-foreground/10",
    tooltip: label,
  }));
}

function average(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function useNodePingStats(
  uuid: string,
  enabled = true,
  hours = 1,
  selection: PingTaskSelection | null = null
): NodePingStats {
  const [data, setData] = useState<PingData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !uuid) {
      setData(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setData(null);
    setLoading(true);

    const loadInitial = async () => {
      try {
        const result = await loadPingData(uuid, hours);
        if (!cancelled) setData(result);
      } catch {
        if (!cancelled) setData(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const refresh = async () => {
      try {
        const result = await loadPingData(uuid, hours, true);
        if (!cancelled) setData(result);
      } catch {
        // Preserve the most recent successful result during transient failures.
      }
    };

    void loadInitial();
    const timer = window.setInterval(() => {
      void refresh();
    }, REFRESH_INTERVAL);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [uuid, enabled, hours]);

  const stats = useMemo<NodePingStats>(() => {
    if (!data) {
      const label = loading ? "加载中" : "无采样数据";
      return {
        tasks: [],
        latencyDisplay: loading ? "加载中" : "-",
        lossDisplay: loading ? "加载中" : "-",
        latencyBars: emptyBars(label),
        lossBars: emptyBars(label),
        loading,
      };
    }

    const recordStats = summarizePingRecords(
      data.history.records,
      selection !== null
    );
    const summaries = new Map(
      recordStats.tasks.map((summary) => [
        summary.taskId,
        summary,
      ])
    );
    const exactLoss = getExactPingLossByTask(uuid, data.metricStats);
    const selected = selection ? selectCarrierTasks(data.history.tasks, selection) : [];
    const tasks = selected.map<NodePingTaskRow>(({ task, label, color }) => {
      const summary = summaries.get(task.id);
      const loss = exactLoss.get(task.id) ?? summary?.loss;
      return {
        id: task.id,
        label,
        name: task.name,
        color,
        latencyDisplay: summary?.latestLatency == null
          ? summary ? "超时" : "—"
          : `${Math.round(summary.latestLatency)} ms`,
        lossDisplay: loss == null ? "—" : `${loss.toFixed(1)}%`,
        latencyBars: (summary?.history ?? []).map((point, index) => ({
          key: `latency-${task.id}-${point.time}-${index}`,
          className:
            point.latency === null
              ? "bg-muted-foreground/15"
              : latencyClass(point.latency),
          tooltip:
            point.latency === null
              ? `${formatTime(point.time)}\n${point.loss === 100 ? "超时" : "无采样数据"}`
              : `${formatTime(point.time)}\n${Math.round(point.latency)} ms`,
        })),
        lossBars: (summary?.history ?? []).map((point, index) => ({
          key: `loss-${task.id}-${point.time}-${index}`,
          className:
            point.loss === null
              ? "bg-muted-foreground/15"
              : lossClass(point.loss),
          tooltip:
            point.loss === null
              ? `${formatTime(point.time)}\n无采样数据`
              : `${formatTime(point.time)}\n${point.loss.toFixed(1)}%`,
        })),
      };
    });
    const exactLossValues = recordStats.tasks.filter((task) => task.latestLatency !== null).map(
      (summary) => exactLoss.get(summary.taskId) ?? summary.loss
    );
    const aggregateHistory = recordStats.history;

    return {
      tasks,
      latencyDisplay: recordStats.hasData
        ? `${Math.round(recordStats.avgLatency)} ms`
        : "-",
      lossDisplay: recordStats.hasData
        ? `${average(exactLossValues).toFixed(1)}%`
        : "-",
      latencyBars: aggregateHistory.length
        ? aggregateHistory.map((point, index) => ({
            key: `latency-${point.time}-${index}`,
            className:
              point.latency === null
                ? "bg-muted-foreground/15"
                : latencyClass(point.latency),
            tooltip:
              point.latency === null
                ? `${formatTime(point.time)}\n无采样数据`
                : `${formatTime(point.time)}\n${Math.round(point.latency)} ms`,
          }))
        : emptyBars("无采样数据"),
      lossBars: aggregateHistory.length
        ? aggregateHistory.map((point, index) => ({
            key: `loss-${point.time}-${index}`,
            className:
              point.loss === null
                ? "bg-muted-foreground/15"
                : lossClass(point.loss),
            tooltip:
              point.loss === null
                ? `${formatTime(point.time)}\n无采样数据`
                : `${formatTime(point.time)}\n${point.loss.toFixed(1)}%`,
          }))
        : emptyBars("无采样数据"),
      loading,
    };
  }, [
    data,
    loading,
    selection?.telecom,
    selection?.mobile,
    selection?.unicom,
    selection?.telecomV6,
    selection?.mobileV6,
    selection?.unicomV6,
    uuid,
  ]);

  return stats;
}
