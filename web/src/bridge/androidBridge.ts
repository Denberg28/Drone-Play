/* Bridge — Android native WebView JS interface
   Calls into MainActivity.kt (DronePlayAndroid) for tactile hardware haptics
   when running inside the Android APK; degrades safely to no-ops in a browser. */

interface NativeAndroidBridge {
  hapticTick?: () => void;
  hapticSuccess?: () => void;
  hapticFault?: () => void;
  getAppVersion?: () => string;
}

declare global {
  interface Window {
    DronePlayAndroid?: NativeAndroidBridge;
    __dronePlaySetPaused?: (paused: boolean) => void;
  }
}

export const androidBridge = {
  isNativeAndroid(): boolean {
    return typeof window !== 'undefined' && Boolean(window.DronePlayAndroid);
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
};
