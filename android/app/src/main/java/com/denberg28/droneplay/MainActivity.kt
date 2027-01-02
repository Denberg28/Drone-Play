package com.denberg28.droneplay

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.util.Base64

/* Android — MainActivity hosting the 100% offline 3D Drone Build workbench
   Serves web/dist bundled under assets/www via WebViewAssetLoader, provides
   native haptic feedback and the opt-in local loopback/LAN MSP WebSocket+TCP
   bridge (for live linking app.betaflight.com) via DronePlayAndroid bridge. */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var mspBridge: MspBridgeServer

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableImmersiveWorkbench()

        mspBridge = MspBridgeServer(
            listenPort = MspBridgeServer.DEFAULT_PORT,
            onBytesFromClient = { bytes ->
                val b64 = Base64.getEncoder().encodeToString(bytes)
                runOnUiThread {
                    if (::webView.isInitialized) {
                        webView.evaluateJavascript(
                            "window.__droneBuildMspRx && window.__droneBuildMspRx(${JSONObject.quote(b64)});",
                            null
                        )
                    }
                }
            },
            onStatusChanged = { json ->
                runOnUiThread {
                    if (::webView.isInitialized) {
                        webView.evaluateJavascript(
                            "window.__droneBuildMspStatus && window.__droneBuildMspStatus(${JSONObject.quote(json)});",
                            null
                        )
                    }
                }
            }
        )

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#EDF2F8"))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_NO_CACHE
            }

            addJavascriptInterface(DronePlayBridge(this@MainActivity, mspBridge), "DronePlayAndroid")

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    // Block any navigation outside our local offline asset origin
                    return !OfflineAssetPolicy.isAllowedUrl(request.url.toString())
                }
            }
        }

        setContentView(webView)
        webView.loadUrl(OfflineAssetPolicy.ENTRY_URL)
    }

    override fun onPause() {
        super.onPause()
        webView.evaluateJavascript("window.__dronePlaySetPaused && window.__dronePlaySetPaused(true);", null)
        webView.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        webView.evaluateJavascript("window.__dronePlaySetPaused && window.__dronePlaySetPaused(false);", null)
    }

    override fun onDestroy() {
        if (::mspBridge.isInitialized) {
            mspBridge.stop()
        }
        webView.destroy()
        super.onDestroy()
    }

    private fun enableImmersiveWorkbench() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    /* Bridge — Tactile hardware haptic feedback & local MSP bridge exposed to the 3D bench */
    private class DronePlayBridge(
        private val context: Context,
        private val mspBridge: MspBridgeServer
    ) {

        private fun getVibrator(): Vibrator? {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val mgr = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                mgr?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
        }

        @JavascriptInterface
        fun hapticTick() {
            val vib = getVibrator() ?: return
            vib.vibrate(VibrationEffect.createOneShot(18L, 110))
        }

        @JavascriptInterface
        fun hapticSuccess() {
            val vib = getVibrator() ?: return
            val pattern = longArrayOf(0L, 28L, 45L, 48L)
            val amps = intArrayOf(0, 140, 0, 200)
            vib.vibrate(VibrationEffect.createWaveform(pattern, amps, -1))
        }

        @JavascriptInterface
        fun hapticFault() {
            val vib = getVibrator() ?: return
            val pattern = longArrayOf(0L, 80L, 50L, 120L)
            val amps = intArrayOf(0, 230, 0, 255)
            vib.vibrate(VibrationEffect.createWaveform(pattern, amps, -1))
        }

        @JavascriptInterface
        fun startMspBridge(allowLan: Boolean): String = mspBridge.start(allowLan)

        @JavascriptInterface
        fun stopMspBridge(): String = mspBridge.stop()

        @JavascriptInterface
        fun getMspBridgeStatus(): String = mspBridge.statusJson()

        @JavascriptInterface
        fun sendMspBase64(base64Payload: String) {
            try {
                val bytes = Base64.getDecoder().decode(base64Payload)
                mspBridge.sendToClient(bytes)
            } catch (_: Exception) {
                // Ignore malformed payload
            }
        }

        @JavascriptInterface
        fun getAppVersion(): String = "0.10.0-mvp"
    }
}
