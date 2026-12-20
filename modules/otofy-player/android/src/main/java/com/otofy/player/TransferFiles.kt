package com.otofy.player

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.Promise
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import kotlin.concurrent.thread

internal class TransferFiles {
    private val request = 4182
    private val maxBytes = 8 * 1024 * 1024
    private var saving: Pair<String, Promise>? = null

    fun read(context: Context, source: String): String {
        val uri = Uri.parse(source)
        require(uri.scheme == "content")
        val bytes = ByteArrayOutputStream()
        requireNotNull(context.contentResolver.openInputStream(uri)).use { input ->
            val block = ByteArray(32768)
            while (true) {
                val count = input.read(block)
                if (count < 0) break
                require(bytes.size() + count <= maxBytes)
                bytes.write(block, 0, count)
            }
        }
        return Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes.toByteArray())).toString()
    }

    fun save(activity: Activity, json: String, promise: Promise) {
        check(saving == null)
        require(json.length <= maxBytes)
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/octet-stream"
            putExtra(Intent.EXTRA_TITLE, "Otofy-" + System.currentTimeMillis() + ".oto")
        }
        saving = json to promise
        try {
            activity.startActivityForResult(intent, request)
        } catch (e: Exception) {
            saving = null
            throw e
        }
    }

    fun result(context: Context, code: Int, result: Int, uri: Uri?) {
        if (code != request) return
        val (json, promise) = saving ?: return
        saving = null
        if (result != Activity.RESULT_OK || uri == null) {
            promise.resolve(false)
            return
        }
        thread(name = "otofy-export") {
            try {
                require(uri.scheme == "content")
                val data = json.toByteArray()
                require(data.size <= maxBytes)
                requireNotNull(context.contentResolver.openOutputStream(uri, "wt")).use { it.write(data) }
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("WRITE_FAILED", "Export failed", null)
            }
        }
    }

    fun copy(context: Context, code: String) {
        require(code.startsWith("OTO-") && code.length <= 200000)
        context.getSystemService(ClipboardManager::class.java)
            .setPrimaryClip(ClipData.newPlainText("Otofy", code))
    }
}
