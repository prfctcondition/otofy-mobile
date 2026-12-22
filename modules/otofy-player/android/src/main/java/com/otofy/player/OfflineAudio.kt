package com.otofy.player

import android.content.ContentValues
import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import okhttp3.Call
import okhttp3.Request
import okhttp3.ResponseBody
import java.io.File
import java.io.IOException
import java.net.URI
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

@androidx.media3.common.util.UnstableApi
internal class OfflineAudio {
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var current: Job? = null

    fun cancel() { current?.cancel() }
    fun close() { cancel(); worker.shutdownNow() }

    fun start(context: Context, key: String, song: Song, promise: expo.modules.kotlin.Promise, progress: (Int) -> Unit) {
        val job = Job(progress)
        current = job
        worker.execute {
            try {
                promise.resolve(job.save(context,key,song))
            } catch (e: Exception) {
                val reason = when {
                    job.cancelled.get() -> "CANCELLED"
                    playbackCause(e).endsWith(" DNS") -> "DNS"
                    e is ResolutionFailure && Denial.BOT in e.reasons -> "BOT"
                    e.catalogStatus() != null -> "HTTP_" + e.catalogStatus()
                    else -> "DOWNLOAD"
                }
                promise.reject(reason,reason,null)
            } finally { if (current === job) current = null }
        }
    }

    private class Job(val progress: (Int) -> Unit) {
        val cancelled = AtomicBoolean()
        @Volatile private var call: Call? = null
        private var percent = -1
        private fun checkActive() = check(!cancelled.get() && !Thread.currentThread().isInterrupted)
        fun cancel() { cancelled.set(true); call?.cancel() }

        private fun <T> read(url: String, headers: Map<String,String>, consume: (ResponseBody) -> T): T {
            checkActive()
            val request = Request.Builder().url(url)
            for ((key,value) in headers) request.header(key,value)
            val active = AudioNetwork.client.newCall(request.build())
            call = active
            try {
                checkActive()
                return active.execute().use { response ->
                    if (response.code != 200) throw CatalogHttp(response.code)
                    val body = response.body ?: throw IOException()
                    require(body.contentType()?.type != "text" || body.contentType()?.subtype != "html")
                    consume(body)
                }
            } finally { call = null }
        }

        // Accept finite, clear SoundCloud audio playlists only. Never fetch arbitrary manifest hosts.
        private fun segments(uri: Uri): List<String> {
            val text = read(uri.toString(),emptyMap()) { it.string() }
            require(text.startsWith("#EXTM3U") && text.contains("#EXT-X-ENDLIST"))
            require(!text.contains("#EXT-X-KEY") && !text.contains("#EXT-X-BYTERANGE"))
            val base = URI(uri.toString())
            return text.lineSequence().map { it.trim() }.mapNotNull { line ->
                when {
                    line.startsWith("#EXT-X-MAP:") -> Regex("URI=\"([^\"]+)\"").find(line)?.groupValues?.get(1) ?: error("init")
                    line.isBlank() || line.startsWith("#") -> null
                    else -> line
                }
            }.map {
                val part = base.resolve(it)
                require(part.scheme == "https" && part.userInfo == null &&
                    (part.host?.endsWith(".sndcdn.com") == true || part.host?.endsWith(".soundcloud.cloud") == true))
                part.toString()
            }.take(4097).toList().also { require(it.size in 1..4096) }
        }

        private fun transfer(audio: Youtube.Audio, file: File) {
            val parts = if (audio.hls) segments(audio.uri) else listOf(audio.uri.toString())
            val buffer = ByteArray(65536)
            var total = 0L
            file.outputStream().buffered().use { out ->
                for ((index,url) in parts.withIndex()) read(url,audio.headers) { body ->
                    val size = body.contentLength()
                    var done = 0L
                    val input = body.byteStream()
                    while (true) {
                        checkActive()
                        val n = input.read(buffer)
                        if (n < 0) break
                        total += n
                        require(total <= 512L*1024*1024)
                        out.write(buffer,0,n)
                        done += n
                        val p = ((index*100 + if (size > 0) (done*100/size).toInt() else 0)/parts.size).coerceIn(0,99)
                        if (p/2 != percent/2) { percent = p; progress(p) }
                    }
                    require(done > 0 && (size < 0 || done == size))
                }
            }
        }

        fun save(context: Context, key: String, song: Song): Map<String,Any> {
            val file = File.createTempFile("otofy-", ".part",context.cacheDir)
            try {
                for (attempt in 0..1) {
                    checkActive()
                    try {
                        val audio = when {
                            key.startsWith("YT:") -> Youtube.resolve(key.drop(3),song)
                            key.startsWith("SC:") -> Streams.soundCloud(key.drop(3)).let { Youtube.Audio(it.first,it.second) }
                            else -> error("source")
                        }
                        transfer(audio,file)
                        break
                    } catch (e: IOException) {
                        if (attempt > 0 || (e.catalogStatus() !in listOf(403,410) && !playbackCause(e).endsWith(" DNS"))) throw e
                        checkActive()
                        Streams.invalidate(key)
                        Thread.sleep(1200)
                    }
                }
                checkActive()
                val meta = MediaMetadataRetriever()
                try {
                    meta.setDataSource(file.path)
                    val length = meta.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
                    require(length > 0 && (song.durationMs <= 1 || length + 10000 >= song.durationMs))
                } finally { meta.release() }
                checkActive()
                return LocalAudio.read(context,Uri.fromFile(file).toString(),song.title)
            } finally { file.delete() }
        }
    }

    fun export(context: Context, hash: String, title: String, artist: String) {
        require(Build.VERSION.SDK_INT >= 29 && hash.matches(Regex("[a-f0-9]{64}")))
        val file = File(context.filesDir,"audio/$hash")
        val meta = MediaMetadataRetriever()
        val mime = try {
            meta.setDataSource(file.path)
            meta.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE)
        } finally { meta.release() }
        val ext = when (mime) {
            "audio/mp4","video/mp4","audio/x-m4a" -> "m4a"
            "audio/mpeg" -> "mp3"
            "audio/ogg","application/ogg" -> "ogg"
            "audio/webm","video/webm" -> "webm"
            "audio/flac" -> "flac"
            "audio/aac","audio/aac-adts" -> "aac"
            "audio/x-wav","audio/wav" -> "wav"
            else -> error("format")
        }
        val name = listOf(artist,title).filter { it.isNotBlank() }.joinToString(" - ")
            .replace(Regex("""[\\/:*?"<>|\p{Cc}]"""),"_").trim('.',' ').take(60).ifEmpty { "Otofy" }
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Audio.Media.DISPLAY_NAME,"$name.$ext")
            put(MediaStore.Audio.Media.MIME_TYPE,when (ext) { "m4a" -> "audio/mp4"; "webm" -> "audio/webm"; else -> mime })
            put(MediaStore.Audio.Media.RELATIVE_PATH,"Music/Otofy")
            put(MediaStore.Audio.Media.IS_PENDING,1)
        }
        val target = checkNotNull(resolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,values))
        try {
            checkNotNull(resolver.openOutputStream(target)).use { out -> file.inputStream().use { it.copyTo(out) } }
            values.clear()
            values.put(MediaStore.Audio.Media.IS_PENDING,0)
            check(resolver.update(target,values,null,null) == 1)
        } catch (e: Exception) {
            resolver.delete(target,null,null)
            throw e
        }
    }
}
