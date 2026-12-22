import {
  AlertEvent,
  ControlledZone,
  FiveGABaseStation,
  RunwayAccessRecord,
} from '../types/domain';

/**
 * 5G-A 真实硬件与机场系统接入扩展抽象层。
 * 当前版本由 MockAirportDataAdapter 提供一致的演示数据。
 * 后续接入保山机场 5G-A 基站感知平台、身份识别闸机及 GIS 测绘数据时，
 * 仅需实现以下接口并替换适配器注入，无需重构业务页面。
 */
export interface PositioningTelemetryPacket {
  deviceId: string;
  deviceType: 'badge' | 'terminal';
  zoneId: string | null;
  baseStationId: string;
  signalDbm: number;
  confidenceLabel: string;
  reportedAt: string;
  dataSource: '模拟适配器' | '5G-A 实时接口';
}

export interface FiveGAAdapterStatus {
  mode: 'mock' | 'live';
  providerLabel: string;
  gisAvailable: boolean;
  lastSyncAt: string;
  notice: string;
}

export interface AirportIntegrationAdapter {
  getAdapterStatus(): FiveGAAdapterStatus;
  fetchZones(): Promise<ControlledZone[]>;
  fetchBaseStations(): Promise<FiveGABaseStation[]>;
  fetchLiveTelemetry(): Promise<PositioningTelemetryPacket[]>;
  pushAccessEvent?(record: RunwayAccessRecord): Promise<void>;
  subscribeAlerts?(onAlert: (alert: AlertEvent) => void): () => void;
}

export class MockAirportDataAdapter implements AirportIntegrationAdapter {
  getAdapterStatus(): FiveGAAdapterStatus {
    return {
      mode: 'mock',
      providerLabel: '演示数据适配器 (Local Mock Adapter)',
      gisAvailable: false,
      lastSyncAt: '2026-12-18 14:32:18',
      notice: '当前运行于演示模式，所有定位、告警与设备状态由本地一致性数据模型驱动；非真实机场 GIS 坐标与生产链路。',
    };
  }

  async fetchZones(): Promise<ControlledZone[]> {
    return [];
  }

  async fetchBaseStations(): Promise<FiveGABaseStation[]> {
    return [];
  }

  async fetchLiveTelemetry(): Promise<PositioningTelemetryPacket[]> {
    return [];
  }
}

export const airportAdapter = new MockAirportDataAdapter();
