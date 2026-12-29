package com.bestproduct.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.util.Log
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Your Gemini, Tavily and Groq keys, stored on this phone only, encrypted with a key that never
 * leaves Android's keystore. The app screens never see the keys: Net.kt adds them to requests.
 */
object Keys {
    private const val TAG = "BestProduct"
    private const val PREFS = "keys"
    private const val ALIAS = "bestproduct_keys_v1"
    val KINDS = setOf("gemini", "tavily", "groq")

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun secretKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return gen.generateKey()
    }

    fun set(ctx: Context, kind: String, value: String): Boolean {
        if (kind !in KINDS) return false
        val clean = value.trim()
        if (clean.isEmpty()) {
            clear(ctx, kind)
            return true
        }
        return try {
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.ENCRYPT_MODE, secretKey())
            val enc = c.doFinal(clean.toByteArray(Charsets.UTF_8))
            val packed = c.iv + enc
            prefs(ctx).edit()
                .putString(kind, Base64.encodeToString(packed, Base64.NO_WRAP))
                .putString("${kind}_hint", hint(clean))
                .apply()
            true
        } catch (e: Exception) {
            Log.w(TAG, "could not save the $kind key", e)
            false
        }
    }

    fun get(ctx: Context, kind: String): String? {
        val stored = prefs(ctx).getString(kind, null) ?: return null
        return try {
            val packed = Base64.decode(stored, Base64.NO_WRAP)
            val iv = packed.copyOfRange(0, 12)
            val body = packed.copyOfRange(12, packed.size)
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
            String(c.doFinal(body), Charsets.UTF_8)
        } catch (e: Exception) {
            Log.w(TAG, "could not read the $kind key", e)
            null
        }
    }

    fun clear(ctx: Context, kind: String) {
        prefs(ctx).edit().remove(kind).remove("${kind}_hint").apply()
    }

    /** Which keys are saved, with the last four characters so you can tell them apart. */
    fun state(ctx: Context): org.json.JSONObject {
        val o = org.json.JSONObject()
        for (k in KINDS) {
            val has = prefs(ctx).contains(k)
            o.put(k, has)
            if (has) o.put("${k}Hint", prefs(ctx).getString("${k}_hint", "") ?: "")
        }
        return o
    }

    private fun hint(v: String) = if (v.length <= 4) "••••" else "••••" + v.takeLast(4)
}
