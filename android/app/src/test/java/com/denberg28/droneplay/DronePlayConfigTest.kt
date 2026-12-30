package com.denberg28.droneplay

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DronePlayConfigTest {

    @Test
    fun allowsBundledOfflineAssetOriginOnly() {
        assertTrue(
            OfflineAssetPolicy.isAllowedParts(
                "https",
                "appassets.androidplatform.net",
                "/assets/www/index.html"
            )
        )
        assertTrue(
            OfflineAssetPolicy.isAllowedParts(
                "https",
                "appassets.androidplatform.net",
                "/assets/www/assets/app.js"
            )
        )
    }

    @Test
    fun blocksExternalOriginsAndFileUrls() {
        assertFalse(OfflineAssetPolicy.isAllowedParts("https", "example.com", "/assets/www/index.html"))
        assertFalse(OfflineAssetPolicy.isAllowedParts("http", "appassets.androidplatform.net", "/assets/www/index.html"))
        assertFalse(OfflineAssetPolicy.isAllowedParts("file", "", "/android_asset/www/index.html"))
        assertFalse(OfflineAssetPolicy.isAllowedParts("https", "appassets.androidplatform.net", "/other/index.html"))
    }
}
