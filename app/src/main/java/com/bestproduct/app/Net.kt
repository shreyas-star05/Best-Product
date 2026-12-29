package com.bestproduct.app

import android.content.Context
import android.util.Log
import android.webkit.WebResourceResponse
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * The only places Best Product talks to on the internet:
 *  - Gemini (Google AI) for reading and scoring, with your own free key,
 *  - Tavily for web search, with your own free key,
 *  - Groq for a second AI that checks the pick, with your own free key, and
 *  - Open Food Facts for Food score: product details and photos, no key.
 * The page asks for a call by kind; the keys are added here, so they never reach the page.
 */
object Net {
    private const val TAG = "BestProduct"
    private const val GEMINI = "https://generativelanguage.googleapis.com/v1beta"
    private const val TAVILY = "https://api.tavily.com/search"
    private const val GROQ = "https://api.groq.com/openai/v1/chat/completions"
    private const val MAX_BYTES = 6 * 1024 * 1024
    private val pool = Executors.newFixedThreadPool(4)
    private val modelName = Regex("^[a-z0-9][a-z0-9._-]{1,80}$")

    fun call(ctx: Context, kind: String, payload: JSONObject, done: (JSONObject) -> Unit) {
        pool.execute {
            val out = try {
                when (kind) {
                    "gemini.models" -> {
                        val key = Keys.get(ctx, "gemini") ?: return@execute done(missing("gemini"))
                        http("GET", "$GEMINI/models?pageSize=200", mapOf("x-goog-api-key" to key), null)
                    }
                    "gemini.generate" -> {
                        val key = Keys.get(ctx, "gemini") ?: return@execute done(missing("gemini"))
                        val model = payload.optString("model").removePrefix("models/")
                        if (!modelName.matches(model)) return@execute done(fail("That model name doesn't look right: $model"))
                        val body = payload.optJSONObject("body")?.toString() ?: return@execute done(fail("empty request"))
                        http("POST", "$GEMINI/models/$model:generateContent", mapOf("x-goog-api-key" to key), body)
                    }
                    "tavily.search" -> {
                        val key = Keys.get(ctx, "tavily") ?: return@execute done(missing("tavily"))
                        val body = payload.optJSONObject("body")?.toString() ?: return@execute done(fail("empty request"))
                        http("POST", TAVILY, mapOf("Authorization" to "Bearer $key"), body)
                    }
                    "groq.chat" -> {
                        val key = Keys.get(ctx, "groq") ?: return@execute done(missing("groq"))
                        val body = payload.optJSONObject("body")?.toString() ?: return@execute done(fail("empty request"))
                        http("POST", GROQ, mapOf("Authorization" to "Bearer $key"), body, 90_000)
                    }
                    "off.get" -> {
                        val url = payload.optString("url")
                        if (!foodHost(url)) return@execute done(fail("blocked"))
                        http("GET", url, mapOf("User-Agent" to FOOD_UA), null, 25_000)
                    }
                    else -> fail("unknown request")
                }
            } catch (e: Exception) {
                Log.w(TAG, "network call failed: $kind", e)
                fail(e.message ?: e.javaClass.simpleName).put("network", true)
            }
            done(out)
        }
    }

    /** Open Food Facts asks every app to say who it is. */
    private const val FOOD_UA = "BestProduct/1.0 (Android; github.com/shreyas-star05/Best-Product)"

    private fun foodHost(url: String): Boolean = try {
        val u = URL(url)
        val h = u.host.lowercase()
        u.protocol == "https" && (h == "openfoodfacts.org" || h.endsWith(".openfoodfacts.org"))
    } catch (e: Exception) {
        false
    }

    /** A pack photo from Open Food Facts, for the page. Runs on the WebView's own background thread. */
    fun foodPhoto(url: String): WebResourceResponse {
        val empty = WebResourceResponse("image/jpeg", null, null)
        if (!foodHost(url)) return empty
        return try {
            val c = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10_000
                readTimeout = 15_000
                setRequestProperty("User-Agent", FOOD_UA)
            }
            if (c.responseCode !in 200..299) {
                c.disconnect()
                return empty
            }
            val type = c.contentType?.substringBefore(';')?.trim()?.takeIf { it.startsWith("image/") } ?: "image/jpeg"
            WebResourceResponse(type, null, c.inputStream)
        } catch (e: Exception) {
            Log.w(TAG, "pack photo failed: ${e.javaClass.simpleName}")
            empty
        }
    }

    private fun missing(kind: String) = fail("Add your $kind key in Settings first.").put("missingKey", kind)

    private fun fail(msg: String) = JSONObject().put("ok", false).put("status", 0).put("error", msg)

    private fun http(method: String, url: String, headers: Map<String, String>, body: String?, readMs: Int = 150_000): JSONObject {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method
            c.connectTimeout = 20_000
            c.readTimeout = readMs
            c.setRequestProperty("Accept", "application/json")
            for ((k, v) in headers) c.setRequestProperty(k, v)
            if (body != null) {
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val status = c.responseCode
            val stream = if (status in 200..299) c.inputStream else c.errorStream
            val text = stream?.let { read(it) } ?: ""
            return JSONObject().put("ok", status in 200..299).put("status", status).put("body", text)
        } finally {
            c.disconnect()
        }
    }

    private fun read(input: InputStream): String = input.use { s ->
        val buf = ByteArrayOutputStream()
        val chunk = ByteArray(16 * 1024)
        while (true) {
            val n = s.read(chunk)
            if (n < 0) break
            buf.write(chunk, 0, n)
            if (buf.size() > MAX_BYTES) break
        }
        buf.toString("UTF-8")
    }
}
