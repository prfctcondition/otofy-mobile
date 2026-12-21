package com.otofy.player

import android.net.Uri
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.ResolvingDataSource
import org.json.JSONObject
import org.json.JSONArray
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ExecutorCompletionService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

// Resolve on Media3 loader threads. Never put temporary URLs in queue snapshots.
@UnstableApi
internal object Streams : ResolvingDataSource.Resolver {
    private const val sc = "https://api-v2.soundcloud.com"
    @Volatile private var client: String? = null

    private class Search {
        @Volatile var stopped = false
        @Volatile var connection: HttpURLConnection? = null
    }
    private val pending = java.util.concurrent.ConcurrentHashMap<String, Search>()
    private val searches = Executors.newFixedThreadPool(3)
    private val scope = ThreadLocal<Search>()

    fun cancel(key: String) {
        val job = pending.remove(key) ?: return
        job.stopped = true
        job.connection?.let { c -> ExecutorsHolder.disconnect.execute { c.disconnect() } }
    }
    private object ExecutorsHolder { val disconnect = Executors.newSingleThreadExecutor() }

    fun search(text: String, direct: Boolean, offset: Int, key: String, promise: expo.modules.kotlin.Promise) {
        val job = Search()
        pending[key] = job
        searches.execute {
            scope.set(job)
            try {
                check(!job.stopped)
                val page = page(text, direct, offset)
                check(!job.stopped)
                promise.resolve(page)
            } catch (e: Exception) {
                val status = (e as? CatalogHttp)?.code
                promise.reject("SC_SEARCH", if (status != null) "HTTP $status" else "SoundCloud offline", null)
            } finally {
                pending.remove(key, job)
                scope.remove()
            }
        }
    }

