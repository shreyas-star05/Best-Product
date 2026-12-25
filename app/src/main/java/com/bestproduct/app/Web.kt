package com.bestproduct.app

import android.annotation.SuppressLint
import android.content.Context
import android.util.Log
import android.view.View
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebViewFeature
import java.io.IOException

/**
 * Best Product's screens are web pages inside the APK (assets/www), shown in a WebView.
 * The page itself never loads anything from the internet: research calls go through the native
 * bridge (Net.kt), which adds your keys on the phone, and pack photos for Food score are fetched by Net.kt too.
 */
object Web {
    const val HOST = "appassets.androidplatform.net"
    private val PHOTO_HOSTS = setOf("images.openfoodfacts.org", "static.openfoodfacts.org")

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    fun setup(ctx: Context, web: WebView, bridge: Any, name: String, onOutside: (String) -> Unit, onGone: () -> Unit) {
        val loader = WebViewAssetLoader.Builder()
            .setDomain(HOST)
            .addPathHandler("/", AppAssets(ctx))
            .build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            setSupportMultipleWindows(false)
            blockNetworkImage = false
            textZoom = textZoomFor(ctx)
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(web.settings, false)
        }
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled = false
        web.isHorizontalScrollBarEnabled = false
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web.addJavascriptInterface(bridge, name)
        web.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                if (request.url.host == HOST) return loader.shouldInterceptRequest(request.url)
                if (request.method == "GET" && request.url.scheme == "https" && request.url.host in PHOTO_HOSTS) return Net.foodPhoto(request.url.toString())
                // Nothing else outside the app's own files is loaded inside the page.
                return WebResourceResponse("text/plain", "utf-8", null)
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == HOST) return false
                onOutside(request.url.toString())
                return true
            }

            // Android can stop the page's process to free memory; start the screen again instead of crashing.
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                Log.w("BestWeb", "page process ended (crash=${detail.didCrash()}), restarting the screen")
                onGone()
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                Log.d("BestWeb", "${m.messageLevel()} ${m.message()} @${m.sourceId()}:${m.lineNumber()}")
                return true
            }
        }
    }
}

/** Follows the phone's font size, within limits the layout can take. */
fun textZoomFor(ctx: Context): Int = (ctx.resources.configuration.fontScale * 100).toInt().coerceIn(90, 125)

/** Serves assets/www with the right file types (needed for scripts and fonts). */
class AppAssets(private val ctx: Context) : WebViewAssetLoader.PathHandler {
    override fun handle(path: String): WebResourceResponse? {
        val clean = path.trimStart('/').ifEmpty { "index.html" }
        if (clean.contains("..")) return null
        return try {
            val input = ctx.assets.open("www/$clean")
            val mime = when (clean.substringAfterLast('.', "").lowercase()) {
                "html" -> "text/html"
                "js", "mjs" -> "text/javascript"
                "css" -> "text/css"
                "json" -> "application/json"
                "svg" -> "image/svg+xml"
                "png" -> "image/png"
                "webp" -> "image/webp"
                "woff2" -> "font/woff2"
                "txt" -> "text/plain"
                else -> "application/octet-stream"
            }
            val text = mime.startsWith("text/") || mime == "application/json" || mime == "image/svg+xml"
            WebResourceResponse(mime, if (text) "utf-8" else null, input).apply {
                responseHeaders = mapOf("Cache-Control" to "no-cache")
            }
        } catch (e: IOException) {
            null
        }
    }
}
