package com.otofy.player

import android.net.Uri
import androidx.media3.common.util.UnstableApi
import org.json.JSONObject
import org.json.JSONArray
import java.io.IOException
import okhttp3.Call
import okhttp3.Request
import java.util.concurrent.Executors

// Resolve on Media3 loader threads. Never put temporary URLs in queue snapshots.
@UnstableApi
internal object Streams {
    private const val sc = "https://api-v2.soundcloud.com"
    @Volatile private var client: String? = null

    private class Search {
        @Volatile var stopped = false
        @Volatile var connection: Call? = null
    }
    private val pending = java.util.concurrent.ConcurrentHashMap<String, Search>()
    private val searches = Executors.newFixedThreadPool(3)
    private val scope = ThreadLocal<Search>()

    fun cancel(key: String) {
        val job = pending.remove(key) ?: return
        job.stopped = true
        job.connection?.cancel()
    }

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

    private fun read(url: String): String {
        val c = AudioNetwork.client.newCall(Request.Builder().url(url)
            .header("User-Agent","Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36").build())
        try {
            scope.get()?.let {
                it.connection = c
                if (it.stopped) throw IOException("Cancelled")
            }
            return c.execute().use {
                if (it.code != 200) throw CatalogHttp(it.code)
                it.body?.string() ?: throw IOException()
            }
        } finally { scope.get()?.connection = null }
    }

    private val streams = StreamCache<Pair<Uri,Boolean>> { android.os.SystemClock.elapsedRealtime() }
    fun invalidate(id: String? = null) {
        if (id == null) AudioNetwork.client.connectionPool.evictAll()
        streams.invalidate(id)
        Youtube.invalidate(id)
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
        val isRelated = direct && text.startsWith("related:")
        val q = Uri.encode(text)
        val result = when {
            isRelated -> query("$sc/tracks/" + Uri.encode(text.removePrefix("related:")) + "/related?limit=25")
            direct -> query("$sc/resolve?url=$q")
            else -> query("$sc/search/tracks?q=$q&limit=20&offset=$offset")
        }
        val rows = when {
            !direct || isRelated -> result.getJSONArray("collection")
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

    fun matchingStream(song: Song): Pair<Uri,Boolean>? {
        if (song.durationMs <= 1 || song.artist.isBlank() || song.title.isBlank()) return null
        val rows = query("$sc/search/tracks?q=" + Uri.encode(song.artist+" "+song.title) + "&limit=12")
            .getJSONArray("collection")
        for (i in 0 until rows.length()) {
            val row = rows.getJSONObject(i)
            if (!available(row)) continue
            val artist = row.optJSONObject("publisher_metadata")?.optString("artist").orEmpty()
                .ifBlank { row.optJSONObject("user")?.optString("username").orEmpty() }
            if (song.sameRecording(Song(row.optString("title"),artist,row.optLong("duration"))))
                return soundCloud(row.getLong("id").toString())
        }
        return null
    }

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

}