    private fun read(url: String, body: String? = null, visitor: String? = null): String {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            scope.get()?.let {
                it.connection = c
                if (it.stopped) throw IOException("Cancelled")
            }
            c.connectTimeout = 6000
            c.readTimeout = 9000
            c.setRequestProperty("User-Agent","Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36")
            if (visitor != null) {
                c.setRequestProperty("User-Agent","Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15")
                c.setRequestProperty("X-Goog-Visitor-Id",visitor)
                c.setRequestProperty("Origin","https://www.youtube.com")
                c.setRequestProperty("X-Youtube-Client-Name","101")
                c.setRequestProperty("X-Youtube-Client-Version","1.02")
            }
            if (body != null) {
                c.doOutput = true
                c.setRequestProperty("Content-Type","application/json")
                c.outputStream.use { it.write(body.toByteArray()) }
            }
            if (c.responseCode != 200) throw CatalogHttp(c.responseCode)
            return c.inputStream.bufferedReader().use { it.readText() }
        } finally { scope.get()?.connection = null; c.disconnect() }
    }

    private val streams = StreamCache<Pair<Uri,Boolean>> { android.os.SystemClock.elapsedRealtime() }
    fun invalidate(id: String? = null) = streams.invalidate(id)

    private val resolvers = Executors.newFixedThreadPool(4)

    private fun youtube(id: String): String {
        val results = ExecutorCompletionService<String?>(resolvers)
        val failure = java.util.concurrent.atomic.AtomicReference<Throwable>()
        fun submit(backup: Boolean) = results.submit(java.util.concurrent.Callable {
            runCatching { youtubeStream(id, backup) }
                .onFailure { e ->
                    if (e.catalogStatus() != null) failure.set(e) else failure.compareAndSet(null, e)
                }.getOrNull()
        })
        val primary = submit(false)
        val early = results.poll(230, TimeUnit.MILLISECONDS)
        early?.get()?.let { return it }
        val fallback = submit(true)
        try {
            repeat(if (early == null) 2 else 1) {
                val completed = results.poll(15, TimeUnit.SECONDS) ?: return@repeat
                completed.get()?.let { return it }
            }
            throw StreamFailure(FailureStage.YT_RESOLVE, failure.get() ?: java.net.SocketTimeoutException())
        } finally {
            primary.cancel(true)
            fallback.cancel(true)
        }
    }

    private fun youtubeStream(id: String, backup: Boolean): String {
        require(Regex("[A-Za-z0-9_-]{11}").matches(id))
        // Same anonymous session bootstrap as youtubei.js 18. Do not retain visitor data.
        val visitor = if (backup) null else {
            val bootstrap = read("https://www.youtube.com/sw.js_data")
            JSONArray(bootstrap.substringAfter(")]}'")).getJSONArray(0)
            .getJSONArray(2).getJSONArray(0).getJSONArray(0).getString(13)
        }
        val clientInfo = JSONObject().put("hl","en")
        if (backup) clientInfo.put("clientName","IOS").put("clientVersion","20.10.4")
        else clientInfo.put("clientName","VISIONOS").put("clientVersion","1.02").put("visitorData",visitor)
        val context = JSONObject().put("client", clientInfo)
        val payload = JSONObject().put("context",context).put("videoId",id)
        val data = JSONObject(read("https://www.youtube.com/youtubei/v1/player?prettyPrint=false&alt=json",
            payload.toString(),visitor))
        val formats = data.optJSONObject("streamingData")?.optJSONArray("adaptiveFormats")
            ?: throw StreamFailure(FailureStage.YT_PLAYER, status = data.optJSONObject("playabilityStatus")?.optString("status").orEmpty())
        val candidates = (0 until formats.length()).map { formats.getJSONObject(it) }
            .filter { it.optString("mimeType").startsWith("audio/") &&
                it.optString("url").startsWith("https://") &&
                Uri.parse(it.optString("url")).host?.endsWith(".googlevideo.com") == true }
            // Prefer AAC on Android. API 37 can abort in MediaCodec when releasing
            // an Opus decoder after a long seek. Avoid handing it that format.
            .filter { android.os.Build.VERSION.SDK_INT != 37 || it.optString("mimeType").startsWith("audio/mp4") }
            .sortedWith(compareByDescending<JSONObject> { it.optInt("itag") == 140 }
                .thenByDescending { it.optInt("bitrate") })
        var probeError: IOException? = null
        for (format in candidates) {
            if (Thread.currentThread().isInterrupted) throw IOException("Cancelled")
            val url = format.getString("url")
            val length = format.optLong("contentLength",0)
            // A successful initial range alone can be a short preview.
            val start = (length - 1024).coerceAtLeast(0)
            val probe = URL(url).openConnection() as HttpURLConnection
            try {
                probe.connectTimeout = 4000
                probe.readTimeout = 4000
                probe.setRequestProperty("Range","bytes=" + start + "-" + (start + 1))
                val code = probe.responseCode
                if (code in listOf(200,206) && probe.contentType?.startsWith("audio/") == true) return url
                probeError = if (code in 400..599) CatalogHttp(code) else null
                if (code == 429) break
            } catch (e: IOException) {
                probeError = e
            } finally { probe.disconnect() }
        }
        throw StreamFailure(if (candidates.isEmpty()) FailureStage.YT_PLAYER else FailureStage.YT_PROBE, probeError)
    }

    @Synchronized private fun clientId(): String {
        client?.let { return it }
        val assets = Regex("""<script[^>]+src="(https://[\w.-]+\.sndcdn\.com/assets/[^"]+\.js)""")
            .findAll(read("https://soundcloud.com")).map { it.groupValues[1] }.toList()
        for (url in assets.takeLast(6).asReversed()) {
            val key = Regex("""client_id[:=]["']([a-zA-Z0-9]{32})["']""").find(read(url)) ?: continue
            return key.groupValues[1].also { client = it }
        }
        throw IOException("SoundCloud is unavailable")
    }

    private fun query(url: String): JSONObject {
        require(url.startsWith("$sc/"))
        val separator = if ('?' in url) "&" else "?"
        val current = clientId()
        fun request(id: String) = JSONObject(read(url + separator + "client_id=" + id))
        return try {
            request(current)
        } catch (e: IOException) {
            if (e.message !in setOf("HTTP 401", "HTTP 403", "HTTP 410")) throw e
            synchronized(this) { if (client == current) client = null }
            request(clientId())
        }
    }

    private fun page(text: String, direct: Boolean, offset: Int): String {
        val q = Uri.encode(text)
        val result = if (direct) query("$sc/resolve?url=$q") else query("$sc/search/tracks?q=$q&limit=20&offset=$offset")
        val rows = when {
            !direct -> result.getJSONArray("collection")
            result.optString("kind") == "user" -> query("$sc/users/" + result.getLong("id") + "/tracks?limit=50&offset=$offset").getJSONArray("collection")
            result.optString("kind") == "playlist" -> result.getJSONArray("tracks")
            else -> JSONArray().put(result)
        }
        val missing = (0 until rows.length()).map { rows.getJSONObject(it) }
            .filter { !it.has("title") && it.optLong("id") > 0 }.map { it.getLong("id") }.distinct()
        val details = mutableMapOf<Long, JSONObject>()
        for (batch in missing.chunked(50)) {
            val response = JSONArray(read("$sc/tracks?ids=" + batch.joinToString(",") + "&client_id=" + clientId()))
            for (index in 0 until response.length()) {
                val track = response.getJSONObject(index)
                details[track.getLong("id")] = track
            }
        }
        val tracks = JSONArray()
        for (i in 0 until rows.length()) {
            val item = rows.getJSONObject(i)
            val t = details[item.optLong("id")] ?: item
            if (t.optString("kind") != "track" || !t.has("title") || !t.has("user")) continue
            tracks.put(JSONObject().put("source","SC").put("title",t.getString("title"))
                .put("artist",t.getJSONObject("user").getString("username")).put("duration",t.optLong("duration"))
                .put("url",t.getString("permalink_url")).put("plays",t.optLong("playback_count"))
                .put("cover",t.optString("artwork_url","").replace("-large.","-t500x500."))
                .put("genre",t.optString("genre",""))
                .put("artistUrl",t.getJSONObject("user").optString("permalink_url",""))
                .put("downloads",downloadable(t))
                .apply { if (available(t)) put("id","SC:"+t.getLong("id")) })
        }
        val limit = if (!direct) 20 else if (result.optString("kind") == "user") 50 else 0
        return JSONObject().put("rows",tracks).put("more", limit > 0 && rows.length() >= limit)
            .put("offset", offset + rows.length())
            .apply { if (result.optString("kind") == "user") put("artist",result.optString("username")) }.toString()
    }

    private fun available(t: JSONObject) = t.optBoolean("streamable") && !t.optBoolean("snipped") &&
        t.optString("policy") !in listOf("SNIP","BLOCK") && t.optLong("duration") > 0

    private fun downloadable(t: JSONObject) = t.optBoolean("downloadable") &&
        t.optBoolean("has_downloads_left") && available(t)

    private fun trusted(url: String): Boolean = url.startsWith("https://") &&
        Uri.parse(url).host?.let { it.endsWith(".sndcdn.com") || it.endsWith(".soundcloud.cloud") } == true

    fun download(id: String): String {
        require(Regex("[0-9]{1,18}").matches(id))
        if (!downloadable(query("$sc/tracks/$id"))) return "unavailable"
        val url = try {
            query("$sc/tracks/$id/download").getString("redirectUri")
        } catch (e: CatalogHttp) {
            if (e.code == 401) return ""
            throw e
        }
        require(trusted(url))
        return url
    }

    fun soundCloud(id: String) = streams.resolve("SC:$id") { resolveSoundCloud(id) }

    private fun resolveSoundCloud(id: String): Pair<Uri,Boolean> {
        require(Regex("[0-9]{1,18}").matches(id))
        val t = query("$sc/tracks/$id")
        if (!available(t)) throw IOException("Unavailable track")
        val formats = t.getJSONObject("media").getJSONArray("transcodings")
        val choices = (0 until formats.length()).map { formats.getJSONObject(it) }
            .mapNotNull { item ->
                val format = item.getJSONObject("format")
                val url = item.optString("url")
                val score = StreamPolicy.priority(format.optString("protocol"),
                    item.optString("preset") == "aac_160k" || format.optString("mime_type").contains("mp4a.40.2"),
                    item.optBoolean("snipped") || !url.startsWith("$sc/") ||
                        Regex("preview-media|/(cbcs|ctrs|preview)/", RegexOption.IGNORE_CASE).containsMatchIn(url))
                if (score < 0) null else score to item
            }.sortedByDescending { it.first }
        var last: IOException? = null
        for ((_,choice) in choices) {
            val url = try { query(choice.getString("url")).optString("url") } catch (e: IOException) {
                if (e is CatalogHttp && e.code == 429) throw e
                last = e
                continue
            }
            if (trusted(url)) return Uri.parse(url) to (choice.getJSONObject("format").getString("protocol") == "hls")
        }
        throw last ?: IOException("No playable SoundCloud stream")
    }

    override fun resolveDataSpec(dataSpec: DataSpec): DataSpec {
        val uri = dataSpec.uri
        if (uri.scheme != "otofy") return dataSpec
        try {
            val id = requireNotNull(uri.lastPathSegment)
            return dataSpec.withUri(streams.resolve("YT:$id") { Uri.parse(youtube(id)) to false }.first)
        } catch (e: Exception) { throw IOException("Stream unavailable",e) }
    }
}
