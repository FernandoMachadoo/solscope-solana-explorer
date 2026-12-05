import type { EpochInfo, PerfSample } from '@solana/web3.js';
import type { Cluster } from './config.js';

export interface TpsPoint {
  slot: number;
  tps: number;
}

export interface NetworkStats {
  cluster: Cluster;
  slot: number;
  blockHeight: number | null;
  epoch: number;
  slotIndex: number;
  slotsInEpoch: number;
  epochProgressPct: number;
  epochSecondsLeft: number;
  tps: number;
  tpsPeak: number;
  slotMs: number;
  series: TpsPoint[];
}

const round = (value: number, digits = 0) => Number(value.toFixed(digits));

/** A RPC devolve as amostras da mais nova para a mais antiga; os gráficos leem no sentido contrário. */
export function toNetworkStats(
  cluster: Cluster,
  samples: PerfSample[],
  epoch: EpochInfo,
): NetworkStats {
  const usable = samples.filter((sample) => sample.samplePeriodSecs > 0);
  const series = usable
    .map((sample) => ({
      slot: sample.slot,
      tps: Math.round(sample.numTransactions / sample.samplePeriodSecs),
    }))
    .reverse();

  const seconds = usable.reduce((sum, sample) => sum + sample.samplePeriodSecs, 0);
  const slots = usable.reduce((sum, sample) => sum + sample.numSlots, 0);
  const slotMs = slots > 0 ? (seconds / slots) * 1000 : 0;
  const slotsLeft = epoch.slotsInEpoch - epoch.slotIndex;

  return {
    cluster,
    slot: epoch.absoluteSlot,
    blockHeight: epoch.blockHeight ?? null,
    epoch: epoch.epoch,
    slotIndex: epoch.slotIndex,
    slotsInEpoch: epoch.slotsInEpoch,
    epochProgressPct: round((epoch.slotIndex / epoch.slotsInEpoch) * 100, 2),
    epochSecondsLeft: Math.round((slotsLeft * slotMs) / 1000),
    tps: series.at(-1)?.tps ?? 0,
    tpsPeak: series.reduce((peak, point) => Math.max(peak, point.tps), 0),
    slotMs: Math.round(slotMs),
    series,
  };
}
