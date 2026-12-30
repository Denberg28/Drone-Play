package com.denberg28.droneplay

import android.net.Uri

/* Security — Strict offline asset host allowlist
   Only bundled assets served through AndroidX WebViewAssetLoader are permitted.
   All external network origins and file:// navigations are rejected. */
object OfflineAssetPolicy {
    const val ASSET_HOST = "appassets.androidplatform.net"
    const val ASSET_PATH_PREFIX = "/assets/"
    const val ENTRY_URL = "https://$ASSET_HOST/assets/www/index.html"

    fun isAllowedUrl(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val parsed = try {
            Uri.parse(url)
        } catch (_: Exception) {
            return false
        }
        return isAllowedParts(parsed.scheme, parsed.host, parsed.path)
    }

    /** Pure JVM-testable helper independent of Android Uri stubbing */
    fun isAllowedParts(scheme: String?, host: String?, path: String?): Boolean {
        return scheme == "https" &&
            host == ASSET_HOST &&
            path != null &&
            path.startsWith(ASSET_PATH_PREFIX)
    }
}
