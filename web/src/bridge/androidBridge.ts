/* Bridge — Android native WebView JS interface
   Calls into MainActivity.kt (DronePlayAndroid) for tactile hardware haptics
   and the local loopback/LAN MSP WebSocket+TCP bridge (for linking the actual
   app.betaflight.com configurator live to the 3D sandbox). Degrades safely in
   plain browser environments. */

export interface NativeMspBridgeStatus {
  running: boolean;
  allowLan: boolean;
  port: number;
  hostIp: string;
  wsUrl: string;
  tcpUrl: string;
  clientConnected: boolean;
  clientProtocol: 'none' | 'websocket' | 'tcp';
  clientAddress: string;
}

interface NativeAndroidBridge {
  hapticTick?: () => void;
  hapticSuccess?: () => void;
  hapticFault?: () => void;
  getAppVersion?: () => string;
  startMspBridge?: (allowLan: boolean) => string;
  stopMspBridge?: () => string;
  getMspBridgeStatus?: () => string;
  sendMspBase64?: (base64Payload: string) => void;
}

declare global {
  interface Window {
    DronePlayAndroid?: NativeAndroidBridge;
    __dronePlaySetPaused?: (paused: boolean) => void;
    __droneBuildMspRx?: (base64Payload: string) => void;
    __droneBuildMspStatus?: (statusJson: string) => void;
  }
}

function safeParseBridgeStatus(raw?: string): NativeMspBridgeStatus | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as NativeMspBridgeStatus;
  } catch {
    return null;
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i) & 0xff;
  }
  return out;
}

export const androidBridge = {
  isNativeAndroid(): boolean {
    return typeof window !== 'undefined' && Boolean(window.DronePlayAndroid);
  },

  hasNativeMspBridge(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.DronePlayAndroid?.startMspBridge === 'function'
    );
  },

  hapticTick(): void {
    try {
      window.DronePlayAndroid?.hapticTick?.();
    } catch {
      // Safe fallback when vibration service is unavailable
    }
  },

  hapticSuccess(): void {
    try {
      window.DronePlayAndroid?.hapticSuccess?.();
    } catch {
      // Ignore
    }
  },

  hapticFault(): void {
    try {
      window.DronePlayAndroid?.hapticFault?.();
    } catch {
      // Ignore
    }
  },

  startMspBridge(allowLan: boolean): NativeMspBridgeStatus | null {
    try {
      return safeParseBridgeStatus(window.DronePlayAndroid?.startMspBridge?.(allowLan));
    } catch {
      return null;
    }
  },

  stopMspBridge(): NativeMspBridgeStatus | null {
    try {
      return safeParseBridgeStatus(window.DronePlayAndroid?.stopMspBridge?.());
    } catch {
      return null;
    }
  },

  getMspBridgeStatus(): NativeMspBridgeStatus | null {
    try {
      return safeParseBridgeStatus(window.DronePlayAndroid?.getMspBridgeStatus?.());
    } catch {
      return null;
    }
  },

  sendMspBytes(bytes: Uint8Array): void {
    if (bytes.length === 0) return;
    try {
      window.DronePlayAndroid?.sendMspBase64?.(bytesToBase64(bytes));
    } catch {
      // Ignore if bridge disconnected
    }
  },
};
