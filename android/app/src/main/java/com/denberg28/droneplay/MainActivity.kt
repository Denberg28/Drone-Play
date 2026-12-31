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

/* Android — MainActivity hosting the 100% offline 3D Drone Play workbench
   Serves web/dist bundled under assets/www via WebViewAssetLoader, provides
   native haptic feedback via DronePlayAndroid bridge, and pauses WebGL on background. */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableImmersiveWorkbench()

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

            addJavascriptInterface(DronePlayBridge(this@MainActivity), "DronePlayAndroid")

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

    /* Bridge — Tactile hardware haptic feedback exposed to the offline 3D bench */
    private class DronePlayBridge(private val context: Context) {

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
        fun getAppVersion(): String = "0.9.0-mvp"
    }
}
