package com.otofy.player

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import java.io.File
import java.security.DigestInputStream
import java.security.MessageDigest

internal object LocalAudio {
    private val hash = Regex("[a-f0-9]{64}")

    fun uri(context: Context, id: String): Uri {
        if (Regex("LOCAL:audius-[A-Za-z0-9]{3,24}").matches(id)) {
            val track = id.substringAfter("audius-")
            return Uri.parse("https://api.audius.co/v1/tracks/$track/stream")
        }
        if (Regex("YT:[A-Za-z0-9_-]{11}").matches(id)) return Uri.parse("otofy://yt/" + id.drop(3))
        if (Regex("SC:[0-9]{1,18}").matches(id)) return Uri.parse("otofy://sc/" + id.drop(3))
        require(hash.matches(id))
        return Uri.fromFile(File(context.filesDir, "audio/$id"))
    }

    // Accept picker content or a private download staging file. Stream into private storage before
    // publishing the final filename. Re-selecting identical bytes repairs a lost file.
    fun read(context: Context, source: String, name: String): Map<String, Any> {
        val uri = Uri.parse(source)
        val download = uri.scheme == "file" && File(requireNotNull(uri.path)).canonicalFile.let {
            it.parentFile == context.cacheDir.canonicalFile && it.name.matches(Regex("otofy-[0-9]+[.]part"))
        }
        require(uri.scheme == "content" || download)
        val dir = File(context.filesDir, "audio").apply { mkdirs() }
        val tmp = File.createTempFile("import", ".part", dir)
        val digest = MessageDigest.getInstance("SHA-256")
        val meta = MediaMetadataRetriever()
        try {
            requireNotNull(context.contentResolver.openInputStream(uri)).use { input ->
                tmp.outputStream().use { DigestInputStream(input, digest).copyTo(it, 65536) }
            }
            val id = digest.digest().joinToString("") { "%02x".format(it) }
            meta.setDataSource(tmp.path)
            fun tag(key: Int) = meta.extractMetadata(key)?.trim()?.take(256).orEmpty()
            val duration = tag(MediaMetadataRetriever.METADATA_KEY_DURATION).toLong()
            require(duration > 0 && tag(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == "yes")
            val file = File(dir, id)
            val art = File(dir, "$id.jpg")
            runCatching {
                val data = meta.embeddedPicture ?: return@runCatching
                val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeByteArray(data, 0, data.size, options)
                options.inJustDecodeBounds = false
                options.inSampleSize = (maxOf(options.outWidth, options.outHeight) / 512).coerceAtLeast(1)
                val image = BitmapFactory.decodeByteArray(data, 0, data.size, options) ?: return@runCatching
                try {
                    val staged = File.createTempFile("cover", ".part", dir)
                    try {
                        staged.outputStream().use { check(image.compress(Bitmap.CompressFormat.JPEG, 88, it)) }
                        check(staged.renameTo(art))
                    } finally {
                        staged.delete()
                    }
                } finally {
                    image.recycle()
                }
            }
            check(tmp.renameTo(file))
            return mapOf("id" to id, "title" to tag(MediaMetadataRetriever.METADATA_KEY_TITLE)
                .ifBlank { name.substringBeforeLast('.').ifBlank { name } },
                "artist" to tag(MediaMetadataRetriever.METADATA_KEY_ARTIST),
                "album" to tag(MediaMetadataRetriever.METADATA_KEY_ALBUM),
                "duration" to duration, "bytes" to file.length(),
                "uri" to Uri.fromFile(file).toString(),
                "cover" to if (art.exists()) Uri.fromFile(art).toString() else "")
        } finally {
            tmp.delete()
            meta.release()
        }
    }
}
