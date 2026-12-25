package com.bestproduct.app

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/**
 * Hosts the app screens (assets/www) and gives them what a web page can't do on its own:
 * research calls with your keys (Net.kt), opening links and apps, sharing to Claude,
 * receiving products shared from Amazon, Flipkart and other apps, and the barcode scanner
 * and label photos for Food score.
 */
class MainActivity : ComponentActivity() {

    companion object {
        private const val TAG = "BestProduct"
        private const val CLAUDE = "com.anthropic.claude"
        private const val LIGHT_BG = "#EEF2FF"
        private const val DARK_BG = "#0B1020"
        private val restarts = mutableListOf<Long>()
        private val work = Executors.newSingleThreadExecutor()
    }

    private lateinit var root: FrameLayout
    private lateinit var web: WebView
    @Volatile private var pageReady = false
    private var launch = JSONObject()
    @Volatile private var insetTop = 0f
    @Volatile private var insetBottom = 0f
    @Volatile private var keyboardOpen = false

    // A label photo being taken or picked: the request it answers, and the camera's file.
    private data class Shot(val id: String, val file: File?)
    @Volatile private var shot: Shot? = null

    private val takePicture = registerForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val f = shot?.file
        onPhoto(if (ok && f != null) FileProvider.getUriForFile(this, "$packageName.files", f) else null)
    }

    private val pickPhoto = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> onPhoto(uri) }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false
        root = FrameLayout(this)
        web = WebView(this)
        root.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
        // The page draws under the status and gesture bars, so the frosted background reaches the edges;
        // it is told how much room the bars take. With the keyboard open, the page is lifted above it.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val kb = insets.isVisible(WindowInsetsCompat.Type.ime()) && ime.bottom > bars.bottom
            v.setPadding(bars.left, 0, bars.right, if (kb) ime.bottom else 0)
            val d = resources.displayMetrics.density
            val top = bars.top / d
            val bottom = if (kb) 0f else bars.bottom / d
            if (top != insetTop || bottom != insetBottom || kb != keyboardOpen) {
                insetTop = top
                insetBottom = bottom
                keyboardOpen = kb
                emit("insets", JSONObject().put("top", top.toDouble()).put("bottom", bottom.toDouble()).put("keyboard", kb).toString())
            }
            WindowInsetsCompat.CONSUMED
        }
        applyBars(!isNight())
        Web.setup(this, web, Bridge(), "BestNative", onOutside = { url -> openOutside(url) }, onGone = {
            // Restart the screen, but stop trying if the page keeps failing.
            pageReady = false
            val now = System.currentTimeMillis()
            restarts.removeAll { now - it > 60_000 }
            restarts.add(now)
            runOnUiThread { if (restarts.size > 2) finish() else recreate() }
        })
        readLaunch(intent)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!pageReady) {
                    moveTaskToBack(true)
                    return
                }
                web.evaluateJavascript("(window.Best&&window.Best.back)?window.Best.back():false") { r ->
                    if (r != "true") moveTaskToBack(true)
                }
            }
        })
        web.loadUrl("https://${Web.HOST}/index.html")
    }

    private fun isNight(): Boolean =
        (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    /** Light theme: dark status-bar icons on the frosted background. Night: light icons on the aurora. */
    private fun applyBars(lightTheme: Boolean) {
        val bg = Color.parseColor(if (lightTheme) LIGHT_BG else DARK_BG)
        root.setBackgroundColor(bg)
        if (::web.isInitialized) web.setBackgroundColor(bg)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = lightTheme
            isAppearanceLightNavigationBars = lightTheme
        }
    }

    /** Sends an event to the page: window.Best.onNative(type, json). */
    fun emit(type: String, json: String) {
        if (!pageReady) return
        val js = "window.Best&&window.Best.onNative&&window.Best.onNative(${JSONObject.quote(type)},${JSONObject.quote(json)})"
        runOnUiThread {
            try {
                web.evaluateJavascript(js, null)
            } catch (e: Exception) {
                Log.w(TAG, "emit failed", e)
            }
        }
    }

    private fun readLaunch(i: Intent?) {
        if (i == null) return
        // Shared from another app (Amazon, Flipkart, a browser): research that product.
        if (i.action == Intent.ACTION_SEND && i.type?.startsWith("text/") == true) {
            val text = i.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
            val subject = i.getStringExtra(Intent.EXTRA_SUBJECT).orEmpty()
            if (text.isNotBlank() || subject.isNotBlank()) {
                launch.put("shared", text.take(2000))
                launch.put("sharedSubject", subject.take(300))
            }
        }
        if (!BuildConfig.DEBUG) return
        // Test build only: sample data and screens for the automatic emulator check.
        if (i.getBooleanExtra("demo", false)) launch.put("demo", true)
        if (i.hasExtra("lite")) launch.put("lite", i.getBooleanExtra("lite", false))
        i.getStringExtra("screen")?.let { launch.put("screen", it) }
        i.getStringExtra("sheet")?.let { launch.put("sheet", it) }
        i.getStringExtra("theme")?.let { launch.put("theme", it) }
        i.getStringExtra("cat")?.let { launch.put("cat", it) }
        if (i.hasExtra("expand")) launch.put("expand", i.getIntExtra("expand", 0))
        if (i.hasExtra("field")) launch.put("field", i.getStringExtra("field"))
        if (i.getBooleanExtra("selftest", false)) launch.put("selftest", true)
        i.getStringExtra("food")?.let { launch.put("food", it) }
        i.getStringExtra("foodcode")?.let { launch.put("foodcode", it) }
        // A test picture the CI check put in the app's files, read like a label photo.
        i.getStringExtra("ocrfile")?.let { name ->
            work.execute {
                val r = try {
                    LabelReader.read(this, Uri.fromFile(File(filesDir, name)))
                } catch (e: Throwable) {
                    JSONObject().put("ok", false).put("error", e.toString())
                }
                emit("open", JSONObject().put("foodocr", r).toString())
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        readLaunch(intent)
        if (pageReady && launch.length() > 0) {
            val o = launch
            launch = JSONObject()
            emit("open", o.toString())
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (::web.isInitialized) web.settings.textZoom = textZoomFor(this)
        emit("night", JSONObject().put("night", isNight()).toString())
    }

    override fun onResume() {
        super.onResume()
        emit("resume", "{}")
    }

    override fun onDestroy() {
        try {
            root.removeView(web)
            web.destroy()
        } catch (e: Exception) {
            Log.w(TAG, "cleanup", e)
        }
        super.onDestroy()
    }

    private fun openOutside(url: String): Boolean {
        if (!url.startsWith("https://")) return false
        runOnUiThread {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (e: Exception) {
                Log.w(TAG, "open url failed", e)
                emit("openfail", JSONObject().put("what", "url").toString())
            }
        }
        return true
    }

    // ---------------- Food score: scanner and label photos ----------------

    private fun answer(id: String, o: JSONObject) = emit("net", o.put("id", id).toString())

    private fun no(error: String) = JSONObject().put("ok", false).put("error", error)

    /** Google's own scanner screen. It needs no camera permission. */
    private fun scan(id: String) {
        val options = GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E, Barcode.FORMAT_CODE_128, Barcode.FORMAT_ITF)
            .enableAutoZoom()
            .build()
        runOnUiThread {
            try {
                GmsBarcodeScanning.getClient(this, options).startScan()
                    .addOnSuccessListener { b ->
                        val code = b.rawValue.orEmpty()
                        answer(id, if (code.isEmpty()) no("empty") else JSONObject().put("ok", true).put("code", code))
                    }
                    .addOnCanceledListener { answer(id, no("cancelled")) }
                    .addOnFailureListener { e ->
                        Log.w(TAG, "scanner failed", e)
                        val m = e.message.orEmpty()
                        answer(id, no(if (m.contains("download", true) || m.contains("not available", true) || m.contains("module", true)) "no-scanner" else m.ifEmpty { "failed" }))
                    }
            } catch (e: Exception) {
                Log.w(TAG, "scanner unavailable", e)
                answer(id, no("no-scanner"))
            }
        }
    }

    private fun labelPhoto(id: String, source: String) {
        shot?.let { answer(it.id, no("cancelled")) }
        runOnUiThread {
            try {
                if (source == "gallery") {
                    shot = Shot(id, null)
                    pickPhoto.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                } else {
                    val dir = File(cacheDir, "photos").apply { mkdirs() }
                    dir.listFiles()?.forEach { it.delete() }
                    val f = File(dir, "label-${System.currentTimeMillis()}.jpg")
                    shot = Shot(id, f)
                    takePicture.launch(FileProvider.getUriForFile(this, "$packageName.files", f))
                }
            } catch (e: Exception) {
                Log.w(TAG, "photo failed", e)
                shot = null
                answer(id, no(e.message ?: "failed"))
            }
        }
    }

    private fun onPhoto(uri: Uri?) {
        val s = shot ?: return
        shot = null
        if (uri == null) {
            s.file?.delete()
            answer(s.id, no("cancelled"))
            return
        }
        work.execute {
            val r = try {
                LabelReader.read(this, uri)
            } catch (e: Throwable) {
                Log.w(TAG, "reading the photo failed", e)
                no(e.message ?: "couldn't read the photo")
            } finally {
                s.file?.delete() // read on the phone and not kept
            }
            answer(s.id, r)
        }
    }

    private fun shareText(text: String, target: String): String {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        val hasClaude = packageManager.getLaunchIntentForPackage(CLAUDE) != null
        val useClaude = target == "claude" && hasClaude
        runOnUiThread {
            try {
                if (useClaude) {
                    startActivity(Intent(send).setPackage(CLAUDE))
                } else {
                    startActivity(Intent.createChooser(send, "Send to"))
                }
            } catch (e: ActivityNotFoundException) {
                try {
                    startActivity(Intent.createChooser(send, "Send to"))
                } catch (e2: Exception) {
                    emit("openfail", JSONObject().put("what", "share").toString())
                }
            } catch (e: Exception) {
                Log.w(TAG, "share failed", e)
                emit("openfail", JSONObject().put("what", "share").toString())
            }
        }
        return if (useClaude) "claude" else "chooser"
    }

    /** Everything the page can call, as window.BestNative.*. Runs on a background thread. */
    inner class Bridge {
        @JavascriptInterface
        fun ready(): String {
            pageReady = true
            val o = JSONObject()
                .put("inApp", true)
                .put("version", BuildConfig.VERSION_NAME)
                .put("sdk", Build.VERSION.SDK_INT)
                .put("debug", BuildConfig.DEBUG)
                .put("night", isNight())
                .put("claudeApp", packageManager.getLaunchIntentForPackage(CLAUDE) != null)
                .put("insetTop", insetTop.toDouble())
                .put("insetBottom", insetBottom.toDouble())
                .put("keyboard", keyboardOpen)
            val keys = launch.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                o.put(k, launch.get(k))
            }
            launch = JSONObject()
            return o.toString()
        }

        @JavascriptInterface
        fun keyState(): String = Keys.state(this@MainActivity).toString()

        @JavascriptInterface
        fun setKey(kind: String, value: String): Boolean = Keys.set(this@MainActivity, kind, value)

        @JavascriptInterface
        fun clearKey(kind: String) = Keys.clear(this@MainActivity, kind)

        /** A research call (Gemini or Tavily). The answer comes back as a "net" event with the same id. */
        @JavascriptInterface
        fun request(id: String, kind: String, payload: String) {
            val p = try {
                JSONObject(payload)
            } catch (e: Exception) {
                JSONObject()
            }
            when (kind) {
                "food.scan" -> scan(id)
                "food.label" -> labelPhoto(id, p.optString("source"))
                else -> Net.call(this@MainActivity, kind, p) { r -> emit("net", r.put("id", id).toString()) }
            }
        }

        @JavascriptInterface
        fun openUrl(url: String): Boolean = openOutside(url)

        @JavascriptInterface
        fun shareText(text: String, target: String): String = this@MainActivity.shareText(text, target)

        @JavascriptInterface
        fun copy(text: String): Boolean = try {
            val cm = getSystemService(ClipboardManager::class.java)
            cm.setPrimaryClip(ClipData.newPlainText("Best Product", text))
            true
        } catch (e: Exception) {
            false
        }

        @JavascriptInterface
        fun setBars(lightTheme: Boolean) = runOnUiThread { applyBars(lightTheme) }

        @JavascriptInterface
        fun haptic(kind: String) = runOnUiThread {
            val c = when (kind) {
                "confirm" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
                "reject" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS
                else -> HapticFeedbackConstants.CLOCK_TICK
            }
            web.performHapticFeedback(c)
        }

        /** Lines the CI emulator check looks for in the log. */
        @JavascriptInterface
        fun log(msg: String) {
            Log.i("BestTest", msg.take(500))
        }

        @JavascriptInterface
        fun exitApp() = runOnUiThread { moveTaskToBack(true) }
    }
}
