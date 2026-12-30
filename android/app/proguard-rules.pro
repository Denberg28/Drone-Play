# Keep JavascriptInterface bridge methods exposed to the offline WebView
-keepclassmembers class com.denberg28.droneplay.MainActivity$DronePlayBridge {
    @android.webkit.JavascriptInterface <methods>;
}
